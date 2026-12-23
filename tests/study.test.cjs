const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  syncManagedAssets,
  listLocalBackups,
  restoreLocalBackup,
  readWorkspaceManifest,
  upsertPersonalAsset,
  deletePersonalAsset,
  MANAGED_START,
  MANAGED_END,
  MAX_LOCAL_BACKUPS,
} = require("../electron/workspace-sync.cjs");
const { owner } = require("../electron/study.cjs");

test("desktop runtime files available", () => {
  for (const rel of [
    "electron/main.cjs",
    "electron/study.cjs",
    "electron/study.js",
    "electron/study.css",
    "electron/workspace-sync.cjs",
    "plugins/brand-cocollab-ui/index.mjs",
    "plugins/brand-cocollab-ui/client.js",
  ]) {
    assert.ok(fs.existsSync(path.resolve(__dirname, "..", rel)), `missing ${rel}`);
  }
});

test("workspace sync writes DSH-native skills, workflows, rules, docs, preserves user AGENTS.md and cleans orphans", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-sync-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // User already has a custom file and custom AGENTS.md notes
  fs.writeFileSync(path.join(dir, "my-thesis.md"), "# 我的论文\n绝不能被删掉");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# 个人自定义说明\n请保持简明回答。\n");

  const assetsV1 = [
    { id: "a1", kind: "skill", slug: "latex-check", title: "LaTeX 检查", description: "检查公式编号", content: "逐行核对公式与引用。" },
    { id: "a2", kind: "workflow", slug: "model-flow", title: "建模三步流", description: "清洗-建模-灵敏度", content: "1. 清洗\n2. 建模\n3. 灵敏度" },
    { id: "a3", kind: "rule", slug: "format-rule", title: "排版规范", description: "三线表", content: "所有表格必须使用三线表。" },
    { id: "a4", kind: "doc", slug: "api-spec", title: "接口文档", description: "团队后端说明", content: "接口统一返回 { ok, data }。" },
  ];

  const r1 = syncManagedAssets(dir, assetsV1, {
    scope: "team",
    workspaceName: "国赛工作区",
    teamId: "team-1",
    teamName: "数学建模队",
    school: "青岛理工大学",
    revision: 2,
  });
  assert.equal(r1.count, 4);

  // Verify DSH-native files exist with YAML frontmatter for skills & workflows
  const skillFile = fs.readFileSync(path.join(dir, ".agents", "skills", "latex-check", "SKILL.md"), "utf8");
  assert.match(skillFile, /^---\nname: "latex-check"/);
  assert.match(skillFile, /逐行核对公式与引用/);

  const wfSkill = fs.readFileSync(path.join(dir, ".agents", "skills", "workflow-model-flow", "SKILL.md"), "utf8");
  assert.match(wfSkill, /name: "workflow-model-flow"/);
  assert.ok(fs.existsSync(path.join(dir, ".cocollab", "workflows", "model-flow.md")));
  assert.ok(fs.existsSync(path.join(dir, ".cocollab", "rules", "format-rule.md")));
  assert.ok(fs.existsSync(path.join(dir, ".cocollab", "docs", "api-spec.md")));

  // Verify AGENTS.md preserved user notes AND injected managed rules & doc/workflow index
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(agents.includes(MANAGED_START) && agents.includes(MANAGED_END));
  assert.ok(agents.includes("个人自定义说明"));
  assert.ok(agents.includes("所有表格必须使用三线表"));
  assert.ok(agents.includes(".cocollab/docs/api-spec.md"));
  assert.ok(agents.includes(".cocollab/workflows/model-flow.md"));

  // Sync v2 removing latex-check skill: orphan cleaned, user file untouched!
  syncManagedAssets(dir, assetsV1.slice(1), {
    scope: "team",
    workspaceName: "国赛工作区",
    teamId: "team-1",
    teamName: "数学建模队",
    revision: 3,
  });
  assert.equal(fs.existsSync(path.join(dir, ".agents", "skills", "latex-check", "SKILL.md")), false);
  assert.equal(fs.readFileSync(path.join(dir, "my-thesis.md"), "utf8"), "# 我的论文\n绝不能被删掉");
  assert.equal(readWorkspaceManifest(dir).revision, 3);
});

test("personal workspace asset CRUD syncs to disk cleanly", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-personal-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const { asset } = upsertPersonalAsset(
    dir,
    { kind: "skill", title: "周报整理", content: "把 commit 总结成三条要点" },
    { workspaceName: "默认个人工作区" }
  );
  assert.ok(fs.existsSync(path.join(dir, ".agents", "skills", asset.slug, "SKILL.md")));

  deletePersonalAsset(dir, asset.id, { workspaceName: "默认个人工作区" });
  assert.equal(fs.existsSync(path.join(dir, ".agents", "skills", asset.slug, "SKILL.md")), false);
});

