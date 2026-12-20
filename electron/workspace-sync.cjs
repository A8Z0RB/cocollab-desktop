/**
 * Cocollab Local Workspace & Asset Sync Engine (v2 - Local Backups + BYOS File Sync)
 *
 * Syncs standardized text assets (skill | workflow | rule | doc) AND optional
 * BYOS team attachment files (file) into a real local workspace directory:
 *   - skill    -> .agents/skills/<slug>/SKILL.md
 *   - workflow -> .cocollab/workflows/<slug>.md + .agents/skills/workflow-<slug>/SKILL.md
 *   - rule     -> .cocollab/rules/<slug>.md (+ inlined into managed block of AGENTS.md)
 *   - doc      -> .cocollab/docs/<slug>.md (+ indexed in managed block of AGENTS.md)
 *   - file     -> .cocollab/files/<fileName> (hash-deduped download from team's own S3 bucket + indexed in AGENTS.md)
 *
 * Anti-bloat & Safety:
 *   - Before overwriting managed text assets, writes a lightweight JSON snapshot to
 *     .cocollab/backups/ (rolling cap = 5 snapshots, < 1 MB total, NEVER copies binary attachments).
 *   - Never touches or deletes user business files outside .cocollab/manifest.json.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MANAGED_START = "<!-- COCOLLAB:MANAGED:START -->";
const MANAGED_END = "<!-- COCOLLAB:MANAGED:END -->";
const NOTICE_START = "<!-- COCOLLAB:UPDATE_NOTICE:START -->";
const NOTICE_END = "<!-- COCOLLAB:UPDATE_NOTICE:END -->";
const VALID_KINDS = new Set(["skill", "workflow", "rule", "doc", "file", "link"]);
const MAX_LOCAL_BACKUPS = 5;
const KIND_ZH = { skill: "方法", workflow: "工作流", rule: "规范", doc: "文档", link: "外链", file: "专业文件" };

function fmtBytesShort(n) {
  if (!n) return "";
  if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
  if (n >= 1024) return Math.round(n / 1024) + " KB";
  return n + " B";
}

function sanitizeSlug(raw, fallback = "item") {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || `${fallback}-${crypto.randomBytes(3).toString("hex")}`;
}

function sanitizeFileName(raw) {
  const base = path.basename(String(raw || "file")).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim();
  return base.slice(0, 120) || "attachment.bin";
}

function ensureFrontmatter(name, description, body) {
  const text = String(body || "").trim();
  if (/^---\r?\n[\s\S]*?\r?\n---/.test(text)) return text + "\n";
  const safeName = String(name || "skill").replace(/[\r\n:"]/g, " ").trim();
  const safeDesc = String(description || safeName).replace(/[\r\n"]/g, " ").trim();
  return `---\nname: ${JSON.stringify(safeName)}\ndescription: ${JSON.stringify(safeDesc)}\n---\n\n${text}\n`;
}

function writeAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

function safeUnlinkWithin(workspaceDir, relPath) {
  const resolvedRoot = path.resolve(workspaceDir);
  const full = path.resolve(resolvedRoot, relPath);
  if (!full.startsWith(resolvedRoot + path.sep)) return;
  try {
    if (fs.existsSync(full) && fs.lstatSync(full).isFile()) {
      fs.unlinkSync(full);
      const parent = path.dirname(full);
      if (parent.startsWith(path.join(resolvedRoot, ".agents", "skills") + path.sep)) {
        try {
          if (fs.readdirSync(parent).length === 0) fs.rmdirSync(parent);
        } catch {}
      }
    }
  } catch {}
}

function buildAgentsManagedBlock(assets, meta = {}) {
  const rules = assets.filter((a) => a.kind === "rule");
  const skills = assets.filter((a) => a.kind === "skill");
  const workflows = assets.filter((a) => a.kind === "workflow");
  const docs = assets.filter((a) => a.kind === "doc");
  const links = assets.filter((a) => a.kind === "link");
  const files = assets.filter((a) => a.kind === "file");

  const lines = [MANAGED_START];
  if (meta.scope === "team") {
    lines.push(`# Cocollab 团队工作区：${meta.workspaceName || "未命名工作区"}`);
    lines.push(`- 所属团队：${meta.teamName || "团队"}${meta.school ? `（${meta.school}）` : ""}`);
    lines.push(`- 当前同步记录：第 ${meta.revision || 1} 次变更`);
  } else {
    lines.push(`# Cocollab 个人工作区：${meta.workspaceName || "个人工作区"}`);
  }
  lines.push("- 以下受管区块由 Cocollab 自动同步，请在区块外部编写你的个人补充说明。");

  if (rules.length) {
    lines.push("\n## 工作区规范（必须遵守）");
    for (const r of rules) {
      lines.push(`\n### ${r.title}`);
      if (r.description) lines.push(`> ${r.description}`);
      lines.push(String(r.content || "").trim());
    }
  }

  if (workflows.length) {
    lines.push("\n## 标准工作流程");
    lines.push("当用户提到以下流程或任务场景时，请先读取对应流程文档并按步骤执行：");
    for (const w of workflows) {
      lines.push(`- **${w.title}**（\`.cocollab/workflows/${w.slug}.md\`）：${w.description || "标准化执行流程"}`);
    }
  }

  if (docs.length) {
    lines.push("\n## 共享文本资料");
    lines.push("以下参考资料已同步到本地目录，需要时直接读取对应文件，不要臆造内容：");
    for (const d of docs) {
      lines.push(`- **${d.title}**（\`.cocollab/docs/${d.slug}.md\`）：${d.description || "团队参考资料"}`);
    }
  }

  if (links.length) {
    lines.push("\n## 共享外链与网盘资料");
    lines.push("以下外部在线文档与网盘资料已同步索引至 `.cocollab/links/`，需要时可查阅对应链接与提取码：");
    for (const l of links) {
      const lm = l.linkMeta || {};
      const prov = lm.provider ? `[${lm.provider}] ` : "";
      const code = lm.extractCode ? `（提取码：${lm.extractCode}）` : "";
      lines.push(`- **${prov}${l.title}**（\`.cocollab/links/${l.slug}.md\`）：${lm.url || ""}${code}${l.description ? ` — ${l.description}` : ""}`);
    }
  }

  if (files.length) {
    lines.push("\n## 共享专业文件与模板（支持按需拉取）");
    lines.push("以下专业附件已索引到本工作区；已同步到本地的可直接查看或加工，未下载的可提示用户在工作区资料中一键拉取（切勿臆造未下载文件的内容）：");
    const statusMap = meta.fileStatus || {};
    for (const f of files) {
      const fname = sanitizeFileName(f.fileMeta?.fileName || f.title);
      const st = statusMap[f.id];
      const sizeStr = f.fileMeta?.sizeBytes ? `，${fmtBytesShort(f.fileMeta.sizeBytes)}` : "";
      const stateTag = st?.downloaded
        ? st.outdated
          ? `本地为旧版 \`.cocollab/files/${fname}\`，云端有新版`
          : `已同步本地 \`.cocollab/files/${fname}\``
        : `云端索引，尚未下载到本地${sizeStr}`;
      lines.push(`- **${f.title}**（${stateTag}）：${f.description || "专业附件文件"}`);
    }
  }

  if (skills.length) {
    lines.push("\n## 已启用的方法（Skills）");
    for (const s of skills) {
      lines.push(`- \`${s.slug}\`（${s.title}）：${s.description || "已同步至 .agents/skills/"}`);
    }
  }

  lines.push(MANAGED_END);
  return lines.join("\n");
}

function updateAgentsMd(workspaceDir, managedBlock) {
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  let existing = "";
  try {
    if (fs.existsSync(agentsPath)) existing = fs.readFileSync(agentsPath, "utf8");
  } catch {
    existing = "";
  }
  let next;
  const startIdx = existing.indexOf(MANAGED_START);
  const endIdx = existing.indexOf(MANAGED_END);
  if (startIdx >= 0 && endIdx > startIdx) {
    next = existing.slice(0, startIdx) + managedBlock + existing.slice(endIdx + MANAGED_END.length);
  } else if (existing.trim()) {
    next = `${managedBlock}\n\n${existing.trim()}\n`;
  } else {
    next = `${managedBlock}\n`;
  }
  writeAtomic(agentsPath, next);
}

function stripNoticeBlock(text) {
  const s = text.indexOf(NOTICE_START);
  const e = text.indexOf(NOTICE_END);
  if (s >= 0 && e > s) {
    const before = text.slice(0, s).replace(/\n+$/, "");
    const after = text.slice(e + NOTICE_END.length).replace(/^\n+/, "");
    return [before, after].filter(Boolean).join("\n\n") + (before || after ? "\n" : "");
  }
  return text;
}

function writePendingUpdateNotice(workspaceDir, diff) {
  if (!diff || !diff.hasChanges) return clearPendingUpdateNotice(workspaceDir);
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  let existing = "";
  try {
    if (fs.existsSync(agentsPath)) existing = fs.readFileSync(agentsPath, "utf8");
  } catch {
    existing = "";
  }
  const clean = stripNoticeBlock(existing);
  const detailLines = [];
  for (const x of (diff.added || []).slice(0, 6)) {
    detailLines.push(`  - 新增${KIND_ZH[x.kind] || "资料"}：《${x.title}》${x.sizeBytes ? `（${fmtBytesShort(x.sizeBytes)}）` : ""}`);
  }
  for (const x of (diff.updated || []).slice(0, 6)) {
    detailLines.push(`  - 更新${KIND_ZH[x.kind] || "资料"}：《${x.title}》（第 ${x.fromVersion} 版 → 第 ${x.toVersion} 版）`);
  }
  for (const x of (diff.removed || []).slice(0, 4)) {
    detailLines.push(`  - 归档下架${KIND_ZH[x.kind] || "资料"}：《${x.title}》`);
  }
  const block = [
    NOTICE_START,
    `> **【Cocollab 团队更新提醒 · 待用户确认】**`,
    `> 团队「${diff.teamName || "当前团队"}」有新变更（第 ${diff.revision || "?"} 次变更）：${diff.summaryText || ""}`,
    ...detailLines,
    `> - 提醒原则：请仅在**新对话首轮**或**用户任务直接涉及上述资料**时，简短顺带告知用户有哪些更新，并询问是否点击界面顶部提示条同步；**切勿每轮重复提醒**，也切勿在未同步前臆造新版内容。`,
    NOTICE_END,
  ].join("\n");

  const managedEndIdx = clean.indexOf(MANAGED_END);
  let next;
  if (managedEndIdx >= 0) {
    const pos = managedEndIdx + MANAGED_END.length;
    const before = clean.slice(0, pos);
    const after = clean.slice(pos).replace(/^\n+/, "");
    next = after ? `${before}\n\n${block}\n\n${after}` : `${before}\n\n${block}\n`;
  } else {
    next = clean.trim() ? `${block}\n\n${clean.trim()}\n` : `${block}\n`;
  }
  writeAtomic(agentsPath, next);
}

function clearPendingUpdateNotice(workspaceDir) {
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  try {
    if (!fs.existsSync(agentsPath)) return;
    const existing = fs.readFileSync(agentsPath, "utf8");
    const stripped = stripNoticeBlock(existing);
    if (stripped !== existing) writeAtomic(agentsPath, stripped);
  } catch {}
}

function readLocalFileHashes(workspaceDir) {
  const hashMapPath = path.join(workspaceDir, ".cocollab", "file-hashes.json");
  try {
    if (fs.existsSync(hashMapPath)) return JSON.parse(fs.readFileSync(hashMapPath, "utf8")) || {};
  } catch {}
  return {};
}

function getLocalFileSyncStatus(workspaceDir, assets = []) {
  const hashes = readLocalFileHashes(workspaceDir);
  const filesDir = path.join(workspaceDir, ".cocollab", "files");
  const status = {};
  for (const a of assets || []) {
    if (!a || a.kind !== "file" || !a.fileMeta?.fileName) continue;
    const fname = sanitizeFileName(a.fileMeta.fileName);
    const full = path.join(filesDir, fname);
    const exists = fs.existsSync(full);
    const matchesHash = Boolean(exists && a.fileMeta.sha256 && hashes[fname] === a.fileMeta.sha256);
    status[a.id] = {
      fileName: fname,
      localPath: full,
      downloaded: exists,
      outdated: Boolean(exists && a.fileMeta.sha256 && !matchesHash),
    };
  }
  return status;
}

function computeTeamUpdateDiff(workspaceDir, remoteAssets = [], remoteRevision = 0, teamName = "") {
  const manifest = readWorkspaceManifest(workspaceDir);
  const localAssets = Array.isArray(manifest?.assets) ? manifest.assets : [];
  const localById = new Map(localAssets.map((a) => [a.id, a]));
  const remoteById = new Map((remoteAssets || []).map((a) => [a.id, a]));

  const added = [];
  const updated = [];
  const removed = [];

  for (const r of remoteAssets || []) {
    if (!r || !VALID_KINDS.has(r.kind)) continue;
    const prev = localById.get(r.id);
    if (!prev) {
      added.push({
        id: r.id,
        kind: r.kind,
        title: r.title,
        version: r.version || 1,
        sizeBytes: r.fileMeta?.sizeBytes || 0,
      });
    } else if (
      (r.version || 1) !== (prev.version || 1) ||
      (r.content || "") !== (prev.content || "") ||
      (r.fileMeta?.sha256 || "") !== (prev.fileMeta?.sha256 || "") ||
      (r.linkMeta?.url || "") !== (prev.linkMeta?.url || "") ||
      (r.linkMeta?.extractCode || "") !== (prev.linkMeta?.extractCode || "")
    ) {
      updated.push({
        id: r.id,
        kind: r.kind,
        title: r.title,
        fromVersion: prev.version || 1,
        toVersion: r.version || 1,
        sizeBytes: r.fileMeta?.sizeBytes || 0,
      });
    }
  }

  for (const l of localAssets) {
    if (!remoteById.has(l.id)) {
      removed.push({ id: l.id, kind: l.kind, title: l.title });
    }
  }

  const aiChanges = [
    ...added.filter((x) => x.kind !== "file").map((x) => ({ op: "add", ...x })),
    ...updated.filter((x) => x.kind !== "file").map((x) => ({ op: "update", ...x })),
    ...removed.filter((x) => x.kind !== "file").map((x) => ({ op: "remove", ...x })),
  ];
  const fileChanges = [
    ...added.filter((x) => x.kind === "file").map((x) => ({ op: "add", ...x })),
    ...updated.filter((x) => x.kind === "file").map((x) => ({ op: "update", ...x })),
    ...removed.filter((x) => x.kind === "file").map((x) => ({ op: "remove", ...x })),
  ];

  const pieces = [];
  for (const x of updated.slice(0, 2)) {
    pieces.push(`更新${KIND_ZH[x.kind] || "资料"}《${x.title}》(v${x.fromVersion}→v${x.toVersion})`);
  }
  for (const x of added.slice(0, 2)) {
    pieces.push(`新增${KIND_ZH[x.kind] || "资料"}《${x.title}》${x.sizeBytes ? `(${fmtBytesShort(x.sizeBytes)})` : ""}`);
  }
  if (removed.length) {
    pieces.push(`归档 ${removed.length} 份资料`);
  }
  const totalCount = added.length + updated.length + removed.length;
  const shown = Math.min(2, updated.length) + Math.min(2, added.length) + (removed.length ? 1 : 0);
  if (totalCount > shown) pieces.push(`等共 ${totalCount} 项`);

  return {
    hasChanges: totalCount > 0,
    totalCount,
    revision: remoteRevision,
    teamName,
    added,
    updated,
    removed,
    aiChanges,
    fileChanges,
    summaryText: pieces.join("、") || `团队资料已更新至第 ${remoteRevision} 次变更`,
    checkedAt: Date.now(),
  };
}

// ---- Rolling Lightweight Local Snapshots (JSON only, max 5, never duplicates binaries) ----
function saveLocalBackupSnapshot(workspaceDir, prevManifest) {
  if (!prevManifest || !Array.isArray(prevManifest.assets) || prevManifest.assets.length === 0) return;
  const backupsDir = path.join(workspaceDir, ".cocollab", "backups");
  fs.mkdirSync(backupsDir, { recursive: true });
  const stamp = Date.now();
  const rev = prevManifest.revision || 0;
  const name = `backup-r${rev}-${stamp}.json`;
  const payload = {
    name,
    revision: rev,
    teamId: prevManifest.teamId || "",
    teamName: prevManifest.teamName || "",
    scope: prevManifest.scope || "team",
    savedAt: stamp,
    assetCount: prevManifest.assets.length,
    assets: prevManifest.assets,
  };
  writeAtomic(path.join(backupsDir, name), JSON.stringify(payload));

  // Enforce rolling cap = MAX_LOCAL_BACKUPS
  try {
    const entries = fs
      .readdirSync(backupsDir)
      .filter((f) => f.startsWith("backup-") && f.endsWith(".json"))
      .map((f) => ({ f, mtime: fs.statSync(path.join(backupsDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const old of entries.slice(MAX_LOCAL_BACKUPS)) {
      try { fs.unlinkSync(path.join(backupsDir, old.f)); } catch {}
    }
  } catch {}
}

function listLocalBackups(workspaceDir) {
  const backupsDir = path.join(workspaceDir, ".cocollab", "backups");
  if (!fs.existsSync(backupsDir)) return [];
  const out = [];
  for (const f of fs.readdirSync(backupsDir)) {
    if (!f.startsWith("backup-") || !f.endsWith(".json")) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(backupsDir, f), "utf8"));
      out.push({
        name: f,
        revision: parsed.revision || 0,
        savedAt: parsed.savedAt || 0,
        assetCount: parsed.assetCount || (parsed.assets || []).length,
      });
    } catch {}
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

function restoreLocalBackup(workspaceDir, backupName, meta = {}) {
  const safeName = path.basename(String(backupName || ""));
  const full = path.join(workspaceDir, ".cocollab", "backups", safeName);
  if (!fs.existsSync(full)) throw new Error("本地备份不存在或已被清理");
  const snap = JSON.parse(fs.readFileSync(full, "utf8"));
  return syncManagedAssets(workspaceDir, snap.assets || [], {
    ...meta,
    scope: snap.scope || meta.scope || "team",
    teamId: snap.teamId || meta.teamId || "",
    teamName: snap.teamName || meta.teamName || "",
    revision: snap.revision || 0,
    skipBackup: true,
  });
}

function syncManagedAssets(workspaceDir, assets = [], meta = {}) {
  fs.mkdirSync(workspaceDir, { recursive: true });
  const cocollabDir = path.join(workspaceDir, ".cocollab");
  fs.mkdirSync(cocollabDir, { recursive: true });
  const manifestPath = path.join(cocollabDir, "manifest.json");

  let prevManifest = null;
  let prevFiles = [];
  try {
    if (fs.existsSync(manifestPath)) {
      prevManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (Array.isArray(prevManifest?.files)) prevFiles = prevManifest.files;
    }
  } catch {}

  // Save rolling lightweight backup before overwriting team workspace with a different revision
  if (
    !meta.skipBackup &&
    meta.scope === "team" &&
    prevManifest &&
    prevManifest.revision &&
    meta.revision &&
    prevManifest.revision !== meta.revision
  ) {
    saveLocalBackupSnapshot(workspaceDir, prevManifest);
  }

  const normalized = [];
  const nextFiles = new Set();

  for (const raw of assets) {
    if (!raw || !VALID_KINDS.has(raw.kind) || !raw.title) continue;
    if (raw.kind !== "file" && raw.kind !== "link" && !raw.content) continue;
    if (raw.kind === "link" && !raw.linkMeta?.url) continue;
    const slug = sanitizeSlug(raw.slug || raw.title, raw.kind);
    const item = { ...raw, slug };
    normalized.push(item);

    if (item.kind === "skill") {
      const rel = path.join(".agents", "skills", slug, "SKILL.md");
      writeAtomic(path.join(workspaceDir, rel), ensureFrontmatter(slug, item.description || item.title, item.content));
      nextFiles.add(rel);
    } else if (item.kind === "workflow") {
      const relDoc = path.join(".cocollab", "workflows", `${slug}.md`);
      writeAtomic(path.join(workspaceDir, relDoc), `# ${item.title}\n\n${item.description ? `> ${item.description}\n\n` : ""}${item.content.trim()}\n`);
      nextFiles.add(relDoc);
      const wfSkillSlug = `workflow-${slug}`;
      const relSkill = path.join(".agents", "skills", wfSkillSlug, "SKILL.md");
      writeAtomic(path.join(workspaceDir, relSkill), ensureFrontmatter(wfSkillSlug, `工作流：${item.title}${item.description ? " - " + item.description : ""}`, item.content));
      nextFiles.add(relSkill);
    } else if (item.kind === "rule") {
      const rel = path.join(".cocollab", "rules", `${slug}.md`);
      writeAtomic(path.join(workspaceDir, rel), `# ${item.title}\n\n${item.description ? `> ${item.description}\n\n` : ""}${item.content.trim()}\n`);
      nextFiles.add(rel);
    } else if (item.kind === "doc") {
      const rel = path.join(".cocollab", "docs", `${slug}.md`);
      writeAtomic(path.join(workspaceDir, rel), `# ${item.title}\n\n${item.description ? `> ${item.description}\n\n` : ""}${item.content.trim()}\n`);
      nextFiles.add(rel);
    } else if (item.kind === "link" && item.linkMeta?.url) {
      const rel = path.join(".cocollab", "links", `${slug}.md`);
      const lm = item.linkMeta;
      const mdLines = [
        `# ${item.title}`,
        "",
        `- **来源**：${lm.provider || "外部链接"}`,
        `- **链接**：${lm.url}`,
      ];
      if (lm.extractCode) mdLines.push(`- **提取码**：\`${lm.extractCode}\``);
      if (item.description) mdLines.push("", `> ${item.description}`);
      if (item.content && item.content.trim()) mdLines.push("", item.content.trim());
      writeAtomic(path.join(workspaceDir, rel), mdLines.join("\n") + "\n");
      nextFiles.add(rel);
    } else if (item.kind === "file" && item.fileMeta?.fileName) {
      const rel = path.join(".cocollab", "files", sanitizeFileName(item.fileMeta.fileName));
      nextFiles.add(rel);
    }
  }

  for (const oldRel of prevFiles) {
    if (!nextFiles.has(oldRel)) {
      safeUnlinkWithin(workspaceDir, oldRel);
    }
  }

  const fileStatus = getLocalFileSyncStatus(workspaceDir, normalized);
  updateAgentsMd(workspaceDir, buildAgentsManagedBlock(normalized, { ...meta, fileStatus }));
  clearPendingUpdateNotice(workspaceDir);

  const manifest = {
    scope: meta.scope || "personal",
    teamId: meta.teamId || "",
    teamName: meta.teamName || "",
    revision: meta.revision || 0,
    syncedAt: Date.now(),
    files: [...nextFiles],
    assets: normalized.map((a) => ({
      id: a.id || `${a.kind}:${a.slug}`,
      kind: a.kind,
      slug: a.slug,
      title: a.title,
      description: a.description || "",
      tags: Array.isArray(a.tags) ? a.tags : [],
      version: a.version || 1,
      authorName: a.authorName || "",
      updatedAt: a.updatedAt || Date.now(),
      content: a.content || "",
      fileMeta: a.fileMeta || null,
      linkMeta: a.linkMeta || null,
    })),
  };
  writeAtomic(manifestPath, JSON.stringify(manifest, null, 2));
  return { count: normalized.length, files: manifest.files, syncedAt: manifest.syncedAt };
}

/**
 * Hash-incremental binary file sync from a team's BYOS S3 bucket into .cocollab/files/.
 */
