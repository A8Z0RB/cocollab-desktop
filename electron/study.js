(() => {
  const { ipcRenderer, contextBridge } = require("electron");
  if (!process.isMainFrame || location.hostname !== "127.0.0.1" || location.protocol !== "http:") return;
  contextBridge.exposeInMainWorld("cocollabDesktop", true);

  const seats = new WeakMap();
  const host = (node) => {
    if (!seats.has(node)) seats.set(node, node.attachShadow({ mode: "closed" }));
    return seats.get(node);
  };
  const sheet = (root, css) => {
    const s = document.createElement("style");
    s.textContent = css;
    root.append(s);
  };
  const esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const normPath = (p) => String(p || "").replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
  const fmtTime = (ts) => {
    if (!ts) return "";
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const KIND_LABELS = { skill: "Skill", workflow: "工作流", rule: "规范", doc: "文档" };
  const KIND_BADGE = { skill: "badge", workflow: "badge ok", rule: "badge warn", doc: "badge muted" };

  let id = "";
  let styleCss = "";
  let loading = null;
  let noticeTimer = null;

  const state = {
    sidebarMode: "personal", // "personal" | "team"
    workspaces: [],
    activeWorkspaceId: "",
    dshState: { activeSessionId: "", activeWorkspacePath: "", workspaces: [], rows: [] },
    me: null, // { user, teams, pendingApprovalsCount }
    meError: "",
    page: "", // "" | "wsAssets" | "teamDetail" | "teamsJoin" | "hub" | "createWs" | "assetEditor" | "profile"
    // Page-specific state
    wsAssetsWsId: "",
    wsAssetsList: [],
    wsAssetsKind: "",
    wsAssetsMeta: null,
    selectedTeamId: "",
    teamDetail: null,
    teamTab: "assets", // "assets" | "workspaces" | "submissions" | "members"
    teamAssetKind: "",
    joinTab: "code", // "code" | "search" | "create"
    discoverQ: "",
    discoverList: [],
    discoverLoading: false,
    hubItems: [],
    hubFacets: { schools: [], kinds: {} },
    hubSchool: "",
    hubKind: "",
    hubQ: "",
    hubSort: "latest",
    hubLoading: false,
    hubError: "",
    hubDetail: null,
    createWsScope: "personal",
    createWsTeamId: "",
    createWsTeamName: "",
    createWsCustomDir: "",
    editor: null, // { mode: "personal"|"team_direct"|"team_submit"|"hub_publish", workspaceId?, teamId?, teamName?, asset? }
  };

  const call = (action, args) => ipcRenderer.invoke("study", action, { id, ...args });

  function notice(text, sticky = false) {
    let n = document.querySelector("[data-collab-notice]");
    if (!n) {
      n = document.createElement("div");
      n.dataset.collabNotice = "";
      n.setAttribute("role", "status");
      n.style.cssText =
        "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1f3756;color:#fff;max-width:72vw;border-radius:12px;padding:11px 18px;box-shadow:0 6px 26px #1829382a;z-index:2147483647;font:13.5px/1.55 system-ui";
      document.body.append(n);
    }
    n.textContent = text;
    clearTimeout(noticeTimer);
    if (!sticky) noticeTimer = setTimeout(() => n.remove(), 4200);
  }

  const icons = {
    user: "M4 20C4 13 20 13 20 20M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8",
    folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
    team: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    globe: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z",
    tools: "M4 4H10V10H4ZM14 4H20V10H14ZM4 14H10V20H4ZM17 14V20M14 17H20",
    sync: "M21 12a9 9 0 0 1-15.3 6.3L3 16M3 12a9 9 0 0 1 15.3-6.3L21 8M21 3v5h-5M3 21v-5h5",
  };
  const icon = (k, size = 16) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k] || icons.folder}"/></svg>`;

  const controlsCss = `
    :host{font:13px/1.45 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:var(--dsw-alias-label-primary,#243954)}
    *{box-sizing:border-box}
    button,select{font:inherit;color:inherit;border:0;cursor:pointer;background:none;border-radius:8px}
    button{display:flex;align-items:center;width:100%;gap:9px;padding:8px 9px;text-align:left;white-space:nowrap}
    button:hover,button:focus-visible{background:var(--dsw-alias-interactive-bg-hover,#eef3fc)}
    svg{flex:none}span{overflow:hidden;text-overflow:ellipsis;flex:1}
    .compact{width:32px;height:32px;padding:0;justify-content:center}
    .nav{padding:3px 0;display:grid;justify-items:center;gap:2px}
    .nav button{font-weight:500;height:35px}
    .menu{position:fixed;inset:auto;margin:0;width:236px;background:#fff;color:#243954;padding:6px;border-radius:13px;border:1px solid #dfe6ef;box-shadow:0 6px 28px #1d395522;max-height:85vh;overflow:auto}
    .menu button{padding:7px 10px}
    .menu small{display:block;font-size:12px;color:#647791;padding:6px 10px 3px;overflow-wrap:anywhere}
    .menu strong{display:block;padding:4px 10px;font-size:16px}
    .menu hr{border:0;border-top:1px solid #e6ebf2;margin:5px}
    select{width:100%;padding:7px;background:#f2f5fa}
  `;

  const navigation = document.createElement("section");
  navigation.id = "collabPanel";
  navigation.className = "sidebar";

  const surface = document.createElement("div");
  surface.dataset.collabSurface = "";
  surface.style.cssText =
    "position:fixed;top:0;bottom:0;right:0;z-index:15;background:#fff;overflow:auto;border-left:1px solid #e1e8f2";
  const surfaceRoot = host(surface);

  function fitSurface() {
    const bounds = document.querySelector("[data-course-library]")?.getBoundingClientRect();
    surface.style.left = (bounds?.right ? Math.round(bounds.right + 8) : 56) + "px";
  }
  window.addEventListener("resize", fitSurface);

  function closePage() {
    state.page = "";
    surface.remove();
    surfaceRoot.replaceChildren();
    renderNav();
  }
  function showPage(name) {
    state.page = name;
    renderNav();
    renderPage();
  }

  function activeWorkspace() {
    return (
      state.workspaces.find((w) => w.id === state.activeWorkspaceId) ||
      state.workspaces.find((w) => normPath(w.dir) === normPath(state.dshState.activeWorkspacePath)) ||
      state.workspaces[0] ||
      null
    );
  }

  async function initData(force = false) {
    if (id && !force) return;
    if (!loading) {
      loading = Promise.all([call("init"), styleCss ? Promise.resolve(styleCss) : call("style")])
        .then(([res, css]) => {
          styleCss = css;
          id = res.id;
          state.workspaces = res.workspaces || [];
          state.activeWorkspaceId = res.activeWorkspaceId || state.workspaces[0]?.id || "";
          state.me = res.me || null;
          state.meError = res.meError || "";
          if (state.me?.user?.school && !state.hubSchool) {
            state.hubSchool = state.me.user.school;
          }
          renderNav();
          if (state.page) renderPage();
        })
        .finally(() => {
          loading = null;
        });
    }
    await loading;
  }

  async function refreshMe() {
    const res = await call("collabMe");
    if (!res?.error && res?.data) {
      state.me = res.data;
      state.meError = "";
      renderNav();
      if (state.page) renderPage();
    }
  }

  function openDshWorkspace(ws, forceNewSession = false) {
    if (!ws?.dir) return;
    document.dispatchEvent(
      new CustomEvent("collab:openWorkspace", {
        detail: JSON.stringify({
          dir: ws.dir,
          title: ws.scope === "team" ? `[团队] ${ws.teamName} · ${ws.name}` : ws.name,
          forceNewSession,
        }),
      })
    );
  }

  async function activateWorkspace(ws, forceNewSession = false) {
    if (!ws) return;
    state.activeWorkspaceId = ws.id;
    await call("setActiveWorkspace", { workspaceId: ws.id });
    closePage();
    openDshWorkspace(ws, forceNewSession);
    if (ws.scope === "team" && ws.teamId) {
      const syncRes = await call("syncTeamWorkspace", { workspaceId: ws.id, force: false });
      if (syncRes?.data?.workspace) {
        const idx = state.workspaces.findIndex((x) => x.id === ws.id);
        if (idx >= 0) state.workspaces[idx] = syncRes.data.workspace;
        if (!syncRes.data.unchanged) {
          notice(`已自动同步团队「${ws.teamName}」最新资产（rev ${syncRes.data.revision}，共 ${syncRes.data.assetCount} 项）`);
        }
        renderNav();
      }
    }
    updateHeroBadge();
  }

  async function loadWorkspaceAssets(workspaceId) {
    state.wsAssetsWsId = workspaceId;
    const res = await call("getWorkspaceAssets", { workspaceId });
    if (res?.error) {
      notice(res.error);
      return;
    }
    state.wsAssetsList = res.data.assets || [];
    state.wsAssetsMeta = res.data;
    if (state.page === "wsAssets") renderPage();
  }

  async function loadTeamDetail(teamId) {
    state.selectedTeamId = teamId;
    const res = await call("collabTeamDetail", { teamId });
    if (res?.error) {
      notice(res.error);
      return;
    }
    state.teamDetail = res.data.team;
    if (state.page === "teamDetail") renderPage();
  }

  async function loadHub() {
    state.hubLoading = true;
    state.hubError = "";
    if (state.page === "hub") renderPage();
    const res = await call("collabHubList", {
      school: state.hubSchool,
      kind: state.hubKind,
      q: state.hubQ,
      sort: state.hubSort,
    });
    state.hubLoading = false;
    if (res?.error) {
      state.hubError = res.error;
      state.hubItems = [];
    } else {
      state.hubItems = res.data.items || [];
      state.hubFacets = res.data.facets || { schools: [], kinds: {} };
    }
    if (state.page === "hub") renderPage();
  }

  async function loadDiscoverTeams() {
    state.discoverLoading = true;
    if (state.page === "teamsJoin") renderPage();
    const res = await call("collabDiscoverTeams", { q: state.discoverQ });
    state.discoverLoading = false;
    state.discoverList = res?.data?.teams || [];
    if (state.page === "teamsJoin") renderPage();
  }

  document.addEventListener("collab:state", (e) => {
    try {
      state.dshState = JSON.parse(e.detail || "{}");
      const matched = state.workspaces.find(
        (w) => normPath(w.dir) === normPath(state.dshState.activeWorkspacePath)
      );
      if (matched && matched.id !== state.activeWorkspaceId) {
        state.activeWorkspaceId = matched.id;
      }
      renderNav();
      updateHeroBadge();
    } catch {}
  });

  // Intercept DSH "New Session" click so it opens a new session inside the active Cocollab workspace
  document.addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted || !id || !e.target.closest?.('[class*="_newSessionRow"] button')) return;
      if (e.target.closest('[class*="_newSessionRow"]').querySelector("button") !== e.target.closest("button")) return;
      const ws = activeWorkspace();
      if (!ws) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      activateWorkspace(ws, true);
    },
    true
  );

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && state.page) closePage();
    },
    true
  );

  let heroBtn = null;
  function updateHeroBadge() {
    if (!heroBtn || !heroBtn.isConnected) return;
    const ws = activeWorkspace();
    const span = heroBtn.querySelector("span");
    if (span) {
      span.textContent = ws
        ? ws.scope === "team"
          ? `团队 · ${ws.teamName} / ${ws.name}`
          : `个人 · ${ws.name}`
        : "工作区资产";
    }
  }

  // ---- Sidebar Render ----
  function renderNav() {
    const aw = activeWorkspace();
    const teams = state.me?.teams || [];
    const totalPending = state.me?.pendingApprovalsCount || 0;
    const personalWs = state.workspaces.filter((w) => w.scope === "personal");
    const teamWsList = state.workspaces.filter((w) => w.scope === "team");
    const activeRows = (state.dshState.rows || []).filter(
      (r) => !r.blank && (!aw || normPath(r.workspacePath) === normPath(aw.dir))
    );

    const schoolLabel = state.me?.user?.school ? `学校公共区 · ${state.me.user.school}` : "全校公共资源区";

    let bodyHtml = "";
    if (state.sidebarMode === "personal") {
      bodyHtml = `
        <div class="sec-head">
          <small>个人工作区</small>
          <button class="plain sm" data-do="openCreatePersonalWs" title="新建个人工作区">＋ 新建</button>
        </div>
        ${personalWs
          .map((w) => {
            const isSel = aw?.id === w.id && !state.page;
            return `<div class="ws-row">
              <button class="entry ${isSel ? "selected" : ""}" data-do="switchWs" data-wid="${esc(w.id)}" title="${esc(w.dir)}">
                ${icon("folder", 15)}<span class="clip">${esc(w.name)}</span>
              </button>
              <button class="gear" data-do="openWsAssets" data-wid="${esc(w.id)}" title="管理工作区 Skills / 工作流 / 规范 / 文档">资产</button>
            </div>`;
          })
          .join("")}
      `;
    } else {
      bodyHtml = `
        <div class="sec-head">
          <small>我的团队（${teams.length}）</small>
          <div class="row" style="gap:2px">
            <button class="plain sm" data-do="openTeamsJoin" data-jtab="code">加入</button>
            <button class="plain sm" data-do="openTeamsJoin" data-jtab="create">＋ 创建</button>
          </div>
        </div>
        ${
          teams.length === 0
            ? `<small style="padding:6px 8px">还没有加入团队。可点击右上角创建团队，或输入邀请码 / 搜索申请加入。</small>`
            : teams
                .map((t) => {
                  const childWs = teamWsList.filter((w) => w.teamId === t.id);
                  return `<div class="team-block">
                    <div class="team-head">
                      ${icon("team", 15)}
                      <button class="team-name" data-do="openTeamDetail" data-tid="${esc(t.id)}" title="打开团队资产与管理">${esc(t.name)}</button>
                      ${t.pendingApprovals ? `<span class="dot-count" title="待审批">${t.pendingApprovals}</span>` : ""}
                      <span class="badge ${t.isAdmin ? "" : "muted"}">${t.isAdmin ? "管理" : "成员"}</span>
                    </div>
                    ${
                      childWs.length
                        ? childWs
                            .map((w) => {
                              const isSel = aw?.id === w.id && !state.page;
                              const outdated = (w.syncedRevision || 0) < (t.revision || 1);
                              return `<div class="ws-row">
                                <button class="entry ${isSel ? "selected" : ""}" data-do="switchWs" data-wid="${esc(w.id)}" title="${esc(w.dir)}">
                                  ${icon("folder", 14)}<span class="clip">${esc(w.name)}</span>
                                  ${outdated ? '<span class="badge warn">待同步</span>' : ""}
                                </button>
                                <button class="gear" data-do="openWsAssets" data-wid="${esc(w.id)}" title="查看同步资产">资产</button>
                              </div>`;
                            })
                            .join("")
                        : ""
                    }
                    <button class="plain sm wide" style="text-align:left;margin-top:2px" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}">＋ 在此团队下新建工作区</button>
                  </div>`;
                })
                .join("")
        }
      `;
    }

    navigation.innerHTML = `
      <div class="seg" role="tablist">
        <button class="${state.sidebarMode === "personal" ? "active" : ""}" data-do="sideMode" data-mode="personal">个人</button>
        <button class="${state.sidebarMode === "team" ? "active" : ""}" data-do="sideMode" data-mode="team">
          团队 ${totalPending ? `<span class="dot-count">${totalPending}</span>` : ""}
        </button>
      </div>
      <button class="entry ${state.page === "hub" ? "selected" : ""}" data-do="openHub">
        ${icon("globe", 16)}<span class="clip">${esc(schoolLabel)}</span>
      </button>
      ${bodyHtml}
      <div class="sec-head">
        <small>当前工作区对话</small>
      </div>
      ${
        activeRows.length
          ? activeRows
              .slice(0, 14)
              .map(
                (r) =>
                  `<button class="entry ${state.dshState.activeSessionId === r.id && !state.page ? "selected" : ""}" data-do="openChat" data-sid="${esc(r.id)}"><span class="clip">${esc(r.title)}</span></button>`
              )
              .join("")
          : '<small style="padding:2px 8px">发送消息后，当前工作区对话会显示在这里。</small>'
      }
      <div style="margin-top:10px;border-top:1px solid #e6edf6;padding-top:6px">
        <button class="plain sm wide" style="text-align:left" data-do="openProfile">学校设置：${esc(state.me?.user?.school || "未设置（点击填写）")}</button>
      </div>
    `;
  }

  // ---- Main Full-Page Surface Render ----
  function renderAssetCards(assets, { editable, canShareHub, canSubmitTeam, canDeleteTeam, teamId = "", workspaceId = "" }) {
    if (!assets.length) {
      return '<div class="note">当前分类下还没有资产。你可以新建一条，或去「全校公共资源区」一键下载。</div>';
    }
    return assets
      .map(
        (a) => `<div class="card white">
          <div class="row wrap">
            <span class="${KIND_BADGE[a.kind] || "badge"}">${KIND_LABELS[a.kind] || a.kind}</span>
            <strong class="grow">${esc(a.title)}</strong>
            <span class="badge muted">v${a.version || 1}</span>
          </div>
          <small>标识：<code>${esc(a.slug)}</code>${a.authorName ? ` · 贡献者：${esc(a.authorName)}` : ""}${a.updatedAt ? ` · ${fmtTime(a.updatedAt)}` : ""}</small>
          ${a.description ? `<p style="font-size:13px;margin:6px 0">${esc(a.description)}</p>` : ""}
          ${a.tags?.length ? `<div class="chip-bar" style="margin:6px 0">${a.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}
          <details>
            <summary style="cursor:pointer;color:#3d6094;font-size:12.5px">查看完整 Markdown 内容</summary>
            <div class="code-box">${esc(a.content)}</div>
          </details>
          <div class="row wrap" style="margin-top:10px">
            ${editable ? `<button class="sm" data-do="editPersonalAsset" data-wid="${esc(workspaceId)}" data-aid="${esc(a.id)}">编辑</button>` : ""}
            ${editable ? `<button class="sm danger" data-do="delPersonalAsset" data-wid="${esc(workspaceId)}" data-aid="${esc(a.id)}">删除</button>` : ""}
            ${canDeleteTeam ? `<button class="sm" data-do="editTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}">更新版本</button>` : ""}
            ${canDeleteTeam ? `<button class="sm danger" data-do="delTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}">从团队移除</button>` : ""}
            ${canSubmitTeam ? `<button class="sm" data-do="submitFromPersonal" data-wid="${esc(workspaceId)}" data-aid="${esc(a.id)}">申请上传到团队</button>` : ""}
            ${!canDeleteTeam && teamId ? `<button class="sm" data-do="submitUpdateTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}">申请修改此资产</button>` : ""}
            ${canShareHub ? `<button class="sm primary" data-do="shareToHub" data-kind="${esc(a.kind)}" data-title="${esc(a.title)}" data-slug="${esc(a.slug)}" data-desc="${esc(a.description || "")}" data-tags="${esc((a.tags || []).join(" "))}" data-aid="${esc(a.id)}" data-src="${teamId ? "team" : "personal"}" data-wid="${esc(workspaceId)}" data-tid="${esc(teamId)}">分享到学校公共区</button>` : ""}
          </div>
        </div>`
      )
      .join("");
  }

  function renderPage() {
    if (!state.page) return;
    fitSurface();
    if (!surface.isConnected) document.body.append(surface);
    surfaceRoot.replaceChildren();
    sheet(surfaceRoot, styleCss);
    const area = document.createElement("section");
    area.id = "collabPanel";
    area.className = "page";
    surfaceRoot.append(area);

    const topBar = `<div class="row"><button class="plain" data-do="closePage">← 回到工作区对话</button><div class="grow"></div>${state.page !== "hub" ? '<button class="sm" data-do="openHub">学校公共区</button>' : ""}</div>`;

    if (state.page === "wsAssets") {
      const ws = state.workspaces.find((w) => w.id === state.wsAssetsWsId) || activeWorkspace();
      if (!ws) {
        area.innerHTML = `${topBar}<h1>工作区资产</h1><div class="note">未找到工作区。</div>`;
      } else {
        const isTeam = ws.scope === "team";
        const filtered = state.wsAssetsList.filter((a) => !state.wsAssetsKind || a.kind === state.wsAssetsKind);
        const teams = state.me?.teams || [];
        area.innerHTML = `
          ${topBar}
          <div class="row wrap">
            <h1 class="grow" style="margin-bottom:4px">${esc(ws.name)}</h1>
            <span class="badge ${isTeam ? "ok" : ""}">${isTeam ? `团队工作区 · ${esc(ws.teamName)}` : "个人工作区"}</span>
          </div>
          <small>本地目录：<code>${esc(ws.dir)}</code>${isTeam ? ` · 已同步版本 rev ${ws.syncedRevision || 0}${ws.syncedAt ? `（${fmtTime(ws.syncedAt)}）` : ""}` : ""}</small>
          <div class="row wrap" style="margin:12px 0">
            <button class="primary" data-do="switchWs" data-wid="${esc(ws.id)}">进入此工作区对话</button>
            <button data-do="openFolder" data-dir="${esc(ws.dir)}">打开本地文件夹</button>
            ${
              isTeam
                ? `<button data-do="forceSyncWs" data-wid="${esc(ws.id)}">立即同步团队最新资产</button>
                   <button data-do="openTeamDetail" data-tid="${esc(ws.teamId)}">管理所属团队</button>
                   <button data-do="openSubmitTeamAsset" data-tid="${esc(ws.teamId)}">向管理员申请上传</button>`
                : `<button class="primary" data-do="openNewPersonalAsset" data-wid="${esc(ws.id)}">＋ 新建 Skill / 工作流 / 规范 / 文档</button>
                   <button data-do="openHub">从学校公共区下载</button>`
            }
            ${state.workspaces.length > 1 ? `<button class="plain danger" data-do="removeWs" data-wid="${esc(ws.id)}">移出列表</button>` : ""}
          </div>
          <div class="note">
            ${
              isTeam
                ? "团队资产会自动同步到本目录的 <code>.agents/skills/</code>、<code>.cocollab/</code> 与 <code>AGENTS.md</code> 受管区块中，模型开箱生效，绝不覆盖你自己的本地业务文件。"
                : "你在此处创建或从学校公共区下载的资产会自动写入本工作区的 <code>.agents/skills/</code>、<code>.cocollab/</code> 与 <code>AGENTS.md</code>，对话时自动生效。"
            }
          </div>
          <div class="chip-bar">
            ${["", "skill", "workflow", "rule", "doc"]
              .map(
                (k) =>
                  `<button class="chip ${state.wsAssetsKind === k ? "active" : ""}" data-do="wsKind" data-kind="${k}">${k ? KIND_LABELS[k] : "全部"} (${k ? state.wsAssetsList.filter((a) => a.kind === k).length : state.wsAssetsList.length})</button>`
              )
              .join("")}
          </div>
          ${renderAssetCards(filtered, {
            editable: !isTeam,
            canShareHub: !isTeam,
            canSubmitTeam: !isTeam && teams.length > 0,
            canDeleteTeam: false,
            workspaceId: ws.id,
          })}
        `;
      }
    } else if (state.page === "teamDetail") {
      const t = state.teamDetail;
      if (!t) {
        area.innerHTML = `${topBar}<h1>团队空间</h1><div class="note">正在加载团队详情…</div>`;
      } else {
        const pendingSubs = (t.submissions || []).filter((s) => s.status === "pending");
        const pendingJoins = t.joinRequests || [];
        const myTeamWs = state.workspaces.filter((w) => w.scope === "team" && w.teamId === t.id);
        let tabBody = "";
        if (state.teamTab === "assets") {
          const list = (t.assets || []).filter((a) => !state.teamAssetKind || a.kind === state.teamAssetKind);
          tabBody = `
            <div class="row wrap" style="margin-bottom:8px">
              <div class="chip-bar grow" style="margin:0">
                ${["", "skill", "workflow", "rule", "doc"]
                  .map(
                    (k) =>
                      `<button class="chip ${state.teamAssetKind === k ? "active" : ""}" data-do="teamAssetKind" data-kind="${k}">${k ? KIND_LABELS[k] : "全部"} (${k ? (t.assets || []).filter((a) => a.kind === k).length : (t.assets || []).length})</button>`
                  )
                  .join("")}
              </div>
              ${
                t.isAdmin
                  ? `<button class="primary" data-do="openNewTeamAsset" data-tid="${esc(t.id)}">＋ 直接发布团队资产</button>`
                  : `<button class="primary" data-do="openSubmitTeamAsset" data-tid="${esc(t.id)}">＋ 向管理员申请上传</button>`
              }
            </div>
            ${renderAssetCards(list, {
              editable: false,
              canShareHub: t.isAdmin,
              canSubmitTeam: false,
              canDeleteTeam: t.isAdmin,
              teamId: t.id,
            })}
          `;
        } else if (state.teamTab === "workspaces") {
          tabBody = `
            <div class="row wrap" style="margin-bottom:10px">
              <p class="grow" style="margin:0">在该团队下创建的本地工作区会自动同步全队最新的 Skills、工作流、规范与文档。</p>
              <button class="primary" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}">＋ 新建团队工作区</button>
            </div>
            ${
              myTeamWs.length === 0
                ? '<div class="note">你还没有在这个团队下创建本地工作区，点击右上角即可新建并自动同步。</div>'
                : myTeamWs
                    .map(
                      (w) => `<div class="card white">
                        <div class="row wrap">
                          <strong class="grow">${esc(w.name)}</strong>
                          <span class="badge ${(w.syncedRevision || 0) >= (t.revision || 1) ? "ok" : "warn"}">${(w.syncedRevision || 0) >= (t.revision || 1) ? `已同步 rev ${w.syncedRevision}` : `待同步（本地 rev ${w.syncedRevision || 0} → 最新 rev ${t.revision}）`}</span>
                        </div>
                        <small>本地目录：<code>${esc(w.dir)}</code></small>
                        <div class="row wrap" style="margin-top:8px">
                          <button class="primary sm" data-do="switchWs" data-wid="${esc(w.id)}">进入工作</button>
                          <button class="sm" data-do="forceSyncWs" data-wid="${esc(w.id)}">立即同步</button>
                          <button class="sm" data-do="openWsAssets" data-wid="${esc(w.id)}">查看已同步资产</button>
                          <button class="sm" data-do="openFolder" data-dir="${esc(w.dir)}">打开文件夹</button>
                        </div>
                      </div>`
                    )
                    .join("")
            }
          `;
        } else if (state.teamTab === "submissions") {
          const subs = t.submissions || [];
          tabBody = `
            <div class="row wrap" style="margin-bottom:10px">
              <p class="grow" style="margin:0">${t.isAdmin ? "审批团队成员提交的 Skill / 工作流 / 规范 / 文档，通过后将自动入库并推送给所有团队工作区。" : "查看你向团队管理员提交的上传与修改申请进度。"}</p>
              <button class="primary" data-do="openSubmitTeamAsset" data-tid="${esc(t.id)}">＋ 申请上传资产</button>
            </div>
            ${
              subs.length === 0
                ? '<div class="note">暂无上传申请记录。</div>'
                : subs
                    .map((s) => {
                      const stBadge =
                        s.status === "approved"
                          ? '<span class="badge ok">已通过并入库</span>'
                          : s.status === "rejected"
                            ? '<span class="badge err">已驳回</span>'
                            : '<span class="badge warn">待管理员审核</span>';
                      return `<div class="card white">
                        <div class="row wrap">
                          <span class="${KIND_BADGE[s.kind] || "badge"}">${KIND_LABELS[s.kind] || s.kind}</span>
                          <strong class="grow">${esc(s.title)}</strong>
                          ${stBadge}
                        </div>
                        <small>提交人：${esc(s.submitterName)} · ${fmtTime(s.createdAt)}${s.note ? ` · 说明：${esc(s.note)}` : ""}</small>
                        ${s.reviewNote ? `<small>审核意见（${esc(s.reviewedBy || "管理员")}）：${esc(s.reviewNote)}</small>` : ""}
                        <details>
                          <summary style="cursor:pointer;color:#3d6094;font-size:12.5px">查看申请的完整内容</summary>
                          <div class="code-box">${esc(s.content)}</div>
                        </details>
                        ${
                          t.isAdmin && s.status === "pending"
                            ? `<div class="row wrap" style="margin-top:10px">
                                <button class="primary sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="approve">通过并同步全队</button>
                                <button class="danger sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="reject">驳回</button>
                              </div>`
                            : ""
                        }
                      </div>`;
                    })
                    .join("")
            }
          `;
        } else if (state.teamTab === "members") {
          tabBody = `
            ${
              t.isAdmin
                ? `<div class="card">
                    <h3 style="margin-top:0">团队邀请码（成员输入即可直接加入）</h3>
                    <div class="invite-box">
                      <span class="invite-code grow">${esc(t.inviteCode || "")}</span>
                      <button class="sm primary" data-do="copyInvite" data-code="${esc(t.inviteCode || "")}">复制邀请码</button>
                      <button class="sm" data-do="resetInvite" data-tid="${esc(t.id)}">重置邀请码</button>
                    </div>
                  </div>
                  <h3>待审核加入申请（${pendingJoins.length}）</h3>
                  ${
                    pendingJoins.length === 0
                      ? '<small>暂无待处理的加入申请。</small>'
                      : pendingJoins
                          .map(
                            (r) => `<div class="card white row wrap">
                              <div class="grow">
                                <strong>${esc(r.displayName)}</strong>
                                <small>${fmtTime(r.createdAt)}${r.message ? ` · 留言：${esc(r.message)}` : ""}</small>
                              </div>
                              <button class="primary sm" data-do="reviewJoin" data-tid="${esc(t.id)}" data-rid="${esc(r.id)}" data-dec="approve">同意加入</button>
                              <button class="danger sm" data-do="reviewJoin" data-tid="${esc(t.id)}" data-rid="${esc(r.id)}" data-dec="reject">拒绝</button>
                            </div>`
                          )
                          .join("")
                  }`
                : ""
            }
            <h3>团队成员（${(t.members || []).length}）</h3>
            ${(t.members || [])
              .map(
                (m) => `<div class="card white row wrap">
                  <div class="grow">
                    <strong>${esc(m.displayName)}</strong>
                    <small>加入于 ${fmtTime(m.joinedAt)}</small>
                  </div>
                  <span class="badge ${m.role === "owner" ? "ok" : m.role === "admin" ? "" : "muted"}">${m.role === "owner" ? "创建者" : m.role === "admin" ? "管理员" : "成员"}</span>
                  ${
                    t.role === "owner" && m.role !== "owner"
                      ? `<button class="sm" data-do="setRole" data-tid="${esc(t.id)}" data-uid="${esc(m.uid)}" data-role="${m.role === "admin" ? "member" : "admin"}">${m.role === "admin" ? "撤销管理员" : "设为管理员"}</button>
                         <button class="sm danger" data-do="setRole" data-tid="${esc(t.id)}" data-uid="${esc(m.uid)}" data-role="remove">移出</button>`
                      : ""
                  }
                </div>`
              )
              .join("")}
            ${t.role !== "owner" ? `<button class="danger sm" style="margin-top:12px" data-do="leaveTeam" data-tid="${esc(t.id)}">退出此团队</button>` : ""}
          `;
        }

        area.innerHTML = `
          ${topBar}
          <div class="row wrap">
            <h1 class="grow" style="margin-bottom:4px">${esc(t.name)}</h1>
            <span class="badge ${t.isAdmin ? "ok" : "muted"}">${t.role === "owner" ? "团队创建者" : t.isAdmin ? "团队管理员" : "团队成员"}</span>
            <span class="badge">版本 rev ${t.revision || 1}</span>
          </div>
          <small>${[t.school, t.description].filter(Boolean).join(" · ") || "共用 Skills、工作流、规范与文档"}</small>
          <div class="row wrap" style="margin-top:10px">
            <button class="primary" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}">＋ 在此团队下新建工作区</button>
            <button data-do="refreshTeam" data-tid="${esc(t.id)}">刷新团队</button>
          </div>
          <div class="tabs">
            <button class="${state.teamTab === "assets" ? "active" : ""}" data-do="teamTab" data-tab="assets">团队资产库 (${(t.assets || []).length})</button>
            <button class="${state.teamTab === "workspaces" ? "active" : ""}" data-do="teamTab" data-tab="workspaces">团队工作区 (${myTeamWs.length})</button>
            <button class="${state.teamTab === "submissions" ? "active" : ""}" data-do="teamTab" data-tab="submissions">上传审核 ${pendingSubs.length ? `<span class="dot-count">${pendingSubs.length}</span>` : ""}</button>
            <button class="${state.teamTab === "members" ? "active" : ""}" data-do="teamTab" data-tab="members">成员与加入 ${pendingJoins.length ? `<span class="dot-count">${pendingJoins.length}</span>` : ""}</button>
          </div>
          ${tabBody}
        `;
      }
    } else if (state.page === "teamsJoin") {
      area.innerHTML = `
        ${topBar}
        <h1>创建或加入团队</h1>
        <small>在团队里统一维护 Skills、工作流、规范与文档；成员创建团队工作区即可自动同步。</small>
        <div class="tabs">
          <button class="${state.joinTab === "code" ? "active" : ""}" data-do="joinTab" data-tab="code">邀请码直进</button>
          <button class="${state.joinTab === "search" ? "active" : ""}" data-do="joinTab" data-tab="search">搜索团队申请加入</button>
          <button class="${state.joinTab === "create" ? "active" : ""}" data-do="joinTab" data-tab="create">创建新团队</button>
        </div>
        ${
          state.joinTab === "code"
            ? `<div class="card white">
                <label class="field">团队 8 位邀请码<input id="inpInviteCode" maxlength="16" placeholder="例如：A7K9P2QX" style="text-transform:uppercase;font-family:Consolas,monospace"></label>
                <button class="primary" data-do="doJoinCode">立即加入团队</button>
              </div>`
            : state.joinTab === "search"
              ? `<div class="row">
                  <input class="grow" id="inpDiscoverQ" type="search" value="${esc(state.discoverQ)}" placeholder="搜索团队名称、学校或简介…">
                  <button class="primary" data-do="doDiscover">搜索</button>
                </div>
                ${state.discoverLoading ? '<div class="note">搜索中…</div>' : ""}
                ${
                  !state.discoverLoading && state.discoverList.length === 0
                    ? '<div class="note">未找到可搜索加入的团队。你可以向管理员索要邀请码，或自己创建一个团队。</div>'
                    : state.discoverList
                        .map(
                          (t) => `<div class="card white row wrap">
                            <div class="grow">
                              <strong>${esc(t.name)}</strong> ${t.school ? `<span class="badge muted">${esc(t.school)}</span>` : ""}
                              <small>${esc(t.description || "暂无简介")} · ${t.memberCount} 人 · ${t.assetCount} 份共享资产</small>
                            </div>
                            ${
                              t.joined
                                ? `<button class="sm" data-do="openTeamDetail" data-tid="${esc(t.id)}">已加入 · 进入</button>`
                                : t.joinPending
                                  ? '<span class="badge warn">已申请，待审批</span>'
                                  : `<button class="primary sm" data-do="doJoinReq" data-tid="${esc(t.id)}">申请加入</button>`
                            }
                          </div>`
                        )
                        .join("")
                }`
              : `<div class="card white">
                  <label class="field">团队名称<input id="inpTeamName" maxlength="60" placeholder="例如：数学建模竞赛队 / 软件工程第三组"></label>
                  <label class="field">所属学校（选填）<input id="inpTeamSchool" maxlength="40" value="${esc(state.me?.user?.school || "")}" placeholder="例如：青岛理工大学"></label>
                  <label class="field">团队简介（选填）<textarea id="inpTeamDesc" rows="3" maxlength="300" placeholder="说明团队方向以及计划共用的 Skills / 规范…"></textarea></label>
                  <label class="row" style="margin:10px 0"><input type="checkbox" id="chkDiscoverable" checked><span>允许同学通过团队名称搜索并提交加入申请（同时支持邀请码直进）</span></label>
                  <button class="primary" data-do="doCreateTeam">创建团队</button>
                </div>`
        }
      `;
      const qInp = area.querySelector("#inpDiscoverQ");
      if (qInp) qInp.onkeydown = (e) => { if (e.key === "Enter") { state.discoverQ = qInp.value; loadDiscoverTeams(); } };
    } else if (state.page === "hub") {
      if (state.hubDetail) {
        const a = state.hubDetail;
        const personalWs = state.workspaces.filter((w) => w.scope === "personal");
        const myTeams = state.me?.teams || [];
        const isAuthor = state.me?.user?.uid && String(a.authorUid) === String(state.me.user.uid);
        area.innerHTML = `
          ${topBar}
          <div class="row wrap" style="margin-top:8px">
            <button class="plain" data-do="hubBack">← 返回公共区列表</button>
            <span class="${KIND_BADGE[a.kind] || "badge"}">${KIND_LABELS[a.kind] || a.kind}</span>
            ${a.school ? `<span class="badge muted">${esc(a.school)}</span>` : ""}
            <span class="badge ok">已下载 ${a.downloadCount || 0} 次</span>
          </div>
          <h1>${esc(a.title)}</h1>
          <small>分享者：${esc(a.authorName)}${a.sourceTeamName ? ` · 来自团队「${esc(a.sourceTeamName)}」` : ""} · 标识：<code>${esc(a.slug)}</code> · ${fmtTime(a.createdAt)}</small>
          ${a.description ? `<p>${esc(a.description)}</p>` : ""}
          ${a.tags?.length ? `<div class="chip-bar">${a.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}

          <div class="dl-box">
            <h3 style="margin-top:0">一键下载并安装到工作区</h3>
            <div class="grid2">
              <div class="card white" style="margin:0">
                <strong style="font-size:13.5px">下载到我的个人工作区</strong>
                <small>自动写入该工作区的 <code>.agents/skills/</code> / <code>AGENTS.md</code> / <code>.cocollab/</code>，立即生效</small>
                <select id="selDlPersonal" class="wide">
                  ${personalWs.map((w) => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}
                </select>
                <button class="primary wide" data-do="hubDlPersonal" data-hid="${esc(a.id)}" ${personalWs.length ? "" : "disabled"}>下载到该个人工作区</button>
              </div>
              <div class="card white" style="margin:0">
                <strong style="font-size:13.5px">下载到我管理的团队</strong>
                <small>管理员直接入库并自动同步全队工作区；普通成员将自动提交申请给团队管理员审批</small>
                ${
                  myTeams.length
                    ? `<select id="selDlTeam" class="wide">
                        ${myTeams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}（${t.isAdmin ? "管理员·直装" : "成员·申请引入"}）</option>`).join("")}
                      </select>
                      <button class="primary wide" data-do="hubDlTeam" data-hid="${esc(a.id)}">下载 / 申请引入到团队</button>`
                    : '<small style="margin-top:10px">你还没有加入团队，可在左侧「团队」中创建或加入。</small>'
                }
              </div>
            </div>
          </div>

          <h3>完整 Markdown 内容</h3>
          <div class="code-box" style="max-height:none">${esc(a.content)}</div>
          <div class="row wrap" style="margin-top:10px">
            ${isAuthor ? `<button class="danger sm" data-do="hubRevoke" data-hid="${esc(a.id)}">撤回我的分享</button>` : ""}
            <button class="plain danger sm" data-do="hubReport" data-hid="${esc(a.id)}">举报不当内容</button>
          </div>
        `;
      } else {
        const schools = state.hubFacets?.schools || [];
        const mySchool = state.me?.user?.school || "";
        const allSchools = [...new Set([mySchool, ...schools.map((s) => s.name)].filter(Boolean))];
        area.innerHTML = `
          ${topBar}
          <div class="row wrap">
            <div class="grow">
              <h1 style="margin-bottom:4px">全校公共资源区</h1>
              <small>浏览全校同学与团队公开分享的 Skills、工作流、规范与文档，一键下载到你的个人工作区或管理的团队。</small>
            </div>
            <button data-do="refreshHub" ${state.hubLoading ? "disabled" : ""}>${state.hubLoading ? "加载中…" : "刷新"}</button>
            <button class="primary" data-do="openPublishHub">＋ 发布到公共区</button>
          </div>

          <div class="row" style="margin-top:10px">
            <input class="grow" id="inpHubQ" type="search" value="${esc(state.hubQ)}" placeholder="搜索 Skill、工作流、规范、文档或标签…">
            <button class="primary" data-do="hubSearch">搜索</button>
          </div>

          <div class="chip-bar">
            <button class="chip ${!state.hubSchool ? "active" : ""}" data-do="hubSchool" data-school="">全站</button>
            ${allSchools
              .map((sc) => {
                const cnt = schools.find((x) => x.name === sc)?.count;
                return `<button class="chip ${state.hubSchool === sc ? "active" : ""}" data-do="hubSchool" data-school="${esc(sc)}">${esc(sc)}${cnt != null ? ` (${cnt})` : ""}</button>`;
              })
              .join("")}
          </div>

          <div class="chip-bar">
            ${["", "skill", "workflow", "rule", "doc"]
              .map((k) => `<button class="chip ${state.hubKind === k ? "active" : ""}" data-do="hubKind" data-kind="${k}">${k ? KIND_LABELS[k] : "全部类型"}</button>`)
              .join("")}
            <span style="width:12px"></span>
            <button class="chip ${state.hubSort === "latest" ? "active" : ""}" data-do="hubSort" data-sort="latest">最新发布</button>
            <button class="chip ${state.hubSort === "popular" ? "active" : ""}" data-do="hubSort" data-sort="popular">最多下载</button>
          </div>

          ${state.hubError ? `<div class="note err">${esc(state.hubError)}</div>` : ""}
          ${
            !state.hubLoading && !state.hubError && state.hubItems.length === 0
              ? `<div class="note">${state.hubSchool || state.hubQ || state.hubKind ? "当前筛选条件下还没有公开资源，可切换到「全站」或发布第一份！" : "全校公共资源区目前还没有内容。所有资产均由真实同学与团队自愿分享，欢迎点击右上角发布第一份 Skill / 工作流 / 规范 / 文档。"}</div>`
              : `<div class="grid2">${state.hubItems
                  .map(
                    (it) => `<div class="card white" style="margin:0;display:flex;flex-direction:column;gap:6px">
                      <div class="row wrap">
                        <span class="${KIND_BADGE[it.kind] || "badge"}">${KIND_LABELS[it.kind] || it.kind}</span>
                        <strong class="grow clip">${esc(it.title)}</strong>
                        ${it.downloadCount ? `<span class="badge ok">↓ ${it.downloadCount}</span>` : ""}
                      </div>
                      <small>${[it.school, it.authorName, it.sourceTeamName ? `团队:${it.sourceTeamName}` : ""].filter(Boolean).join(" · ")}</small>
                      <p style="font-size:13px;margin:2px 0;flex:1">${esc(it.description || it.excerpt)}</p>
                      ${it.tags?.length ? `<div class="chip-bar" style="margin:0">${it.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}
                      <div class="row" style="margin-top:6px">
                        <button class="primary sm grow" data-do="hubOpen" data-hid="${esc(it.id)}">查看详情并下载</button>
                      </div>
                    </div>`
                  )
                  .join("")}</div>`
          }
        `;
        const hq = area.querySelector("#inpHubQ");
        if (hq) hq.onkeydown = (e) => { if (e.key === "Enter") { state.hubQ = hq.value; loadHub(); } };
      }
    } else if (state.page === "createWs") {
      const isTeam = state.createWsScope === "team";
      area.innerHTML = `
        ${topBar}
        <h1>${isTeam ? `在「${esc(state.createWsTeamName)}」下新建团队工作区` : "新建个人工作区"}</h1>
        <small>${isTeam ? "创建后会自动拉取并同步该团队的全部 Skills、工作流、规范与文档到此目录。" : "每个个人工作区对应一个独立本地文件夹，可自由安装自己的 Skills 与文档。"}</small>
        <div class="card white">
          <label class="field">工作区名称<input id="inpWsName" maxlength="60" placeholder="${isTeam ? "例如：国赛建模-正式工作区" : "例如：毕业设计 / 算法练习"}"></label>
          <label class="field">本地目录（留空则自动在 Documents/Cocollab/workspaces 下创建）
            <div class="row" style="margin-top:5px">
              <input class="grow" id="inpWsDir" style="margin-top:0" value="${esc(state.createWsCustomDir)}" placeholder="默认自动创建独立目录，或点右侧选择已有文件夹">
              <button type="button" data-do="pickWsDir">选择文件夹…</button>
            </div>
          </label>
          <div class="row" style="margin-top:14px">
            <button class="primary" data-do="doCreateWs">${isTeam ? "创建并自动同步团队资产" : "创建个人工作区"}</button>
            <button data-do="closePage">取消</button>
          </div>
        </div>
      `;
    } else if (state.page === "assetEditor" && state.editor) {
      const ed = state.editor;
      const a = ed.asset || {};
      const teams = state.me?.teams || [];
      const heading =
        ed.mode === "personal"
          ? a.id ? "编辑个人工作区资产" : "新建个人工作区资产"
          : ed.mode === "team_direct"
            ? a.id ? `更新团队资产 · ${ed.teamName}` : `发布团队共享资产 · ${ed.teamName}`
            : ed.mode === "team_submit"
              ? `向团队管理员申请上传`
              : "发布到全校公共资源区";
      area.innerHTML = `
        ${topBar}
        <h1>${esc(heading)}</h1>
        <small>${
          ed.mode === "team_submit"
            ? "提交后由团队管理员审核，通过后将自动入库并同步到该团队下的所有本地工作区。"
            : ed.mode === "hub_publish"
              ? "公开发布后，本校及全站同学均可浏览并一键下载到个人工作区或团队。请确保不含个人隐私或敏感密钥。"
              : "支持标准 Markdown。Skill 自动写入 .agents/skills/，规范自动注入 AGENTS.md，工作流与文档写入 .cocollab/。"
        }</small>
        <div class="card white">
          ${
            ed.mode === "team_submit" && !ed.teamId
              ? `<label class="field">目标团队<select id="edTeamId">${teams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>`
              : ""
          }
          <div class="grid2">
            <label class="field" style="margin:0">资产类型
              <select id="edKind" ${a.id ? "disabled" : ""}>
                <option value="skill" ${a.kind === "skill" ? "selected" : ""}>Skill（技能 · SKILL.md）</option>
                <option value="workflow" ${a.kind === "workflow" ? "selected" : ""}>工作流（Workflow）</option>
                <option value="rule" ${a.kind === "rule" ? "selected" : ""}>规范（Rule · 注入 AGENTS.md）</option>
                <option value="doc" ${a.kind === "doc" ? "selected" : ""}>文档（Doc · 团队参考资料）</option>
              </select>
            </label>
            <label class="field" style="margin:0">英文/短标识 slug（选填，用于文件名）
              <input id="edSlug" maxlength="48" value="${esc(a.slug || "")}" placeholder="例如：latex-check">
            </label>
          </div>
          <label class="field">标题<input id="edTitle" maxlength="80" value="${esc(a.title || "")}" placeholder="例如：实验报告 LaTeX 排版检查 Skill"></label>
          ${
            ed.mode === "hub_publish"
              ? `<label class="field">所属学校（用于全校公共区分区）<input id="edSchool" maxlength="40" value="${esc(ed.school || state.me?.user?.school || "")}" placeholder="例如：青岛理工大学"></label>`
              : ""
          }
          <label class="field">一句话说明（选填）<input id="edDesc" maxlength="240" value="${esc(a.description || "")}" placeholder="说明适用场景与核心能力"></label>
          <label class="field">标签（选填，空格分隔，最多 5 个）<input id="edTags" maxlength="80" value="${esc(Array.isArray(a.tags) ? a.tags.join(" ") : a.tags || "")}" placeholder="例如：论文 LaTeX 检查"></label>
          <label class="field">Markdown 正文内容<textarea id="edContent" rows="12" placeholder="编写 Skill 指令、工作流步骤、团队规范或文档正文…">${esc(a.content || "")}</textarea></label>
          ${
            ed.mode === "team_submit"
              ? `<label class="field">给团队管理员的申请说明（选填）<input id="edNote" maxlength="240" placeholder="说明这份资产解决了什么问题，便于管理员审核"></label>`
              : ""
          }
          ${
            ed.mode === "hub_publish"
              ? `<label class="row" style="margin:10px 0"><input type="checkbox" id="edPrivacy"><span>我已确认内容不含学号、密钥、隐私信息，并同意公开发布到全校公共资源区</span></label>`
              : ""
          }
          <div class="row wrap" style="margin-top:12px">
            <button class="primary" data-do="doSaveEditor">${
              ed.mode === "team_submit"
                ? "提交给管理员审核"
                : ed.mode === "hub_publish"
                  ? "公开发布到公共区"
                  : ed.mode === "team_direct"
                    ? "保存并同步给全团队"
                    : "保存到个人工作区"
            }</button>
            <button data-do="cancelEditor">取消</button>
          </div>
        </div>
      `;
    } else if (state.page === "profile") {
      area.innerHTML = `
        ${topBar}
        <h1>个人与学校设置</h1>
        <small>设置学校后，进入全校公共资源区和创建团队时会自动关联你的学校（仅用于组织和发现内容，可随时更改）。</small>
        <div class="card white">
          <label class="field">显示昵称<input id="inpProfName" maxlength="40" value="${esc(state.me?.user?.displayName || "")}" placeholder="在团队与公共区展示的名称"></label>
          <label class="field">所在学校<input id="inpProfSchool" maxlength="40" value="${esc(state.me?.user?.school || "")}" placeholder="例如：青岛理工大学"></label>
          <button class="primary" data-do="doSaveProfile">保存设置</button>
        </div>
      `;
    }

    area.onclick = handleAction;
  }

  // ---- Unified Action Dispatcher ----
  async function handleAction(e) {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.do;
    try {
      switch (act) {
        case "closePage":
          closePage();
          return;
        case "sideMode":
          state.sidebarMode = b.dataset.mode === "team" ? "team" : "personal";
          renderNav();
          if (state.sidebarMode === "team") refreshMe();
          return;
        case "openChat":
          closePage();
          document.dispatchEvent(new CustomEvent("collab:openSession", { detail: JSON.stringify({ id: b.dataset.sid }) }));
          return;
        case "switchWs": {
          const ws = state.workspaces.find((w) => w.id === b.dataset.wid);
          if (ws) await activateWorkspace(ws, false);
          return;
        }
        case "openWsAssets":
          state.wsAssetsKind = "";
          state.wsAssetsWsId = b.dataset.wid;
          showPage("wsAssets");
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        case "wsKind":
          state.wsAssetsKind = b.dataset.kind || "";
          renderPage();
          return;
        case "openFolder":
          await call("openFolder", { dir: b.dataset.dir });
          return;
        case "forceSyncWs": {
          b.disabled = true;
          const res = await call("syncTeamWorkspace", { workspaceId: b.dataset.wid, force: true });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          const idx = state.workspaces.findIndex((w) => w.id === b.dataset.wid);
          if (idx >= 0 && res.data?.workspace) state.workspaces[idx] = res.data.workspace;
          notice(`同步成功：rev ${res.data.revision}（共 ${res.data.assetCount ?? ""} 份资产已写入工作区）`);
          renderNav();
          if (state.page === "wsAssets") await loadWorkspaceAssets(b.dataset.wid);
          if (state.page === "teamDetail") renderPage();
          return;
        }
        case "removeWs": {
          if (!confirm("仅从 Cocollab 列表移出，不会删除本地磁盘上的任何文件，确认移出？")) return;
          const res = await call("removeWorkspace", { workspaceId: b.dataset.wid });
          if (res?.error) return notice(res.error);
          state.workspaces = res.data.workspaces;
          state.activeWorkspaceId = res.data.activeWorkspaceId;
          closePage();
          notice("已从工作区列表移出");
          return;
        }
        case "openCreatePersonalWs":
          state.createWsScope = "personal";
          state.createWsTeamId = "";
          state.createWsTeamName = "";
          state.createWsCustomDir = "";
          showPage("createWs");
          return;
        case "openCreateTeamWs":
          state.createWsScope = "team";
          state.createWsTeamId = b.dataset.tid;
          state.createWsTeamName = b.dataset.tname || "团队";
          state.createWsCustomDir = "";
          showPage("createWs");
          return;
        case "pickWsDir": {
          const res = await call("pickFolder");
          if (res?.dir) {
            state.createWsCustomDir = res.dir;
            renderPage();
          }
          return;
        }
        case "doCreateWs": {
          const area = b.closest(".page");
          const name = area.querySelector("#inpWsName")?.value.trim() || "";
          const customDir = area.querySelector("#inpWsDir")?.value.trim() || "";
          if (!name) return notice("请填写工作区名称");
          b.disabled = true;
          const res =
            state.createWsScope === "team"
              ? await call("createTeamWorkspace", {
                  teamId: state.createWsTeamId,
                  teamName: state.createWsTeamName,
                  name,
                  customDir,
                })
              : await call("createPersonalWorkspace", { name, customDir });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          state.workspaces = res.data.workspaces;
          const ws = res.data.workspace;
          state.activeWorkspaceId = ws.id;
          state.sidebarMode = ws.scope === "team" ? "team" : "personal";
          closePage();
          openDshWorkspace(ws, true);
          notice(
            ws.scope === "team"
              ? `团队工作区「${ws.name}」已创建并自动同步团队资产（rev ${ws.syncedRevision}）`
              : `个人工作区「${ws.name}」已创建`
          );
          return;
        }
        case "openTeamDetail":
          state.teamDetail = null;
          state.teamTab = "assets";
          state.teamAssetKind = "";
          showPage("teamDetail");
          await loadTeamDetail(b.dataset.tid);
          return;
        case "refreshTeam":
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        case "teamTab":
          state.teamTab = b.dataset.tab;
          renderPage();
          return;
        case "teamAssetKind":
          state.teamAssetKind = b.dataset.kind || "";
          renderPage();
          return;
        case "openTeamsJoin":
          state.joinTab = b.dataset.jtab || "code";
          showPage("teamsJoin");
          if (state.joinTab === "search") await loadDiscoverTeams();
          return;
        case "joinTab":
          state.joinTab = b.dataset.tab;
          renderPage();
          if (state.joinTab === "search") await loadDiscoverTeams();
          return;
        case "doDiscover": {
          state.discoverQ = b.closest(".page").querySelector("#inpDiscoverQ")?.value.trim() || "";
          await loadDiscoverTeams();
          return;
        }
        case "doJoinCode": {
          const code = b.closest(".page").querySelector("#inpInviteCode")?.value.trim() || "";
          if (!code) return notice("请输入邀请码");
          b.disabled = true;
          const res = await call("collabJoinByCode", { inviteCode: code });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          await refreshMe();
          state.sidebarMode = "team";
          notice(`已加入团队「${res.data.team.name}」`);
          state.teamTab = "assets";
          showPage("teamDetail");
          await loadTeamDetail(res.data.team.id);
          return;
        }
        case "doJoinReq": {
          const msg = prompt("填写申请理由（选填）：", "") ?? "";
          const res = await call("collabJoinRequest", { teamId: b.dataset.tid, message: msg });
          if (res?.error) return notice(res.error);
          notice("已提交加入申请，等待团队管理员审核");
          await loadDiscoverTeams();
          return;
        }
        case "doCreateTeam": {
          const area = b.closest(".page");
          const name = area.querySelector("#inpTeamName")?.value.trim() || "";
          const school = area.querySelector("#inpTeamSchool")?.value.trim() || "";
          const description = area.querySelector("#inpTeamDesc")?.value.trim() || "";
          const discoverable = area.querySelector("#chkDiscoverable")?.checked !== false;
          if (!name) return notice("请填写团队名称");
          b.disabled = true;
          const res = await call("collabCreateTeam", { name, school, description, discoverable });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          await refreshMe();
          state.sidebarMode = "team";
          notice(`团队「${name}」已创建，邀请码：${res.data.team.inviteCode}`);
          state.teamTab = "assets";
          showPage("teamDetail");
          await loadTeamDetail(res.data.team.id);
          return;
        }
        case "copyInvite":
          try {
            await navigator.clipboard.writeText(b.dataset.code);
            notice("已复制邀请码：" + b.dataset.code);
          } catch {
            notice("邀请码：" + b.dataset.code);
          }
          return;
        case "resetInvite": {
          if (!confirm("重置后旧邀请码立即失效，确认重置？")) return;
          const res = await call("collabResetInvite", { teamId: b.dataset.tid });
          if (res?.error) return notice(res.error);
          notice("已生成新邀请码：" + res.data.inviteCode);
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "reviewJoin": {
          const res = await call("collabReviewJoin", {
            teamId: b.dataset.tid,
            reqId: b.dataset.rid,
            decision: b.dataset.dec,
          });
          if (res?.error) return notice(res.error);
          notice(b.dataset.dec === "approve" ? "已同意该同学加入团队" : "已拒绝该加入申请");
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        }
        case "setRole": {
          if (b.dataset.role === "remove" && !confirm("确认将该成员移出团队？")) return;
          const res = await call("collabSetMemberRole", {
            teamId: b.dataset.tid,
            targetUid: b.dataset.uid,
            role: b.dataset.role,
          });
          if (res?.error) return notice(res.error);
          notice("成员权限已更新");
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "leaveTeam": {
          if (!confirm("确认退出该团队？本地已有工作区文件不会被删除。")) return;
          const res = await call("collabLeaveTeam", { teamId: b.dataset.tid });
          if (res?.error) return notice(res.error);
          await refreshMe();
          closePage();
          notice("已退出团队");
          return;
        }
        case "reviewSub": {
          let reviewNote = "";
          if (b.dataset.dec === "reject") {
            reviewNote = prompt("填写驳回意见（选填）：", "") ?? "";
          }
          b.disabled = true;
          const res = await call("collabReviewSubmission", {
            teamId: b.dataset.tid,
            subId: b.dataset.sid,
            decision: b.dataset.dec,
            reviewNote,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice(
            b.dataset.dec === "approve"
              ? `已审核通过并入库（rev ${res.data.revision}），本机团队工作区已自动同步`
              : "已驳回该上传申请"
          );
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        }
        case "openNewPersonalAsset":
          state.editor = { mode: "personal", workspaceId: b.dataset.wid, asset: { kind: "skill" } };
          showPage("assetEditor");
          return;
        case "editPersonalAsset": {
          const a = state.wsAssetsList.find((x) => x.id === b.dataset.aid);
          if (!a) return;
          state.editor = { mode: "personal", workspaceId: b.dataset.wid, asset: a };
          showPage("assetEditor");
          return;
        }
        case "delPersonalAsset": {
          if (!confirm("确认从该个人工作区删除此资产？")) return;
          const res = await call("deletePersonalAsset", { workspaceId: b.dataset.wid, assetId: b.dataset.aid });
          if (res?.error) return notice(res.error);
          notice("已删除并更新工作区文件");
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        }
        case "openNewTeamAsset":
          state.editor = {
            mode: "team_direct",
            teamId: b.dataset.tid,
            teamName: state.teamDetail?.name || "团队",
            asset: { kind: "skill" },
          };
          showPage("assetEditor");
          return;
        case "editTeamAsset": {
          const a = (state.teamDetail?.assets || []).find((x) => x.id === b.dataset.aid);
          if (!a) return;
          state.editor = {
            mode: "team_direct",
            teamId: b.dataset.tid,
            teamName: state.teamDetail?.name || "团队",
            asset: a,
          };
          showPage("assetEditor");
          return;
        }
        case "delTeamAsset": {
          if (!confirm("确认从团队共享库移除此资产？所有团队工作区下次同步将自动清理对应受管文件。")) return;
          const res = await call("collabDeleteTeamAsset", { teamId: b.dataset.tid, assetId: b.dataset.aid });
          if (res?.error) return notice(res.error);
          notice("已从团队移除（rev " + res.data.revision + "）");
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "openSubmitTeamAsset":
          state.editor = { mode: "team_submit", teamId: b.dataset.tid || "", asset: { kind: "skill" } };
          showPage("assetEditor");
          return;
        case "submitUpdateTeamAsset": {
          const a = (state.teamDetail?.assets || []).find((x) => x.id === b.dataset.aid);
          if (!a) return;
          state.editor = { mode: "team_submit", teamId: b.dataset.tid, asset: { ...a, targetAssetId: a.id } };
          showPage("assetEditor");
          return;
        }
        case "submitFromPersonal": {
          const a = state.wsAssetsList.find((x) => x.id === b.dataset.aid);
          if (!a) return;
          state.editor = {
            mode: "team_submit",
            teamId: "",
            asset: { kind: a.kind, slug: a.slug, title: a.title, description: a.description, content: a.content, tags: a.tags },
          };
          showPage("assetEditor");
          return;
        }
        case "shareToHub": {
          let content = "";
          if (b.dataset.src === "team") {
            content = (state.teamDetail?.assets || []).find((x) => x.id === b.dataset.aid)?.content || "";
          } else {
            content = state.wsAssetsList.find((x) => x.id === b.dataset.aid)?.content || "";
          }
          state.editor = {
            mode: "hub_publish",
            school: state.teamDetail?.school || state.me?.user?.school || "",
            sourceTeamName: b.dataset.src === "team" ? state.teamDetail?.name || "" : "",
            asset: {
              kind: b.dataset.kind,
              slug: b.dataset.slug,
              title: b.dataset.title,
              description: b.dataset.desc,
              tags: b.dataset.tags,
              content,
            },
          };
          showPage("assetEditor");
          return;
        }
        case "openPublishHub":
          state.editor = { mode: "hub_publish", school: state.me?.user?.school || "", asset: { kind: "skill" } };
          showPage("assetEditor");
          return;
        case "cancelEditor":
          if (state.editor?.mode === "personal") {
            showPage("wsAssets");
            await loadWorkspaceAssets(state.editor.workspaceId);
          } else if (state.editor?.teamId) {
            showPage("teamDetail");
            await loadTeamDetail(state.editor.teamId);
          } else {
            showPage("hub");
            await loadHub();
          }
          return;
        case "doSaveEditor": {
          const ed = state.editor;
          const area = b.closest(".page");
          const kind = area.querySelector("#edKind")?.value || ed.asset?.kind || "skill";
          const slug = area.querySelector("#edSlug")?.value.trim() || "";
          const title = area.querySelector("#edTitle")?.value.trim() || "";
          const description = area.querySelector("#edDesc")?.value.trim() || "";
          const tags = area.querySelector("#edTags")?.value.trim() || "";
          const content = area.querySelector("#edContent")?.value.trim() || "";
          if (!title || !content) return notice("请填写标题和 Markdown 正文内容");
          b.disabled = true;
          if (ed.mode === "personal") {
            const res = await call("savePersonalAsset", {
              workspaceId: ed.workspaceId,
              asset: { id: ed.asset?.id, kind, slug, title, description, tags, content },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice("已保存到个人工作区并同步生效");
            showPage("wsAssets");
            await loadWorkspaceAssets(ed.workspaceId);
          } else if (ed.mode === "team_direct") {
            const res = await call("collabSaveTeamAsset", {
              teamId: ed.teamId,
              asset: { targetAssetId: ed.asset?.id || "", kind, slug, title, description, tags, content },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice(`已发布到团队（rev ${res.data.revision}），本机团队工作区已自动同步`);
            showPage("teamDetail");
            await loadTeamDetail(ed.teamId);
          } else if (ed.mode === "team_submit") {
            const targetTeamId = ed.teamId || area.querySelector("#edTeamId")?.value || "";
            if (!targetTeamId) {
              b.disabled = false;
              return notice("请选择目标团队");
            }
            const note = area.querySelector("#edNote")?.value.trim() || "";
            const res = await call("collabSubmitAsset", {
              teamId: targetTeamId,
              submission: {
                targetAssetId: ed.asset?.targetAssetId || "",
                kind,
                slug,
                title,
                description,
                tags,
                content,
                note,
              },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice("已提交上传申请，等待团队管理员审核");
            state.teamTab = "submissions";
            showPage("teamDetail");
            await loadTeamDetail(targetTeamId);
          } else if (ed.mode === "hub_publish") {
            if (!area.querySelector("#edPrivacy")?.checked) {
              b.disabled = false;
              return notice("请先勾选隐私与公开发布确认");
            }
            const school = area.querySelector("#edSchool")?.value.trim() || "";
            const res = await call("collabHubPublish", {
              asset: { kind, slug, title, description, tags, content, school, sourceTeamName: ed.sourceTeamName || "" },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice("已公开发布到全校公共资源区");
            state.hubDetail = null;
            showPage("hub");
            await loadHub();
          }
          return;
        }
        // ---- School Public Hub ----
        case "openHub":
          state.hubDetail = null;
          showPage("hub");
          await loadHub();
          return;
        case "refreshHub":
          await loadHub();
          return;
        case "hubSearch":
          state.hubQ = b.closest(".page").querySelector("#inpHubQ")?.value.trim() || "";
          await loadHub();
          return;
        case "hubSchool":
          state.hubSchool = b.dataset.school || "";
          await loadHub();
          return;
        case "hubKind":
          state.hubKind = b.dataset.kind || "";
          await loadHub();
          return;
        case "hubSort":
          state.hubSort = b.dataset.sort || "latest";
          await loadHub();
          return;
        case "hubBack":
          state.hubDetail = null;
          renderPage();
          return;
        case "hubOpen": {
          const res = await call("collabHubDetail", { hubId: b.dataset.hid });
          if (res?.error) return notice(res.error);
          state.hubDetail = res.data.asset;
          renderPage();
          return;
        }
        case "hubDlPersonal": {
          const wid = b.closest(".page").querySelector("#selDlPersonal")?.value;
          if (!wid) return notice("请选择目标个人工作区");
          b.disabled = true;
          const res = await call("collabHubDownloadPersonal", { hubId: b.dataset.hid, workspaceId: wid });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice(`已下载并安装到个人工作区「${res.data.workspace.name}」，可立即在对话中使用`);
          if (state.hubDetail) state.hubDetail.downloadCount = (state.hubDetail.downloadCount || 0) + 1;
          renderPage();
          return;
        }
        case "hubDlTeam": {
          const tid = b.closest(".page").querySelector("#selDlTeam")?.value;
          if (!tid) return notice("请选择目标团队");
          b.disabled = true;
          const res = await call("collabHubDownloadTeam", { hubId: b.dataset.hid, teamId: tid });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          if (res.data.mode === "team_installed") {
            notice(`已直接入库到团队（rev ${res.data.revision}），本机该团队工作区已自动同步`);
          } else {
            notice("已提交引入申请，待该团队管理员审核通过后全队生效");
          }
          if (state.hubDetail) state.hubDetail.downloadCount = res.data.downloadCount || (state.hubDetail.downloadCount || 0) + 1;
          renderPage();
          return;
        }
        case "hubRevoke": {
          if (!confirm("撤回后其他同学将无法在公共区看到此资源，确认撤回？")) return;
          const res = await call("collabHubRevoke", { hubId: b.dataset.hid });
          if (res?.error) return notice(res.error);
          notice("已从公共区撤回");
          state.hubDetail = null;
          await loadHub();
          return;
        }
        case "hubReport": {
          const reason = (prompt("请填写举报原因（如隐私泄露、侵权或不当内容）：", "") || "").trim();
          if (!reason) return;
          const res = await call("collabHubReport", { hubId: b.dataset.hid, reason });
          if (res?.error) return notice(res.error);
          notice(res.data.autoHidden ? "举报已受理，该资源已触发自动隐藏" : "已收到举报，感谢反馈");
          if (res.data.autoHidden) {
            state.hubDetail = null;
            await loadHub();
          }
          return;
        }
        case "openProfile":
          showPage("profile");
          return;
        case "doSaveProfile": {
          const area = b.closest(".page");
          const displayName = area.querySelector("#inpProfName")?.value.trim() || "";
          const school = area.querySelector("#inpProfSchool")?.value.trim() || "";
          b.disabled = true;
          const res = await call("collabSaveProfile", { displayName, school });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          await refreshMe();
          if (school) state.hubSchool = school;
          notice("个人与学校设置已保存");
          closePage();
          return;
        }
      }
    } catch (err) {
      notice(err?.message || "操作失败，请重试");
    }
  }

  navigation.onclick = handleAction;

  // ---- Mount into DSH slots ----
  async function mountControls(node) {
    const root = host(node);
    const role = node.dataset.cocollabSeat;
    const side = role === "sidebar";
    const wide = node.dataset.wide === "yes";
    root.replaceChildren();
    sheet(root, controlsCss);
    const nav = document.createElement("div");
    nav.className = side ? "nav" : "";
    const menu = document.createElement("div");
    menu.className = "menu";
    menu.popover = "auto";
    root.append(nav, menu);

    function button(key, label, run, large = wide) {
      const b = document.createElement("button");
      b.title = label;
      b.setAttribute("aria-label", label);
      b.className = large ? "" : "compact";
      b.innerHTML = icon(key, 17) + (large ? "<span>" + esc(label) + "</span>" : "");
      b.onclick = async (e) => {
        if (!e.isTrusted) return;
        try {
          await run(b);
        } catch {
          notice("操作未完成，请稍后重试");
        }
      };
      nav.append(b);
      return b;
    }

    function showPop(b) {
      const r = b.getBoundingClientRect();
      menu.showPopover();
      menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 8, r.left)) + "px";
      menu.style.top =
        Math.max(
          6,
          Math.min(innerHeight - menu.offsetHeight - 8, r.top > menu.offsetHeight + 8 ? r.top - menu.offsetHeight - 6 : r.bottom + 6)
        ) + "px";
    }

    async function popup(b) {
      const p = await call("profile");
      if (!node.isConnected) return;
      if (side) {
        menu.innerHTML =
          "<small>" +
          esc(p.name) +
          " · 账户余额</small><strong>" +
          esc(p.balance) +
          '</strong><button data-act="btnRefresh">刷新余额</button><button data-act="btnTopup">充值与兑换</button><button data-act="profile">学校与昵称设置</button><hr><button data-act="btnLogout">' +
          esc(p.logout) +
          "</button>";
      } else {
        await initData();
        const aw = activeWorkspace();
        menu.innerHTML =
          "<small>" +
          esc(aw ? (aw.scope === "team" ? `团队 · ${aw.teamName} / ${aw.name}` : `个人 · ${aw.name}`) : "工作区") +
          '</small><button data-act="wsAssets">管理当前工作区资产</button>' +
          (aw?.scope === "team" ? '<button data-act="syncNow">立即同步团队最新资产</button>' : "") +
          '<button data-act="hub">逛逛全校公共资源区</button><button data-act="teams">创建或加入团队</button><hr><small>默认生图模型</small><select aria-label="默认生图模型">' +
          p.models.map(([v, l]) => '<option value="' + esc(v) + '" ' + (v === p.image ? "selected" : "") + ">" + esc(l) + "</option>").join("") +
          "</select>";
        menu.querySelector("select").onchange = (ev) => {
          if (ev.isTrusted) call("image", { model: ev.target.value });
        };
      }
      menu.onclick = async (ev) => {
        const act = ev.target.dataset.act;
        if (!act || !ev.isTrusted) return;
        if (act === "btnRefresh") {
          await call(act);
          return popup(b);
        }
        menu.hidePopover();
        if (act === "profile") {
          showPage("profile");
          return;
        }
        if (act === "hub") {
          state.hubDetail = null;
          showPage("hub");
          await loadHub();
          return;
        }
        if (act === "teams") {
          state.joinTab = "code";
          showPage("teamsJoin");
          return;
        }
        if (act === "wsAssets") {
          const aw = activeWorkspace();
          if (aw) {
            state.wsAssetsKind = "";
            state.wsAssetsWsId = aw.id;
            showPage("wsAssets");
            await loadWorkspaceAssets(aw.id);
          }
          return;
        }
        if (act === "syncNow") {
          const aw = activeWorkspace();
          if (aw?.scope === "team") {
            const res = await call("syncTeamWorkspace", { workspaceId: aw.id, force: true });
            if (res?.error) notice(res.error);
            else notice(`团队工作区已同步至 rev ${res.data.revision}`);
          }
          return;
        }
        if (side) {
          if (act !== "btnLogout" || confirm("确认退出当前账号？")) await call(act);
        }
      };
      showPop(b);
    }

    if (role === "hero") {
      nav.style.cssText = "display:flex;gap:4px;color:#3c5d8c;font-size:12.5px";
      await initData();
      heroBtn = button(
        "folder",
        "工作区资产",
        async () => {
          await initData();
          const aw = activeWorkspace();
          if (aw) {
            state.wsAssetsKind = "";
            state.wsAssetsWsId = aw.id;
            showPage("wsAssets");
            await loadWorkspaceAssets(aw.id);
          }
        },
        true
      );
      updateHeroBadge();
    } else if (side) {
      await initData();
      const list = document.querySelector('[class$="_panelList"],[class*="_panelList "]');
      if (wide && list) {
        const box = document.createElement("div");
        box.dataset.courseLibrary = "";
        list.parentElement.querySelector("[data-course-library]")?.remove();
        box.style.gridArea = "2 / 2";
        list.style.gridArea = "5 / 2";
        list.before(box);
        const library = host(box);
        sheet(library, styleCss);
        library.append(navigation);
        new ResizeObserver(fitSurface).observe(box);
        list.style.display = "none";
      } else {
        document.querySelector("[data-course-library]")?.remove();
        if (list) {
          list.style.gridArea = "";
          list.style.display = "";
        }
        button(
          "globe",
          "学校公共区",
          async () => {
            await initData();
            state.hubDetail = null;
            showPage("hub");
            await loadHub();
          },
          false
        );
      }
      const account = button("user", "我的账号", popup);
      const syncProfile = async () => {
        const p = await call("profile");
        account.title = p.name + " · " + p.balance;
        if (wide) account.querySelector("span").textContent = p.logout === "切换账号" ? p.name : p.logout;
      };
      await syncProfile();
      const timer = setInterval(() => {
        if (!account.isConnected) clearInterval(timer);
        else syncProfile().catch(() => {});
      }, 15000);
    } else if (role === "tools") {
      button("tools", "工作区与团队设置", popup, false);
    }
  }

  document.addEventListener("cocollab:mount", ({ target }) => {
    const role = target.dataset?.cocollabSeat;
    if (role === "sidebar" || role === "tools" || role === "hero") {
      mountControls(target).catch(console.error);
    }
  });
})();