test("rolling local backups cap at 5 lightweight snapshots and restore cleanly without touching user files", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-backup-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "experiment.csv"), "x,y\n1,2\n");

  for (let rev = 1; rev <= 8; rev++) {
    syncManagedAssets(
      dir,
      [{ id: "r1", kind: "rule", slug: "norm", title: "实验规范", content: `第 ${rev} 版规范正文` }],
      { scope: "team", workspaceName: "实验工作区", teamId: "t1", teamName: "课题组", revision: rev }
    );
  }
  const backups = listLocalBackups(dir);
  assert.equal(backups.length, MAX_LOCAL_BACKUPS);
  const oldest = backups[backups.length - 1];
  restoreLocalBackup(dir, oldest.name, { scope: "team", workspaceName: "实验工作区", teamId: "t1", teamName: "课题组" });
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, new RegExp(`第 ${oldest.revision} 版规范正文`));
  assert.equal(fs.readFileSync(path.join(dir, "experiment.csv"), "utf8"), "x,y\n1,2\n");
});

test("external link assets sync to .cocollab/links and AGENTS.md, and WebDAV auth headers pass through file sync", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-link-dav-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { syncTeamBinaryFiles } = require("../electron/workspace-sync.cjs");
  const crypto = require("node:crypto");

  syncManagedAssets(
    dir,
    [
      {
        id: "l1",
        kind: "link",
        slug: "dataset-pack",
        title: "国赛数据集",
        description: "夸克网盘直链",
        linkMeta: { url: "https://pan.quark.cn/s/demo", provider: "夸克网盘", extractCode: "6666" },
        content: "解压到 data/",
      },
    ],
    { scope: "team", workspaceName: "建模区", teamId: "t1", teamName: "建模队", revision: 1 }
  );
  const linkMd = fs.readFileSync(path.join(dir, ".cocollab", "links", "dataset-pack.md"), "utf8");
  assert.match(linkMd, /https:\/\/pan\.quark\.cn\/s\/demo/);
  assert.match(linkMd, /6666/);
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /网盘与在线文档外链/);

  const payload = Buffer.from("hello-webdav-file");
  const sha = crypto.createHash("sha256").update(payload).digest("hex");
  let seenAuth = "";
  const res = await syncTeamBinaryFiles(
    dir,
    [{ id: "f1", kind: "file", title: "模板", fileMeta: { fileName: "demo.txt", sha256: sha, objectKey: "cocollab/teams/t1/x/demo.txt" } }],
    async () => ({ url: "https://dav.jianguoyun.com/dav/Cocollab/demo.txt", headers: { Authorization: "Basic dGVzdDp0ZXN0" } }),
    async (_url, opts) => {
      seenAuth = opts?.headers?.Authorization || "";
      return { ok: true, status: 200, arrayBuffer: async () => payload };
    }
  );
  assert.equal(res.downloaded, 1);
  assert.equal(seenAuth, "Basic dGVzdDp0ZXN0");
  assert.equal(fs.readFileSync(path.join(dir, ".cocollab", "files", "demo.txt"), "utf8"), "hello-webdav-file");
});

test("computeTeamUpdateDiff, restrained AGENTS.md update notice, and on-demand single binary file pull", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-smart-sync-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const crypto = require("node:crypto");
  const {
    computeTeamUpdateDiff,
    writePendingUpdateNotice,
    clearPendingUpdateNotice,
    syncSingleBinaryFile,
    getLocalFileSyncStatus,
    NOTICE_START,
  } = require("../electron/workspace-sync.cjs");

  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# 我的个人实验笔记\n必须保留。\n");
  const payload = Buffer.from("slides-template-v1");
  const sha = crypto.createHash("sha256").update(payload).digest("hex");

  // Initial sync writes text + file index (NOT downloading binary yet)
  syncManagedAssets(
    dir,
    [
      { id: "r1", kind: "rule", slug: "paper", title: "论文规范", version: 1, content: "v1 规则" },
      { id: "f1", kind: "file", slug: "ppt", title: "答辩PPT模板", version: 1, fileMeta: { fileName: "defense.pptx", sizeBytes: payload.length, sha256: sha, objectKey: "cocollab/teams/t1/x/defense.pptx" } },
    ],
    { scope: "team", workspaceName: "毕设区", teamId: "t1", teamName: "课题组", revision: 1 }
  );

  // Confirm file is indexed as undownloaded in AGENTS.md and status
  let agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /尚未下载到本地/);
  assert.match(agents, /我的个人实验笔记/);
  let st = getLocalFileSyncStatus(dir, [{ id: "f1", kind: "file", fileMeta: { fileName: "defense.pptx", sha256: sha } }]);
  assert.equal(st.f1.downloaded, false);

  // Remote team updates rule to v2 and adds a new skill
  const diff = computeTeamUpdateDiff(
    dir,
    [
      { id: "r1", kind: "rule", slug: "paper", title: "论文规范", version: 2, content: "v2 新规则" },
      { id: "s1", kind: "skill", slug: "plot", title: "科研作图", version: 1, content: "使用 matplotlib" },
      { id: "f1", kind: "file", slug: "ppt", title: "答辩PPT模板", version: 1, fileMeta: { fileName: "defense.pptx", sizeBytes: payload.length, sha256: sha, objectKey: "cocollab/teams/t1/x/defense.pptx" } },
    ],
    2,
    "课题组"
  );
  assert.equal(diff.hasChanges, true);
  assert.equal(diff.updated.length, 1);
  assert.equal(diff.added.length, 1);
  assert.match(diff.summaryText, /论文规范/);

  // Write restrained AI notice without touching user notes
  writePendingUpdateNotice(dir, diff);
  agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(agents.includes(NOTICE_START));
  assert.match(agents, /切勿每轮重复提醒/);
  assert.match(agents, /我的个人实验笔记/);

  // Dismissing clears notice cleanly while keeping user notes intact
  clearPendingUpdateNotice(dir);
  agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.equal(agents.includes(NOTICE_START), false);
  assert.match(agents, /我的个人实验笔记/);

  // On-demand single binary file pull flips AGENTS.md to synced locally
  const pullRes = await syncSingleBinaryFile(
    dir,
    { id: "f1", kind: "file", title: "答辩PPT模板", fileMeta: { fileName: "defense.pptx", sha256: sha, objectKey: "cocollab/teams/t1/x/defense.pptx" } },
    async () => "https://example.com/defense.pptx",
    async () => ({ ok: true, status: 200, arrayBuffer: async () => payload })
  );
  assert.equal(pullRes.downloaded, true);
  st = getLocalFileSyncStatus(dir, [{ id: "f1", kind: "file", fileMeta: { fileName: "defense.pptx", sha256: sha } }]);
  assert.equal(st.f1.downloaded, true);
  assert.equal(st.f1.outdated, false);
  agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /已同步本地/);
});

