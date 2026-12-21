import fs from "node:fs";
import path from "node:path";

export const TEAM_PROVIDER_PREFIX = "teamapi-";

export function isTeamProviderId(providerId) {
  return typeof providerId === "string" && providerId.startsWith(TEAM_PROVIDER_PREFIX);
}

export function parseTeamProviderId(providerId) {
  if (!isTeamProviderId(providerId)) return null;
  const rest = providerId.slice(TEAM_PROVIDER_PREFIX.length);
  const sep = rest.indexOf("--");
  if (sep <= 0) return null;
  const teamId = rest.slice(0, sep);
  const connId = rest.slice(sep + 2);
  if (!teamId || !connId) return null;
  return { teamId, connId };
}

export function readTeamIdFromWorkspaceDir(wsDir) {
  if (!wsDir || typeof wsDir !== "string") return { teamId: "", teamName: "" };
  try {
    const manifestPath = path.join(wsDir, ".cocollab", "manifest.json");
    if (!fs.existsSync(manifestPath)) return { teamId: "", teamName: "" };
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (manifest && manifest.scope === "team" && typeof manifest.teamId === "string" && manifest.teamId.trim()) {
      return { teamId: manifest.teamId.trim(), teamName: String(manifest.teamName || "").trim() };
    }
  } catch {}
  return { teamId: "", teamName: "" };
}

export function buildTeamModelCompat(modelId, capabilities) {
  const compat = {
    supportsStore: false,
    maxTokensField: "max_tokens",
  };
  if (capabilities?.thinking) {
    const lower = String(modelId || "").toLowerCase();
    if (/deepseek|r1/i.test(lower)) {
      compat.thinkingFormat = "deepseek";
      compat.requiresReasoningContentOnAssistantMessages = true;
    } else if (/^qwen|^qwq/i.test(lower)) {
      compat.thinkingFormat = "qwen";
      compat.supportsReasoningEffort = false;
    } else if (/^glm/i.test(lower)) {
      compat.thinkingFormat = "zai";
      compat.supportsReasoningEffort = false;
    }
  }
  return compat;
}

export function buildPiAiProfileForTeamConn(conn, gatewayOrigin) {
  const origin = String(gatewayOrigin || "").replace(/\/+$/, "");
  const models = (conn.models || []).map((m) => {
    const caps = m.capabilities || {};
    const entry = {
      id: m.id,
      name: m.displayName || m.modelId,
      contextWindow: 128000,
      maxTokens: Number(m.maxOutputTokens || conn.maxOutputTokens || 4096),
      input: caps.image ? ["text", "image"] : ["text"],
      reasoningEfforts: caps.thinking ? { low: "low", medium: "medium", high: "high" } : false,
      compat: buildTeamModelCompat(m.modelId, caps),
    };
    return entry;
  });

  return {
    displayName: conn.groupLabel || `${conn.teamName || "团队"} · ${conn.displayName || "模型 API"}`,
    api: "openai-completions",
    baseURL: `${origin}${conn.gatewayPath}`,
    // Never auto-retry team APIs on auth/quota/rate-limit/server errors and never fall back to another provider.
    retryPolicy: { mode: "normal", maxRetries: 0, retryableCodes: ["TRANSPORT"] },
    models,
  };
}

