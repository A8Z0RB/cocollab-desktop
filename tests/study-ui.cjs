const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");

const tmp = fs.mkdtempSync(path.join(app.getPath("temp"), "collab-ui-"));
app.setPath("userData", tmp);
app.disableHardwareAcceleration();

const base = path.resolve(process.argv.find((x) => x.endsWith(".asar")) || ".");
const root = path.join(base, "electron");
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const fixture = {
  username: "Alice",
  displayName: "Alice",
  gatewayOrigin: "http://127.0.0.1:1",
  apiKey: "fixture",
  groupKeys: { "free-auto": "sk-fauto1-alice" },
};
const models = {
  groups: [{ id: "free-auto", label: "免费" }],
  llm: [{ id: "free-auto", label: "免费自动", group: "free-auto" }],
  defaultLlm: "free-auto",
};

let child, chat, shell;
function quit(code) {
  child?.kill();
  app.exit(code);
}
setTimeout(() => quit(1), 140000);

async function startDsh() {
  const src = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
  const write = new Function(
    "fs",
    "path",
    "getCocollabHome",
    "agentProfile",
    "BRAND_UI_PLUGIN_ENTRY",
    "IMAGE_PLUGIN_ENTRY",
    src.slice(src.indexOf("function yamlStr"), src.indexOf('  fs.writeFileSync(path.join(profileDir')) +
      '  fs.writeFileSync(path.join(profileDir,"cordis.patch.yml"),patchYaml); } return writeDshPatch;'
  )(
    fs,
    path,
    () => tmp,
    require(path.join(root, "agent-profile.cjs")).agentProfile,
    path.join(base, "plugins/brand-cocollab-ui/index.mjs"),
    path.join(base, "plugins/brand-image-gen/index.mjs")
  );
  write({ brandName: "Cocollab", apiBaseUrl: fixture.gatewayOrigin + "/v1", models, account: fixture });
  const listener = require("node:net").createServer();
  await new Promise((r) => listener.listen(0, "127.0.0.1", r));
  const port = listener.address().port;
  await new Promise((r) => listener.close(r));
  child = require("node:child_process").spawn(
    process.execPath,
    [path.join(root, "dsh-runner.mjs"), "--profile", "web", "--port", String(port), "--host", "127.0.0.1", "--no-open"],
    {
      cwd: tmp,
      stdio: ["ignore", "pipe", "pipe", "ipc"],
      windowsHide: true,
      env: {
        ...process.env,
        DSH_HOME: tmp,
        DSH_AGENTS_HOME: tmp + "/agents",
        COCOLLAB_HOME: tmp,
        COCOLLAB_WORKSPACE_DIR: path.join(tmp, "default-ws"),
        ELECTRON_RUN_AS_NODE: "1",
        DSH_TELEMETRY_DISABLED: "1",
        YOURBRAND_API_KEY: "fixture",
        YOURBRAND_API_KEY_G1: "sk-fauto1-alice",
      },
    }
  );
  return new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => {
      const url = String(d).match(/http:\/\/127\.0\.0\.1:\d+[^\s]*/);
      if (url) resolve(url[0]);
    });
    child.stderr.on("data", (d) => console.log(String(d).slice(-240)));
    child.on("exit", () => reject(Error("DSH stopped")));
  });
}