test("scanLocalWorkspaceAssets discovers AI-created skills, rules, and custom AGENTS.md; saveLocalAiAsset & deleteLocalAiAsset protect synced items", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-scan-ai-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const {
    scanLocalWorkspaceAssets,
    saveLocalAiAsset,
    deleteLocalAiAsset,
  } = require("../electron/workspace-sync.cjs");

  // Team workspace with one synced rule + custom user section in AGENTS.md
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# 我的本地额外约定\n每次实验必须记录室温与湿度。\n");
  syncManagedAssets(
    dir,
    [{ id: "tr1", kind: "rule", slug: "team-norm", title: "团队统一规范", version: 1, content: "使用三线表" }],
    { scope: "team", workspaceName: "实验区", teamId: "t1", teamName: "材料组", revision: 1 }
  );

  // AI creates a brand new method/skill locally inside this team workspace
  const saved = saveLocalAiAsset(dir, {
    category: "method",
    title: "XRD 峰位分析三步法",
    description: "自动识别主峰与物相",
    content: "1. 去背景\n2. 寻峰\n3. 对照标准卡片",
  });
  assert.ok(fs.existsSync(path.join(dir, saved.relPath)));

  // Scanner finds synced rule + AI-created skill + AGENTS.md custom rule
  const items = scanLocalWorkspaceAssets(dir);
  assert.ok(items.some((x) => x.source === "ai_disk" && x.kind === "skill" && x.title === "XRD 峰位分析三步法"));
  assert.ok(items.some((x) => x.source === "agents_custom" && x.kind === "rule" && x.content.includes("室温与湿度")));
  assert.ok(items.some((x) => x.source === "team_synced" && x.slug === "team-norm"));

  // Cannot delete team_synced item via deleteLocalAiAsset, CAN delete ai_disk item
  assert.throws(() => deleteLocalAiAsset(dir, "team-norm"));
  const del = deleteLocalAiAsset(dir, saved.asset.slug);
  assert.equal(del.deleted.slug, saved.asset.slug);
  assert.equal(fs.existsSync(path.join(dir, saved.relPath)), false);
});

test("local rules in team workspace sync into AGENTS.md LOCAL_RULES block, survive team sync, and global skills are scanned", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-local-rules-"));
  const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-global-agents-"));
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(globalDir, { recursive: true, force: true });
  });
  const {
    scanLocalWorkspaceAssets,
    saveLocalAiAsset,
    deleteLocalAiAsset,
    LOCAL_RULES_START,
  } = require("../electron/workspace-sync.cjs");

  // Seed a global installed skill
  const gSkillDir = path.join(globalDir, "skills", "paper-polish");
  fs.mkdirSync(gSkillDir, { recursive: true });
  fs.writeFileSync(
    path.join(gSkillDir, "SKILL.md"),
    '---\nname: "paper-polish"\ndescription: "润色学术论文"\n---\n\n# 学术论文润色法\n\n逐段检查主谓一致与术语统一。\n',
    "utf8"
  );

  // Team workspace initial sync
  syncManagedAssets(
    dir,
    [{ id: "tr1", kind: "rule", slug: "team-norm", title: "团队统一规范", version: 1, content: "使用三线表" }],
    { scope: "team", workspaceName: "实验区", teamId: "t1", teamName: "材料组", revision: 1 }
  );

  // User adds a local rule inside this team workspace
  const savedRule = saveLocalAiAsset(dir, {
    category: "rule",
    title: "个人代码注释习惯",
    description: "中文注释关键公式",
    content: "所有物理公式上方必须用中文注明单位。",
  });
  let agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(agents.includes(LOCAL_RULES_START));
  assert.match(agents, /个人代码注释习惯/);
  assert.match(agents, /注明单位/);

  // Subsequent team sync updates team rule to v2, local rule block survives intact!
  syncManagedAssets(
    dir,
    [{ id: "tr1", kind: "rule", slug: "team-norm", title: "团队统一规范", version: 2, content: "使用标准三线表和国际单位制" }],
    { scope: "team", workspaceName: "实验区", teamId: "t1", teamName: "材料组", revision: 2 }
  );
  agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /国际单位制/);
  assert.match(agents, /个人代码注释习惯/);

  // Scanner finds workspace local rule + team rule + global skill, and does NOT duplicate LOCAL_RULES into agents_custom
  const scanned = scanLocalWorkspaceAssets(dir, { globalAgentsDir: globalDir });
  assert.ok(scanned.some((x) => x.source === "ai_disk" && x.kind === "rule" && x.title === "个人代码注释习惯"));
  assert.ok(scanned.some((x) => x.source === "global_skill" && x.kind === "skill" && x.title === "学术论文润色法"));
  assert.equal(scanned.some((x) => x.source === "agents_custom"), false);

  // Deleting local rule removes LOCAL_RULES block cleanly
  deleteLocalAiAsset(dir, savedRule.asset.id);
  agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.equal(agents.includes(LOCAL_RULES_START), false);
});

