/**
 * Cocollab Desktop Workspace & Team Collaboration IPC Service
 *
 * Manages:
 * - Per-account Personal & Team local workspaces (with deterministic disk sync via workspace-sync.cjs)
 * - Native folder picker & Explorer reveal
 * - Team CRUD, invite code & join-request approval, member asset upload submissions & admin review
 * - School Public Hub browsing, publishing & dual-target downloads (into Personal Workspace OR Team)
 */

const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {
  sanitizeSlug,
  syncManagedAssets,
  syncTeamBinaryFiles,
  syncSingleBinaryFile,
  recordLocalUploadedBinaryFile,
  getLocalFileSyncStatus,
  findBinaryFileOrigin,
  revertLocalModifiedAsset,
  pullBranchToWorkspace,
  computeTeamUpdateDiff,
  writePendingUpdateNotice,
  clearPendingUpdateNotice,
  syncLocalRulesToAgentsMd,
  listLocalBackups,
  restoreLocalBackup,
  readWorkspaceManifest,
  readPersonalAssets,
  upsertPersonalAsset,
  deletePersonalAsset,
  scanLocalWorkspaceAssets,
  saveLocalAiAsset,
  deleteLocalAiAsset,
  validateAssetSubmissionFormat,
  buildAssetFormatPrompt,
  parseNormalizedAssetJson,
} = require("./workspace-sync.cjs");
const { getRawSchoolCatalogRows } = require("./china-universities.cjs");

function owner(account) {
  if (!account?.apiKey) return null;
  const identity =
    account.username === "API 用户" || !account.username
      ? ["key", account.apiKey]
      : ["user", account.username];
  return createHash("sha256")
    .update(JSON.stringify([account.gatewayOrigin, ...identity]))
    .digest("hex");
}

async function collabRequest(account, apiPath, { method = "GET", body, requireAuth = true } = {}, request = fetch) {
  const token = account?.groupKeys?.["free-auto"];
  if (requireAuth && !token) {
    return { error: "当前账号尚未同步协作令牌，请退出后使用账号密码重新登录。" };
  }
  const origin = String(account?.gatewayOrigin || "").replace(/\/+$/, "");
  if (!origin) return { error: "未配置网关地址。" };
  try {
    const headers = {};
    if (token) headers.Authorization = "Bearer " + token;
    const uname = account?.displayName || account?.username || "";
    if (uname && uname !== "API 用户") {
      headers["X-Cocollab-User"] = encodeURIComponent(uname);
    }
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const resp = await request(origin + apiPath, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !json?.ok) {
      return {
        error: json?.error?.message || `请求失败（HTTP ${resp.status}）`,
        errorCode: json?.error?.code || "",
        errorCategory: json?.error?.category || "",
      };
    }
    return { data: json.data };
  } catch {
    return { error: "网络连接异常，请检查网络或稍后重试。" };
  }
}

function normalizePrefs(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    collabVisibility: ["auto", "show", "hide"].includes(p.collabVisibility) ? p.collabVisibility : "auto",
    teamUpdateReminders: typeof p.teamUpdateReminders === "boolean" ? p.teamUpdateReminders : true,
  };
}

function readStateFile(filePath, defaultWorkspaceDir) {
  let state = null;
  try {
    if (fs.existsSync(filePath)) {
      state = JSON.parse(fs.readFileSync(filePath, "utf8"));
    }
  } catch {
    state = null;
  }
  if (!state || !Array.isArray(state.workspaces)) {
    state = { workspaces: [], activeWorkspaceId: "" };
  }
  state.prefs = normalizePrefs(state.prefs);
  // Ensure at least one default personal workspace exists
  if (state.workspaces.length === 0 && defaultWorkspaceDir) {
    const dir = path.resolve(defaultWorkspaceDir);
    fs.mkdirSync(dir, { recursive: true });
    const ws = {
      id: randomUUID(),
      scope: "personal",
      name: "默认工作区",
      dir,
      teamId: "",
      teamName: "",
      syncedRevision: 0,
      syncedAt: 0,
      createdAt: Date.now(),
    };
    state.workspaces.push(ws);
    state.activeWorkspaceId = ws.id;
  }
  return state;
}

function writeStateFile(filePath, state) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

