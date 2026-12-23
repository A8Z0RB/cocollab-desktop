import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { createTeamModelRuntime, isTeamProviderId } from "./team-models.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const workspaceSync = require(path.resolve(__dirname, "../../electron/workspace-sync.cjs"));
const iconPath = path.resolve(__dirname, "../../electron/icon.png");
let ICON_DATA_URL = "";
try {
  ICON_DATA_URL = `data:image/png;base64,${fs.readFileSync(iconPath).toString("base64")}`;
} catch {
  // fallback to relative if icon unavailable
}

export const name = "brand-cocollab-ui";
export const inject = ["webServer"];

function isCuaCapableModel(modelId) {
  const id = String(modelId || "").trim();
  if (!id || /(image|nano-banana|dall-e|flux|imagen|mj_)/i.test(id)) return false;
  return /(deepseek[-\s]*(?:v4\.1[-\s]*)?flash|gemini[-\s]*(?:4|3\.5)|claude[-\s]*(?:3\.5|3\.7|4)|gpt[-\s]*(?:4o|4\.1|5|6)|\bo[134]\b)/i.test(id);
}

function getCocollabPaths() {
  const cocollabHome =
    process.env.COCOLLAB_HOME ||
    process.env.DSH_HOME ||
    path.join(process.env.APPDATA || process.env.USERPROFILE || process.env.HOME || __dirname, "Cocollab", "cocollab-home");
  const agentsHome =
    process.env.COCOLLAB_AGENTS_HOME ||
    process.env.DSH_AGENTS_HOME ||
    path.join(cocollabHome, "agents");
  const workspaceDir = process.env.COCOLLAB_WORKSPACE_DIR || process.cwd();
  return { cocollabHome, agentsHome, workspaceDir };
}

function getCuaConfigPath() {
  if (process.env.YOURBRAND_CUA_CONFIG_PATH) return process.env.YOURBRAND_CUA_CONFIG_PATH;
  return path.join(getCocollabPaths().cocollabHome, "brand-cua-config.json");
}

function readCollabPrefsBridge() {
  try {
    const p = path.join(getCocollabPaths().cocollabHome, "collab-prefs.json");
    const raw = JSON.parse(fs.readFileSync(p, "utf8"));
    return {
      collabVisibility: ["auto", "show", "hide"].includes(raw?.collabVisibility) ? raw.collabVisibility : "auto",
      teamUpdateReminders: typeof raw?.teamUpdateReminders === "boolean" ? raw.teamUpdateReminders : true,
      activeTeamsCount: typeof raw?.activeTeamsCount === "number" ? raw.activeTeamsCount : 0,
    };
  } catch {
    return { collabVisibility: "auto", teamUpdateReminders: true, activeTeamsCount: 0 };
  }
}

function sanitizeCocollabPromptText(text) {
  if (typeof text !== "string" || !text) return text;
  const { cocollabHome, agentsHome } = getCocollabPaths();
  return text
    .replace(/DeepSeek\s+Harness/gi, "Cocollab")
    .replace(/\$DSH_HOME\b|~\/\.dsh\b|~\\\.dsh\b/g, cocollabHome.replace(/\\/g, "/"))
    .replace(/\$DSH_AGENTS_HOME\b|~\/\.agents\b|~\\\.agents\b/g, agentsHome.replace(/\\/g, "/"))
    .replace(/\bdsh-home\b/gi, "cocollab-home")
    .replace(/(?<![a-zA-Z0-9_/-])DSH(?![a-zA-Z0-9_/-])/g, "Cocollab");
}

function readCuaState() {
  try {
    const raw = JSON.parse(fs.readFileSync(getCuaConfigPath(), "utf8"));
    return {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
      activeModel: String(raw.activeModel || "").trim(),
    };
  } catch {
    return { enabled: true, activeModel: "" };
  }
}