test("validateAssetSubmissionFormat flags missing frontmatter & secrets; parseNormalizedAssetJson extracts clean standard asset", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-format-check-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const {
    scanLocalWorkspaceAssets,
    validateAssetSubmissionFormat,
    buildAssetFormatPrompt,
    parseNormalizedAssetJson,
  } = require("../electron/workspace-sync.cjs");

  // Raw non-standard skill file written manually without YAML frontmatter and leaking an API key
  const badSkillDir = path.join(dir, ".agents", "skills", "my-draft-skill");
  fs.mkdirSync(badSkillDir, { recursive: true });
  fs.writeFileSync(
    path.join(badSkillDir, "SKILL.md"),
    "随便写的草稿，测试用 key: sk-1234567890abcdefghijklmnop123456\n",
    "utf8"
  );

  const items = scanLocalWorkspaceAssets(dir);
  const bad = items.find((x) => x.slug === "my-draft-skill");
  assert.ok(bad);
  assert.equal(bad.formatCheck.ok, false);
  assert.ok(bad.formatCheck.issues.some((m) => m.includes("YAML")));
  assert.ok(bad.formatCheck.issues.some((m) => m.includes("密钥")));

  const prompt = buildAssetFormatPrompt(bad);
  assert.match(prompt.system, /Cocollab/);
  assert.match(prompt.user, /my-draft-skill/);

  const normalized = parseNormalizedAssetJson(
    '```json\n{"title":"实验数据清洗三步法","description":"清洗缺失值与异常值并输出标准表格","tags":["实验","清洗"],"content":"## 适用场景\\n实验原始数据存在空值与噪声时使用。\\n\\n## 执行步骤\\n1. 去空值\\n2. 盒须图剔除离群点\\n3. 导出 CSV"}\n```',
    bad
  );
  assert.equal(normalized.title, "实验数据清洗三步法");
  assert.equal(normalized.kind, "skill");
  assert.equal(validateAssetSubmissionFormat(normalized).ok, true);
});

test("saveLocalAiAsset and scanLocalWorkspaceAssets unify skills and legacy workflows into Skills group", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-skill-wf-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { scanLocalWorkspaceAssets, saveLocalAiAsset, deleteLocalAiAsset } = require("../electron/workspace-sync.cjs");

  syncManagedAssets(
    dir,
    [{ id: "w1", kind: "workflow", slug: "legacy-flow", title: "历史流程", description: "旧版工作流", content: "1. 检查\n2. 导出" }],
    { scope: "team", workspaceName: "建模区", teamId: "t1", teamName: "建模队", revision: 1 }
  );
  const sk = saveLocalAiAsset(dir, {
    category: "skill",
    title: "LaTeX 排版润色",
    description: "统一 LaTeX 数学符号与图表宏包",
    content: "## 适用场景\n整理国赛论文源码时调用。\n\n## 核心方法\n统一使用 booktabs 三线表。",
  });
  assert.ok(fs.existsSync(path.join(dir, sk.relPath)));

  const items = scanLocalWorkspaceAssets(dir);
  assert.ok(items.some((x) => x.group === "skill" && x.kind === "workflow" && x.title === "历史流程"));
  assert.ok(items.some((x) => x.group === "skill" && x.kind === "skill" && x.title === "LaTeX 排版润色"));

  deleteLocalAiAsset(dir, sk.asset.id);
  assert.equal(fs.existsSync(path.join(dir, sk.relPath)), false);
});