async function syncTeamBinaryFiles(workspaceDir, assets, getDownloadUrl, fetchImpl = fetch) {
  const fileAssets = (assets || []).filter((a) => a.kind === "file" && a.fileMeta?.objectKey && a.fileMeta?.sha256);
  const filesDir = path.join(workspaceDir, ".cocollab", "files");
  const hashMapPath = path.join(workspaceDir, ".cocollab", "file-hashes.json");
  let localHashes = {};
  try {
    if (fs.existsSync(hashMapPath)) localHashes = JSON.parse(fs.readFileSync(hashMapPath, "utf8")) || {};
  } catch {}

  let downloaded = 0;
  let skipped = 0;
  const errors = [];
  const nextHashes = {};

  if (fileAssets.length) fs.mkdirSync(filesDir, { recursive: true });

  for (const asset of fileAssets) {
    const fname = sanitizeFileName(asset.fileMeta.fileName || asset.title);
    const dest = path.join(filesDir, fname);
    if (fs.existsSync(dest) && localHashes[fname] === asset.fileMeta.sha256) {
      nextHashes[fname] = asset.fileMeta.sha256;
      skipped++;
      continue;
    }
    try {
      const target = await getDownloadUrl(asset.fileMeta.objectKey, fname);
      const url = typeof target === "string" ? target : target?.url;
      const headers = typeof target === "object" && target?.headers ? target.headers : undefined;
      if (!url) continue;
      const resp = await fetchImpl(url, { headers, signal: AbortSignal.timeout(45000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = Buffer.from(await resp.arrayBuffer());
      const actualHash = crypto.createHash("sha256").update(buf).digest("hex");
      if (actualHash !== asset.fileMeta.sha256) {
        throw new Error("文件校验不一致");
      }
      const tmp = `${dest}.tmp.${process.pid}`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, dest);
      nextHashes[fname] = actualHash;
      downloaded++;
    } catch (err) {
      errors.push(`${fname}: ${err.message}`);
    }
  }

  writeAtomic(hashMapPath, JSON.stringify(nextHashes, null, 2));
  // Refresh AGENTS.md file synced indicators cleanly
  const manifest = readWorkspaceManifest(workspaceDir);
  if (manifest?.assets) {
    const fileStatus = getLocalFileSyncStatus(workspaceDir, manifest.assets);
    updateAgentsMd(workspaceDir, buildAgentsManagedBlock(manifest.assets, { ...manifest, fileStatus }));
  }
  return { downloaded, skipped, errors };
}

/**
 * On-demand single binary file pull into .cocollab/files/<fileName>.
 */
async function syncSingleBinaryFile(workspaceDir, asset, getDownloadUrl, fetchImpl = fetch) {
  if (!asset || asset.kind !== "file" || !asset.fileMeta?.objectKey || !asset.fileMeta?.sha256) {
    throw new Error("无效的专业文件资料");
  }
  const filesDir = path.join(workspaceDir, ".cocollab", "files");
  const hashMapPath = path.join(workspaceDir, ".cocollab", "file-hashes.json");
  const localHashes = readLocalFileHashes(workspaceDir);
  const fname = sanitizeFileName(asset.fileMeta.fileName || asset.title);
  const dest = path.join(filesDir, fname);

  if (fs.existsSync(dest) && localHashes[fname] === asset.fileMeta.sha256) {
    return { downloaded: false, alreadyLatest: true, fileName: fname, localPath: dest };
  }

  fs.mkdirSync(filesDir, { recursive: true });
  const target = await getDownloadUrl(asset.fileMeta.objectKey, fname);
  const url = typeof target === "string" ? target : target?.url;
  const headers = typeof target === "object" && target?.headers ? target.headers : undefined;
  if (!url) throw new Error("无法获取文件下载地址");
  const resp = await fetchImpl(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!resp.ok) throw new Error(`下载失败（HTTP ${resp.status}）`);
  const buf = Buffer.from(await resp.arrayBuffer());
  const actualHash = crypto.createHash("sha256").update(buf).digest("hex");
  if (actualHash !== asset.fileMeta.sha256) {
    throw new Error("文件完整性校验不一致");
  }
  const tmp = `${dest}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, dest);
  localHashes[fname] = actualHash;
  writeAtomic(hashMapPath, JSON.stringify(localHashes, null, 2));

  const manifest = readWorkspaceManifest(workspaceDir);
  if (manifest?.assets) {
    const fileStatus = getLocalFileSyncStatus(workspaceDir, manifest.assets);
    updateAgentsMd(workspaceDir, buildAgentsManagedBlock(manifest.assets, { ...manifest, fileStatus }));
  }
  return { downloaded: true, alreadyLatest: false, fileName: fname, localPath: dest };
}

function readWorkspaceManifest(workspaceDir) {
  try {
    const p = path.join(workspaceDir, ".cocollab", "manifest.json");
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {}
  return null;
}

function readPersonalAssets(workspaceDir) {
  try {
    const p = path.join(workspaceDir, ".cocollab", "personal-assets.json");
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function savePersonalAssets(workspaceDir, assets, meta = {}) {
  const p = path.join(workspaceDir, ".cocollab", "personal-assets.json");
  writeAtomic(p, JSON.stringify(assets, null, 2));
  return syncManagedAssets(workspaceDir, assets, { ...meta, scope: "personal" });
}

function upsertPersonalAsset(workspaceDir, assetInput, meta = {}) {
  const list = readPersonalAssets(workspaceDir);
  const kind = String(assetInput.kind || "").trim();
  if (!VALID_KINDS.has(kind)) throw new Error("无效的资料类型");
  const title = String(assetInput.title || "").trim().slice(0, 80);
  const content = String(assetInput.content || "").trim();
  if (!title || !content) throw new Error("请填写标题和正文内容");
  const slug = sanitizeSlug(assetInput.slug || title, kind);
  const description = String(assetInput.description || "").trim().slice(0, 240);
  const tags = Array.isArray(assetInput.tags)
    ? assetInput.tags
    : String(assetInput.tags || "").split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
  const now = Date.now();
  const idx = assetInput.id
    ? list.findIndex((a) => a.id === assetInput.id)
    : list.findIndex((a) => a.kind === kind && a.slug === slug);
  let saved;
  if (idx >= 0) {
    saved = { ...list[idx], kind, slug, title, description, content, tags, version: (list[idx].version || 1) + 1, updatedAt: now };
    list[idx] = saved;
  } else {
    saved = {
      id: crypto.randomUUID(),
      kind,
      slug,
      title,
      description,
      content,
      tags,
      sourceHubId: assetInput.sourceHubId || "",
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    list.unshift(saved);
  }
  savePersonalAssets(workspaceDir, list, meta);
  return { asset: saved, assets: list };
}

function deletePersonalAsset(workspaceDir, assetId, meta = {}) {
  const list = readPersonalAssets(workspaceDir).filter((a) => a.id !== assetId);
  savePersonalAssets(workspaceDir, list, meta);
  return { assets: list };
}

module.exports = {
  sanitizeSlug,
  syncManagedAssets,
  syncTeamBinaryFiles,
  syncSingleBinaryFile,
  getLocalFileSyncStatus,
  computeTeamUpdateDiff,
  writePendingUpdateNotice,
  clearPendingUpdateNotice,
  listLocalBackups,
  restoreLocalBackup,
  readWorkspaceManifest,
  readPersonalAssets,
  savePersonalAssets,
  upsertPersonalAsset,
  deletePersonalAsset,
  MANAGED_START,
  MANAGED_END,
  NOTICE_START,
  NOTICE_END,
  MAX_LOCAL_BACKUPS,
};