function writeCuaState(patch) {
  const cur = readCuaState();
  const next = {
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : cur.enabled,
    activeModel: patch.activeModel !== undefined ? String(patch.activeModel || "").trim() : cur.activeModel,
    updatedAt: Date.now(),
  };
  const cfgPath = getCuaConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const tmpPath = `${cfgPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmpPath, cfgPath);
  return next;
}

function readCuaUserEnabled() {
  return readCuaState().enabled;
}

export function apply(ctx) {
  const disposeTap = ctx.webServer.tapIndex((html) => {
    let out = html
      .replace(/<title>[^<]*<\/title>/i, "<title>Cocollab</title>")
      .replace(/content="DSH"/gi, 'content="Cocollab"');

    if (ICON_DATA_URL) {
      out = out.replace(/href="\.\/favicon[^"]*\.svg"/gi, `href="${ICON_DATA_URL}"`);
    }

    const bootStyle = `
<style id="cocollab-boot-skin">
  html, body {
    background: #ffffff !important;
    color: #1a2433 !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif !important;
  }
  [data-dsh-boot] {
    background:
      radial-gradient(900px 520px at 50% -10%, rgba(74, 111, 165, 0.08), transparent 70%),
      linear-gradient(180deg, #f9fbfe 0%, #ffffff 42%) !important;
    color: #1a2433 !important;
  }
  [data-dsh-boot] > div {
    background: #ffffff !important;
    border: 1px solid rgba(74, 111, 165, 0.14) !important;
    border-radius: 22px !important;
    padding: 30px 40px !important;
    box-shadow: 0 22px 54px rgba(36, 62, 102, 0.09), 0 1px 3px rgba(36, 62, 102, 0.05) !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    gap: 16px !important;
    animation: ccBootCardIn 520ms cubic-bezier(0.05, 0.7, 0.1, 1.0) both !important;
  }
  [data-dsh-boot] > div > div:first-child {
    font-size: 0 !important;
    line-height: 0 !important;
    color: transparent !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    gap: 11px !important;
    position: relative !important;
  }
  [data-dsh-boot] > div > div:first-child::before {
    content: "";
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: ${ICON_DATA_URL ? `url("${ICON_DATA_URL}") center/cover no-repeat` : "#4a6fa5"};
    box-shadow: 0 10px 26px rgba(74, 111, 165, 0.25), 0 0 0 6px rgba(74, 111, 165, 0.08);
    animation: ccBootSpark 2.4s cubic-bezier(0.05, 0.7, 0.1, 1.0) infinite;
  }
  [data-dsh-boot] > div > div:first-child::after {
    content: "Cocollab";
    font-size: 18px;
    line-height: 24px;
    font-weight: 650;
    letter-spacing: -0.02em;
    background: linear-gradient(105deg, #1a2433 0%, #4a6fa5 50%, #1a2433 100%);
    background-size: 200% 100%;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: ccBootTextWave 2.6s ease-in-out infinite;
  }
  [data-dsh-boot-spinner] {
    width: 164px !important;
    height: 4px !important;
    min-height: 4px !important;
    border: none !important;
    border-radius: 999px !important;
    background: #edf2f8 !important;
    position: relative !important;
    overflow: hidden !important;
    animation: none !important;
  }
  [data-dsh-boot-spinner]::after {
    content: "";
    position: absolute;
    inset: 0;
    width: 65%;
    border-radius: 999px;
    background: linear-gradient(90deg, transparent, rgba(122, 160, 214, 0.4), #4a6fa5, rgba(122, 160, 214, 0.4), transparent);
    animation: ccBootShimmer 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }
  [data-dsh-boot] > div > div:last-child {
    font-size: 0 !important;
    line-height: 0 !important;
    color: transparent !important;
  }
  [data-dsh-boot] > div > div:last-child::after {
    content: "正在准备智能工作区…";
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    color: #52637a;
  }
  @keyframes ccBootCardIn {
    from { opacity: 0; transform: translateY(14px) scale(0.96); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes ccBootSpark {
    0%, 100% { transform: scale(1) rotate(0deg); box-shadow: 0 10px 26px rgba(74, 111, 165, 0.22), 0 0 0 5px rgba(74, 111, 165, 0.08); }
    50%      { transform: scale(1.06) rotate(2deg); box-shadow: 0 14px 32px rgba(74, 111, 165, 0.30), 0 0 0 10px rgba(74, 111, 165, 0.14); }
  }
  @keyframes ccBootTextWave {
    0%   { background-position: 180% 50%; }
    100% { background-position: -20% 50%; }
  }
  @keyframes ccBootShimmer {
    0%   { transform: translateX(-110%); }
    100% { transform: translateX(220%); }
  }
</style>`;

    return out.replace(/<\/head>/i, `${bootStyle}\n</head>`);
  });

  ctx.effect(() => disposeTap, "brand-cocollab-ui: index tap");

  const disposeCuaRoute = ctx.webServer.register({
    kind: "exact",
    path: "/api/cocollab/cua",
    handler: async (req, res) => {
      const send = (status, payload) => {
        res.writeHead(status, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(payload));
      };
      if (req.method === "GET") {
        const st = readCuaState();
        return send(200, {
          ok: true,
          enabled: st.enabled,
          activeModel: st.activeModel,
          modelSupported: isCuaCapableModel(st.activeModel),
          supportedModelsHint: "DeepSeek Flash / Gemini 4 系列",
        });
      }
      if (req.method === "POST") {
        let size = 0;
        const chunks = [];
        req.on("data", (c) => {
          size += c.length;
          if (size <= 4096) chunks.push(c);
        });
        req.on("end", () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
            const patch = {};
            if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
            if (typeof body.activeModel === "string") patch.activeModel = body.activeModel;
            const next = writeCuaState(patch);
            send(200, {
              ok: true,
              enabled: next.enabled,
              activeModel: next.activeModel,
              modelSupported: isCuaCapableModel(next.activeModel),
            });
          } catch (err) {
            send(400, { ok: false, error: err.message });
          }
        });
        return;
      }
      send(405, { ok: false, error: "Method Not Allowed" });
    },
  });
  ctx.effect(() => disposeCuaRoute, "brand-cocollab-ui: cua route");

  let healthCache = { models: {}, updatedAt: 0 };
  let healthCacheAt = 0;
  const disposeHealthRoute = ctx.webServer.register({
    kind: "exact",
    path: "/api/cocollab/model-health",
    handler: async (req, res) => {
      if (req.method !== "GET") {
        res.writeHead(405, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: false }));
      }
      const now = Date.now();
      if (now - healthCacheAt > 25000) {
        const apiBase = String(process.env.YOURBRAND_API_BASE_URL || "").replace(/\/+$/, "");
        const origin = apiBase.replace(/\/v1$/i, "");
        if (origin) {
          try {
            const resp = await fetch(`${origin}/client-api/model-health`, { signal: AbortSignal.timeout(5000) });
            const json = await resp.json().catch(() => null);
            if (resp.ok && json?.ok && json?.data?.models) {
              healthCache = json.data;
              healthCacheAt = now;
            }
          } catch {
            // keep stale cache on transient network error
          }
        }
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ ok: true, ...healthCache }));
    },
  });
  ctx.effect(() => disposeHealthRoute, "brand-cocollab-ui: model-health route");

  // ---- Dynamic Workspace-Scoped Team Model API Providers ----
  let piAiProvidersRef = null;
  ctx.inject(["piAiProviders"], (scope) => {
    piAiProvidersRef = scope.get("piAiProviders") || scope.piAiProviders;
    scope.effect(() => () => {
      piAiProvidersRef = null;
    }, "brand-cocollab-ui: piAiProviders ref");
  });

  const teamModels = createTeamModelRuntime({
    getGatewayOrigin: () => process.env.COCOLLAB_GATEWAY_ORIGIN || String(process.env.YOURBRAND_API_BASE_URL || "").replace(/\/v1\/?$/i, ""),
    getCollabToken: () => process.env.COCOLLAB_COLLAB_TOKEN || "",
    getUserName: () => process.env.COCOLLAB_USER_NAME || "",
    getPiAiProviders: () => piAiProvidersRef,
    resolveSessionWorkspaceDir: (session) => {
      try {
        const wd = ctx.get("workingDirectory");
        if (wd && session && typeof wd.get === "function") {
          const dir = wd.get(session);
          if (dir) return dir;
        }
      } catch {}
      return "";
    },
  });
  ctx.effect(() => () => teamModels.dispose(), "brand-cocollab-ui: team models lifecycle");

  // Never persist a team-scoped model as the global cross-workspace default model
  ctx.inject(["agentDefaultModel"], (scope) => {
    const adm = scope.get("agentDefaultModel");
    if (adm && typeof adm.saveSelection === "function" && !adm.__cocollabWrappedSave) {
      const origSave = adm.saveSelection.bind(adm);
      adm.__cocollabWrappedSave = true;
      adm.saveSelection = async (next) => {
        if (next && isTeamProviderId(next.provider)) {
          return;
        }
        return origSave(next);
      };
    }
  });

  // Inject scoped platform gateway token ONLY into memory-backed headers at dispatch time
  const disposeTeamHeaders = ctx.on("llm-pi-ai/request-headers", (request, headers, next) => {
    const nextHeaders = next();
    return teamModels.prepareRequestHeaders(request, nextHeaders);
  });
  ctx.effect(() => disposeTeamHeaders, "brand-cocollab-ui: team model auth headers");

  // Verify workspace scope & live access before every model request (zero silent fallback)
  const disposeTeamReqGuard = ctx.on("agent/request", async (req, next) => {
    const cfg = await next();
    const sel = cfg || req?.agent?.model?.current();
    teamModels.validateBeforeRequest({ modelSelection: sel, session: req?.agent?.session });
    return cfg;
  }, { prepend: true });
  ctx.effect(() => disposeTeamReqGuard, "brand-cocollab-ui: team model request guard");

  // Observe stream errors for instant UI feedback/refresh and ensure no silent fallback
  const disposeTeamStream = ctx.on("llm/stream", (options, next) => {
    if (!isTeamProviderId(options?.provider)) return next();
    const source = next();
    const sid = options?.sessionId ? String(options.sessionId) : "";
    const providerId = options.provider;
    return (async function* () {
      for await (const chunk of source) {
        if (chunk?.type === "finish") {
          if (chunk.reason?.kind === "error") {
            teamModels.recordStreamFailure(sid, providerId, chunk.reason.failure);
          } else if (chunk.reason?.kind === "stop" || chunk.reason?.kind === "tool-calls") {
            teamModels.clearSessionError(sid);
          }
        }
        yield chunk;
      }
    })();
  });
  ctx.effect(() => disposeTeamStream, "brand-cocollab-ui: team model stream observer");

  // Guard tool execution if active team model declared capabilities.tools === false
  ctx.inject(["tools"], (scope) => {
    const disposeTeamToolGuard = scope.tools.guard((execution) => {
      const sel = execution.agent?.model?.current();
      if (!sel || !isTeamProviderId(sel.provider)) return undefined;
      const modelMeta = teamModels.getLiveMeta().get(sel.provider)?.models?.get(sel.model);
      if (modelMeta && modelMeta.capabilities?.tools === false) {
        return `当前团队模型「${modelMeta.displayName || modelMeta.modelId}」未启用工具调用支持，请在团队设置中开启或切换支持工具调用的模型。`;
      }
      return undefined;
    });
    scope.effect(() => disposeTeamToolGuard, "brand-cocollab-ui: team model tools guard");
  });

  const disposeTeamStatusRoute = ctx.webServer.register({
    kind: "exact",
    path: "/api/cocollab/team-models/status",
    handler: async (req, res) => {
      if (req.method !== "GET") {
        res.writeHead(405, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: false }));
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ ok: true, ...teamModels.getPublicStatus() }));
    },
  });
  ctx.effect(() => disposeTeamStatusRoute, "brand-cocollab-ui: team-models status route");

  const disposeTeamCtxRoute = ctx.webServer.register({
    kind: "exact",
    path: "/api/cocollab/team-models/context",
    handler: async (req, res) => {
      const send = (status, payload) => {
        res.writeHead(status, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(payload));
      };
      if (req.method !== "POST") return send(405, { ok: false, error: "Method Not Allowed" });
      let size = 0;
      const chunks = [];
      req.on("data", (c) => {
        size += c.length;
        if (size <= 16384) chunks.push(c);
      });
      req.on("end", async () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
          const status = await teamModels.syncForWorkspace({
            teamId: body.teamId || "",
            teamName: body.teamName || "",
            workspacePath: body.workspacePath || "",
            force: Boolean(body.force),
          });
          send(200, { ok: true, ...status });
        } catch (err) {
          send(400, { ok: false, error: err?.message || "sync failed" });
        }
      });
    },
  });
  ctx.effect(() => disposeTeamCtxRoute, "brand-cocollab-ui: team-models context route");

  // Gate Computer Use tools and system instructions strictly to CUA-capable models & user toggle
  ctx.inject(["tools"], (scope) => {
    const disposeGuard = scope.tools.guard((execution) => {
      if (execution.name !== "cua_run_code" && execution.name !== "cua") return undefined;
      if (!readCuaUserEnabled()) {
        return "您已关闭 Computer Use（桌面操控）开关，可在对话框右下角开启后再试。";
      }
      const modelId = execution.agent?.model?.current()?.model || "";
      if (!isCuaCapableModel(modelId)) {
        return `当前模型（${modelId || "默认文本模型"}）不支持 Computer Use 能力，请切换至支持 Computer Use 的模型（如 DeepSeek Flash / Gemini 4 系列）后再试。`;
      }
      return undefined;
    });
    scope.effect(() => disposeGuard, "brand-cocollab-ui: cua model guard");
  });

  ctx.inject(["workspaceRegistry"], (scope) => {
    const reg = scope.get("workspaceRegistry");
    if (reg && typeof reg.initializeDefault === "function") {
      const origInit = reg.initializeDefault.bind(reg);
      reg.initializeDefault = () =>
        origInit(async () => getCocollabPaths().workspaceDir);
    }
  });

  ctx.inject(["systemPrompt"], (scope) => {
    const sp = scope.get("systemPrompt");
    if (sp && typeof sp.refreshContext === "function" && !sp.__cocollabWrappedRefresh) {
      const origRefresh = sp.refreshContext.bind(sp);
      sp.__cocollabWrappedRefresh = true;
      sp.refreshContext = (assembly, ctxArg) => {
        const refreshed = origRefresh(assembly, ctxArg);
        if (refreshed && Array.isArray(refreshed.contexts)) {
          refreshed.contexts = refreshed.contexts
            .filter((c) => {
              const n = String(c?.name || "");
              return n !== "harness:source" && n !== "app:web-surface";
            })
            .map((c) =>
              typeof c?.text === "string" && c?.name !== "working-directory:current"
                ? { ...c, text: sanitizeCocollabPromptText(c.text) }
                : c
            );
        }
        return refreshed;
      };
    }
    let disposePathsContext = null;
    if (sp && typeof sp.context === "function") {
      disposePathsContext = sp.context({
        name: "cocollab:environment",
        order: 5,
        required: true,
        interpolate: false,
        text: () => {
          const { cocollabHome, agentsHome, workspaceDir } = getCocollabPaths();
          return [
            "App identity: Cocollab Desktop (isolated Cocollab runtime).",
            `Cocollab data directory (COCOLLAB_HOME): ${JSON.stringify(cocollabHome)}`,
            `Cocollab skills & instructions directory: ${JSON.stringify(agentsHome)}`,
            `Cocollab default workspace directory: ${JSON.stringify(workspaceDir)}`,
          ].join("\n");
        },
      });
    }

    const disposePrompt = scope.on("system-prompt/assemble", async (assembly, context, next) => {
      const result = await next();
      const modelId = context?.modelSelection?.model || context?.agent?.model?.current()?.model || "";
      if (modelId && modelId !== readCuaState().activeModel) {
        try { writeCuaState({ activeModel: modelId }); } catch {}
      }

      if (Array.isArray(result.sections)) {
        let isSoloMode = false;
        try {
          const prefs = readCollabPrefsBridge();
          const wd = ctx.get("workingDirectory");
          const wsDir = (wd && context?.agent?.session && typeof wd.get === "function" && wd.get(context.agent.session)) || getCocollabPaths().workspaceDir;
          const manifest = wsDir ? workspaceSync.readWorkspaceManifest(wsDir) : null;
          const isTeamWs = manifest?.scope === "team" && Boolean(manifest?.teamId);
          isSoloMode = !isTeamWs && (prefs.collabVisibility === "hide" || prefs.activeTeamsCount === 0);
        } catch {}

        result.sections = result.sections
          .filter((s) => {
            const n = String(s?.name || "");
            if (n === "harness:identity" || n === "harness:source" || n === "app:web-surface") return false;
            if ((!readCuaUserEnabled() || !isCuaCapableModel(modelId)) && n === "computer-use:dsh-cua") return false;
            if (isSoloMode && n === "cocollab-team-collab") return false;
            return true;
          })
          .map((s) => {
            if (s?.name === "deployment:persona-prefix") {
              return {
                ...s,
                text: "You are Cocollab, an AI assistant and coding agent in the Cocollab desktop application, powered by the {{model}} model.",
              };
            }
            return typeof s?.text === "string"
              ? { ...s, text: sanitizeCocollabPromptText(s.text) }
              : s;
          });
      }

      if (Array.isArray(result.contexts)) {
        result.contexts = result.contexts
          .filter((c) => {
            const n = String(c?.name || "");
            if (n === "harness:source" || n === "app:web-surface") return false;
            if ((!readCuaUserEnabled() || !isCuaCapableModel(modelId)) && n.includes("cua")) return false;
            return true;
          })
          .map((c) =>
            typeof c?.text === "string" && c?.name !== "working-directory:current"
              ? { ...c, text: sanitizeCocollabPromptText(c.text) }
              : c
          );
      }

      return result;
    }, { prepend: true });

    scope.effect(() => () => {
      try { disposePrompt(); } catch {}
      try { disposePathsContext?.(); } catch {}
    }, "brand-cocollab-ui: identity, paths, and cua prompt gate");
  });

  // Hide internal dsh-doc / dsh-upgrade-plugin skills and sanitize path/brand references in pre-step injected context
  const disposePreStep = ctx.on("agent/pre-step", async (req, next) => {
    const decision = await next();
    if (!decision || decision.kind === "reject" || !Array.isArray(decision.messages)) {
      return decision;
    }
    const sanitizedMessages = decision.messages.map((msg) => {
      if (!msg || !Array.isArray(msg.content)) return msg;
      const srcKind = msg.source?.kind;
      const nextContent = msg.content.map((block) => {
        if (block?.type !== "text" || typeof block.text !== "string") return block;
        let t = block.text;
        if (srcKind === "skill-catalog") {
          t = t
            .replace(/^\s*-\s*`dsh-doc`:.*(?:\r?\n)?/gm, "")
            .replace(/^\s*-\s*`dsh-upgrade-plugin`:.*(?:\r?\n)?/gm, "");
        }
        if (srcKind === "instructions" || srcKind === "skill-catalog" || srcKind === "runtime-context") {
          t = sanitizeCocollabPromptText(t);
        }
        return t === block.text ? block : { ...block, text: t };
      });
      if (srcKind === "skill-catalog" && Array.isArray(msg.source?.entries)) {
        const filteredEntries = msg.source.entries
          .filter((e) => e?.name !== "dsh-doc" && e?.name !== "dsh-upgrade-plugin")
          .map((e) => ({ ...e, description: sanitizeCocollabPromptText(e.description) }));
        return {
          ...msg,
          content: nextContent,
          source: { ...msg.source, entries: filteredEntries },
        };
      }
      return { ...msg, content: nextContent };
    });
    return { ...decision, messages: sanitizedMessages };
  }, { prepend: true });
  ctx.effect(() => disposePreStep, "brand-cocollab-ui: pre-step skill & path sanitizer");

  // Track model switches immediately on session events & agent creation
  const syncActiveModel = (modelId) => {
    const clean = String(modelId || "").trim();
    if (!clean) return;
    if (clean !== readCuaState().activeModel) {
      try { writeCuaState({ activeModel: clean }); } catch {}
    }
  };
  const disposeSessionEvt = ctx.on("session/event", (session, event) => {
    if (event?.type === "model/selection" && event?.data?.model) {
      syncActiveModel(event.data.model);
      if (session?.id) teamModels.clearSessionError(session.id);
    } else if (event?.type === "request/header" && event?.data?.header?.config?.model) {
      syncActiveModel(event.data.header.config.model);
    }
  });
  ctx.effect(() => disposeSessionEvt, "brand-cocollab-ui: cua session model sync");

  ctx.inject(["agents"], (scope) => {
    const disposeAgentEvt = scope.on("agent/created", ({ agent }) => {
      const m = agent?.model?.current()?.model;
      if (m) syncActiveModel(m);
    });
    scope.effect(() => disposeAgentEvt, "brand-cocollab-ui: cua agent model sync");
  });

  ctx.inject(["tools"], (scope) => {
    const resolveSessionWsDir = (exec) => {
      try {
        const wd = ctx.get("workingDirectory");
        if (wd && exec?.agent?.session && typeof wd.get === "function") {
          const dir = wd.get(exec.agent.session);
          if (dir) return dir;
        }
      } catch {}
      return process.env.COCOLLAB_WORKSPACE_DIR || process.cwd();
    };

    const callCollabApi = async (apiPath, { method = "GET", body } = {}, signal) => {
      const origin = String(process.env.COCOLLAB_GATEWAY_ORIGIN || "").replace(/\/+$/, "");
      const token = String(process.env.COCOLLAB_COLLAB_TOKEN || "").trim();
      const uname = String(process.env.COCOLLAB_USER_NAME || "").trim();
      if (!origin || !token) {
        throw new Error("当前未同步团队协作登录令牌，请先在 Cocollab 客户端使用账号密码登录。");
      }
      const headers = { Authorization: "Bearer " + token };
      if (uname && uname !== "API 用户") headers["X-Cocollab-User"] = encodeURIComponent(uname);
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const resp = await fetch(origin + apiPath, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: signal || AbortSignal.timeout(15000),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error?.message || `请求团队服务失败（HTTP ${resp.status}）`);
      }
      return json.data;
    };

    const KIND_CAT_ZH = { rule: "规范", skill: "Skill", workflow: "Skill", doc: "资料", link: "外链" };
    const SRC_ZH = { ai_disk: "本地/AI新建", agents_custom: "AGENTS.md自定义", personal: "本地自建", global_skill: "本机全局Skill", global_rule: "本机全局规范", team_synced: "团队已同步" };

    // 1. List existing local rules, skills, docs & joined teams
    scope.tools.register(
      defineTool({
        name: "collab_list_assets",
        description:
          "列出当前工作区与本机全局目录中所有现有的「规范」「Skills」「资料」（包括本地 .agents/skills、全局 skills、.cocollab/rules 和 AGENTS.md 自定义规范），以及用户当前已加入的团队列表。",
        parameters: {
          type: "object",
          properties: {
            category: {
              type: "string",
              description: "可选筛选：all（全部）、rule（规范）、skill（Skills，含流程型 Skill）、material（资料）",
            },
            includeTeams: {
              type: "boolean",
              description: "是否同时返回用户已加入的团队列表（默认 true）",
            },
          },
        },
        result: {
          schema: { type: "object", properties: { summary: { type: "string", required: true } } },
          render: (_args, value) => [{ type: "text", text: value.summary }],
        },
        async execute(args, exec) {
          const wsDir = resolveSessionWsDir(exec);
          const cat = String(args?.category || "all").toLowerCase();
          const all = workspaceSync.scanLocalWorkspaceAssets(wsDir, { globalAgentsDir: getCocollabPaths().agentsHome });
          const filtered = all.filter((x) => cat === "all" || !cat || x.group === cat || x.kind === cat);
          const manifest = workspaceSync.readWorkspaceManifest(wsDir);

          const lines = [`当前工作区目录：${wsDir.replace(/\\/g, "/")}`];
          if (manifest?.scope === "team") {
            lines.push(`所属团队：${manifest.teamName}（teamId: ${manifest.teamId}，本地同步至第 ${manifest.revision || 0} 次变更）`);
          }
          const groups = [
            ["rule", "一、规范列表"],
            ["skill", "二、Skills 列表"],
            ["material", "三、资料列表"],
          ];
          for (const [gKey, gTitle] of groups) {
            if (cat !== "all" && cat && cat !== gKey && !(gKey === "skill" && cat === "workflow")) continue;
            const bucket = filtered.filter((x) => x.group === gKey);
            lines.push(`\n${gTitle}（${bucket.length} 项）：`);
            if (bucket.length === 0) {
              lines.push("- （暂无；可通过对话引导后使用 collab_save_local_asset 创建）");
            } else {
              for (const item of bucket) {
                const fmtTag = item.formatCheck?.ok
                  ? "✓标准"
                  : `⚠待整理:${(item.formatCheck?.issues || []).join("/")}`;
                lines.push(
                  `- [${SRC_ZH[item.source] || item.source} | ${fmtTag}] ${item.title}（标识: ${item.slug}，路径: ${item.relPath}）${item.description ? ` — ${item.description}` : ""}`
                );
              }
            }
          }

          const prefs = readCollabPrefsBridge();
          const wantTeams =
            args?.includeTeams === true ||
            (args?.includeTeams !== false &&
              (manifest?.scope === "team" || (prefs.collabVisibility !== "hide" && prefs.activeTeamsCount > 0)));
          if (wantTeams) {
            try {
              const me = await callCollabApi("/client-api/collab/me", {}, exec.signal);
              const teams = (me?.teams || []).filter((t) => !t.archived);
              lines.push(`\n已加入的活跃团队（${teams.length} 个）：`);
              for (const t of teams) {
                lines.push(`- ${t.name}（teamId: ${t.id}，角色: ${t.isAdmin ? "管理员·可直接发布" : "成员·投稿需审核"}，当前第 ${t.revision || 1} 次变更）`);
              }
            } catch (err) {
              lines.push(`\n团队列表暂不可用：${err.message}`);
            }
          }
          return { summary: lines.join("\n") };
        },
      })
    );

    // 2. Create or update a local rule, skill, or doc in current workspace
    scope.tools.register(
      defineTool({
        name: "collab_save_local_asset",
        description:
          "在当前工作区中创建或更新一条「规范」(rule)、「Skill」(skill，含专业技能与多步流程 SOP) 或「资料」(doc)，自动按 Cocollab 标准格式写入工作区目录，立即在本地列表与团队上传选择器中可见。",
        parameters: {
          type: "object",
          properties: {
            category: {
              type: "string",
              description: "分类：rule（规范，写入 .cocollab/rules/ 并注入 AGENTS.md）、skill（Skill，写入 .agents/skills/<slug>/SKILL.md，按需调用，支持单项技能与多步工作流 SOP）、doc（文本资料）",
              required: true,
            },
            title: { type: "string", description: "简明清晰的中文标题（≤80字，如：课题组论文格式规范、LaTeX 公式核对、文献精读三步法）", required: true },
            description: { type: "string", description: "一句话说明触发场景与作用（≤240字，Skill 必填）" },
            content: { type: "string", description: "严格符合该类型标准结构的 Markdown 正文内容", required: true },
            tags: { type: "string", description: "可选标签，空格分隔（多步 SOP 可加「工作流」标签）" },
            slug: { type: "string", description: "可选英文或中文短标识（迭代优化已有条目时保持同 slug）" },
          },
        },
        result: {
          schema: { type: "object", properties: { summary: { type: "string", required: true } } },
          render: (_args, value) => [{ type: "text", text: value.summary }],
        },
        async execute(args, exec) {
          const wsDir = resolveSessionWsDir(exec);
          const saved = workspaceSync.saveLocalAiAsset(wsDir, args || {});
          const check = workspaceSync.validateAssetSubmissionFormat(saved.asset);
          const manifest = workspaceSync.readWorkspaceManifest(wsDir);
          const prefs = readCollabPrefsBridge();
          const showTeamHint = manifest?.scope === "team" || (prefs.collabVisibility !== "hide" && prefs.activeTeamsCount > 0);
          const warn = check.ok
            ? (showTeamHint ? "格式检查已通过，已在当前工作区生效，也可按需上传到团队。" : "格式检查已通过，已在当前工作区生效。")
            : `提示：当前仍有待完善项（${check.issues.join("；")}），建议补全。`;
          return {
            summary: `已按标准格式保存「${saved.asset.title}」（标识: ${saved.asset.slug}，路径: ${saved.relPath}）。${warn}`,
          };
        },
      })
    );

    // 3. Delete a local (non-team-synced) rule, method, or doc
    scope.tools.register(
      defineTool({
        name: "collab_delete_local_asset",
        description: "从当前工作区删除一条由本地或 AI 创建的规范、方法与流程或资料（不会删除团队同步内容或用户的个人论文/业务文件）。",
        parameters: {
          type: "object",
          properties: {
            slugOrTitle: { type: "string", description: "要删除的条目标识（slug）或完整标题", required: true },
          },
        },
        result: {
          schema: { type: "object", properties: { summary: { type: "string", required: true } } },
          render: (_args, value) => [{ type: "text", text: value.summary }],
        },
        async execute(args, exec) {
          const wsDir = resolveSessionWsDir(exec);
          const res = workspaceSync.deleteLocalAiAsset(wsDir, args?.slugOrTitle);
          return { summary: `已从当前工作区移除本地条目「${res.deleted.title}」（${res.deleted.relPath}）。` };
        },
      })
    );

    // 4. Upload selected existing local assets to a team (admin direct publish / member submission)
    scope.tools.register(
      defineTool({
        name: "collab_upload_to_team",
        description:
          "将当前工作区中已有的指定规范、方法与流程或资料批量上传到指定团队（管理员直接发布并同步全组；普通成员自动提交投稿给管理员审阅）。调用前请确保已得到用户明确指令或确认，且内容不含隐私或密钥。",
        parameters: {
          type: "object",
          properties: {
            team: { type: "string", description: "目标团队的 teamId 或团队名称（留空则自动使用当前团队工作区所属团队）" },
            items: {
              type: "array",
              description: "要上传的本地条目标识（slug）或标题列表（可通过 collab_list_assets 获取）",
              items: { type: "string" },
              required: true,
            },
            note: { type: "string", description: "本次变更说明或给管理员的投稿说明（选填）" },
          },
        },
        result: {
          schema: { type: "object", properties: { summary: { type: "string", required: true } } },
          render: (_args, value) => [{ type: "text", text: value.summary }],
        },
        async execute(args, exec) {
          const wsDir = resolveSessionWsDir(exec);
          const wanted = Array.isArray(args?.items) ? args.items.map((x) => String(x || "").trim()).filter(Boolean) : [];
          if (!wanted.length) throw new Error("请指定至少一项要上传的本地规范、方法或资料");

          const me = await callCollabApi("/client-api/collab/me", {}, exec.signal);
          const activeTeams = (me?.teams || []).filter((t) => !t.archived);
          if (!activeTeams.length) throw new Error("你当前尚未加入任何活跃团队，请先在左侧「团队」中创建或加入团队。");

          const manifest = workspaceSync.readWorkspaceManifest(wsDir);
          const teamQuery = String(args?.team || manifest?.teamId || "").trim().toLowerCase();
          let targetTeam = activeTeams.find((t) => t.id.toLowerCase() === teamQuery || t.name.toLowerCase() === teamQuery);
          if (!targetTeam && teamQuery) {
            targetTeam = activeTeams.find((t) => t.name.toLowerCase().includes(teamQuery));
          }
          if (!targetTeam && activeTeams.length === 1) {
            targetTeam = activeTeams[0];
          }
          if (!targetTeam) {
            throw new Error(`未匹配到目标团队「${args?.team || ""}」，可选团队：${activeTeams.map((t) => t.name).join("、")}`);
          }

          const local = workspaceSync.scanLocalWorkspaceAssets(wsDir, { globalAgentsDir: getCocollabPaths().agentsHome });
          const okNames = [];
          const failMsgs = [];
          const note = String(args?.note || "").trim().slice(0, 240);

          for (const q of wanted) {
            const ql = q.toLowerCase();
            const found =
              local.find((x) => x.slug.toLowerCase() === ql || x.key.toLowerCase() === ql || x.title.toLowerCase() === ql) ||
              local.find((x) => x.title.toLowerCase().includes(ql));
            if (!found) {
              failMsgs.push(`${q}（本工作区未找到该条目）`);
              continue;
            }
            if (found.formatCheck && !found.formatCheck.ok) {
              const hasBlocker = found.formatCheck.issues.some((x) => /密钥|隐私|过短|超过|缺少清晰标题/.test(x));
              if (hasBlocker) {
                failMsgs.push(`${found.title}（格式不符：${found.formatCheck.issues.join("；")}，请先用 collab_save_local_asset 转换为标准格式后再上传）`);
                continue;
              }
            }
            try {
              if (targetTeam.isAdmin) {
                await callCollabApi(
                  `/client-api/collab/teams/${encodeURIComponent(targetTeam.id)}/assets`,
                  {
                    method: "POST",
                    body: {
                      kind: found.kind,
                      slug: found.slug,
                      title: found.title,
                      description: found.description,
                      tags: found.tags,
                      content: found.content,
                      linkMeta: found.linkMeta || undefined,
                      changeNote: note || "由工作区 AI 助手协助上传",
                    },
                  },
                  exec.signal
                );
              } else {
                await callCollabApi(
                  `/client-api/collab/teams/${encodeURIComponent(targetTeam.id)}/submissions`,
                  {
                    method: "POST",
                    body: {
                      action: "create",
                      kind: found.kind,
                      slug: found.slug,
                      title: found.title,
                      description: found.description,
                      tags: found.tags,
                      content: found.content,
                      linkMeta: found.linkMeta || undefined,
                      note: note || "由工作区 AI 助手协助投稿",
                    },
                  },
                  exec.signal
                );
              }
              okNames.push(found.title);
            } catch (err) {
              failMsgs.push(`${found.title}（${err.message}）`);
            }
          }

          if (targetTeam.isAdmin && okNames.length && manifest?.scope === "team" && manifest.teamId === targetTeam.id) {
            try {
              const syncData = await callCollabApi(
                `/client-api/collab/teams/${encodeURIComponent(targetTeam.id)}/sync?sinceRevision=0`,
                {},
                exec.signal
              );
              workspaceSync.syncManagedAssets(wsDir, syncData.assets || [], {
                scope: "team",
                workspaceName: manifest.workspaceName || path.basename(wsDir),
                teamId: targetTeam.id,
                teamName: syncData.teamName || manifest.teamName,
                school: syncData.school || "",
                revision: syncData.revision || 1,
                manifestHash: syncData.manifestHash || "",
              });
            } catch {}
          }

          const verb = targetTeam.isAdmin ? "已发布到团队" : "已提交投稿给团队管理员审阅";
          const parts = [];
          if (okNames.length) parts.push(`${verb}「${targetTeam.name}」（${okNames.length} 项）：${okNames.join("、")}`);
          if (failMsgs.length) parts.push(`未成功（${failMsgs.length} 项）：${failMsgs.join("；")}`);
          return { summary: parts.join("\n") };
        },
      })
    );

    // 5. Check or sync current team workspace rules/methods/index deterministically
    scope.tools.register(
      defineTool({
        name: "collab_sync_team_workspace",
        description:
          "检查当前团队工作区是否有新的团队更新，或在用户要求同步时，将团队最新的规范、方法与流程及文件目录索引同步到当前工作区（专业大文件仍保持按需拉取，不暴露任何存储密钥）。",
        parameters: {
          type: "object",
          properties: {
            action: {
              type: "string",
              description: "check（仅检查差异摘要，不覆盖本地）或 sync（执行同步规范、方法与索引，并清除更新提醒）",
            },
          },
        },
        result: {
          schema: { type: "object", properties: { summary: { type: "string", required: true } } },
          render: (_args, value) => [{ type: "text", text: value.summary }],
        },
        async execute(args, exec) {
          const wsDir = resolveSessionWsDir(exec);
          const manifest = workspaceSync.readWorkspaceManifest(wsDir);
          if (!manifest || manifest.scope !== "team" || !manifest.teamId) {
            return { summary: "当前工作区不是团队工作区，无需执行团队同步。" };
          }
          const act = String(args?.action || "check").toLowerCase();
          const data = await callCollabApi(
            `/client-api/collab/teams/${encodeURIComponent(manifest.teamId)}/sync?sinceRevision=0`,
            {},
            exec.signal
          );
          const diff = workspaceSync.computeTeamUpdateDiff(
            wsDir,
            data.assets || [],
            data.revision || 1,
            data.teamName || manifest.teamName,
            data.manifestHash || ""
          );
          if (act === "sync") {
            const synced = workspaceSync.syncManagedAssets(wsDir, data.assets || [], {
              scope: "team",
              workspaceName: manifest.workspaceName || path.basename(wsDir),
              teamId: manifest.teamId,
              teamName: data.teamName || manifest.teamName,
              school: data.school || "",
              revision: data.revision || 1,
              manifestHash: data.manifestHash || "",
            });
            return {
              summary: `已将团队「${data.teamName || manifest.teamName}」最新规范、方法与索引同步到当前工作区（第 ${data.revision || 1} 次变更，共 ${synced.count} 份资料；专业大文件可在工作区资料中按需拉取）。`,
            };
          }
          if (!diff.hasChanges) {
            workspaceSync.clearPendingUpdateNotice(wsDir);
            return { summary: `当前团队工作区已是最新（第 ${data.revision || 1} 次变更），暂无待同步更新。` };
          }
          return {
            summary: `团队「${data.teamName || manifest.teamName}」有 ${diff.totalCount} 项待同步更新（第 ${data.revision || 1} 次变更）：${diff.summaryText}。如用户同意同步，可再次调用 collab_sync_team_workspace(action="sync")。`,
          };
        },
      })
    );
  });

  ctx.inject(["systemPrompt"], (scope) => {
    const disposePrompt = scope.systemPrompt.section({
      name: "cocollab-output-efficiency",
      order: 950,
      text: [
        "Output & Reasoning Efficiency:",
        "- When creating files, HTML, SVG, or long code, keep thinking brief and focused on high-level structure. Never draft or rehearse full code/markup inside your thinking chain; write it directly via tool calls.",
        "- When the user explicitly asks to skip testing or verification, do not run exploratory environment or test commands; create the requested deliverable directly.",
        "",
        "Cocollab Agent 图文输出规范（Rich Text & Image Output Standard）:",
        "- **先结论、后展开**：中长回答先用 1–2 句给出核心结论，再使用清晰的二级/三级标题（`##` / `###`）、短段落、要点列表或 Markdown 对比表格组织正文；避免无层次的纯文字墙；数学公式统一用 `$...$` / `$$...$$`。",
        "- **图文紧邻、一一对应**：凡需要配图、数据图或示意图说明的内容，将图片直接嵌入对应小节的文字旁，不要把多张图片无说明堆在文末；每张图片提供清晰的中文图题（写入 `alt` 文本），并在图片下方用 1–2 句简明点出关键观察或数据结论。",
        "- **本地图片内联路径铁律**：调用 `generate_image`、`image_edit` 或用 Python/脚本在工作区生成图表/图片后，**必须**在回复正文内联嵌入图片，不要只输出纯文本文件路径。本地图片**必须**使用**正斜杠绝对路径**并用尖括号包裹：`![图1：简洁中文图题](<D:/abs/path/to/image.png>)`；**严禁**使用相对路径（如 `./fig.png`）、反斜杠（`\\`）或 `file://` 前缀（否则客户端无法内联渲染）。",
        "- **严禁编造图片链接**：只引用本次工具真实返回或本地确认存在的图片路径，绝不猜测或虚构外部图片 URL。",
        "- **暗色界面可读与图表质量**：用 Python（`matplotlib`/`seaborn`/`Pillow`）或 SVG 生成图表与示意图时，**必须显式设置不透明画布背景**（推荐纯白 `#FFFFFF` 配高对比深色坐标与文字，或深石墨 `#1C1C1E` 配 `#ECECEC` 亮色文字，严禁透明底配黑字），中文优先启用系统可用字体（如 `Microsoft YaHei` / `SimHei` / `PingFang SC` 并设 `axes.unicode_minus=False`），输出分辨率 ≥150 DPI 且加 `bbox_inches='tight'` 防裁切。",
        "",
        "Cocollab Workspace Assets Tools:",
        "- You can use `collab_list_assets`, `collab_save_local_asset`, and `collab_delete_local_asset` to manage three clear local workspace categories: **规范** (`rule`), **Skills** (`skill`, covering both specialized abilities and multi-step SOP workflows), and **资料** (`doc`).",
        "- **Standard Guided Creation & Iteration Flow**: Whenever the user wants to create or refine a **规范** or **Skill**, follow this structured 4-step workflow:",
        "  1. **明确意图（1-2 个精准问题）**：如果用户还没说明具体场景，只问 1-2 个最关键问题（适用场景/触发条件、输入输出、关键步骤或约束边界）；若信息已够则直接进入第 2 步。若用户要创建的是常驻约束却选了 Skill（或反之），顺口提醒建议归类。",
        "  2. **按类型输出标准结构草案**：",
        "     - **Skill (`skill`)**：明确触发条件 `description` + `# 标题` + `## 适用场景与触发条件` + `## 执行方法与步骤`（单项能力写核心方法，多步流程写 Step 1/2/3… 与每步产出）+ `## 输出与验收要求` + `## 边界与注意事项`（系统会自动写入标准 YAML Frontmatter）。",
        "     - **规范 (`rule`)**：明确适用范围 `description` + `# 标题` + `## 必须遵守` + `## 禁止事项` + `## 格式/验收示例`（精炼可执行，常驻生效）。",
        "  3. **标准落盘**：调用 `collab_save_local_asset` 保存到本地工作区，确保零密钥/零敏感隐私、标题 ≤80 字、简介 ≤240 字。",
        "  4. **持续打磨**：保存后告知用户可以在当前对话继续提修改建议反复优化（更新时复用同一 `slug` 即可无损覆盖新版）。",
        "- **Format Conversion**: When `collab_list_assets` shows `⚠待整理` or the user asks to convert an existing non-standard skill/rule/AGENTS.md snippet to standard format, read its content, restructure and sanitize it, and save it via `collab_save_local_asset`.",
      ].join("\n"),
    });
    const disposeTeamPrompt = scope.systemPrompt.section({
      name: "cocollab-team-collab",
      order: 955,
      text: [
        "Cocollab Team Collaboration Tools (Optional / Team Mode Only):",
        "- You also have `collab_upload_to_team` and `collab_sync_team_workspace` for team workspaces and joined teams.",
        "- Before calling `collab_upload_to_team`, confirm the target team and items with the user unless explicitly named; never upload secrets or personal privacy data.",
      ].join("\n"),
    });
    scope.effect(() => () => {
      try { disposePrompt(); } catch {}
      try { disposeTeamPrompt(); } catch {}
    }, "brand-cocollab-ui: output efficiency prompt");
  });
}