test("manual .cocollab/rules files auto-sync idempotently into AGENTS.md and IPC separates local vs synced assets", async (t) => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-split-ipc-"));
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  const { syncLocalRulesToAgentsMd, LOCAL_RULES_START } = require("../electron/workspace-sync.cjs");
  const { registerStudy } = require("../electron/study.cjs");

  const wsDir = path.join(rootDir, "team-ws");
  fs.mkdirSync(path.join(wsDir, ".cocollab", "rules"), { recursive: true });
  fs.mkdirSync(path.join(wsDir, ".agents", "skills", "cad-spec"), { recursive: true });
  syncManagedAssets(
    wsDir,
    [{ id: "c1", kind: "rule", slug: "cloud-rule", title: "云端规范", version: 1, content: "团队云端统一规范正文超过十五字。" }],
    { scope: "team", workspaceName: "111", teamId: "team-513", teamName: "513", revision: 1 }
  );
  // Simulate manually placing a local rule and local skill on disk
  fs.writeFileSync(path.join(wsDir, ".cocollab", "rules", "manual-cad.md"), "# 手动放的绘图规范\n\n所有图纸必须使用三档线宽规范出图。\n", "utf8");
  fs.writeFileSync(
    path.join(wsDir, ".agents", "skills", "cad-spec", "SKILL.md"),
    '---\nname: "cad-spec"\ndescription: "CAD 制图规范检查"\n---\n\n# CAD 制图规范\n\n检查图层、线宽与比例尺。\n',
    "utf8"
  );

  // Idempotent sync into AGENTS.md
  syncLocalRulesToAgentsMd(wsDir);
  const agentsPath = path.join(wsDir, "AGENTS.md");
  const content1 = fs.readFileSync(agentsPath, "utf8");
  assert.ok(content1.includes(LOCAL_RULES_START));
  assert.match(content1, /手动放的绘图规范/);
  const mtime1 = fs.statSync(agentsPath).mtimeMs;
  syncLocalRulesToAgentsMd(wsDir);
  assert.equal(fs.statSync(agentsPath).mtimeMs, mtime1);

  // Verify IPC getWorkspaceAssets & scanWorkspaceLocalAssets keep local and cloud strictly separated
  let handler = null;
  const fakeChat = { mainFrame: { id: 1 } };
  const studyDir = path.join(rootDir, "study-state");
  const account = { gatewayOrigin: "https://mock.local", username: "tester", apiKey: "k-test" };
  const ownerId = owner(account);
  fs.mkdirSync(studyDir, { recursive: true });
  fs.writeFileSync(
    path.join(studyDir, `${ownerId}.workspaces.json`),
    JSON.stringify({
      workspaces: [
        { id: "ws-team", scope: "team", name: "111", dir: wsDir, teamId: "team-513", teamName: "513", syncedRevision: 1 },
      ],
      activeWorkspaceId: "ws-team",
    }),
    "utf8"
  );
  registerStudy({
    ipcMain: { handle: (_ch, fn) => { handler = fn; } },
    directory: studyDir,
    readAccount: () => account,
    windowOf: () => ({ webContents: {} }),
    chatOf: () => fakeChat,
    workspace: () => path.join(rootDir, "default-ws"),
    workspacesRoot: () => path.join(rootDir, "workspaces"),
    agentsHome: () => path.join(rootDir, "empty-agents"),
  });

  const evt = { sender: fakeChat, senderFrame: fakeChat.mainFrame };
  const wsRes = await handler(evt, "getWorkspaceAssets", { id: ownerId, workspaceId: "ws-team" });
  assert.equal(wsRes.data.localAssets.length, 2);
  assert.equal(wsRes.data.syncedAssets.length, 1);
  assert.equal(wsRes.data.localCounts.rule, 1);
  assert.equal(wsRes.data.localCounts.skill, 1);
  assert.equal(wsRes.data.syncedCounts.rule, 1);

  // Local picker scan excludes team_synced cloud items
  const scanRes = await handler(evt, "scanWorkspaceLocalAssets", { id: ownerId, workspaceId: "ws-team" });
  assert.equal(scanRes.data.items.length, 2);
  assert.equal(scanRes.data.items.some((x) => x.source === "team_synced"), false);
});

test("owner isolates accounts by gateway origin and identity", () => {
  const a = owner({ gatewayOrigin: "https://a.example", username: "alice", apiKey: "k1" });
  const b = owner({ gatewayOrigin: "https://a.example", username: "bob", apiKey: "k2" });
  assert.ok(a && b && a !== b);
  assert.equal(owner({ gatewayOrigin: "https://a.example" }), null);
});

