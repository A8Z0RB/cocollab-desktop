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
  readWorkspaceManifest,
  readPersonalAssets,
  upsertPersonalAsset,
  deletePersonalAsset,
} = require("./workspace-sync.cjs");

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
      return { error: json?.error?.message || `请求失败（HTTP ${resp.status}）` };
    }
    return { data: json.data };
  } catch {
    return { error: "网络连接异常，请检查网络或稍后重试。" };
  }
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
  // Ensure at least one default personal workspace exists
  if (state.workspaces.length === 0 && defaultWorkspaceDir) {
    const dir = path.resolve(defaultWorkspaceDir);
    fs.mkdirSync(dir, { recursive: true });
    const ws = {
      id: randomUUID(),
      scope: "personal",
      name: "默认个人工作区",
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
  openPath,
  dialog,
}) {
  const getWorkspacesBase = () => {
    if (typeof workspacesRoot === "function") return workspacesRoot();
    if (typeof workspace === "function") return path.join(path.dirname(workspace()), "workspaces");
    return path.join(directory, "workspaces");
  };

  function getUniqueDir(baseDir, slug) {
    fs.mkdirSync(baseDir, { recursive: true });
    let candidate = path.join(baseDir, slug);
    for (let i = 2; fs.existsSync(candidate); i++) {
      candidate = path.join(baseDir, `${slug}-${i}`);
    }
    fs.mkdirSync(candidate, { recursive: true });
    return candidate;
  }

  async function syncSingleTeamWorkspace(account, state, stateFile, ws, force = false) {
    if (!ws || ws.scope !== "team" || !ws.teamId) return { error: "不是有效的团队工作区" };
    const since = force ? 0 : ws.syncedRevision || 0;
    const res = await collabRequest(
      account,
      `/client-api/collab/teams/${encodeURIComponent(ws.teamId)}/sync?sinceRevision=${since}`
    );
    if (res.error) return res;
    const data = res.data;
    if (!data.unchanged || force || !fs.existsSync(path.join(ws.dir, ".cocollab", "manifest.json"))) {
      // If unchanged was returned but local manifest is missing, refetch full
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
      });
      ws.teamName = payload.teamName || ws.teamName;
      ws.syncedRevision = payload.revision || 1;
      ws.syncedAt = synced.syncedAt;
      writeStateFile(stateFile, state);
      return {
        data: {
          workspace: ws,
          unchanged: false,
          revision: ws.syncedRevision,
          assetCount: synced.count,
        },
      };
    }
    ws.teamName = data.teamName || ws.teamName;
    ws.syncedAt = Date.now();
    writeStateFile(stateFile, state);
    return {
      data: {
        workspace: ws,
        unchanged: true,
        revision: ws.syncedRevision,
      },
    };
  }

  async function syncAllWorkspacesOfTeam(account, state, stateFile, teamId) {
    const targets = state.workspaces.filter((w) => w.scope === "team" && w.teamId === teamId);
    for (const w of targets) {
      await syncSingleTeamWorkspace(account, state, stateFile, w, true).catch(() => {});
    }
  }

  ipcMain.handle("study", async ({ sender, senderFrame }, action, payload = {}) => {
    if (!sender || sender !== chatOf() || senderFrame !== sender.mainFrame) throw Error("无效窗口");
    const shell = windowOf()?.webContents;
    if (action === "style") return fs.readFileSync(path.join(__dirname, "study.css"), "utf8");
    if (action === "profile") return shell.executeJavaScript("window.desktopControls.profile()");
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

    if (action === "init") {
      writeStateFile(stateFile, state);
      const meRes = await collabRequest(account, "/client-api/collab/me");
      return {
        id,
        workspaces: state.workspaces,
        activeWorkspaceId: state.activeWorkspaceId || state.workspaces[0]?.id || "",
        me: meRes.data || null,
        meError: meRes.error || "",
      };
    }
    if (id !== payload.id) throw Error("请重新打开协作空间");

    if (action === "setActiveWorkspace") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      state.activeWorkspaceId = ws.id;
      writeStateFile(stateFile, state);
      return { data: { workspace: ws } };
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
        syncedRevision: 0,
        syncedAt: 0,
        createdAt: Date.now(),
      };
      state.workspaces.unshift(ws);
      state.activeWorkspaceId = ws.id;
      writeStateFile(stateFile, state);
      const syncRes = await syncSingleTeamWorkspace(account, state, stateFile, ws, true);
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
      return await syncSingleTeamWorkspace(account, state, stateFile, ws, Boolean(payload.force));
    }

    if (action === "getWorkspaceAssets") {
      const ws = state.workspaces.find((w) => w.id === payload.workspaceId);
      if (!ws) return { error: "工作区不存在" };
      if (ws.scope === "personal") {
        const assets = readPersonalAssets(ws.dir);
        return { data: { workspace: ws, assets } };
      }
      const manifest = readWorkspaceManifest(ws.dir);
      return {
        data: {
          workspace: ws,
          assets: manifest?.assets || [],
          revision: manifest?.revision || ws.syncedRevision || 0,
          syncedAt: manifest?.syncedAt || ws.syncedAt || 0,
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
      return await collabRequest(account, "/client-api/collab/me");
    }
    if (action === "collabSaveProfile") {
      return await collabRequest(account, "/client-api/collab/profile", {
        method: "POST",
        body: { school: payload.school, displayName: payload.displayName },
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
      if (!res.error) await syncAllWorkspacesOfTeam(account, state, stateFile, payload.teamId);
      return res;
    }
    if (action === "collabDeleteTeamAsset") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/assets/${encodeURIComponent(payload.assetId)}`,
        { method: "DELETE" }
      );
      if (!res.error) await syncAllWorkspacesOfTeam(account, state, stateFile, payload.teamId);
      return res;
    }
    if (action === "collabSubmitAsset") {
      return await collabRequest(account, `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions`, {
        method: "POST",
        body: payload.submission,
      });
    }
    if (action === "collabReviewSubmission") {
      const res = await collabRequest(
        account,
        `/client-api/collab/teams/${encodeURIComponent(payload.teamId)}/submissions/${encodeURIComponent(payload.subId)}/review`,
        { method: "POST", body: { decision: payload.decision, reviewNote: payload.reviewNote || "" } }
      );
      if (!res.error && payload.decision === "approve") {
        await syncAllWorkspacesOfTeam(account, state, stateFile, payload.teamId);
      }
      return res;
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
      upsertPersonalAsset(
        ws.dir,
        {
          kind: item.kind,
          slug: item.slug,
          title: item.title,
          description: item.description,
          content: item.content,
          tags: item.tags,
          sourceHubId: item.id,
        },
        { workspaceName: ws.name }
      );
      return { data: { workspace: ws, asset: item } };
    }
    if (action === "collabHubDownloadTeam") {
      const teamId = String(payload.teamId || "").trim();
      if (!teamId) return { error: "请选择目标团队" };
      const res = await collabRequest(account, `/client-api/collab/hub/${encodeURIComponent(payload.hubId)}/download`, {
        method: "POST",
        body: { target: "team", teamId },
      });
      if (!res.error && res.data?.mode === "team_installed") {
        await syncAllWorkspacesOfTeam(account, state, stateFile, teamId);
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