app.whenReady().then(async () => {
  // Mock Collab API + LLM server
  const teamId = "team-math-1";
  const teamData = {
    id: teamId,
    name: "数学建模竞赛队",
    school: "青岛理工大学",
    description: "共用建模 Skills 与论文规范",
    discoverable: true,
    role: "owner",
    isAdmin: true,
    revision: 2,
    inviteCode: "QUT2026A",
    memberCount: 2,
    assetCount: 2,
    pendingApprovals: 1,
    members: [
      { uid: "101", displayName: "Alice", avatarColor: "#365d93", roleTitle: "导师 / 教师", school: "青岛理工大学", college: "建筑与城乡规划学院", major: "建筑学", grade: "教研室", bio: "指导竞赛与课题组", role: "owner", joinedAt: Date.now(), contributions: { uploaded: 2, updates: 1, reviewed: 1, totalContributions: 3 } },
      { uid: "202", displayName: "Bob", avatarColor: "#1b6a4d", roleTitle: "本科生", school: "青岛理工大学", college: "建筑与城乡规划学院", major: "建筑学", grade: "2023级", bio: "擅长 CAD 与 Rhino", role: "member", joinedAt: Date.now(), contributions: { uploaded: 0, updates: 2, reviewed: 0, totalContributions: 2 } },
    ],
    assets: [
      {
        id: "ta1",
        kind: "skill",
        slug: "latex-check",
        title: "LaTeX 公式核对",
        description: "检查公式引用",
        content: "检查全文所有公式引用和三线表。",
        tags: ["LaTeX"],
        version: 3,
        mainHeadRevisionId: "rev-ta1-v3",
        branchCount: 2,
        pendingMergeCount: 1,
        authorUid: "101",
        authorName: "Alice",
        authorAvatarColor: "#365d93",
        updatedByUid: "202",
        updatedByName: "Bob",
        updatedByAvatarColor: "#1b6a4d",
        approvedByName: "Alice",
        contributors: [
          { uid: "101", name: "Alice", avatarColor: "#365d93", role: "owner", roleTitle: "导师 / 教师", mergeCount: 2, count: 2 },
          { uid: "202", name: "Bob", avatarColor: "#1b6a4d", role: "member", roleTitle: "本科生", mergeCount: 1, count: 1 },
          { uid: "303", name: "Carol", avatarColor: "#6d4c9c", role: "member", roleTitle: "硕士生", mergeCount: 1, count: 1 },
          { uid: "404", name: "Dave", avatarColor: "#b55d2b", role: "member", roleTitle: "本科生", mergeCount: 1, count: 1 },
        ],
        updatedAt: Date.now(),
      },
      {
        id: "ta2",
        kind: "rule",
        slug: "paper-norm",
        title: "论文排版规范",
        description: "国赛标准",
        content: "所有图表必须居中且带编号。",
        tags: ["规范"],
        version: 1,
        mainHeadRevisionId: "rev-ta2-v1",
        branchCount: 0,
        pendingMergeCount: 0,
        authorUid: "101",
        authorName: "Alice",
        authorAvatarColor: "#365d93",
        updatedByUid: "101",
        updatedByName: "Alice",
        contributors: [{ uid: "101", name: "Alice", avatarColor: "#365d93", role: "owner", roleTitle: "导师 / 教师", mergeCount: 1, count: 1 }],
        updatedAt: Date.now(),
      },
    ],
    joinRequests: [],
    submissions: [
      { id: "sub1", kind: "workflow", slug: "data-clean", title: "数据清洗三步流", description: "缺失值与异常值处理", content: "1. 检查缺失\n2. 盒须图去噪", submitterName: "Bob", note: "成员申请入库", status: "pending", createdAt: Date.now() },
    ],
  };
  const hubItems = [
    { id: "hub1", kind: "skill", slug: "ppt-outline", title: "答辩 PPT 提纲生成器", school: "青岛理工大学", description: "按 5 分钟答辩节奏生成提纲", content: "根据项目成果生成 8 页答辩 PPT 提纲。", tags: ["答辩", "PPT"], authorUid: "202", authorName: "Bob", sourceTeamName: "数学建模竞赛队", excerpt: "根据项目成果生成 8 页答辩 PPT 提纲。", downloadCount: 4, createdAt: Date.now(), updatedAt: Date.now() },
  ];

  const gateway = require("node:http").createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      const u = new URL(req.url, "http://127.0.0.1");
      const ok = (data) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, data }));
      };
      if (u.pathname === "/client-api/collab/me") {
        return ok({
          user: { uid: "101", displayName: "Alice", avatarColor: "#365d93", roleTitle: "导师 / 教师", school: "青岛理工大学", college: "建筑与城乡规划学院", major: "建筑学", grade: "教研室", bio: "课题组负责人" },
          stats: { teamsCount: 1, uploaded: 2, updates: 1, reviewed: 1, totalContributions: 3, hubPublished: 0 },
          teams: [teamData],
          pendingApprovalsCount: 1,
        });
      }
      if (u.pathname === `/client-api/collab/teams/${teamId}`) {
        return ok({ team: teamData });
      }
      if (u.pathname === `/client-api/collab/teams/${teamId}/assets/ta1/branches`) {
        const a = teamData.assets[0];
        return ok({
          asset: a,
          main: {
            branchId: "main",
            headRevisionId: a.mainHeadRevisionId,
            version: a.version,
            draft: null,
            revisions: [
              { revisionId: "rev-ta1-v3", version: 3, action: "update", sourceBranchId: "br-old", authorUid: "202", authorName: "Bob", authorAvatarColor: "#1b6a4d", approvedBy: "Alice", changeNote: "合并分支：补充三线表检查", content: a.content, createdAt: Date.now() - 3600000 },
              { revisionId: "rev-ta1-v1", version: 1, action: "create", authorUid: "101", authorName: "Alice", authorAvatarColor: "#365d93", changeNote: "初版上传", content: "检查全文所有公式引用。", createdAt: Date.now() - 86400000 },
            ],
          },
          branches: [
            { id: "br-mine", assetId: "ta1", parentBranchId: "main", name: "Alice 的补充枝", ownerUid: "101", ownerName: "Alice", ownerAvatarColor: "#365d93", isMine: true, status: "active", baseMainRevisionId: "rev-ta1-v3", baseMainVersion: 3, headRevisionId: "rev-br-1", revisionCount: 1, draft: { title: a.title, description: a.description, content: a.content + "\n补充参考文献格式核对。" }, draftDirty: false, isMerged: false, isStale30d: false, behindMain: false, hasPendingMerge: false, revisions: [{ revisionId: "rev-br-1", seq: 1, note: "补充文献核对", createdAt: Date.now() }], updatedAt: Date.now() },
            { id: "br-bob", assetId: "ta1", parentBranchId: "main", name: "Bob 的公式编号枝", ownerUid: "202", ownerName: "Bob", ownerAvatarColor: "#1b6a4d", isMine: false, status: "pending_merge", baseMainRevisionId: "rev-ta1-v3", baseMainVersion: 3, headRevisionId: "rev-br-bob", revisionCount: 1, derivedFromAuthorName: "Carol", derivedFromRevisionId: "rev-carol-1", draft: { title: a.title, description: a.description, content: a.content + "\n自动校验公式编号连续性。" }, isMerged: false, isStale30d: false, behindMain: false, hasPendingMerge: true, pendingSubmissionId: "sub1", revisions: [], updatedAt: Date.now() },
            { id: "br-old", assetId: "ta1", parentBranchId: "main", name: "Bob 的三线表枝", ownerUid: "202", ownerName: "Bob", ownerAvatarColor: "#1b6a4d", isMine: false, status: "merged", baseMainRevisionId: "rev-ta1-v1", baseMainVersion: 1, headRevisionId: "rev-br-old-1", revisionCount: 1, revisions: [{ revisionId: "rev-br-old-1", seq: 1, note: "补充三线表核对规则", content: a.content, createdAt: Date.now() - 7200000 }], isMerged: true, isStale30d: false, mergedIntoRevisionId: "rev-ta1-v3", mergedAt: Date.now() - 3600000, updatedAt: Date.now() - 3600000 },
          ],
          pendingMerges: [{ id: "sub1" }],
          staleDays: 30,
        });
      }
      if (u.pathname === `/client-api/collab/teams/${teamId}/model-apis` && req.method === "GET") {
        return ok({ apis: [], limits: { teamDailyRequests: 500, memberDailyRequests: 100, teamMaxConcurrency: 4, maxOutputTokens: 4096 }, usage: null });
      }
      if (u.pathname === `/client-api/collab/teams/${teamId}/update` && req.method === "POST") {
        const parsed = body ? JSON.parse(body) : {};
        if (typeof parsed.name === "string" && parsed.name.trim()) teamData.name = parsed.name.trim();
        if (typeof parsed.school === "string") teamData.school = parsed.school.trim();
        if (typeof parsed.description === "string") teamData.description = parsed.description.trim();
        if (typeof parsed.discoverable === "boolean") teamData.discoverable = parsed.discoverable;
        return ok({ team: teamData });
      }
      if (u.pathname === `/client-api/collab/teams/${teamId}/sync`) {
        return ok({ teamId, teamName: teamData.name, school: teamData.school, revision: teamData.revision, unchanged: false, assets: teamData.assets });
      }
      if (u.pathname === "/client-api/collab/hub") {
        return ok({ items: hubItems, total: hubItems.length, facets: { schools: [{ name: "青岛理工大学", count: 1 }], kinds: { skill: 1, workflow: 0, rule: 0, doc: 0 } } });
      }
      if (u.pathname === "/client-api/collab/hub/hub1") {
        return ok({ asset: hubItems[0] });
      }
      if (u.pathname === "/client-api/collab/hub/hub1/download") {
        const parsed = body ? JSON.parse(body) : {};
        hubItems[0].downloadCount++;
        if (parsed.target === "team") {
          teamData.revision++;
          return ok({ mode: "team_installed", asset: hubItems[0], revision: teamData.revision, downloadCount: hubItems[0].downloadCount });
        }
        return ok({ mode: "personal", asset: hubItems[0], downloadCount: hubItems[0].downloadCount });
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end('data: {"choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
  });
  await new Promise((r) => gateway.listen(0, "127.0.0.1", r));
  fixture.gatewayOrigin = "http://127.0.0.1:" + gateway.address().port;

  const url = await startDsh();
  let lastSelectedImageModel = "gemini-nano-banana-3";
  ipcMain.handle("brand:getState", () => ({
    brandName: "Cocollab",
    account: { username: "Alice", preferredImageModel: lastSelectedImageModel },
    dshUrl: url,
    bootstrap: {
      brandName: "Cocollab",
      models: {
        ...models,
        defaultImage: "gemini-nano-banana-3",
        image: [
          { id: "gemini-nano-banana-3", label: "gemini-nano-banana-3 · 约¥0.44/张" },
          { id: "gpt-image-1.5", label: "gpt-image-1.5 · 约¥0.28/张" },
        ],
      },
    },
  }));
  ipcMain.handle("brand:setImageModel", (_ev, modelId) => {
    lastSelectedImageModel = String(modelId || "");
    return { ok: true, model: lastSelectedImageModel };
  });
  ipcMain.handle("brand:getCuaState", () => null);
  shell = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, "preload.cjs") } });
  await shell.loadFile(path.join(root, "shell.html"));
  chat = new BrowserWindow({ show: false, width: 1280, height: 820, webPreferences: { preload: path.join(root, "study.js"), backgroundThrottling: false } });
  const wc = chat.webContents;
  const defaultWs = path.join(tmp, "default-ws");
  const wsRoot = path.join(tmp, "workspaces");
  fs.mkdirSync(defaultWs, { recursive: true });

  require(path.join(root, "study.cjs")).registerStudy({
    ipcMain,
    directory: path.join(tmp, "collab"),
    readAccount: () => fixture,
    windowOf: () => shell,
    chatOf: () => wc,
    workspace: () => defaultWs,
    workspacesRoot: () => wsRoot,
    openPath: async () => "",
    dialog: null,
  });

  await chat.loadURL(url);
  const run = (s) => wc.executeJavaScript(s);
  for (let i = 0; i < 90; i++) {
    const ready = await run('!!document.querySelector("[data-course-library]")');
    if (ready) break;
    await delay(250);
  }
  await delay(1400);

  fs.mkdirSync(path.resolve("release"), { recursive: true });
  const snap = async (name) => {
    await run("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
    await delay(200);
    fs.writeFileSync(path.resolve("release", name + ".png"), (await wc.capturePage()).resize({ width: 1080 }).toPNG());
  };

  wc.debugger.attach();
  const send = (m, p) => wc.debugger.sendCommand(m, p);
  async function clickAttr(attr, value) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { root: doc } = await send("DOM.getDocument", { depth: -1, pierce: true });
        function find(n) {
          if (n.attributes?.some((x, i) => i % 2 === 0 && x === attr && n.attributes[i + 1] === value)) return n;
          for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) {
            const hit = find(c);
            if (hit) return hit;
          }
        }
        const target = find(doc);
        assert.ok(target, `Missing ${attr}=${value}`);
        const { object } = await send("DOM.resolveNode", { nodeId: target.nodeId });
        await send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: 'function(){if(typeof this.click==="function")this.click();else this.dispatchEvent(new MouseEvent("click",{bubbles:true,composed:true}))}' });
        await delay(750);
        return;
      } catch (err) {
        if (attempt === 2) throw err;
        await delay(300);
      }
    }
  }

  // 1. Capture purified left sidebar + top-right workspace dock!
  await snap("collab-personal");

  // Verify removed left-sidebar clutter (no segmented 个人|团队 bar, no 规范/Skills/资料 static rows in sidebar)
  const sidebarCheck = await run(`(() => {
    const host = document.querySelector("[data-course-library]");
    return {
      hasSeg: Boolean(document.querySelector('[data-mode="team"]')),
      hasTopDock: Boolean(document.querySelector('[data-cc-top-dock]')),
      hasAssetsBtn: Boolean(document.querySelector('[data-cc-dock-assets]')),
      hasCollabBtn: Boolean(document.querySelector('[data-cc-dock-collab]')),
    };
  })()`);
  assert.equal(sidebarCheck.hasSeg, false, "Legacy 个人|团队 segmented bar must be removed");
  assert.equal(sidebarCheck.hasTopDock, true, "Top-right workspace dock must be mounted");
  assert.equal(sidebarCheck.hasAssetsBtn, true, "Top-right 工作区资料 trigger must exist");
  assert.equal(sidebarCheck.hasCollabBtn, true, "Top-right collab trigger must exist in auto mode");

  // Open top-right 工作区资料 popover (replaces static left-sidebar 规范/Skills/资料 block)
  await clickAttr("data-cc-dock-assets", "");
  await delay(300);
  await snap("collab-top-dock-assets");
  await clickAttr("data-cc-dock-assets", "");
  await delay(200);

  // Open composer Model Menu and verify native 生图模型 option & submenu pane switching!
  const openedModelMenu = await run(`(() => {
    const comp = document.querySelector('[data-composer-card]') || document;
    const btn = Array.from(comp.querySelectorAll('button[aria-haspopup="menu"]')).find((b) => !b.closest('[data-cc-cua-pill]') && (b.textContent || '').trim());
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  assert.equal(openedModelMenu, true, "Composer model menu trigger must exist");
  await delay(400);
  await snap("collab-model-menu");
  const hasImgOpt = await run(`Boolean(document.querySelector('[data-cc-img-model-opt]'))`);
  assert.equal(hasImgOpt, true, "Composer model menu must include 生图模型 option");
  await clickAttr("data-cc-img-model-opt", "");
  await delay(350);
  await snap("collab-image-model-pane");
  await clickAttr("data-cc-img-model-choice", "gpt-image-1.5");
  await delay(450);
  assert.equal(lastSelectedImageModel, "gpt-image-1.5", "Clicking image model choice in model menu must switch default image model");

  await clickAttr("data-cc-account-trigger", "");
  await delay(300);
  await snap("collab-unified-footer");

  // Verify the school button in the account popover opens Public Hub directly
  const schoolBtnText = await run(`(() => document.querySelector('[data-cc-pop-act="schoolHub"]')?.textContent || '')()`);
  assert.ok(schoolBtnText.includes("青岛理工大学"), "Account popover must show clickable school Public Hub entry, got: " + schoolBtnText);
  await clickAttr("data-cc-pop-act", "schoolHub");
  await delay(450);
  await snap("collab-hub-from-account");
  await clickAttr("data-do", "closePage");
  await delay(300);

  // Open Profile page from unified account popover to verify clean placeholder-free form
  await clickAttr("data-cc-account-trigger", "");
  await delay(250);
  await clickAttr("data-cc-pop-act", "profile");
  await delay(400);
  await snap("collab-profile");
  await clickAttr("data-do", "closePage");
  await delay(300);

  await clickAttr("data-cc-settings-trigger", "");
  await delay(500);
  await snap("collab-native-settings-account");

  // Verify pruned DSH upstream sections (agent-presets / remote-connection) are absent and our Cocollab tabs exist
  const settingsNavText = await run(`(() => {
    const dlg = document.querySelector('[data-shortcut-modal="settings"]');
    return dlg ? (dlg.querySelector('nav')?.textContent || '') : '';
  })()`);
  assert.ok(settingsNavText.includes("账号与余额"), "Unified Settings must include 账号与余额 tab, got: " + settingsNavText);
  assert.ok(settingsNavText.includes("生图与能力"), "Unified Settings must include 生图与能力 tab, got: " + settingsNavText);
  assert.ok(settingsNavText.includes("协作与团队"), "Unified Settings must include 协作与团队 tab, got: " + settingsNavText);
  assert.ok(!settingsNavText.includes("远程连接"), "Pruned 远程连接 tab must not appear");

  // Switch to 协作与团队 tab inside native Settings modal, capture screenshot, then test Pure Solo Mode ("hide")
  await run(`(() => {
    const dlg = document.querySelector('[data-shortcut-modal="settings"]');
    const btn = Array.from(dlg?.querySelectorAll('nav button') || []).find((b) => (b.textContent || '').includes('协作与团队'));
    btn?.click();
  })()`);
  await delay(350);
  await snap("collab-native-settings-collab");

  await run(`(() => {
    const sel = document.querySelector('[data-cc-pref-visibility]');
    if (!sel) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(sel, 'hide');
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await delay(450);
  await run(`(() => {
    const dlg = document.querySelector('[data-shortcut-modal="settings"]');
    const mask = dlg?.parentElement?.querySelector('[aria-hidden="true"]');
    mask?.click();
  })()`);
  await delay(350);
  await snap("collab-solo-pure");

  const soloCheck = await run(`(() => ({
    hasCollabBtn: Boolean(document.querySelector('[data-cc-dock-collab]')),
    hasAssetsBtn: Boolean(document.querySelector('[data-cc-dock-assets]')),
  }))()`);
  assert.equal(soloCheck.hasCollabBtn, false, "Pure solo mode (hide) must hide top-right collab button");
  assert.equal(soloCheck.hasAssetsBtn, true, "Pure solo mode must keep top-right 工作区资料 trigger");

  // Restore auto mode via native Settings so Team & Hub flows can be verified
  await clickAttr("data-cc-settings-trigger", "");
  await delay(350);
  await run(`(() => {
    const dlg = document.querySelector('[data-shortcut-modal="settings"]');
    const btn = Array.from(dlg?.querySelectorAll('nav button') || []).find((b) => (b.textContent || '').includes('协作与团队'));
    btn?.click();
  })()`);
  await delay(300);
  await run(`(() => {
    const sel = document.querySelector('[data-cc-pref-visibility]');
    if (!sel) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(sel, 'auto');
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await delay(450);
  await run(`(() => {
    const dlg = document.querySelector('[data-shortcut-modal="settings"]');
    const mask = dlg?.parentElement?.querySelector('[aria-hidden="true"]');
    mask?.click();
  })()`);
  await delay(300);

  // 2. Open Team Detail directly from collapsible 团队 sidebar section, inspect Asset Detail & Branch Graph, then create a Team Workspace
  await clickAttr("data-do", "openTeamDetail");
  await delay(500);
  await snap("collab-team");

  await clickAttr("data-do", "openAssetDetail");
  await delay(500);
  await snap("collab-asset-detail");

  // Open per-asset Change History tab with left-to-right branch & merge graph
  await clickAttr("data-dtab", "commits");
  await delay(450);
  await snap("collab-asset-history");

  // Click a branch node in the SVG graph and verify node inspector updates
  await clickAttr("data-nid", "br:br-mine:rev-br-1");
  await delay(300);
  await clickAttr("data-do", "toggleGraphNodeDiff");
  await delay(300);

  // Switch back to content tab and open forked branch detail, then jump back to graph via viewBranchInGraph
  await clickAttr("data-dtab", "content");
  await delay(300);
  await clickAttr("data-do", "openBranchDetail");
  await delay(400);
  await snap("collab-branch-detail");

  await clickAttr("data-do", "viewBranchInGraph");
  await delay(400);

  await clickAttr("data-do", "openTeamDetail");
  await delay(400);

  // Verify Team History tab lists per-asset rows and opens directly into asset change graph
  await clickAttr("data-tab", "history");
  await delay(400);
  await snap("collab-team-history");
  await clickAttr("data-do", "openAssetHistory");
  await delay(450);

  await clickAttr("data-do", "openTeamDetail");
  await delay(400);

  // Verify Team Settings: searchability toggle (discoverable) + strict China university combobox!
  await clickAttr("data-tab", "settings");
  await delay(450);
  await snap("collab-team-settings");

  // Type "中央美术" into school picker -> verify dropdown shows "中央美术学院", capture screenshot, select it, toggle discoverable OFF, and save!
  {
    const { root: doc } = await send("DOM.getDocument", { depth: -1, pierce: true });
    function findId(n, idVal) {
      if (n.attributes?.some((x, i) => i % 2 === 0 && x === "id" && n.attributes[i + 1] === idVal)) return n;
      for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) {
        const hit = findId(c, idVal);
        if (hit) return hit;
      }
    }
    const schoolInp = findId(doc, "inpTeamEditSchool");
    assert.ok(schoolInp, "Missing #inpTeamEditSchool in team settings");
    const discChk = findId(doc, "chkTeamEditDiscoverable");
    assert.ok(discChk, "Missing #chkTeamEditDiscoverable in team settings");

    const { object: sObj } = await send("DOM.resolveNode", { nodeId: schoolInp.nodeId });
    await send("Runtime.callFunctionOn", {
      objectId: sObj.objectId,
      functionDeclaration: 'function(){this.focus();this.value="中央美术";this.dispatchEvent(new Event("input",{bubbles:true}));}',
    });
    await delay(350);
    await snap("collab-school-picker");

    // Select first matching option via Enter key and toggle discoverable OFF
    await send("Runtime.callFunctionOn", {
      objectId: sObj.objectId,
      functionDeclaration: 'function(){this.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));}',
    });
    await delay(150);
    const { object: dObj } = await send("DOM.resolveNode", { nodeId: discChk.nodeId });
    await send("Runtime.callFunctionOn", {
      objectId: dObj.objectId,
      functionDeclaration: 'function(){this.checked=false;this.dispatchEvent(new Event("change",{bubbles:true}));}',
    });
    await delay(100);
  }
  await clickAttr("data-do", "renameTeam");
  await delay(500);
  assert.equal(teamData.school, "中央美术学院", "Team school should be updated via China university picker");
  assert.equal(teamData.discoverable, false, "Team discoverable setting should persist as false");

  await clickAttr("data-tab", "assets");
  await delay(300);

  await clickAttr("data-do", "openCreateTeamWs");
  // Fill workspace name and click create
  {
    const { root: doc } = await send("DOM.getDocument", { depth: -1, pierce: true });
    function findId(n, idVal) {
      if (n.attributes?.some((x, i) => i % 2 === 0 && x === "id" && n.attributes[i + 1] === idVal)) return n;
      for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) {
        const hit = findId(c, idVal);
        if (hit) return hit;
      }
    }
    const inp = findId(doc, "inpWsName");
    assert.ok(inp, "Missing #inpWsName");
    const { object } = await send("DOM.resolveNode", { nodeId: inp.nodeId });
    await send("Runtime.callFunctionOn", {
      objectId: object.objectId,
      functionDeclaration: 'function(){this.value="国赛实战工作区"}',
    });
  }
  await clickAttr("data-do", "doCreateWs");
  await delay(1200);

  // Verify synced team files actually exist on disk inside workspaces/teams/...
  const teamWsDir = path.join(wsRoot, "teams", "数学建模竞赛队", "国赛实战工作区");
  assert.ok(fs.existsSync(path.join(teamWsDir, ".agents", "skills", "latex-check", "SKILL.md")), "Team skill must be synced to .agents/skills/");
  assert.ok(fs.existsSync(path.join(teamWsDir, "AGENTS.md")), "Team AGENTS.md must be written");
  assert.match(fs.readFileSync(path.join(teamWsDir, "AGENTS.md"), "utf8"), /所有图表必须居中且带编号/);

  // 3. Open Public Hub via top-right Explore/Collab popover, open item detail, download into Personal Workspace and verify file written!
  await clickAttr("data-cc-dock-collab", "");
  await delay(300);
  await snap("collab-top-dock-collab");
  await clickAttr("data-cc-dock-act", "openHub");
  await delay(500);
  await snap("collab-hub");

  await clickAttr("data-do", "hubOpen");
  await delay(400);
  await snap("collab-hub-detail");

  await clickAttr("data-do", "hubDlPersonal");
  await delay(600);
  assert.ok(
    fs.existsSync(path.join(defaultWs, ".agents", "skills", "ppt-outline", "SKILL.md")),
    "Hub skill downloaded to personal workspace must be written to .agents/skills/"
  );

  wc.debugger.detach();
  console.log("COLLAB_UI_PASSED");
  quit(0);
}).catch((err) => {
  console.error(err);
  quit(1);
});