test("normalized SHA-256 diff avoids false sync prompts on whitespace/CRLF, and self-upload reconciles local workspace immediately", async (t) => {
  const http = require("node:http");
  const crypto = require("node:crypto");
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-self-upload-"));
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  const {
    computeTeamUpdateDiff,
    computeAssetContentSha256,
    computeManifestHash,
    recordLocalUploadedBinaryFile,
    getLocalFileSyncStatus,
    NOTICE_START,
  } = require("../electron/workspace-sync.cjs");
  const { registerStudy } = require("../electron/study.cjs");

  // 1. Normalized SHA-256 diff ignores CRLF vs LF and trailing spaces
  const wsNormDir = path.join(rootDir, "norm-ws");
  const assetBase = {
    id: "r1",
    kind: "rule",
    slug: "norm-rule",
    title: "排版规范",
    description: "三线表",
    content: "第一行\n第二行",
    version: 1,
    mainHeadRevisionId: "rev-1",
  };
  syncManagedAssets(wsNormDir, [assetBase], { scope: "team", workspaceName: "测试", teamId: "t1", teamName: "测试队", revision: 1 });
  const diffCrlf = computeTeamUpdateDiff(
    wsNormDir,
    [{ ...assetBase, content: "第一行\r\n第二行  \r\n", version: 2, mainHeadRevisionId: "rev-2" }],
    2,
    "测试队"
  );
  assert.equal(diffCrlf.hasChanges, false, "CRLF/trailing whitespace differences must not trigger sync prompt");
  assert.equal(computeAssetContentSha256(assetBase), computeAssetContentSha256({ ...assetBase, content: "第一行\r\n第二行\n" }));

  // 2. recordLocalUploadedBinaryFile immediately marks self-uploaded binary as synced locally
  const srcBin = path.join(rootDir, "my-plan.pdf");
  const binBuf = Buffer.from("fake-pdf-content-v1");
  fs.writeFileSync(srcBin, binBuf);
  const binSha = crypto.createHash("sha256").update(binBuf).digest("hex");
  const fileMeta = { fileName: "my-plan.pdf", sizeBytes: binBuf.length, sha256: binSha, objectKey: "cocollab/teams/t1/x/my-plan.pdf" };
  recordLocalUploadedBinaryFile(wsNormDir, srcBin, fileMeta);
  const fStatus = getLocalFileSyncStatus(wsNormDir, [{ id: "f1", kind: "file", fileMeta }]);
  assert.equal(fStatus.f1.downloaded, true);
  assert.equal(fStatus.f1.outdated, false);

  // 3. End-to-end IPC: admin uploads asset with autoSyncText=false -> workspace immediately reconciled, NO pendingUpdate, NO AGENTS.md notice!
  let teamRev = 1;
  const teamAssets = [];
  const srv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      const u = new URL(req.url, "http://127.0.0.1");
      const ok = (data) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, data }));
      };
      if (req.method === "POST" && u.pathname === "/client-api/collab/teams/team-self/assets") {
        const parsed = JSON.parse(body || "{}");
        teamRev++;
        const a = {
          id: "a-" + teamRev,
          kind: parsed.kind,
          slug: parsed.slug || "uploaded-rule",
          title: parsed.title,
          description: parsed.description || "",
          content: parsed.content || "",
          version: 1,
          mainHeadRevisionId: "rev-" + teamRev,
          updatedAt: Date.now(),
        };
        a.contentSha256 = computeAssetContentSha256(a);
        teamAssets.push(a);
        return ok({ asset: a, revision: teamRev, manifestHash: computeManifestHash(teamAssets) });
      }
      if (req.method === "GET" && u.pathname === "/client-api/collab/teams/team-self/sync") {
        const sinceRev = Number(u.searchParams.get("sinceRevision") || 0);
        const sinceHash = u.searchParams.get("sinceManifestHash") || "";
        const mh = computeManifestHash(teamAssets);
        if ((sinceHash && sinceHash === mh) || (sinceRev > 0 && sinceRev >= teamRev && !sinceHash)) {
          return ok({ teamId: "team-self", teamName: "513", revision: teamRev, manifestHash: mh, unchanged: true });
        }
        return ok({ teamId: "team-self", teamName: "513", revision: teamRev, manifestHash: mh, unchanged: false, assets: teamAssets });
      }
      res.writeHead(404);
      res.end();
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  t.after(() => srv.close());

  const wsTeamDir = path.join(rootDir, "team-513-ws");
  syncManagedAssets(wsTeamDir, [], { scope: "team", workspaceName: "111", teamId: "team-self", teamName: "513", revision: 1 });
  const studyDir = path.join(rootDir, "study-state");
  const account = {
    gatewayOrigin: `http://127.0.0.1:${srv.address().port}`,
    username: "testuser",
    apiKey: "k-self",
    groupKeys: { "free-auto": "sk-fauto1-self" },
  };
  const ownerId = owner(account);
  fs.mkdirSync(studyDir, { recursive: true });
  fs.writeFileSync(
    path.join(studyDir, `${ownerId}.workspaces.json`),
    JSON.stringify({
      workspaces: [
        { id: "ws-513", scope: "team", name: "111", dir: wsTeamDir, teamId: "team-self", teamName: "513", autoSyncText: false, syncedRevision: 1, pendingUpdate: null },
      ],
      activeWorkspaceId: "ws-513",
    }),
    "utf8"
  );

  let handler = null;
  const fakeChat = { mainFrame: { id: 1 } };
  registerStudy({
    ipcMain: { handle: (_ch, fn) => { handler = fn; } },
    directory: studyDir,
    readAccount: () => account,
    windowOf: () => ({ webContents: {} }),
    chatOf: () => fakeChat,
    workspace: () => path.join(rootDir, "default-ws"),
    workspacesRoot: () => path.join(rootDir, "workspaces"),
    agentsHome: () => path.join(rootDir, "empty-agents"),
  });

  const evt = { sender: fakeChat, senderFrame: fakeChat.mainFrame };
  const upRes = await handler(evt, "collabSaveTeamAsset", {
    id: ownerId,
    teamId: "team-self",
    asset: { kind: "rule", slug: "arch-norm", title: "建筑制图规范", content: "所有图纸必须标注比例尺与指北针。" },
  });
  assert.ok(!upRes.error, upRes.error);
  const wsAfter = upRes.data.workspaces.find((w) => w.id === "ws-513");
  assert.equal(wsAfter.syncedRevision, 2);
  assert.equal(wsAfter.pendingUpdate, null, "Self-upload must NOT leave a pendingUpdate sync prompt");
  assert.equal(wsAfter.syncedManifestHash, computeManifestHash(teamAssets));
  const agentsMd = fs.readFileSync(path.join(wsTeamDir, "AGENTS.md"), "utf8");
  assert.equal(agentsMd.includes(NOTICE_START), false, "Self-upload must NOT write pending update notice into AGENTS.md");
  assert.match(agentsMd, /建筑制图规范/);

  // Subsequent update check immediately reports unchanged: true & hasUpdate: false
  const chk = await handler(evt, "checkTeamUpdate", { id: ownerId, workspaceId: "ws-513" });
  assert.equal(chk.data.hasUpdate, false);
  assert.equal(chk.data.unchanged, true);
});