function registerStudy({
  ipcMain,
  directory,
  readAccount,
  windowOf,
  chatOf,
  workspace,
  workspacesRoot,
  agentsHome,
  openPath,
  openExternal,
  dialog,
}) {
  const getGlobalAgentsDir = () => (typeof agentsHome === "function" ? agentsHome() : "");
  const getCollabPrefsBridgeFile = () => {
    const ag = getGlobalAgentsDir();
    const baseDir = ag ? path.dirname(ag) : directory;
    return path.join(baseDir, "collab-prefs.json");
  };
  const writeCollabPrefsBridge = (prefs, activeTeamsCount = null) => {
    try {
      const bridgePath = getCollabPrefsBridgeFile();
      let prev = {};
      try {
        if (fs.existsSync(bridgePath)) prev = JSON.parse(fs.readFileSync(bridgePath, "utf8")) || {};
      } catch {}
      const normalized = normalizePrefs(prefs);
      const next = {
        collabVisibility: normalized.collabVisibility,
        teamUpdateReminders: normalized.teamUpdateReminders,
        activeTeamsCount: typeof activeTeamsCount === "number" ? activeTeamsCount : (typeof prev.activeTeamsCount === "number" ? prev.activeTeamsCount : 0),
        updatedAt: Date.now(),
      };
      writeStateFile(bridgePath, next);
    } catch {}
  };
  const getWorkspacesBase = () => {
    if (typeof workspacesRoot === "function") return workspacesRoot();
    if (typeof workspace === "function") return path.join(path.dirname(workspace()), "workspaces");
    return path.join(directory, "workspaces");
  };

  function countAssets(list) {
    const c = { rule: 0, skill: 0, material: 0, total: 0 };
    for (const a of list || []) {
      if (a.kind === "rule") c.rule++;
      else if (a.kind === "skill" || a.kind === "workflow") c.skill++;
      else c.material++;
      c.total++;
    }
    return c;
  }

  function collectWorkspaceAssets(ws) {
    const emptyCounts = { rule: 0, skill: 0, material: 0, total: 0 };
    if (!ws || !ws.dir) {
      return {
        assets: [],
        localAssets: [],
        syncedAssets: [],
        fileStatus: {},
        backups: [],
        counts: emptyCounts,
        localCounts: emptyCounts,
        syncedCounts: emptyCounts,
      };
    }
    try {
      if (fs.existsSync(path.join(ws.dir, ".cocollab", "rules"))) {
        syncLocalRulesToAgentsMd(ws.dir);
      }
    } catch {}
    const scannedDisk = scanLocalWorkspaceAssets(ws.dir, { globalAgentsDir: getGlobalAgentsDir() });
    let localAssets = [];
    let syncedAssets = [];
    let fileStatus = {};
    let backups = [];
    let manifest = null;
    if (ws.scope === "personal") {
      const personal = readPersonalAssets(ws.dir).map((a) => ({
        ...a,
        key: `${a.kind}:${sanitizeSlug(a.slug || a.title, a.kind)}`,
        source: "personal",
        formatCheck: validateAssetSubmissionFormat(a),
      }));
      const personalKeys = new Set(personal.map((a) => a.key));
      const extras = scannedDisk.filter((x) => !personalKeys.has(x.key));
      localAssets = [...extras, ...personal];
    } else {
      manifest = readWorkspaceManifest(ws.dir);
      const modifiedByKey = new Map(
        scannedDisk.filter((x) => x.source === "team_modified").map((x) => [x.key, x])
      );
      syncedAssets = (manifest?.assets || []).map((a) => {
        const key = `${a.kind}:${sanitizeSlug(a.slug || a.title, a.kind)}`;
        const mod = modifiedByKey.get(key);
        if (mod) {
          return {
            ...a,
            ...mod,
            id: a.id,
            key,
            source: "team_modified",
            localModified: true,
          };
        }
        return {
          ...a,
          key,
          source: "team_synced",
          localModified: false,
          formatCheck: { ok: true, issues: [] },
        };
      });
      const manifestKeys = new Set(syncedAssets.map((a) => a.key));
      localAssets = scannedDisk.filter(
        (x) => x.source !== "team_synced" && x.source !== "team_modified" && !manifestKeys.has(x.key)
      );
      fileStatus = getLocalFileSyncStatus(ws.dir, syncedAssets);
      backups = listLocalBackups(ws.dir);
    }
    const combined = [...localAssets, ...syncedAssets];
    return {
      assets: combined,
      localAssets,
      syncedAssets,
      fileStatus,
      backups,
      manifest,
      counts: countAssets(combined),
      localCounts: countAssets(localAssets),
      syncedCounts: countAssets(syncedAssets),
    };
  }

  function collectAllWorkspaceCounts(workspaces) {
    const map = {};
    for (const w of workspaces || []) {
      if (!w || w.archived) continue;
      const info = collectWorkspaceAssets(w);
      map[w.id] = {
        local: info.localCounts,
        synced: info.syncedCounts,
        total: info.counts,
      };
    }
    return map;
  }

  function getUniqueDir(baseDir, slug) {
    fs.mkdirSync(baseDir, { recursive: true });
    let candidate = path.join(baseDir, slug);
    for (let i = 2; fs.existsSync(candidate); i++) {
      candidate = path.join(baseDir, `${slug}-${i}`);
    }
    fs.mkdirSync(candidate, { recursive: true });
    return candidate;
  }

  function makeFileDownloadResolver(account, teamId) {
    return async (objectKey, fileName) => {
      const r = await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(teamId)}/files/presign-download`, {
        method: "POST",
        body: { objectKey, fileName },
      });
      if (!r.data?.downloadUrl) return "";
      if (r.data.authHeader) {
        return { url: r.data.downloadUrl, headers: { Authorization: r.data.authHeader } };
      }
      return r.data.downloadUrl;
    };
  }

  function reconcileStateWithDiskManifests(state, stateFile) {
    let dirty = false;
    for (const ws of state.workspaces || []) {
      if (!ws || ws.scope !== "team" || !ws.dir) continue;
      const manifest = readWorkspaceManifest(ws.dir);
      if (!manifest) continue;
      const mRev = Number(manifest.revision || 0);
      const mHash = String(manifest.manifestHash || "");
      const mSyncedAt = Number(manifest.syncedAt || 0);
      const revAdvanced = mRev > (ws.syncedRevision || 0);
      const hashUpdated = Boolean(mHash && mHash !== (ws.syncedManifestHash || "") && mSyncedAt >= (ws.syncedAt || 0));
      if (revAdvanced || hashUpdated) {
        if (mRev > (ws.syncedRevision || 0)) ws.syncedRevision = mRev;
        if (mHash) ws.syncedManifestHash = mHash;
        if (mSyncedAt > (ws.syncedAt || 0)) ws.syncedAt = mSyncedAt;
        if (ws.pendingUpdate && (ws.pendingUpdate.revision || 0) <= (ws.syncedRevision || 0)) {
          ws.pendingUpdate = null;
          clearPendingUpdateNotice(ws.dir);
        }
        dirty = true;
      } else if (!ws.syncedManifestHash && mHash) {
        ws.syncedManifestHash = mHash;
        dirty = true;
      }
    }
    if (dirty && stateFile) writeStateFile(stateFile, state);
    return dirty;
  }

  async function syncSingleTeamWorkspace(account, state, stateFile, ws, opts = {}) {
    const force = typeof opts === "boolean" ? opts : Boolean(opts.force);
    const includeFiles = typeof opts === "object" && Boolean(opts.includeFiles);
    if (!ws || ws.scope !== "team" || !ws.teamId) return { error: "不是有效的团队工作区" };
    if (ws.pinned && !force) {
      clearPendingUpdateNotice(ws.dir);
      return { data: { workspace: ws, workspaces: state.workspaces, unchanged: true, pinned: true, revision: ws.syncedRevision || 0 } };
    }
    if (ws.archived && !force) {
      return { data: { workspace: ws, workspaces: state.workspaces, unchanged: true, archived: true, revision: ws.syncedRevision || 0 } };
    }
    const since = force ? 0 : ws.syncedRevision || 0;
    const sinceHash = !force && ws.syncedManifestHash ? `&sinceManifestHash=${encodeURIComponent(ws.syncedManifestHash)}` : "";
    const res = await collabRequest(
      account,
      `/client-api/collab/teams/${encodeURIComponent(ws.teamId)}/sync?sinceRevision=${since}${sinceHash}`
    );
    if (res.error) return res;
    const data = res.data;
    if (!data.unchanged || force || includeFiles || !fs.existsSync(path.join(ws.dir, ".cocollab", "manifest.json"))) {
      let payload = data;
      if (data.unchanged) {
        const full = await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(ws.teamId)}/sync?sinceRevision=0`);
        if (full.error) return full;
        payload = full.data;
      }
      const synced = syncManagedAssets(ws.dir, payload.assets || [], {
        scope: "team",
        workspaceName: ws.name,
        teamId: ws.teamId,
        teamName: payload.teamName || ws.teamName,
        school: payload.school || "",
        revision: payload.revision || 1,
        manifestHash: payload.manifestHash || "",
      });
      let fileSync = { downloaded: 0, skipped: 0, errors: [] };
      if (includeFiles && payload.storageConfigured && (payload.assets || []).some((a) => a.kind === "file")) {
        fileSync = await syncTeamBinaryFiles(ws.dir, payload.assets || [], makeFileDownloadResolver(account, ws.teamId));
      }
      ws.teamName = payload.teamName || ws.teamName;
      ws.syncedRevision = payload.revision || 1;
      ws.syncedManifestHash = payload.manifestHash || synced.manifestHash || "";
      ws.syncedAt = synced.syncedAt;
      ws.pendingUpdate = null;
      ws.dismissedRevision = 0;
      clearPendingUpdateNotice(ws.dir);
      writeStateFile(stateFile, state);
      const fileStatus = getLocalFileSyncStatus(ws.dir, payload.assets || []);
      return {
        data: {
          workspace: ws,
          workspaces: state.workspaces,
          unchanged: false,
          revision: ws.syncedRevision,
          manifestHash: ws.syncedManifestHash,
          assetCount: synced.count,
          fileSync,
          fileStatus,
        },
      };
    }
    ws.teamName = data.teamName || ws.teamName;
    if (data.revision && data.revision > (ws.syncedRevision || 0)) ws.syncedRevision = data.revision;
    if (data.manifestHash) ws.syncedManifestHash = data.manifestHash;
    ws.syncedAt = Date.now();
    ws.pendingUpdate = null;
    clearPendingUpdateNotice(ws.dir);
    writeStateFile(stateFile, state);
    return {
      data: {
        workspace: ws,
        workspaces: state.workspaces,
        unchanged: true,
        revision: ws.syncedRevision,
        manifestHash: ws.syncedManifestHash || "",
      },
    };
  }

  async function checkTeamWorkspaceUpdate(account, state, stateFile, ws) {
    if (!ws || ws.scope !== "team" || !ws.teamId || ws.archived) {
      return { data: { hasUpdate: false, workspace: ws, workspaces: state.workspaces } };
    }
    if (ws.pinned) {
      if (ws.pendingUpdate) {
        ws.pendingUpdate = null;
        writeStateFile(stateFile, state);
      }
      clearPendingUpdateNotice(ws.dir);
      return { data: { hasUpdate: false, pinned: true, workspace: ws, workspaces: state.workspaces } };
    }
    const since = ws.syncedRevision || 0;
    const sinceHash = ws.syncedManifestHash ? `&sinceManifestHash=${encodeURIComponent(ws.syncedManifestHash)}` : "";
    const res = await collabRequest(
      account,
      `/client-api/collab/teams/${encodeURIComponent(ws.teamId)}/sync?sinceRevision=${since}${sinceHash}`
    );
    if (res.error) return res;
    const data = res.data;
    if (data.unchanged) {
      if (data.revision && data.revision > (ws.syncedRevision || 0)) ws.syncedRevision = data.revision;
      if (data.manifestHash) ws.syncedManifestHash = data.manifestHash;
      if (ws.pendingUpdate) {
        ws.pendingUpdate = null;
      }
      writeStateFile(stateFile, state);
      clearPendingUpdateNotice(ws.dir);
      return { data: { hasUpdate: false, unchanged: true, workspace: ws, workspaces: state.workspaces } };
    }
    const diff = computeTeamUpdateDiff(
      ws.dir,
      data.assets || [],
      data.revision || 1,
      data.teamName || ws.teamName,
      data.manifestHash || ""
    );
    ws.teamName = data.teamName || ws.teamName;
    if (!diff.hasChanges) {
      ws.syncedRevision = data.revision || ws.syncedRevision || 1;
      ws.syncedManifestHash = data.manifestHash || ws.syncedManifestHash || "";
      ws.pendingUpdate = null;
      clearPendingUpdateNotice(ws.dir);
      writeStateFile(stateFile, state);
      return { data: { hasUpdate: false, workspace: ws, workspaces: state.workspaces } };
    }
    if (ws.autoSyncText) {
      // Auto-sync lightweight AI layer & file index only; never silently download large binary files
      const synced = syncManagedAssets(ws.dir, data.assets || [], {
        scope: "team",
        workspaceName: ws.name,
        teamId: ws.teamId,
        teamName: ws.teamName,
        school: data.school || "",
        revision: data.revision || 1,
        manifestHash: data.manifestHash || "",
      });
      ws.syncedRevision = data.revision || 1;
      ws.syncedManifestHash = data.manifestHash || synced.manifestHash || "";
      ws.syncedAt = synced.syncedAt;
      ws.pendingUpdate = null;
      ws.dismissedRevision = 0;
      clearPendingUpdateNotice(ws.dir);
      writeStateFile(stateFile, state);
      return {
        data: {
          hasUpdate: false,
          autoSynced: true,
          diff,
          workspace: ws,
          workspaces: state.workspaces,
        },
      };
    }
    if (ws.dismissedRevision && ws.dismissedRevision === (data.revision || 0)) {
      ws.pendingUpdate = null;
      clearPendingUpdateNotice(ws.dir);
      writeStateFile(stateFile, state);
      return { data: { hasUpdate: false, dismissed: true, workspace: ws, workspaces: state.workspaces } };
    }
    const prefs = normalizePrefs(state.prefs);
    if (!prefs.teamUpdateReminders || prefs.collabVisibility === "hide") {
      ws.pendingUpdate = diff;
      clearPendingUpdateNotice(ws.dir);
      writeStateFile(stateFile, state);
      return {
        data: {
          hasUpdate: true,
          muted: true,
          pendingUpdate: diff,
          workspace: ws,
          workspaces: state.workspaces,
        },
      };
    }
    ws.pendingUpdate = diff;
    writePendingUpdateNotice(ws.dir, diff);
    writeStateFile(stateFile, state);
    return {
      data: {
        hasUpdate: true,
        pendingUpdate: diff,
        workspace: ws,
        workspaces: state.workspaces,
      },
    };
  }

  /**
   * After a user-initiated write to team `main` succeeds, immediately write back the latest
   * server manifest/revision/hash into all non-pinned local team workspaces so the uploader
   * never gets a false "pending sync" prompt for their own upload.
   */
  async function reconcileTeamWorkspacesAfterWrite(account, state, stateFile, teamId, { uploadedBinary = null } = {}) {
    const targets = state.workspaces.filter((w) => w.scope === "team" && w.teamId === teamId && !w.pinned && !w.archived);
    for (const w of targets) {
      if (uploadedBinary?.filePath && uploadedBinary?.fileMeta) {
        try {
          recordLocalUploadedBinaryFile(w.dir, uploadedBinary.filePath, uploadedBinary.fileMeta);
        } catch {}
      }
      await syncSingleTeamWorkspace(account, state, stateFile, w, { force: true, includeFiles: false }).catch(() => {});
    }
    return {
      workspaces: state.workspaces,
      wsCountsMap: collectAllWorkspaceCounts(state.workspaces),
    };
  }

  ipcMain.handle("study", async ({ sender, senderFrame }, action, payload = {}) => {
    if (!sender || sender !== chatOf() || senderFrame !== sender.mainFrame) throw Error("无效窗口");
    const shell = windowOf()?.webContents;
    if (action === "style") return fs.readFileSync(path.join(__dirname, "study.css"), "utf8");
    if (action === "schoolCatalog") return getRawSchoolCatalogRows();
    if (action === "profile") {
      const p = await shell.executeJavaScript("window.desktopControls.profile()");
      let appVersion = "";
      try { appVersion = require("../package.json").version || ""; } catch {}
      return { ...(p || {}), appVersion };
    }
    if (["btnLogout", "btnTopup", "btnRefresh"].includes(action)) {
      return shell.executeJavaScript("window.desktopControls.run(" + JSON.stringify(action) + ")");
    }
    if (action === "image" && typeof payload.model === "string") {
      return shell.executeJavaScript("window.desktopControls.image(" + JSON.stringify(payload.model) + ")");
    }

    const account = readAccount();
    const id = owner(account);
    if (!id) throw Error("登录已失效");
    const stateFile = path.join(directory, `${id}.workspaces.json`);
    const defaultWsDir = typeof workspace === "function" ? workspace() : path.join(getWorkspacesBase(), "personal", "default");
    const state = readStateFile(stateFile, defaultWsDir);
    reconcileStateWithDiskManifests(state, stateFile);

    if (action === "init") {
      writeStateFile(stateFile, state);
      const meRes = await collabRequest(account, "/client-api/collab/me");
      const activeTeamsCount = Array.isArray(meRes?.data?.teams)
        ? meRes.data.teams.filter((t) => !t.archived).length
        : 0;
      writeCollabPrefsBridge(state.prefs, activeTeamsCount);
      const activeWsId = state.activeWorkspaceId || state.workspaces[0]?.id || "";
      const wsCountsMap = collectAllWorkspaceCounts(state.workspaces);
      const activeEntry = wsCountsMap[activeWsId] || {
        local: { rule: 0, skill: 0, material: 0, total: 0 },
        synced: { rule: 0, skill: 0, material: 0, total: 0 },
        total: { rule: 0, skill: 0, material: 0, total: 0 },
      };
      return {
        id,
        workspaces: state.workspaces,
        activeWorkspaceId: activeWsId,
        activeWsCounts: activeEntry.total,
        activeWsLocalCounts: activeEntry.local,
        wsCountsMap,
        prefs: state.prefs,
        me: meRes.data || null,
        meError: meRes.error || "",
      };
    }
    if (id !== payload.id) throw Error("请重新打开协作空间");

    if (action === "savePrefs") {
      const next = normalizePrefs({
        ...state.prefs,
        ...(payload.prefs || payload),
      });
      state.prefs = next;
      writeStateFile(stateFile, state);
      writeCollabPrefsBridge(next);
      if (!next.teamUpdateReminders || next.collabVisibility === "hide") {
        for (const w of state.workspaces || []) {
          if (w?.scope === "team" && w.dir) {
            try { clearPendingUpdateNotice(w.dir); } catch {}
          }
        }
      }
      return { data: { prefs: next } };
    }

    if (action === "setActiveWorkspace") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      state.activeWorkspaceId = ws.id;
      writeStateFile(stateFile, state);
      const wsCountsMap = collectAllWorkspaceCounts(state.workspaces);
      const entry = wsCountsMap[ws.id] || collectWorkspaceAssets(ws);
      return {
        data: {
          workspace: ws,
          counts: entry.total || entry.counts,
          localCounts: entry.local || entry.localCounts,
          wsCountsMap,
        },
      };
    }

    if (action === "refreshWorkspaceCounts") {
      const wsId = payload.workspaceId || state.activeWorkspaceId || state.workspaces[0]?.id || "";
      const wsCountsMap = collectAllWorkspaceCounts(state.workspaces);
      const entry = wsCountsMap[wsId] || {
        local: { rule: 0, skill: 0, material: 0, total: 0 },
        synced: { rule: 0, skill: 0, material: 0, total: 0 },
        total: { rule: 0, skill: 0, material: 0, total: 0 },
      };
      return {
        data: {
          workspaceId: wsId,
          counts: entry.total,
          localCounts: entry.local,
          syncedCounts: entry.synced,
          wsCountsMap,
          workspaces: state.workspaces,
        },
      };
    }

    if (action === "pickFolder") {
      if (!dialog) return { cancelled: true };
      const res = await dialog.showOpenDialog(windowOf(), {
        title: "选择工作区文件夹",
        properties: ["openDirectory", "createDirectory"],
      });
      if (res.canceled || !res.filePaths?.[0]) return { cancelled: true };
      return { dir: res.filePaths[0] };
    }

    if (action === "openExternal" && typeof payload.url === "string") {
      try {
        const parsed = new URL(payload.url.trim());
        if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password) {
          return { error: "仅支持打开安全的 http/https 链接" };
        }
        if (typeof openExternal === "function") await openExternal(parsed.href);
        return { ok: true };
      } catch {
        return { error: "外链地址格式无效" };
      }
    }

    if (action === "openFolder" && typeof payload.dir === "string") {
      const target = state.workspaces.find((w) => path.resolve(w.dir) === path.resolve(payload.dir));
      if (!target) return { error: "未授权目录" };
      fs.mkdirSync(target.dir, { recursive: true });
      if (typeof openPath === "function") await openPath(target.dir);
      return { ok: true };
    }

    if (action === "createPersonalWorkspace") {
      const name = String(payload.name || "").trim().slice(0, 60);
      if (!name) return { error: "请填写工作区名称" };
      const dir = payload.customDir
        ? path.resolve(String(payload.customDir))
        : getUniqueDir(path.join(getWorkspacesBase(), "personal"), sanitizeSlug(name, "personal"));
      fs.mkdirSync(dir, { recursive: true });
      const ws = {
        id: randomUUID(),
        scope: "personal",
        name,
        dir,
        teamId: "",
        teamName: "",
        syncedRevision: 0,
        syncedAt: 0,
        createdAt: Date.now(),
      };
      syncManagedAssets(dir, readPersonalAssets(dir), { scope: "personal", workspaceName: name });
      state.workspaces.unshift(ws);
      state.activeWorkspaceId = ws.id;
      writeStateFile(stateFile, state);
      return { data: { workspace: ws, workspaces: state.workspaces } };
    }

    if (action === "createTeamWorkspace") {
      const teamId = String(payload.teamId || "").trim();
      const teamName = String(payload.teamName || "团队").trim().slice(0, 60);
      const name = String(payload.name || `${teamName}工作区`).trim().slice(0, 60);
      if (!teamId) return { error: "请选择所属团队" };
      const dir = payload.customDir
        ? path.resolve(String(payload.customDir))
        : getUniqueDir(
            path.join(getWorkspacesBase(), "teams", sanitizeSlug(teamName, "team")),
            sanitizeSlug(name, "ws")
          );
      fs.mkdirSync(dir, { recursive: true });
      const ws = {
        id: randomUUID(),
        scope: "team",
        name,
        dir,
        teamId,
        teamName,
        autoSyncText: false,
        syncedRevision: 0,
        syncedAt: 0,
        pendingUpdate: null,
        dismissedRevision: 0,
        createdAt: Date.now(),
      };
      state.workspaces.unshift(ws);
      state.activeWorkspaceId = ws.id;
      writeStateFile(stateFile, state);
      // New workspace initializes AI capability layer + file index immediately (on-demand binary pull)
      const syncRes = await syncSingleTeamWorkspace(account, state, stateFile, ws, { force: true, includeFiles: false });
      return {
        data: {
          workspace: ws,
          workspaces: state.workspaces,
          sync: syncRes.data || null,
          syncError: syncRes.error || "",
        },
      };
    }

    if (action === "removeWorkspace") {
      if (state.workspaces.length <= 1) return { error: "至少保留一个工作区" };
      state.workspaces = state.workspaces.filter((w) => w.id !== payload.workspaceId);
      if (state.activeWorkspaceId === payload.workspaceId) {
        state.activeWorkspaceId = state.workspaces[0]?.id || "";
      }
      writeStateFile(stateFile, state);
      return { data: { workspaces: state.workspaces, activeWorkspaceId: state.activeWorkspaceId } };
    }

    if (action === "syncTeamWorkspace") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      return await syncSingleTeamWorkspace(account, state, stateFile, ws, {
        force: Boolean(payload.force),
        includeFiles: Boolean(payload.includeFiles),
      });
    }

    if (action === "checkTeamUpdate") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      return await checkTeamWorkspaceUpdate(account, state, stateFile, ws);
    }

    if (action === "dismissTeamUpdate") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      ws.dismissedRevision = Number(payload.revision || ws.pendingUpdate?.revision || 0);
      ws.pendingUpdate = null;
      clearPendingUpdateNotice(ws.dir);
      writeStateFile(stateFile, state);
      return { data: { workspace: ws, workspaces: state.workspaces } };
    }

    if (action === "toggleWorkspaceAutoSync") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      ws.autoSyncText = payload.autoSyncText !== undefined ? Boolean(payload.autoSyncText) : !ws.autoSyncText;
      writeStateFile(stateFile, state);
      if (ws.autoSyncText && ws.pendingUpdate && !ws.pinned) {
        return await syncSingleTeamWorkspace(account, state, stateFile, ws, { force: true, includeFiles: false });
      }
      return { data: { workspace: ws, workspaces: state.workspaces } };
    }

    if (action === "pullTeamFile") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId && w.scope === "team");
      if (!ws) return { error: "请先选择一个团队工作区" };
      const manifest = readWorkspaceManifest(ws.dir);
      let asset = (manifest?.assets || []).find((a) => a.id === payload.assetId && a.kind === "file");
      if (!asset && payload.asset && payload.asset.kind === "file") {
        asset = payload.asset;
      }
      if (!asset) {
        const full = await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(ws.teamId)}/sync?sinceRevision=0`);
        if (full.error) return full;
        asset = (full.data?.assets || []).find((a) => a.id === payload.assetId && a.kind === "file");
      }
      if (!asset) return { error: "未找到该专业文件资料" };
      try {
        const res = await syncSingleBinaryFile(ws.dir, asset, makeFileDownloadResolver(account, ws.teamId));
        const latestManifest = readWorkspaceManifest(ws.dir);
        return {
          data: {
            ...res,
            fileStatus: getLocalFileSyncStatus(ws.dir, latestManifest?.assets || [asset]),
          },
        };
      } catch (err) {
        return { error: err.message || "拉取文件失败" };
      }
    }

    if (action === "toggleWorkspacePin") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      ws.pinned = payload.pinned !== undefined ? Boolean(payload.pinned) : !ws.pinned;
      if (ws.pinned) {
        ws.pendingUpdate = null;
        clearPendingUpdateNotice(ws.dir);
      }
      writeStateFile(stateFile, state);
      return { data: { workspace: ws, workspaces: state.workspaces } };
    }

    if (action === "archiveWorkspace") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      const nextArchived = payload.archived !== false;
      const activeCount = state.workspaces.filter((w) => !w.archived).length;
      if (nextArchived && activeCount <= 1) return { error: "至少保留一个活跃工作区" };
      ws.archived = nextArchived;
      if (nextArchived && state.activeWorkspaceId === ws.id) {
        state.activeWorkspaceId = state.workspaces.find((w) => !w.archived)?.id || "";
      }
      writeStateFile(stateFile, state);
      return { data: { workspace: ws, workspaces: state.workspaces, activeWorkspaceId: state.activeWorkspaceId } };
    }

    if (action === "listWorkspaceBackups") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      return { data: { backups: listLocalBackups(ws.dir) } };
    }

    if (action === "restoreWorkspaceBackup") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      try {
        const res = restoreLocalBackup(ws.dir, payload.backupName, {
          scope: ws.scope,
          workspaceName: ws.name,
          teamId: ws.teamId,
          teamName: ws.teamName,
        });
        ws.pinned = true; // Auto-pin after local rollback so team auto-sync won't immediately overwrite it
        ws.syncedAt = res.syncedAt;
        writeStateFile(stateFile, state);
        return { data: { workspace: ws, workspaces: state.workspaces, restoredCount: res.count } };
      } catch (err) {
        return { error: err.message || "恢复本地备份失败" };
      }
    }

    if (action === "getWorkspaceAssets") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      const { assets, localAssets, syncedAssets, fileStatus, backups, manifest, counts, localCounts, syncedCounts } =
        collectWorkspaceAssets(ws);
      const wsCountsMap = collectAllWorkspaceCounts(state.workspaces);
      return {
        data: {
          workspace: ws,
          assets,
          localAssets,
          syncedAssets,
          counts,
          localCounts,
          syncedCounts,
          wsCountsMap,
          fileStatus,
          revision: manifest?.revision || ws.syncedRevision || 0,
          syncedAt: manifest?.syncedAt || ws.syncedAt || 0,
          backups,
        },
      };
    }

    if (action === "scanWorkspaceLocalAssets") {
      const ws =
        state.workspaces.find((w) => w.id === payload.workspaceId) ||
        state.workspaces.find((w) => w.id === state.activeWorkspaceId) ||
        state.workspaces[0];
      if (!ws) return { error: "未找到可用工作区" };
      try {
        if (fs.existsSync(path.join(ws.dir, ".cocollab", "rules"))) {
          syncLocalRulesToAgentsMd(ws.dir);
        }
      } catch {}
      const allScanned = scanLocalWorkspaceAssets(ws.dir, { globalAgentsDir: getGlobalAgentsDir() });
      const items = payload.includeSynced ? allScanned : allScanned.filter((x) => x.source !== "team_synced");
      const wsCountsMap = collectAllWorkspaceCounts(state.workspaces);
      return { data: { workspace: ws, items, wsCountsMap } };
    }

    if (action === "saveWorkspaceLocalAsset") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      try {
        const saved = saveLocalAiAsset(ws.dir, payload.asset || {});
        const info = collectWorkspaceAssets(ws);
        return { data: { ...saved, counts: info.counts, localCounts: info.localCounts, wsCountsMap: collectAllWorkspaceCounts(state.workspaces) } };
      } catch (err) {
        return { error: err.message || "保存本地内容失败" };
      }
    }

    if (action === "deleteWorkspaceLocalAsset") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      try {
        const res = deleteLocalAiAsset(ws.dir, payload.assetKey || payload.assetId);
        const info = collectWorkspaceAssets(ws);
        return { data: { ...res, counts: info.counts, localCounts: info.localCounts, wsCountsMap: collectAllWorkspaceCounts(state.workspaces) } };
      } catch (err) {
        return { error: err.message || "删除本地内容失败" };
      }
    }

    if (action === "aiNormalizeLocalAsset") {
      const ws =
        state.workspaces.find((w) => w.id === payload.workspaceId) ||
        state.workspaces.find((w) => w.id === state.activeWorkspaceId) ||
        state.workspaces[0];
      if (!ws) return { error: "工作区不存在" };
      const ref = String(payload.assetKey || payload.assetId || "").trim();
      const scanned = scanLocalWorkspaceAssets(ws.dir, { globalAgentsDir: getGlobalAgentsDir() });
      const target = scanned.find((x) => x.key === ref || x.id === ref || x.slug === ref);
      if (!target) return { error: "未找到需要转换的本地条目" };

      const origin = String(account?.gatewayOrigin || "").replace(/\/+$/, "");
      if (!origin) return { error: "未配置网关地址" };
      const prompt = buildAssetFormatPrompt(target);
      const attempts = [];
      if (account?.groupKeys?.["free-auto"]) {
        attempts.push({ key: account.groupKeys["free-auto"], model: "free-auto" });
      }
      if (account?.apiKey) {
        attempts.push({ key: account.apiKey, model: "deepseek-flash" });
      }
      if (!attempts.length) return { error: "请先登录账号后再使用 AI 格式转换" };

      let lastErr = "AI 转换服务暂时不可用";
      let normalized = null;
      for (const att of attempts) {
        try {
          const resp = await fetch(`${origin}/v1/chat/completions`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${att.key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: att.model,
              temperature: 0.2,
              messages: [
                { role: "system", content: prompt.system },
                { role: "user", content: prompt.user },
              ],
            }),
            signal: AbortSignal.timeout(45000),
          });
          const json = await resp.json().catch(() => null);
          const rawOut = json?.choices?.[0]?.message?.content;
          if (!resp.ok || !rawOut) {
            lastErr = json?.error?.message || `模型返回异常（HTTP ${resp.status}）`;
            continue;
          }
          normalized = parseNormalizedAssetJson(rawOut, target);
          break;
        } catch (err) {
          lastErr = err?.message || "网络超时";
        }
      }
      if (!normalized) return { error: `AI 转标准格式失败：${lastErr}` };

      try {
        const saved = saveLocalAiAsset(ws.dir, {
          id: target.source === "personal" ? target.id : undefined,
          category: normalized.kind === "rule" ? "rule" : normalized.kind === "doc" ? "doc" : "skill",
          slug: normalized.slug,
          title: normalized.title,
          description: normalized.description,
          tags: normalized.tags,
          content: normalized.content,
        });
        const refreshed = scanLocalWorkspaceAssets(ws.dir, { globalAgentsDir: getGlobalAgentsDir() });
        const nextItem = refreshed.find((x) => x.slug === saved.asset.slug && x.kind === saved.asset.kind) || saved.asset;
        const info = collectWorkspaceAssets(ws);
        return {
          data: {
            saved,
            item: nextItem,
            counts: info.counts,
            localCounts: info.localCounts,
            wsCountsMap: collectAllWorkspaceCounts(state.workspaces),
          },
        };
      } catch (err) {
        return { error: err.message || "写入标准格式文件失败" };
      }
    }

    if (action === "revertWorkspaceLocalModified") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      try {
        const res = revertLocalModifiedAsset(ws.dir, payload.assetKey || payload.assetId);
        const info = collectWorkspaceAssets(ws);
        return { data: { ...res, counts: info.counts, localCounts: info.localCounts, wsCountsMap: collectAllWorkspaceCounts(state.workspaces) } };
      } catch (err) {
        return { error: err.message || "还原原版失败" };
      }
    }

    if (action === "pullBranchToLocalWorkspace") {
      const ws =
        state.workspaces.find((w) => w.id === payload.workspaceId && w.scope === "team" && !w.archived) ||
        state.workspaces.find((w) => w.scope === "team" && w.teamId === payload.teamId && !w.archived);
      if (!ws) return { error: "请先在该团队下创建一个工作区，再拉取分支到本地" };
      try {
        const res = pullBranchToWorkspace(ws.dir, {
          teamId: payload.teamId,
          teamName: ws.teamName || payload.teamName || "",
          asset: payload.asset,
          branch: payload.branch,
        });
        const info = collectWorkspaceAssets(ws);
        return {
          data: {
            ...res,
            workspace: ws,
            counts: info.counts,
            localCounts: info.localCounts,
            wsCountsMap: collectAllWorkspaceCounts(state.workspaces),
          },
        };
      } catch (err) {
        return { error: err.message || "拉取分支到本地失败" };
      }
    }

    if (action === "collabUploadSelectedToTeam") {
      const teamId = String(payload.teamId || "").trim();
      const items = Array.isArray(payload.items) ? payload.items : [];
      const asSubmission = Boolean(payload.asSubmission);
      const note = String(payload.note || "").trim().slice(0, 240);
      if (!teamId) return { error: "请选择目标团队" };
      if (!items.length) return { error: "请至少勾选一项要上传的内容" };
      const succeeded = [];
      const branched = [];
      const failed = [];
      for (const item of items) {
        if (!item || !item.title || (!item.content && item.kind !== "link")) continue;
        // Provenance auto-match: if this item originated from an active asset in the same target team,
        // push directly to that asset's branch WITHOUT requiring admin approval!
        const origin = item.origin || null;
        if (origin?.assetId && String(origin.teamId || "") === teamId) {
          const brRes = await collabRequest(
            account,
            `/client-api/collab/teams/${encodeURIComponent(teamId)}/assets/${encodeURIComponent(origin.assetId)}/branch-push`,
            {
              method: "POST",
              body: {
                baseMainRevisionId: origin.revisionId || "",
                baseMainVersion: origin.version || 0,
                derivedFromBranchId: origin.branchId || "",
                derivedFromRevisionId: origin.branchRevisionId || "",
                title: item.title,
                description: item.description || "",
                tags: item.tags || [],
                content: item.content || "",
                linkMeta: item.linkMeta || undefined,
                note: note || `本地修改上传分支：${item.relPath || item.title}`,
              },
            }
          );
          if (!brRes.error) {
            branched.push({ title: item.title, originTitle: origin.title || item.title, assetId: origin.assetId, branch: brRes.data?.branch || null });
            succeeded.push(item.title);
            continue;
          }
          // Only fall back to standalone upload if origin no longer exists / was archived in team storage
          if (brRes.errorCode !== "ORIGIN_NOT_FOUND") {
            failed.push(`${item.title}（${brRes.error}）`);
            continue;
          }
        }
        const apiPath = asSubmission
          ? `/client-api/collab/teams/${encodeURIComponent(teamId)}/submissions`
          : `/client-api/collab/teams/${encodeURIComponent(teamId)}/assets`;
        const body = asSubmission
          ? {
              action: "create",
              kind: item.kind,
              slug: item.slug,
              title: item.title,
              description: item.description || "",
              tags: item.tags || [],
              content: item.content || "",
              linkMeta: item.linkMeta || undefined,
              note: note || `从本地工作区选择投稿：${item.relPath || item.title}`,
            }
          : {
              kind: item.kind,
              slug: item.slug,
              title: item.title,
              description: item.description || "",
              tags: item.tags || [],
              content: item.content || "",
              linkMeta: item.linkMeta || undefined,
              changeNote: note || `从本地工作区选择发布：${item.relPath || item.title}`,
            };
        const r = await collabRequest(account, apiPath, { method: "POST", body });
        if (r.error) failed.push(`${item.title}（${r.error}）`);
        else succeeded.push(item.title);
      }
      let reconciled = null;
      const nonBranchCount = succeeded.length - branched.length;
      if (!asSubmission && nonBranchCount > 0) {
        reconciled = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, teamId);
      }
      return {
        data: {
          succeeded,
          branched,
          failed,
          workspaces: reconciled?.workspaces || state.workspaces,
          wsCountsMap: reconciled?.wsCountsMap || collectAllWorkspaceCounts(state.workspaces),
        },
      };
    }

    if (action === "savePersonalAsset") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId && w.scope === "personal");
      if (!ws) return { error: "请选择有效的个人工作区" };
      try {
        const saved = upsertPersonalAsset(ws.dir, payload.asset || {}, { workspaceName: ws.name });
        return { data: saved };
      } catch (err) {
        return { error: err.message || "保存资产失败" };
      }
    }

    if (action === "deletePersonalAsset") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId && w.scope === "personal");
      if (!ws) return { error: "请选择有效的个人工作区" };
      const res = deletePersonalAsset(ws.dir, payload.assetId, { workspaceName: ws.name });
      return { data: res };
    }

    // ---- Server Collaboration Proxies ----
    if (action === "collabMe") {
      const res = await collabRequest(account, "/client-api/collab/me");
      if (!res.error && res.data && Array.isArray(res.data.teams)) {
        writeCollabPrefsBridge(state.prefs, res.data.teams.filter((t) => !t.archived).length);
      }
      return res;
    }
    if (action === "collabSaveProfile") {
      return await collabRequest(account, "/client-api/collab/profile", {
        method: "POST",
        body: {
          displayName: payload.displayName,
          avatarColor: payload.avatarColor,
          roleTitle: payload.roleTitle,
          school: payload.school,
          college: payload.college,
          major: payload.major,
          grade: payload.grade,
          studentNo: payload.studentNo,
          contact: payload.contact,
          bio: payload.bio,
        },
      });
    }
    if (action === "collabDiscoverTeams") {
      const qs = new URLSearchParams();
      if (payload.q) qs.set("q", String(payload.q));
      if (payload.school) qs.set("school", String(payload.school));
      return await collabRequest(account, `/client-api/collab/teams/discover?${qs.toString()}`);
    }
    if (action === "collabCreateTeam") {
      return await collabRequest(account, "/client-api/collab/teams", {
        method: "POST",
        body: {
          name: payload.name,
          school: payload.school,
          description: payload.description,
          discoverable: payload.discoverable !== false,
        },
      });
    }
    if (action === "collabJoinByCode") {
      return await collabRequest(account, "/client-api/collab/teams/join-by-code", {
        method: "POST",
        body: { inviteCode: payload.inviteCode },
      });
    }
    if (action === "collabJoinRequest") {
      return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/join-request`, {
        method: "POST",
        body: { message: payload.message || "" },
      });
    }
    if (action === "collabTeamDetail") {
      return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}`);
    }
    if (action === "collabResetInvite") {
      return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/invite-code/reset`, {
        method: "POST",
      });
    }
    if (action === "collabReviewJoin") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/join-requests/${encodeURIComponent(payload.reqId)}/review`,
        { method: "POST", body: { decision: payload.decision } }
      );
    }
    if (action === "collabSetMemberRole") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/members/${encodeURIComponent(payload.targetUid)}/role`,
        { method: "POST", body: { role: payload.role } }
      );
    }
    if (action === "collabLeaveTeam") {
      return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/leave`, {
        method: "POST",
      });
    }
    if (action === "collabSaveTeamAsset") {
      const res = await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets`, {
        method: "POST",
        body: payload.asset,
      });
      if (!res.error) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }
    if (action === "collabDeleteTeamAsset") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}`,
        { method: "DELETE" }
      );
      if (!res.error) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }
    if (action === "collabSubmitAsset") {
      return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions`, {
        method: "POST",
        body: payload.submission,
      });
    }
    if (action === "collabMergePreview") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions/${encodeURIComponent(payload.subId)}/merge-preview`,
        { method: "POST", body: {} }
      );
    }
    if (action === "collabReviewSubmission") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions/${encodeURIComponent(payload.subId)}/review`,
        {
          method: "POST",
          body: {
            decision: payload.decision,
            reviewNote: payload.reviewNote || "",
            forceOverwrite: Boolean(payload.forceOverwrite),
            ...(typeof payload.mergedContent === "string" ? { mergedContent: payload.mergedContent } : {}),
            ...(payload.mergedTitle ? { mergedTitle: payload.mergedTitle } : {}),
            ...(payload.mergeStrategy ? { mergeStrategy: payload.mergeStrategy } : {}),
            ...(payload.promoteTitle ? { promoteTitle: payload.promoteTitle } : {}),
            ...(payload.promoteSlug ? { promoteSlug: payload.promoteSlug } : {}),
          },
        }
      );
      const didMutateMain =
        payload.decision === "approve" ||
        payload.mergeStrategy === "overwrite_main" ||
        payload.mergeStrategy === "promote_new";
      if (!res.error && didMutateMain) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }
    if (action === "collabAssetBranches") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches`
      );
    }
    if (action === "collabCreateBranch") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches`,
        {
          method: "POST",
          body: {
            name: payload.name || "",
            derivedFromBranchId: payload.derivedFromBranchId || "",
            derivedFromRevisionId: payload.derivedFromRevisionId || "",
          },
        }
      );
    }
    if (action === "collabSaveMainDraft") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/main/draft`,
        { method: "PUT", body: payload.draft || {} }
      );
    }
    if (action === "collabSaveBranchDraft") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches/${encodeURIComponent(payload.branchId)}/draft`,
        { method: "PUT", body: payload.draft || {} }
      );
    }
    if (action === "collabCommitBranchRevision") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches/${encodeURIComponent(payload.branchId)}/revisions`,
        { method: "POST", body: payload.revision || {} }
      );
    }
    if (action === "collabSyncBranchMain") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches/${encodeURIComponent(payload.branchId)}/sync-main`,
        {
          method: "POST",
          body: {
            mode: payload.mode || "apply",
            ...(typeof payload.resolvedContent === "string" ? { resolvedContent: payload.resolvedContent } : {}),
            ...(payload.useMainFile !== undefined ? { useMainFile: Boolean(payload.useMainFile) } : {}),
          },
        }
      );
    }
    if (action === "collabSubmitBranchMerge") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches/${encodeURIComponent(payload.branchId)}/submit-merge`,
        {
          method: "POST",
          body: { note: payload.note || "", autoCommit: Boolean(payload.autoCommit) },
        }
      );
    }
    if (action === "collabCommentSubmission") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions/${encodeURIComponent(payload.subId)}/comment`,
        { method: "POST", body: { text: payload.text } }
      );
    }
    if (action === "collabResubmitSubmission") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions/${encodeURIComponent(payload.subId)}/resubmit`,
        { method: "POST", body: payload.update }
      );
    }
    if (action === "collabAssetHistory") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/history`
      );
    }
    if (action === "collabRevertAsset") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/revert`,
        { method: "POST", body: { targetVersion: payload.targetVersion, note: payload.note || "" } }
      );
      if (!res.error) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }
    if (action === "collabArchiveAsset") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/archive`,
        { method: "POST", body: { archived: payload.archived !== false } }
      );
      if (!res.error) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }
    if (action === "collabRollbackTeam") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/rollback`,
        { method: "POST", body: { targetRevision: payload.targetRevision, note: payload.note || "" } }
      );
      if (!res.error) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }
    if (action === "collabArchiveTeam") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/archive`,
        { method: "POST", body: { archived: payload.archived !== false } }
      );
    }
    if (action === "collabCloneTeam") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/clone`,
        { method: "POST", body: { name: payload.name, school: payload.school, description: payload.description } }
      );
    }
    if (action === "collabSaveStorage") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/storage`,
        { method: "POST", body: payload.storage }
      );
    }
    if (action === "collabTestStorage") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/storage/test`,
        { method: "POST", body: payload.storage || {} }
      );
    }
    if (action === "collabDeleteStorage") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/storage`,
        { method: "DELETE" }
      );
    }
    if (action === "collabUpdateTeam") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/update`,
        {
          method: "POST",
          body: {
            ...(typeof payload.name === "string" ? { name: payload.name } : {}),
            ...(typeof payload.school === "string" ? { school: payload.school } : {}),
            ...(typeof payload.description === "string" ? { description: payload.description } : {}),
            ...(typeof payload.discoverable === "boolean" ? { discoverable: payload.discoverable } : {}),
          },
        }
      );
    }
    if (action === "collabTeamModelApis") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis`
      );
    }
    if (action === "collabCreateTeamModelApi") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis`,
        { method: "POST", body: payload.api || {} }
      );
    }
    if (action === "collabUpdateTeamModelApi") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis/${encodeURIComponent(payload.connId)}`,
        { method: "PUT", body: payload.api || {} }
      );
    }
    if (action === "collabToggleTeamModelApi") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis/${encodeURIComponent(payload.connId)}/toggle`,
        { method: "POST", body: { enabled: payload.enabled } }
      );
    }
    if (action === "collabDeleteTeamModelApi") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis/${encodeURIComponent(payload.connId)}`,
        { method: "DELETE" }
      );
    }
    if (action === "collabTestTeamModelApi") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis/test`,
        { method: "POST", body: payload.api || {} }
      );
    }
    if (action === "collabUpdateTeamModelLimits") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis/limits`,
        { method: "PUT", body: payload.limits || {} }
      );
    }
    if (action === "collabTeamModelUsage") {
      const days = Number(payload.days || 7) || 7;
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/model-apis/usage?days=${encodeURIComponent(String(days))}`
      );
    }
    if (action === "collabPickAndUploadTeamFile") {
      if (!dialog) return { error: "当前环境不支持文件选择器" };
      const picked = await dialog.showOpenDialog(windowOf(), {
        title: "选择要上传到团队自有存储的专业文件（≤20 MB）",
        properties: ["openFile"],
      });
      if (picked.canceled || !picked.filePaths?.[0]) return { cancelled: true };
      const filePath = picked.filePaths[0];
      const st = fs.statSync(filePath);
      if (!st.isFile() || st.size <= 0 || st.size > 20 * 1024 * 1024) {
        return { error: "文件大小需在 1B 至 20 MB 之间" };
      }
      const buf = fs.readFileSync(filePath);
      const sha256 = createHash("sha256").update(buf).digest("hex");
      const fileName = path.basename(filePath);
      const signRes = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/files/presign-upload`,
        { method: "POST", body: { fileName, sizeBytes: st.size, sha256 } }
      );
      if (signRes.error) return signRes;
      try {
        if (signRes.data.mode === "webdav") {
          const davHeaders = { Authorization: signRes.data.authHeader };
          for (const dirUrl of signRes.data.mkcolUrls || []) {
            await fetch(dirUrl, { method: "MKCOL", headers: davHeaders, signal: AbortSignal.timeout(15000) }).catch(() => {});
          }
          const upResp = await fetch(signRes.data.uploadUrl, {
            method: "PUT",
            headers: davHeaders,
            body: buf,
            signal: AbortSignal.timeout(60000),
          });
          if (!upResp.ok) return { error: `直传团队 WebDAV 失败（HTTP ${upResp.status}），请检查账号应用密码与同步目录权限` };
        } else {
          const upResp = await fetch(signRes.data.uploadUrl, {
            method: "PUT",
            body: buf,
            signal: AbortSignal.timeout(60000),
          });
          if (!upResp.ok) return { error: `直传团队对象存储失败（HTTP ${upResp.status}），请检查桶权限与配置` };
        }
      } catch (err) {
        return { error: `无法连接团队存储服务：${err.message}` };
      }
      const fileMeta = {
        fileName: signRes.data.fileName,
        sizeBytes: st.size,
        mimeType: "application/octet-stream",
        sha256,
        objectKey: signRes.data.objectKey,
      };
      const title = String(payload.title || fileName).trim().slice(0, 80);
      const description = String(payload.description || "").trim().slice(0, 240);
      if (payload.branchId && payload.assetId) {
        if (payload.commitBranch) {
          return await collabRequest(
            account,
            `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches/${encodeURIComponent(payload.branchId)}/revisions`,
            { method: "POST", body: { title, description, content: "", fileMeta, note: payload.note || `上传文件版本：${fileName}` } }
          );
        }
        return await collabRequest(
          account,
          `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}/branches/${encodeURIComponent(payload.branchId)}/draft`,
          { method: "PUT", body: { title, description, content: "", fileMeta } }
        );
      }
      // Auto-match binary file provenance: if picked from .cocollab/files/ and originated from an active
      // asset in the same team (and not explicitly overwriting main as admin), push directly as a branch!
      if (!payload.targetAssetId) {
        const binOrigin = findBinaryFileOrigin(state.workspaces, filePath);
        if (binOrigin?.assetId && String(binOrigin.teamId || "") === String(payload.teamId || "")) {
          const brRes = await collabRequest(
            account,
            `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(binOrigin.assetId)}/branch-push`,
            {
              method: "POST",
              body: {
                baseMainRevisionId: binOrigin.revisionId || "",
                baseMainVersion: binOrigin.version || 0,
                title: binOrigin.title || title,
                description,
                content: "",
                fileMeta,
                note: payload.note || `本地修改上传文件分支：${fileName}`,
              },
            }
          );
          if (!brRes.error) return brRes;
          if (brRes.errorCode !== "ORIGIN_NOT_FOUND") return brRes;
        }
      }
      if (payload.asSubmission) {
        return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions`, {
          method: "POST",
          body: {
            action: payload.targetAssetId ? "update" : "create",
            targetAssetId: payload.targetAssetId || "",
            baseVersion: payload.baseVersion || 0,
            kind: "file",
            title,
            description,
            content: "",
            fileMeta,
            note: payload.note || `投稿专业文件：${fileName}`,
          },
        });
      }
      const pubRes = await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets`, {
        method: "POST",
        body: {
          targetAssetId: payload.targetAssetId || "",
          kind: "file",
          title,
          description,
          content: "",
          fileMeta,
          changeNote: payload.changeNote || `上传文件：${fileName}`,
        },
      });
      if (!pubRes.error) {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, payload.teamId, {
          uploadedBinary: { filePath, fileMeta },
        });
        pubRes.data = { ...pubRes.data, ...rec };
      }
      return pubRes;
    }
    if (action === "collabDownloadTeamFile") {
      const signRes = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/files/presign-download`,
        { method: "POST", body: { objectKey: payload.objectKey, fileName: payload.fileName } }
      );
      if (signRes.error) return signRes;
      if (signRes.data.mode !== "webdav" && typeof openExternal === "function") {
        await openExternal(signRes.data.downloadUrl);
        return { data: { opened: true } };
      }
      if (!dialog) return { error: "当前环境不支持文件保存对话框" };
      const saveRes = await dialog.showSaveDialog(windowOf(), {
        title: "保存团队专业文件",
        defaultPath: payload.fileName || "attachment",
      });
      if (saveRes.canceled || !saveRes.filePath) return { cancelled: true };
      try {
        const headers = signRes.data.authHeader ? { Authorization: signRes.data.authHeader } : undefined;
        const resp = await fetch(signRes.data.downloadUrl, { headers, signal: AbortSignal.timeout(60000) });
        if (!resp.ok) return { error: `下载文件失败（HTTP ${resp.status}）` };
        const buf = Buffer.from(await resp.arrayBuffer());
        fs.writeFileSync(saveRes.filePath, buf);
        if (typeof openPath === "function") await openPath(path.dirname(saveRes.filePath));
        return { data: { savedPath: saveRes.filePath } };
      } catch (err) {
        return { error: `下载文件失败：${err.message}` };
      }
    }
    if (action === "collabPresignDownload") {
      return await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/files/presign-download`,
        { method: "POST", body: { objectKey: payload.objectKey, fileName: payload.fileName } }
      );
    }

    // ---- School Public Hub ----
    if (action === "collabHubList") {
      const qs = new URLSearchParams();
      if (payload.school) qs.set("school", String(payload.school));
      if (payload.kind) qs.set("kind", String(payload.kind));
      if (payload.q) qs.set("q", String(payload.q));
      if (payload.sort) qs.set("sort", String(payload.sort));
      return await collabRequest(account, `/client-api/collab/hub?${qs.toString()}`, { requireAuth: false });
    }
    if (action === "collabHubDetail") {
      return await collabRequest(account, `/client-api/collab/hub/${encodeURIComponent(payload.hubId)}`, { requireAuth: false });
    }
    if (action === "collabHubPublish") {
      return await collabRequest(account, "/client-api/collab/hub", {
        method: "POST",
        body: payload.asset,
      });
    }
    if (action === "collabHubRevoke") {
      return await collabRequest(account, `/client-api/collab/hub/${encodeURIComponent(payload.hubId)}`, {
        method: "DELETE",
      });
    }
    if (action === "collabHubReport") {
      return await collabRequest(account, `/client-api/collab/hub/${encodeURIComponent(payload.hubId)}/report`, {
        method: "POST",
        body: { reason: payload.reason },
      });
    }
    if (action === "collabHubDownloadPersonal") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId && w.scope === "personal");
      if (!ws) return { error: "请选择一个个人工作区作为下载目标" };
      const res = await collabRequest(account, `/client-api/collab/hub/${encodeURIComponent(payload.hubId)}/download`, {
        method: "POST",
        body: { target: "personal" },
      });
      if (res.error) return res;
      const item = res.data.asset;
      const existingAssets = collectWorkspaceAssets(ws).localAssets || [];
      const baseSlug = sanitizeSlug(item.slug || item.title, item.kind);
      let safeSlug = baseSlug;
      const collides = (cand) =>
        existingAssets.some(
          (a) =>
            a.kind === item.kind &&
            sanitizeSlug(a.slug || a.title, a.kind) === cand &&
            String(a.sourceHubId || "") !== String(item.id || "")
        );
      if (collides(safeSlug)) {
        safeSlug = sanitizeSlug(`${baseSlug}-hub`, item.kind);
        for (let idx = 2; collides(safeSlug) && idx < 50; idx++) {
          safeSlug = sanitizeSlug(`${baseSlug}-hub-${idx}`, item.kind);
        }
      }
      upsertPersonalAsset(
        ws.dir,
        {
          kind: item.kind,
          slug: safeSlug,
          title: item.title,
          description: item.description,
          content: item.content,
          tags: item.tags,
          sourceHubId: item.id,
        },
        { workspaceName: ws.name }
      );
      return { data: { workspace: ws, asset: { ...item, slug: safeSlug }, renamedFromCollision: safeSlug !== baseSlug } };
    }
    if (action === "collabHubDownloadTeam") {
      const teamId = String(payload.teamId || "").trim();
      if (!teamId) return { error: "请选择目标团队" };
      const res = await collabRequest(account, `/client-api/collab/hub/${encodeURIComponent(payload.hubId)}/download`, {
        method: "POST",
        body: { target: "team", teamId },
      });
      if (!res.error && res.data?.mode === "team_installed") {
        const rec = await reconcileTeamWorkspacesAfterWrite(account, state, stateFile, teamId);
        res.data = { ...res.data, ...rec };
      }
      return res;
    }

    if (action === "draft") {
      const chat = chatOf();
      if (!chat || !payload.text || payload.text.length > 24000) return false;
      chat.focus();
      const ready = await chat.executeJavaScript(`(() => {
        const fields = [...document.querySelectorAll('textarea:not([readonly]):not([disabled]),[contenteditable="true"]')]
          .filter(e=>e.getBoundingClientRect().width>80 && e.checkVisibility());
        if(fields.length!==1) return false;
        const e=fields[0];
        if ((e.value || e.innerText || "").trim()) return false;
        e.focus();
        return document.activeElement===e;
      })()`);
      if (!ready || chat !== chatOf() || owner(readAccount()) !== id) return false;
      await chat.insertText(payload.text);
      return true;
    }

    return { error: "未知操作：" + action };
  });
}

module.exports = { registerStudy, owner, collabRequest };