export function createTeamModelRuntime({
  getGatewayOrigin,
  getCollabToken,
  getUserName,
  fetchImpl = fetch,
  readWorkspaceTeam = readTeamIdFromWorkspaceDir,
  getPiAiProviders,
  resolveSessionWorkspaceDir,
}) {
  let activeTeamId = "";
  let activeTeamName = "";
  let activeWorkspacePath = "";
  let latestQuota = null;
  let syncSeq = 0;

  // providerId -> registration handle from piAiProviders.register()
  const handles = new Map();
  // providerId -> { providerId, teamId, teamName, connId, displayName, groupLabel, configVersion, gatewayToken, models: Map }
  const liveMeta = new Map();
  // sessionId -> { code, message, at }
  const lastErrors = new Map();

  function clearAllProviders() {
    for (const [pid, handle] of [...handles.entries()]) {
      try {
        handle();
      } catch {}
      handles.delete(pid);
    }
    liveMeta.clear();
    latestQuota = null;
  }

  function applyRuntimeConnections(teamId, teamName, connections, gatewayOrigin) {
    const registry = getPiAiProviders?.();
    const nextIds = new Set();

    for (const conn of connections || []) {
      if (!conn?.providerId || !Array.isArray(conn.models) || conn.models.length === 0) continue;
      nextIds.add(conn.providerId);
      const profile = buildPiAiProfileForTeamConn(conn, gatewayOrigin);

      if (registry) {
        if (handles.has(conn.providerId)) {
          try {
            handles.get(conn.providerId).replace(profile);
          } catch {
            try { handles.get(conn.providerId)(); } catch {}
            handles.set(conn.providerId, registry.register(conn.providerId, profile));
          }
        } else {
          handles.set(conn.providerId, registry.register(conn.providerId, profile));
        }
      }

      const modelMap = new Map();
      for (const m of conn.models) {
        modelMap.set(m.id, {
          id: m.id,
          modelId: m.modelId,
          displayName: m.displayName || m.modelId,
          capabilities: {
            tools: m.capabilities?.tools !== false,
            thinking: Boolean(m.capabilities?.thinking),
            image: Boolean(m.capabilities?.image),
          },
          maxOutputTokens: m.maxOutputTokens || conn.maxOutputTokens || 4096,
        });
      }

      liveMeta.set(conn.providerId, {
        providerId: conn.providerId,
        teamId: conn.teamId || teamId,
        teamName: conn.teamName || teamName,
        connId: conn.connId,
        displayName: conn.displayName,
        groupLabel: conn.groupLabel || `${conn.teamName || teamName} · ${conn.displayName}`,
        configVersion: conn.configVersion || 1,
        gatewayToken: conn.gatewayToken || "",
        models: modelMap,
      });
    }

    for (const [pid, handle] of [...handles.entries()]) {
      if (!nextIds.has(pid)) {
        try {
          handle();
        } catch {}
        handles.delete(pid);
        liveMeta.delete(pid);
      }
    }
    for (const pid of [...liveMeta.keys()]) {
      if (!nextIds.has(pid)) liveMeta.delete(pid);
    }
  }

  async function syncForWorkspace({ teamId = "", teamName = "", workspacePath = "", force = false } = {}) {
    let resolvedTeamId = String(teamId || "").trim();
    let resolvedTeamName = String(teamName || "").trim();
    const wsPath = String(workspacePath || "").trim();
    if (!resolvedTeamId && wsPath) {
      const fromDisk = readWorkspaceTeam(wsPath);
      resolvedTeamId = fromDisk.teamId;
      if (!resolvedTeamName) resolvedTeamName = fromDisk.teamName;
    }

    const mySeq = ++syncSeq;
    activeWorkspacePath = wsPath || activeWorkspacePath;

    if (!resolvedTeamId) {
      activeTeamId = "";
      activeTeamName = "";
      clearAllProviders();
      return getPublicStatus();
    }

    if (!force && resolvedTeamId === activeTeamId && liveMeta.size > 0) {
      return getPublicStatus();
    }

    activeTeamId = resolvedTeamId;
    activeTeamName = resolvedTeamName;

    const origin = String(getGatewayOrigin?.() || "").replace(/\/+$/, "");
    const token = String(getCollabToken?.() || "").trim();
    if (!origin || !token) {
      clearAllProviders();
      return getPublicStatus();
    }

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const uname = String(getUserName?.() || "").trim();
      if (uname && uname !== "API 用户") {
        headers["X-Cocollab-User"] = encodeURIComponent(uname);
      }
      const resp = await fetchImpl(
        `${origin}/client-api/collab/teams/${encodeURIComponent(resolvedTeamId)}/model-apis/runtime`,
        { headers, signal: AbortSignal.timeout(12000) }
      );
      if (mySeq !== syncSeq) return getPublicStatus();
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok || !json?.data) {
        clearAllProviders();
        return getPublicStatus();
      }
      activeTeamName = json.data.teamName || activeTeamName;
      latestQuota = json.data.quota || null;
      applyRuntimeConnections(resolvedTeamId, activeTeamName, json.data.connections || [], origin);
    } catch {
      if (mySeq === syncSeq && activeTeamId !== resolvedTeamId) {
        clearAllProviders();
      }
    }
    return getPublicStatus();
  }

  function getPublicStatus() {
    const providers = [...liveMeta.values()].map((m) => ({
      providerId: m.providerId,
      teamId: m.teamId,
      teamName: m.teamName,
      connId: m.connId,
      displayName: m.displayName,
      groupLabel: m.groupLabel,
      configVersion: m.configVersion,
      models: [...m.models.values()].map((mdl) => ({
        id: mdl.id,
        modelId: mdl.modelId,
        displayName: mdl.displayName,
        capabilities: { ...mdl.capabilities },
        maxOutputTokens: mdl.maxOutputTokens,
      })),
    }));
    const errorsObj = {};
    const now = Date.now();
    for (const [sid, info] of lastErrors.entries()) {
      if (now - info.at < 10 * 60 * 1000) errorsObj[sid] = info;
      else lastErrors.delete(sid);
    }
    return {
      activeTeamId,
      activeTeamName,
      activeWorkspacePath,
      providers,
      quota: latestQuota,
      lastErrors: errorsObj,
    };
  }

  function prepareRequestHeaders(request, headers) {
    if (!isTeamProviderId(request?.provider)) return headers;
    const meta = liveMeta.get(request.provider);
    if (!meta?.gatewayToken) {
      throw new Error(
        "当前团队模型授权已失效或不可用，不会自动切换至平台付费或个人付费渠道，请主动重新选择模型。"
      );
    }
    headers.set("authorization", `Bearer ${meta.gatewayToken}`);
    return headers;
  }

  function validateBeforeRequest({ modelSelection, session }) {
    if (!modelSelection || !isTeamProviderId(modelSelection.provider)) return;
    const parsed = parseTeamProviderId(modelSelection.provider);
    if (!parsed) {
      throw new Error("无效的团队模型渠道标识，请主动重新选择模型（不会自动切换至平台或个人付费渠道）。");
    }
    const sessionWsDir = resolveSessionWorkspaceDir?.(session) || activeWorkspacePath;
    if (sessionWsDir) {
      const wsInfo = readWorkspaceTeam(sessionWsDir);
      if (!wsInfo.teamId || wsInfo.teamId !== parsed.teamId) {
        throw new Error(
          "当前工作区与所选团队模型不匹配（团队模型仅限在对应团队工作区使用），不会自动切换至平台付费、个人付费或其他团队渠道，请主动重新选择模型。"
        );
      }
    } else if (!activeTeamId || activeTeamId !== parsed.teamId) {
      throw new Error(
        "当前不在该模型所属团队的工作区，不会自动切换至平台付费、个人付费或其他团队渠道，请主动重新选择模型。"
      );
    }
    const meta = liveMeta.get(modelSelection.provider);
    if (!meta || !meta.models.has(modelSelection.model)) {
      throw new Error(
        "所选团队模型已停用、删除或你已失去该团队访问权，不会自动切换至平台付费、个人付费或其他团队渠道，请主动重新选择模型。"
      );
    }
  }

  function adaptStreamOptions(options) {
    if (!isTeamProviderId(options?.provider)) return options;
    const modelMeta = liveMeta.get(options.provider)?.models?.get(options.model);
    if (modelMeta && modelMeta.capabilities?.tools === false && Array.isArray(options.tools) && options.tools.length > 0) {
      return { ...options, tools: [] };
    }
    return options;
  }

  function recordStreamFailure(sessionId, providerId, failure) {
    if (!isTeamProviderId(providerId) || !failure) return;
    const msg = String(failure.message || "团队模型请求失败");
    if (sessionId) {
      lastErrors.set(String(sessionId), {
        code: String(failure.code || "ERROR"),
        message: msg,
        at: Date.now(),
      });
    }
    if (
      /TEAM_ACCESS_REVOKED|MODEL_API_DISABLED|MODEL_NOT_ALLOWED|TOKEN_STALE_CONFIG|TEAM_ARCHIVED|401|403/i.test(
        `${failure.code || ""} ${msg}`
      ) &&
      activeTeamId
    ) {
      syncForWorkspace({ teamId: activeTeamId, teamName: activeTeamName, workspacePath: activeWorkspacePath, force: true }).catch(
        () => {}
      );
    }
  }

  function clearSessionError(sessionId) {
    if (sessionId) lastErrors.delete(String(sessionId));
  }

  function dispose() {
    clearAllProviders();
    lastErrors.clear();
  }

  return {
    syncForWorkspace,
    getPublicStatus,
    prepareRequestHeaders,
    validateBeforeRequest,
    adaptStreamOptions,
    recordStreamFailure,
    clearSessionError,
    dispose,
    getActiveTeamId: () => activeTeamId,
    getLiveMeta: () => liveMeta,
  };
}