test("local provenance detects modified team assets, protects edits on sync, and auto-uploads as zero-approval branch (falling back if origin deleted)", async (t) => {
  const http = require("node:http");
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-provenance-"));
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  const {
    scanLocalWorkspaceAssets,
    revertLocalModifiedAsset,
    pullBranchToWorkspace,
    findBinaryFileOrigin,
    syncSingleBinaryFile,
  } = require("../electron/workspace-sync.cjs");
  const { registerStudy } = require("../electron/study.cjs");

  const wsDir = path.join(rootDir, "team-ws");
  const initialAssets = [
    {
      id: "asset-latex",
      kind: "skill",
      slug: "latex-check",
      title: "LaTeX 公式核对",
      description: "检查公式引用",
      version: 2,
      mainHeadRevisionId: "rev-latex-v2",
      content: "检查全文所有公式引用。",
    },
  ];
  syncManagedAssets(wsDir, initialAssets, {
    scope: "team",
    workspaceName: "国赛工作区",
    teamId: "team-math",
    teamName: "数学建模队",
    revision: 2,
  });

  // 1. Before local edits: item is clean team_synced
  let scanned = scanLocalWorkspaceAssets(wsDir);
  let item = scanned.find((x) => x.key === "skill:latex-check");
  assert.equal(item.source, "team_synced");
  assert.equal(item.localModified, false);

  // 2. Edit file locally on disk -> detected as team_modified with exact origin provenance
  const skillPath = path.join(wsDir, ".agents", "skills", "latex-check", "SKILL.md");
  fs.writeFileSync(
    skillPath,
    '---\nname: "latex-check"\ndescription: "检查公式引用"\n---\n\n检查全文所有公式引用，并自动核对三线表。\n',
    "utf8"
  );
  scanned = scanLocalWorkspaceAssets(wsDir);
  item = scanned.find((x) => x.key === "skill:latex-check");
  assert.equal(item.source, "team_modified");
  assert.equal(item.localModified, true);
  assert.equal(item.origin.teamId, "team-math");
  assert.equal(item.origin.assetId, "asset-latex");
  assert.equal(item.origin.revisionId, "rev-latex-v2");
  assert.equal(item.origin.version, 2);

  // 3. Team sync must NOT overwrite locally modified file and preserves base provenance (v2)
  syncManagedAssets(
    wsDir,
    [{ ...initialAssets[0], version: 3, mainHeadRevisionId: "rev-latex-v3", content: "云端主分支 v3 内容。" }],
    { scope: "team", workspaceName: "国赛工作区", teamId: "team-math", teamName: "数学建模队", revision: 3 }
  );
  assert.match(fs.readFileSync(skillPath, "utf8"), /自动核对三线表/);
  scanned = scanLocalWorkspaceAssets(wsDir);
  item = scanned.find((x) => x.key === "skill:latex-check");
  assert.equal(item.source, "team_modified");
  assert.equal(item.origin.revisionId, "rev-latex-v2", "Must preserve original baseMainRevisionId");

  // 4. Mock server verifying auto-branch upload (branch-push, zero approval) and fallback on ORIGIN_NOT_FOUND
  let branchPushCalls = 0;
  let submissionCalls = 0;
  let originDeleted = false;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      if (req.url === "/client-api/collab/teams/team-math/assets/asset-latex/branch-push") {
        branchPushCalls++;
        if (originDeleted) {
          res.writeHead(404, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: false, error: { code: "ORIGIN_NOT_FOUND", message: "源条目已删除" } }));
        }
        const parsed = JSON.parse(body || "{}");
        assert.equal(parsed.baseMainRevisionId, "rev-latex-v2");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, data: { mode: "branch", branch: { id: "br-auto-1", name: "Bob 的分支" } } }));
      }
      if (req.url === "/client-api/collab/teams/team-math/submissions") {
        submissionCalls++;
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, data: { submission: { id: "sub-fallback" } } }));
      }
      res.writeHead(404);
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());

  const studyDir = path.join(rootDir, "study-state");
  fs.mkdirSync(studyDir, { recursive: true });
  const account = {
    gatewayOrigin: `http://127.0.0.1:${server.address().port}`,
    username: "bob",
    apiKey: "k-bob",
    groupKeys: { "free-auto": "sk-bob" },
  };
  const ownerId = owner(account);
  fs.writeFileSync(
    path.join(studyDir, `${ownerId}.workspaces.json`),
    JSON.stringify({
      workspaces: [{ id: "ws-m", scope: "team", name: "国赛工作区", dir: wsDir, teamId: "team-math", teamName: "数学建模队", syncedRevision: 3 }],
      activeWorkspaceId: "ws-m",
    })
  );
  let handler = null;
  const fakeChat = { mainFrame: { id: 1 } };
  registerStudy({
    ipcMain: { handle: (_ch, fn) => { handler = fn; } },
    directory: studyDir,
    readAccount: () => account,
    windowOf: () => ({ webContents: {} }),
    chatOf: () => fakeChat,
    workspace: () => path.join(rootDir, "default-ws"),
    workspacesRoot: () => path.join(rootDir, "workspaces"),
    agentsHome: () => path.join(rootDir, "empty-agents"),
  });
  const evt = { sender: fakeChat, senderFrame: fakeChat.mainFrame };

  // Upload as non-admin (asSubmission: true) -> should auto-match and call branch-push (zero approval!)
  const res1 = await handler(evt, "collabUploadSelectedToTeam", {
    id: ownerId,
    teamId: "team-math",
    items: [item],
    asSubmission: true,
    note: "补充三线表检查",
  });
  assert.equal(branchPushCalls, 1);
  assert.equal(submissionCalls, 0, "Origin-matched branch upload must bypass admin approval");
  assert.equal(res1.data.branched.length, 1);

  // If origin was deleted in team storage -> must fall back cleanly to new-item submission
  originDeleted = true;
  const res2 = await handler(evt, "collabUploadSelectedToTeam", {
    id: ownerId,
    teamId: "team-math",
    items: [item],
    asSubmission: true,
    note: "源条目已删，作为新条目投稿",
  });
  assert.equal(branchPushCalls, 2);
  assert.equal(submissionCalls, 1, "Must fall back to standalone upload when origin no longer exists");
  assert.equal(res2.data.branched.length, 0);
  assert.equal(res2.data.succeeded.length, 1);

  // 5. Pull teammate branch records derivedFromBranchId provenance & revertLocalModifiedAsset restores clean origin
  pullBranchToWorkspace(wsDir, {
    teamId: "team-math",
    teamName: "数学建模队",
    asset: initialAssets[0],
    branch: { id: "br-carol", name: "Carol 的分支", ownerName: "Carol", baseMainVersion: 2, baseMainRevisionId: "rev-latex-v2", headRevisionId: "brev-c1", draft: { content: "Carol 改进版内容。" } },
  });
  scanned = scanLocalWorkspaceAssets(wsDir);
  item = scanned.find((x) => x.key === "skill:latex-check");
  assert.equal(item.source, "team_modified");
  assert.equal(item.origin.branchId, "br-carol");
  assert.equal(item.origin.branchRevisionId, "brev-c1");

  revertLocalModifiedAsset(wsDir, "skill:latex-check");
  scanned = scanLocalWorkspaceAssets(wsDir);
  item = scanned.find((x) => x.key === "skill:latex-check");
  assert.equal(item.source, "team_synced");
  assert.equal(item.localModified, false);

  // 6. Binary file provenance lookup
  const binBuf = Buffer.from("CAD-TEMPLATE-BINARY-V1");
  const binHash = require("node:crypto").createHash("sha256").update(binBuf).digest("hex");
  const binAsset = {
    id: "asset-cad-1",
    kind: "file",
    title: "建筑图框模板",
    version: 1,
    mainHeadRevisionId: "rev-cad-v1",
    fileMeta: { fileName: "图框.dwg", sha256: binHash, objectKey: "teams/team-math/cad.dwg", sizeBytes: binBuf.length },
  };
  await syncSingleBinaryFile(
    wsDir,
    binAsset,
    async () => "https://mock/cad.dwg",
    async () => ({ ok: true, status: 200, arrayBuffer: async () => binBuf })
  );
  const foundBin = findBinaryFileOrigin([{ id: "ws-m", dir: wsDir }], path.join(wsDir, ".cocollab", "files", "图框.dwg"));
  assert.equal(foundBin.teamId, "team-math");
  assert.equal(foundBin.assetId, "asset-cad-1");
  assert.equal(foundBin.revisionId, "rev-cad-v1");
});

test("official China higher education catalog validates universities & colleges strictly and exposes schoolCatalog IPC", async () => {
  const {
    CHINA_UNIVERSITIES,
    isOfficialChinaSchool,
    normalizeOfficialSchool,
    getRawSchoolCatalogRows,
  } = require(path.join(__dirname, "..", "electron", "china-universities.cjs"));

  assert.ok(CHINA_UNIVERSITIES.length > 3200, "Catalog should contain 3200+ official Chinese universities & colleges");
  assert.ok(getRawSchoolCatalogRows().length === CHINA_UNIVERSITIES.length);
  assert.equal(isOfficialChinaSchool("青岛理工大学"), true);
  assert.equal(isOfficialChinaSchool("中央美术学院"), true);
  assert.equal(isOfficialChinaSchool("清华大学"), true);
  assert.equal(normalizeOfficialSchool("中国石油大学(华东)"), "中国石油大学（华东）");
  assert.equal(isOfficialChinaSchool("随便自己乱写大学"), false);
  assert.equal(normalizeOfficialSchool("不存在的野鸡学院"), "");
});
