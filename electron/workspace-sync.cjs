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
const LOCAL_RULES_START = "<!-- COCOLLAB:LOCAL_RULES:START -->";
const LOCAL_RULES_END = "<!-- COCOLLAB:LOCAL_RULES:END -->";
const VALID_KINDS = new Set(["skill", "workflow", "rule", "doc", "file", "link"]);
const MAX_LOCAL_BACKUPS = 5;
const KIND_ZH = { rule: "规范", skill: "Skill", workflow: "Skill", doc: "资料", link: "外链", file: "文件" };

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

function normalizeTextContent(raw) {
  return String(raw || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

function sha256Hex(raw) {
  return crypto.createHash("sha256").update(String(raw || ""), "utf8").digest("hex");
}

function computeAssetContentSha256(asset) {
  if (!asset) return "";
  if (asset.kind === "file") {
    return String(asset.fileMeta?.sha256 || "").trim().toLowerCase();
  }
  if (asset.kind === "link") {
    return sha256Hex(
      JSON.stringify({
        kind: "link",
        title: String(asset.title || "").trim(),
        url: String(asset.linkMeta?.url || "").trim(),
        extractCode: String(asset.linkMeta?.extractCode || "").trim(),
        content: normalizeTextContent(asset.content),
      })
    );
  }
  return sha256Hex(
    JSON.stringify({
      kind: String(asset.kind || ""),
      slug: String(asset.slug || ""),
      title: String(asset.title || "").trim(),
      description: String(asset.description || "").trim(),
      content: normalizeTextContent(asset.content),
    })
  );
}

function computeManifestHash(assets = []) {
  const active = (assets || [])
    .filter((a) => a && VALID_KINDS.has(a.kind) && a.title && !a.archived)
    .slice()
    .sort((a, b) => String(a.id || "").localeCompare(String(b.id || "")))
    .map((a) => ({
      id: a.id || `${a.kind}:${sanitizeSlug(a.slug || a.title, a.kind)}`,
      kind: a.kind,
      slug: sanitizeSlug(a.slug || a.title, a.kind),
      revisionId: a.mainHeadRevisionId || a.revisionId || "",
      contentSha256: a.contentSha256 || computeAssetContentSha256(a),
    }));
  return sha256Hex(JSON.stringify(active));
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
    lines.push("\n## 一、规范与要求（每次对话始终遵守）");
    for (const r of rules) {
      lines.push(`\n### ${r.title}`);
      if (r.description) lines.push(`> ${r.description}`);
      lines.push(String(r.content || "").trim());
    }
  }

  if (skills.length || workflows.length) {
    lines.push("\n## 二、Skills（专业能力与步骤流程，遇到对应任务时按需调用）");
    for (const s of skills) {
      lines.push(`- \`${s.slug}\`（**${s.title}**）：${s.description || "已同步至 .agents/skills/"}`);
    }
    for (const w of workflows) {
      lines.push(`- \`workflow-${w.slug}\`（**${w.title}**，\`.cocollab/workflows/${w.slug}.md\`）：${w.description || "已同步至 .agents/skills/"}`);
    }
  }

  if (docs.length || links.length || files.length) {
    lines.push("\n## 三、资料（参考文档 / 外链 / 专业附件）");
    if (docs.length) {
      lines.push("\n### 在线文本资料");
      for (const d of docs) {
        lines.push(`- **${d.title}**（\`.cocollab/docs/${d.slug}.md\`）：${d.description || "参考资料"}`);
      }
    }
    if (links.length) {
      lines.push("\n### 网盘与在线文档外链");
      for (const l of links) {
        const lm = l.linkMeta || {};
        const prov = lm.provider ? `[${lm.provider}] ` : "";
        const code = lm.extractCode ? `（提取码：${lm.extractCode}）` : "";
        lines.push(`- **${prov}${l.title}**（\`.cocollab/links/${l.slug}.md\`）：${lm.url || ""}${code}${l.description ? ` — ${l.description}` : ""}`);
      }
    }
    if (files.length) {
      lines.push("\n### 专业附件与模板（支持按需拉取）");
      lines.push("已同步到本地的可直接读取或基于副本加工；尚未下载到本地的可提示用户在工作区资料中一键拉取（切勿臆造未下载文件的内容）：");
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

function stripMarkerBlock(text, startMark, endMark) {
  const s = text.indexOf(startMark);
  const e = text.indexOf(endMark);
  if (s >= 0 && e > s) {
    const before = text.slice(0, s).replace(/\n+$/, "");
    const after = text.slice(e + endMark.length).replace(/^\n+/, "");
    return [before, after].filter(Boolean).join("\n\n") + (before || after ? "\n" : "");
  }
  return text;
}

function stripNoticeBlock(text) {
  return stripMarkerBlock(text, NOTICE_START, NOTICE_END);
}

function stripLocalRulesBlock(text) {
  return stripMarkerBlock(text, LOCAL_RULES_START, LOCAL_RULES_END);
}

function syncLocalRulesToAgentsMd(workspaceDir) {
  if (!workspaceDir || !fs.existsSync(workspaceDir)) return;
  const manifest = readWorkspaceManifest(workspaceDir);
  const managedFiles = new Set((manifest?.files || []).map((f) => String(f || "").replace(/\\/g, "/")));
  const rulesDir = path.join(workspaceDir, ".cocollab", "rules");
  const localRules = [];
  if (fs.existsSync(rulesDir)) {
    const entries = fs
      .readdirSync(rulesDir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".md"))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const rel = `.cocollab/rules/${entry.name}`;
      if (managedFiles.has(rel)) continue;
      try {
        const parsed = parseMarkdownFile(fs.readFileSync(path.join(rulesDir, entry.name), "utf8"));
        if (!parsed.body) continue;
        localRules.push({
          title: parsed.name || entry.name.replace(/\.md$/i, ""),
          description: parsed.description || "",
          content: parsed.body,
        });
      } catch {}
    }
  }
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  let existing = "";
  try {
    if (fs.existsSync(agentsPath)) existing = fs.readFileSync(agentsPath, "utf8");
  } catch {
    existing = "";
  }
  const clean = stripLocalRulesBlock(existing);
  if (localRules.length === 0) {
    if (clean !== existing) writeAtomic(agentsPath, clean);
    return;
  }
  const blockLines = [
    LOCAL_RULES_START,
    "## 本工作区补充规范（本地 / AI 自建，同步时保留）",
  ];
  for (const r of localRules) {
    blockLines.push(`\n### ${r.title}`);
    if (r.description) blockLines.push(`> ${r.description}`);
    blockLines.push(r.content.trim());
  }
  blockLines.push(LOCAL_RULES_END);
  const block = blockLines.join("\n");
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
  if (next !== existing) writeAtomic(agentsPath, next);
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

function readLocalFileOrigins(workspaceDir) {
  const p = path.join(workspaceDir, ".cocollab", "file-origins.json");
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8")) || {};
  } catch {}
  return {};
}

function writeLocalFileOrigins(workspaceDir, origins) {
  const p = path.join(workspaceDir, ".cocollab", "file-origins.json");
  writeAtomic(p, JSON.stringify(origins || {}, null, 2));
}

function readLocalBranchOrigins(workspaceDir) {
  const p = path.join(workspaceDir, ".cocollab", "branch-origins.json");
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8")) || {};
  } catch {}
  return {};
}

function writeLocalBranchOrigins(workspaceDir, origins) {
  const p = path.join(workspaceDir, ".cocollab", "branch-origins.json");
  writeAtomic(p, JSON.stringify(origins || {}, null, 2));
}

function findBinaryFileOrigin(workspaces, filePath) {
  if (!filePath || !Array.isArray(workspaces)) return null;
  const resolved = path.resolve(filePath).toLowerCase();
  for (const ws of workspaces) {
    if (!ws?.dir) continue;
    const filesDir = path.resolve(ws.dir, ".cocollab", "files").toLowerCase();
    if (!resolved.startsWith(filesDir + path.sep)) continue;
    const fname = path.basename(filePath);
    const origins = readLocalFileOrigins(ws.dir);
    if (origins[fname]?.assetId) {
      return { ...origins[fname], workspaceId: ws.id, workspaceDir: ws.dir, fileName: fname };
    }
    const manifest = readWorkspaceManifest(ws.dir);
    if (manifest?.scope === "team" && manifest.teamId) {
      const hit = (manifest.assets || []).find(
        (a) => a.kind === "file" && sanitizeFileName(a.fileMeta?.fileName || a.title) === fname
      );
      if (hit?.id) {
        return {
          teamId: manifest.teamId,
          teamName: manifest.teamName || ws.teamName || "",
          assetId: hit.id,
          title: hit.title || fname,
          version: hit.version || 1,
          revisionId: hit.mainHeadRevisionId || hit.revisionId || "",
          sha256: hit.fileMeta?.sha256 || "",
          workspaceId: ws.id,
          workspaceDir: ws.dir,
          fileName: fname,
        };
      }
    }
  }
  return null;
}

function isManagedTextFileLocallyModified(workspaceDir, prevAsset) {
  if (!workspaceDir || !prevAsset || prevAsset.kind === "file" || prevAsset.kind === "link") return false;
  const slug = sanitizeSlug(prevAsset.slug || prevAsset.title, prevAsset.kind);
  const rel =
    prevAsset.kind === "skill"
      ? path.join(".agents", "skills", slug, "SKILL.md")
      : prevAsset.kind === "workflow"
        ? path.join(".cocollab", "workflows", `${slug}.md`)
        : prevAsset.kind === "rule"
          ? path.join(".cocollab", "rules", `${slug}.md`)
          : path.join(".cocollab", "docs", `${slug}.md`);
  const full = path.join(workspaceDir, rel);
  if (!fs.existsSync(full)) return false;
  try {
    const raw = fs.readFileSync(full, "utf8");
    const parsed = parseMarkdownFile(raw);
    return normalizeTextContent(parsed.body) !== normalizeTextContent(prevAsset.content || "");
  } catch {
    return false;
  }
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

function computeTeamUpdateDiff(workspaceDir, remoteAssets = [], remoteRevision = 0, teamName = "", remoteManifestHash = "") {
  const manifest = readWorkspaceManifest(workspaceDir);
  const localAssets = Array.isArray(manifest?.assets) ? manifest.assets : [];
  if (remoteManifestHash && manifest?.manifestHash && manifest.manifestHash === remoteManifestHash) {
    return {
      hasChanges: false,
      totalCount: 0,
      revision: remoteRevision,
      manifestHash: remoteManifestHash,
      teamName,
      added: [],
      updated: [],
      removed: [],
      aiChanges: [],
      fileChanges: [],
      summaryText: "",
      checkedAt: Date.now(),
    };
  }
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
    } else {
      const rRevId = r.mainHeadRevisionId || r.revisionId || "";
      const pRevId = prev.mainHeadRevisionId || prev.revisionId || "";
      const rHash = r.contentSha256 || computeAssetContentSha256(r);
      const pHash = prev.contentSha256 || computeAssetContentSha256(prev);
      const revChanged = Boolean(rRevId && pRevId && rRevId !== pRevId);
      const hashChanged = rHash !== pHash;
      const changed = rRevId && pRevId ? revChanged && hashChanged : hashChanged;
      if (changed) {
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
  const prevByKey = new Map();
  if (meta.scope === "team" && Array.isArray(prevManifest?.assets)) {
    for (const pa of prevManifest.assets) {
      if (!pa || !VALID_KINDS.has(pa.kind)) continue;
      const pSlug = sanitizeSlug(pa.slug || pa.title, pa.kind);
      prevByKey.set(`${pa.kind}:${pSlug}`, pa);
    }
  }
  const branchOrigins = meta.scope === "team" ? readLocalBranchOrigins(workspaceDir) : {};
  let branchOriginsChanged = false;
  const effectiveForAgents = [];

  for (const raw of assets) {
    if (!raw || !VALID_KINDS.has(raw.kind) || !raw.title) continue;
    if (raw.kind !== "file" && raw.kind !== "link" && !raw.content) continue;
    if (raw.kind === "link" && !raw.linkMeta?.url) continue;
    const slug = sanitizeSlug(raw.slug || raw.title, raw.kind);
    const item = { ...raw, slug };
    normalized.push(item);

    // Protect locally modified team text files from being silently overwritten during sync
    const itemKey = `${item.kind}:${slug}`;
    const prevAsset = prevByKey.get(itemKey);
    const locallyDirty =
      meta.scope === "team" &&
      !meta.forceOverwriteLocal &&
      item.kind !== "file" &&
      item.kind !== "link" &&
      prevAsset &&
      isManagedTextFileLocallyModified(workspaceDir, prevAsset);

    if (locallyDirty) {
      // Preserve the base main version/revision the user started editing from
      if (!branchOrigins[itemKey]) {
        branchOrigins[itemKey] = {
          teamId: meta.teamId || prevManifest?.teamId || "",
          teamName: meta.teamName || prevManifest?.teamName || "",
          assetId: prevAsset.id || item.id,
          title: prevAsset.title || item.title,
          baseMainVersion: prevAsset.version || 1,
          baseMainRevisionId: prevAsset.mainHeadRevisionId || prevAsset.revisionId || "",
          branchId: "",
          branchRevisionId: "",
          branchName: "",
          ownerName: "",
          detectedAt: Date.now(),
        };
        branchOriginsChanged = true;
      }
      if (item.kind === "skill") nextFiles.add(path.join(".agents", "skills", slug, "SKILL.md"));
      else if (item.kind === "workflow") {
        nextFiles.add(path.join(".cocollab", "workflows", `${slug}.md`));
        nextFiles.add(path.join(".agents", "skills", `workflow-${slug}`, "SKILL.md"));
      } else if (item.kind === "rule") {
        const rel = path.join(".cocollab", "rules", `${slug}.md`);
        nextFiles.add(rel);
        try {
          const parsed = parseMarkdownFile(fs.readFileSync(path.join(workspaceDir, rel), "utf8"));
          effectiveForAgents.push({ ...item, title: parsed.name || item.title, description: parsed.description || item.description, content: parsed.body || item.content });
          continue;
        } catch {}
      } else if (item.kind === "doc") nextFiles.add(path.join(".cocollab", "docs", `${slug}.md`));
      effectiveForAgents.push(item);
      continue;
    }

    effectiveForAgents.push(item);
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

  if (branchOriginsChanged) writeLocalBranchOrigins(workspaceDir, branchOrigins);

  for (const oldRel of prevFiles) {
    if (!nextFiles.has(oldRel)) {
      safeUnlinkWithin(workspaceDir, oldRel);
    }
  }

  const fileStatus = getLocalFileSyncStatus(workspaceDir, normalized);
  updateAgentsMd(workspaceDir, buildAgentsManagedBlock(effectiveForAgents, { ...meta, fileStatus }));
  clearPendingUpdateNotice(workspaceDir);

  const manifestAssets = normalized.map((a) => ({
    id: a.id || `${a.kind}:${a.slug}`,
    kind: a.kind,
    slug: a.slug,
    title: a.title,
    description: a.description || "",
    tags: Array.isArray(a.tags) ? a.tags : [],
    version: a.version || 1,
    revisionId: a.mainHeadRevisionId || a.revisionId || "",
    mainHeadRevisionId: a.mainHeadRevisionId || a.revisionId || "",
    contentSha256: a.contentSha256 || computeAssetContentSha256(a),
    authorName: a.authorName || "",
    updatedAt: a.updatedAt || Date.now(),
    content: a.content || "",
    fileMeta: a.fileMeta || null,
    linkMeta: a.linkMeta || null,
  }));
  const manifestHash = meta.manifestHash || computeManifestHash(manifestAssets);
  const manifest = {
    scope: meta.scope || "personal",
    teamId: meta.teamId || "",
    teamName: meta.teamName || "",
    revision: meta.revision || 0,
    manifestHash,
    syncedAt: Date.now(),
    files: [...nextFiles],
    assets: manifestAssets,
  };
  writeAtomic(manifestPath, JSON.stringify(manifest, null, 2));
  return { count: normalized.length, files: manifest.files, syncedAt: manifest.syncedAt, manifestHash };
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
  const fileOrigins = readLocalFileOrigins(workspaceDir);
  const manifestForOrigins = readWorkspaceManifest(workspaceDir);
  const teamIdForOrigins = manifestForOrigins?.teamId || "";
  const teamNameForOrigins = manifestForOrigins?.teamName || "";

  if (fileAssets.length) fs.mkdirSync(filesDir, { recursive: true });

  for (const asset of fileAssets) {
    const fname = sanitizeFileName(asset.fileMeta.fileName || asset.title);
    const dest = path.join(filesDir, fname);
    if (fs.existsSync(dest) && localHashes[fname] === asset.fileMeta.sha256) {
      nextHashes[fname] = asset.fileMeta.sha256;
      if (teamIdForOrigins && asset.id) {
        fileOrigins[fname] = {
          teamId: teamIdForOrigins,
          teamName: teamNameForOrigins,
          assetId: asset.id,
          title: asset.title || fname,
          version: asset.version || 1,
          revisionId: asset.mainHeadRevisionId || asset.revisionId || "",
          sha256: asset.fileMeta.sha256,
        };
      }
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
      if (teamIdForOrigins && asset.id) {
        fileOrigins[fname] = {
          teamId: teamIdForOrigins,
          teamName: teamNameForOrigins,
          assetId: asset.id,
          title: asset.title || fname,
          version: asset.version || 1,
          revisionId: asset.mainHeadRevisionId || asset.revisionId || "",
          sha256: actualHash,
        };
      }
      downloaded++;
    } catch (err) {
      errors.push(`${fname}: ${err.message}`);
    }
  }

  writeAtomic(hashMapPath, JSON.stringify(nextHashes, null, 2));
  writeLocalFileOrigins(workspaceDir, fileOrigins);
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
  if (manifest?.teamId && asset.id) {
    const fileOrigins = readLocalFileOrigins(workspaceDir);
    fileOrigins[fname] = {
      teamId: manifest.teamId,
      teamName: manifest.teamName || "",
      assetId: asset.id,
      title: asset.title || fname,
      version: asset.version || 1,
      revisionId: asset.mainHeadRevisionId || asset.revisionId || "",
      sha256: actualHash,
    };
    writeLocalFileOrigins(workspaceDir, fileOrigins);
  }
  if (manifest?.assets) {
    const fileStatus = getLocalFileSyncStatus(workspaceDir, manifest.assets);
    updateAgentsMd(workspaceDir, buildAgentsManagedBlock(manifest.assets, { ...manifest, fileStatus }));
  }
  return { downloaded: true, alreadyLatest: false, fileName: fname, localPath: dest };
}

/**
 * Records a binary file just uploaded by the local user directly into .cocollab/files/
 * and .cocollab/file-hashes.json so their workspace immediately reflects it as synced.
 */
function recordLocalUploadedBinaryFile(workspaceDir, sourceFilePath, fileMeta) {
  if (!workspaceDir || !sourceFilePath || !fileMeta?.fileName || !fileMeta?.sha256) return null;
  if (!fs.existsSync(sourceFilePath)) return null;
  const filesDir = path.join(workspaceDir, ".cocollab", "files");
  const hashMapPath = path.join(workspaceDir, ".cocollab", "file-hashes.json");
  fs.mkdirSync(filesDir, { recursive: true });
  const fname = sanitizeFileName(fileMeta.fileName);
  const dest = path.join(filesDir, fname);
  if (path.resolve(sourceFilePath) !== path.resolve(dest)) {
    const buf = fs.readFileSync(sourceFilePath);
    const tmp = `${dest}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, dest);
  }
  const localHashes = readLocalFileHashes(workspaceDir);
  localHashes[fname] = String(fileMeta.sha256).toLowerCase();
  writeAtomic(hashMapPath, JSON.stringify(localHashes, null, 2));
  const manifest = readWorkspaceManifest(workspaceDir);
  if (manifest?.assets) {
    const fileStatus = getLocalFileSyncStatus(workspaceDir, manifest.assets);
    updateAgentsMd(workspaceDir, buildAgentsManagedBlock(manifest.assets, { ...manifest, fileStatus }));
  }
  return { fileName: fname, localPath: dest };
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

function detectSecretLeak(text) {
  const s = String(text || "");
  if (!s) return false;
  if (/-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/.test(s)) return true;
  if (/\b(?:sk-[a-zA-Z0-9_-]{24,}|ghp_[a-zA-Z0-9]{24,}|AKIA[0-9A-Z]{16})\b/.test(s)) return true;
  const kv = s.match(/(?:^|\n)\s*(?:api[_-]?key|secret[_-]?key|access[_-]?token|password|passwd)\s*[:=]\s*["']?([^\s"'`<>]{10,})["']?/i);
  if (kv && !/^(?:your|example|placeholder|changeme|xxxx|\*+|\$\{)/i.test(kv[1])) return true;
  return false;
}

function validateAssetSubmissionFormat(item = {}, rawText = null) {
  const issues = [];
  const kind = String(item.kind || "");
  if (kind === "file" || kind === "link") return { ok: true, issues: [] };

  const title = String(item.title || "").trim();
  const desc = String(item.description || "").trim();
  const content = String(item.content || "").trim();
  const slug = String(item.slug || "").trim();

  if (!title || title.length < 2) {
    issues.push("缺少清晰标题");
  } else if (title.length > 80) {
    issues.push("标题超过 80 字上限");
  } else if (title === slug && /^[a-z0-9_-]+$/.test(title) && title.includes("-")) {
    issues.push("标题仍为英文文件名，建议改为易读标题");
  }

  if (desc.length > 240) {
    issues.push("简介超过 240 字上限");
  } else if ((kind === "skill" || kind === "workflow") && !desc) {
    issues.push("缺少一句话触发说明（description）");
  }

  if (!content || content.length < 15) {
    issues.push("正文内容过短（至少 15 字）");
  } else if (content.length > 40000) {
    issues.push("正文超过 40,000 字上限");
  }

  if (kind === "skill" && typeof rawText === "string") {
    const fm = rawText.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/);
    if (!fm) {
      issues.push("SKILL.md 缺少标准 YAML Frontmatter 头");
    } else {
      if (!/^name:\s*\S+/m.test(fm[1])) issues.push("YAML 头缺少 name 字段");
      if (!/^description:\s*\S+/m.test(fm[1])) issues.push("YAML 头缺少 description 字段");
    }
  }

  if (item.source === "agents_custom") {
    issues.push("来自 AGENTS.md 自由片段，建议转为独立标准规范");
  }

  if (detectSecretLeak(content) || detectSecretLeak(desc)) {
    issues.push("疑似包含密钥或私密凭证，提交前需脱敏");
  }

  return { ok: issues.length === 0, issues };
}

function buildAssetFormatPrompt(item = {}) {
  const kind = String(item.kind || "skill");
  const catLabel =
    kind === "rule"
      ? "规范（rule）"
      : kind === "doc"
        ? "资料（doc）"
        : "Skill（skill）";
  const bodyGuide =
    kind === "rule"
      ? "正文用清晰的分点条款写出每次对话必须遵守的规范要求（如 ## 必须遵守 / ## 禁止事项 / ## 示例），保留原意且可直接约束 AI。"
      : kind === "doc"
        ? "正文整理为结构清晰的 Markdown 参考文档（含标题、要点、模板或示例），保留全部有效信息。"
        : "正文整理为标准的 Cocollab Skill（包含 ## 适用场景与触发条件、## 执行方法与步骤、## 输入输出约定、## 注意事项），不要在正文中手写 YAML 头（系统会自动生成标准 Frontmatter）。";
  return {
    system: [
      "你是 Cocollab 协作资产格式化助手。你的任务是把用户或 AI 在工作中产出的原始草稿/非标准文件，转换为严格符合 Cocollab 提交标准的 JSON。",
      "严格要求：",
      "1. 仅输出纯 JSON 对象，不要附加任何解释或代码块外文字。",
      '2. 字段格式：{"title":"4-30字清晰中文标题（≤80字）","description":"一句话适用场景与触发说明（10-80字，≤240字）","tags":["标签1","标签2"],"content":"规范化后的完整 Markdown 正文"}。',
      "3. 完整保留原始内容的专业知识、参数、公式、步骤与要求，不要凭空删减关键细节。",
      "4. 若原文包含真实 API Key、密码、Token、私密手机号或学号，必须脱敏替换为 <已脱敏占位符>。",
      `5. 当前类型：${catLabel}。${bodyGuide}`,
    ].join("\n"),
    user: [
      `原始类型：${catLabel}`,
      `原始标题：${item.title || ""}`,
      `原始简介：${item.description || ""}`,
      `原始路径：${item.relPath || ""}`,
      `检测到的格式问题：${(item.formatCheck?.issues || []).join("；") || "需按标准结构整理"}`,
      "",
      "原始内容：",
      String(item.content || "").slice(0, 18000),
    ].join("\n"),
  };
}

function parseNormalizedAssetJson(rawText, fallback = {}) {
  let s = String(rawText || "").trim();
  const fence = s.match(/```(?:json)?\s*\n?([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start >= 0 && end > start) s = s.slice(start, end + 1);
  const parsed = JSON.parse(s);
  const title = String(parsed.title || fallback.title || "").trim().slice(0, 80);
  const description = String(parsed.description || fallback.description || "").trim().slice(0, 240);
  const content = String(parsed.content || "").trim().slice(0, 40000);
  const tags = Array.isArray(parsed.tags)
    ? parsed.tags.map((t) => String(t || "").trim().slice(0, 20)).filter(Boolean).slice(0, 5)
    : [];
  if (!title || !content) throw new Error("AI 返回内容缺少标题或正文");
  const kind =
    fallback.kind === "rule"
      ? "rule"
      : fallback.kind === "doc"
        ? "doc"
        : "skill";
  return {
    kind,
    slug: fallback.source === "agents_custom" ? sanitizeSlug(title, "rule") : sanitizeSlug(fallback.slug || title, kind),
    title,
    description,
    tags,
    content,
  };
}

function parseMarkdownFile(raw) {
  const text = String(raw || "").replace(/\r\n/g, "\n").trim();
  let name = "";
  let description = "";
  let body = text;
  const fm = text.match(/^---\n([\s\S]*?)\n---\n*([\s\S]*)$/);
  if (fm) {
    const header = fm[1];
    body = fm[2].trim();
    const nm = header.match(/^name:\s*(.+)$/m);
    const dm = header.match(/^description:\s*(.+)$/m);
    const unquote = (s) => {
      const t = String(s || "").trim();
      if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
        try { return JSON.parse(t); } catch { return t.slice(1, -1); }
      }
      return t;
    };
    if (nm) name = unquote(nm[1]);
    if (dm) description = unquote(dm[1]);
    const h1InBody = body.match(/^#\s+(.+?)(?:\n|$)/);
    if (h1InBody && h1InBody[1].trim()) name = h1InBody[1].trim();
  } else {
    const h1 = text.match(/^#\s+(.+?)\n+([\s\S]*)$/);
    if (h1) {
      name = h1[1].trim();
      body = h1[2].trim();
      const qm = body.match(/^>\s+(.+?)\n+([\s\S]*)$/);
      if (qm) {
        description = qm[1].trim();
        body = qm[2].trim();
      }
    }
  }
  return { name, description, body: body || text };
}

function extractCustomAgentsMd(workspaceDir) {
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  try {
    if (!fs.existsSync(agentsPath)) return "";
    let text = fs.readFileSync(agentsPath, "utf8");
    text = stripMarkerBlock(text, MANAGED_START, MANAGED_END);
    text = stripLocalRulesBlock(text);
    text = stripNoticeBlock(text).trim();
    return text.length >= 10 ? text : "";
  } catch {
    return "";
  }
}

/**
 * Scans a local workspace directory (and optional global Cocollab agents directory)
 * for all rules, methods/workflows, docs & links, combining Cocollab records with real disk files.
 */
function scanLocalWorkspaceAssets(workspaceDir, opts = {}) {
  if (!workspaceDir || !fs.existsSync(workspaceDir)) return [];
  const manifest = readWorkspaceManifest(workspaceDir);
  const personal = readPersonalAssets(workspaceDir);
  const isTeamWs = manifest?.scope === "team";
  const branchOrigins = isTeamWs ? readLocalBranchOrigins(workspaceDir) : {};

  const byKey = new Map();
  const groupOf = (k) => (k === "rule" ? "rule" : k === "skill" || k === "workflow" ? "skill" : "material");

  const put = (item, { onlyIfAbsent = false } = {}) => {
    const k = `${item.kind}:${item.slug}`;
    const prev = byKey.get(k);
    if (!prev) {
      byKey.set(k, item);
      return;
    }
    if (onlyIfAbsent) return;
    // Detect local modification on a team-synced file (automatic provenance -> branch on upload!)
    const prevWasTeamSynced = prev.source === "team_synced" || prev.source === "team_modified";
    const diskDiffersFromOrigin =
      prevWasTeamSynced &&
      item.source === "ai_disk" &&
      normalizeTextContent(item.content || "") !== normalizeTextContent(prev.originContent ?? prev.content ?? "");
    const bo = branchOrigins[k] || null;
    const isModifiedTeam = Boolean(prevWasTeamSynced && (diskDiffersFromOrigin || prev.source === "team_modified" || bo));
    const originMeta = prevWasTeamSynced
      ? {
          teamId: bo?.teamId || prev.origin?.teamId || manifest?.teamId || "",
          teamName: bo?.teamName || prev.origin?.teamName || manifest?.teamName || "",
          assetId: bo?.assetId || prev.origin?.assetId || prev.id,
          title: bo?.title || prev.origin?.title || prev.title,
          version: bo?.baseMainVersion || prev.origin?.version || prev.version || 1,
          revisionId: bo?.baseMainRevisionId || prev.origin?.revisionId || prev.mainHeadRevisionId || "",
          branchId: bo?.branchId || prev.origin?.branchId || "",
          branchRevisionId: bo?.branchRevisionId || prev.origin?.branchRevisionId || "",
          branchName: bo?.branchName || prev.origin?.branchName || "",
          ownerName: bo?.ownerName || prev.origin?.ownerName || "",
        }
      : prev.origin || item.origin || null;

    const merged = {
      ...prev,
      ...item,
      id: prev.id || item.id,
      tags: item.tags?.length ? item.tags : prev.tags || [],
      description: item.description || prev.description || "",
      linkMeta: item.linkMeta || prev.linkMeta || null,
      originContent: prev.originContent ?? (prevWasTeamSynced ? prev.content : undefined),
      origin: originMeta,
      localModified: isModifiedTeam,
      source: isModifiedTeam
        ? "team_modified"
        : prev.source === "team_synced"
          ? "team_synced"
          : prev.source === "personal"
            ? "personal"
            : item.source,
    };
    merged.formatCheck = item._rawText !== undefined
      ? validateAssetSubmissionFormat(merged, item._rawText)
      : prev.formatCheck || validateAssetSubmissionFormat(merged);
    delete merged._rawText;
    byKey.set(k, merged);
  };

  const putNormalized = (item, rawText = null, opts2 = {}) => {
    const entry = { ...item, formatCheck: validateAssetSubmissionFormat(item, rawText) };
    if (rawText !== null) entry._rawText = rawText;
    const k = `${entry.kind}:${entry.slug}`;
    const prev = byKey.get(k);
    if (!prev) {
      delete entry._rawText;
      byKey.set(k, entry);
      return;
    }
    put(entry, opts2);
  };
  // 1. Seed from manifest & personal-assets.json
  for (const a of manifest?.assets || []) {
    if (!a || !VALID_KINDS.has(a.kind) || a.kind === "file") continue;
    const slug = sanitizeSlug(a.slug || a.title, a.kind);
    putNormalized({
      key: `${a.kind}:${slug}`,
      id: a.id || `${a.kind}:${slug}`,
      kind: a.kind,
      group: groupOf(a.kind),
      slug,
      title: a.title,
      description: a.description || "",
      content: a.content || "",
      originContent: a.content || "",
      version: a.version || 1,
      mainHeadRevisionId: a.mainHeadRevisionId || a.revisionId || "",
      tags: Array.isArray(a.tags) ? a.tags : [],
      linkMeta: a.linkMeta || null,
      source: isTeamWs ? "team_synced" : "personal",
      origin: isTeamWs && manifest?.teamId
        ? {
            teamId: manifest.teamId,
            teamName: manifest.teamName || "",
            assetId: a.id,
            title: a.title,
            version: a.version || 1,
            revisionId: a.mainHeadRevisionId || a.revisionId || "",
            branchId: "",
            branchRevisionId: "",
            branchName: "",
            ownerName: "",
          }
        : null,
      localModified: false,
      relPath:
        a.kind === "skill"
          ? `.agents/skills/${slug}/SKILL.md`
          : a.kind === "workflow"
            ? `.cocollab/workflows/${slug}.md`
            : a.kind === "rule"
              ? `.cocollab/rules/${slug}.md`
              : a.kind === "link"
                ? `.cocollab/links/${slug}.md`
                : `.cocollab/docs/${slug}.md`,
      updatedAt: a.updatedAt || 0,
    });
  }
  for (const a of personal) {
    if (!a || !VALID_KINDS.has(a.kind) || a.kind === "file") continue;
    const slug = sanitizeSlug(a.slug || a.title, a.kind);
    putNormalized({
      key: `${a.kind}:${slug}`,
      id: a.id || `${a.kind}:${slug}`,
      kind: a.kind,
      group: groupOf(a.kind),
      slug,
      title: a.title,
      description: a.description || "",
      content: a.content || "",
      tags: Array.isArray(a.tags) ? a.tags : [],
      linkMeta: a.linkMeta || null,
      source: "personal",
      relPath:
        a.kind === "skill"
          ? `.agents/skills/${slug}/SKILL.md`
          : a.kind === "workflow"
            ? `.cocollab/workflows/${slug}.md`
            : a.kind === "rule"
              ? `.cocollab/rules/${slug}.md`
              : `.cocollab/docs/${slug}.md`,
      updatedAt: a.updatedAt || 0,
    });
  }

  // 2. Scan real disk directories (discovers AI-created skills, rules, workflows & docs!)
  const workflowSlugs = new Set();
  const scanMdDir = (subDir, kind) => {
    const dir = path.join(workspaceDir, ...subDir);
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const full = path.join(dir, entry.name);
      try {
        const raw = fs.readFileSync(full, "utf8");
        const st = fs.statSync(full);
        const parsed = parseMarkdownFile(raw);
        const slug = sanitizeSlug(entry.name.replace(/\.md$/i, ""), kind);
        if (kind === "workflow") workflowSlugs.add(slug);
        if (!parsed.body) continue;
        putNormalized(
          {
            key: `${kind}:${slug}`,
            id: `${kind}:${slug}`,
            kind,
            group: groupOf(kind),
            slug,
            title: parsed.name || slug,
            description: parsed.description || "",
            content: parsed.body,
            tags: [],
            linkMeta: null,
            source: "ai_disk",
            relPath: [...subDir, entry.name].join("/"),
            updatedAt: st.mtimeMs || Date.now(),
          },
          raw
        );
      } catch {}
    }
  };
  scanMdDir([".cocollab", "workflows"], "workflow");
  scanMdDir([".cocollab", "rules"], "rule");
  scanMdDir([".cocollab", "docs"], "doc");

  const skillsDir = path.join(workspaceDir, ".agents", "skills");
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith("workflow-") && workflowSlugs.has(entry.name.slice("workflow-".length))) {
        continue; // avoid duplicate entry for workflow companion skill
      }
      const skillFile = path.join(skillsDir, entry.name, "SKILL.md");
      if (!fs.existsSync(skillFile)) continue;
      try {
        const raw = fs.readFileSync(skillFile, "utf8");
        const st = fs.statSync(skillFile);
        const parsed = parseMarkdownFile(raw);
        const slug = sanitizeSlug(entry.name, "skill");
        if (!parsed.body) continue;
        putNormalized(
          {
            key: `skill:${slug}`,
            id: `skill:${slug}`,
            kind: "skill",
            group: "skill",
            slug,
            title: parsed.name || slug,
            description: parsed.description || "",
            content: parsed.body,
            tags: [],
            linkMeta: null,
            source: "ai_disk",
            relPath: `.agents/skills/${entry.name}/SKILL.md`,
            updatedAt: st.mtimeMs || Date.now(),
          },
          raw
        );
      } catch {}
    }
  }

  // 3. Custom rules written outside managed block in AGENTS.md
  const customAgents = extractCustomAgentsMd(workspaceDir);
  if (customAgents) {
    putNormalized(
      {
        key: "rule:workspace-agents-custom",
        id: "rule:workspace-agents-custom",
        kind: "rule",
        group: "rule",
        slug: "workspace-agents-custom",
        title: "本工作区 AGENTS.md 自定义规范",
        description: "你在本工作区 AGENTS.md 受管区块外编写的自定义指令",
        content: customAgents,
        tags: ["AGENTS.md"],
        linkMeta: null,
        source: "agents_custom",
        relPath: "AGENTS.md",
        updatedAt: fs.statSync(path.join(workspaceDir, "AGENTS.md")).mtimeMs || Date.now(),
      },
      customAgents
    );
  }

  // 4. Optional global Cocollab user skills & rules (e.g. %APPDATA%/Cocollab/cocollab-home/agents)
  const globalAgentsDir = opts?.globalAgentsDir ? String(opts.globalAgentsDir) : "";
  if (globalAgentsDir && fs.existsSync(globalAgentsDir)) {
    const gSkillsDir = path.join(globalAgentsDir, "skills");
    if (fs.existsSync(gSkillsDir)) {
      for (const entry of fs.readdirSync(gSkillsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const skillFile = path.join(gSkillsDir, entry.name, "SKILL.md");
        if (!fs.existsSync(skillFile)) continue;
        try {
          const raw = fs.readFileSync(skillFile, "utf8");
          const st = fs.statSync(skillFile);
          const parsed = parseMarkdownFile(raw);
          const slug = sanitizeSlug(entry.name, "skill");
          if (!parsed.body) continue;
          putNormalized(
            {
              key: `skill:${slug}`,
              id: `global:skill:${slug}`,
              kind: "skill",
              group: "skill",
              slug,
              title: parsed.name || slug,
              description: parsed.description || "",
              content: parsed.body,
              tags: ["全局"],
              linkMeta: null,
              source: "global_skill",
              relPath: `本机全局方法 / ${entry.name}/SKILL.md`,
              updatedAt: st.mtimeMs || Date.now(),
            },
            raw,
            { onlyIfAbsent: true }
          );
        } catch {}
      }
    }
    const gRulesDir = path.join(globalAgentsDir, "rules");
    if (fs.existsSync(gRulesDir)) {
      for (const entry of fs.readdirSync(gRulesDir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
        const full = path.join(gRulesDir, entry.name);
        try {
          const raw = fs.readFileSync(full, "utf8");
          const st = fs.statSync(full);
          const parsed = parseMarkdownFile(raw);
          const slug = sanitizeSlug(entry.name.replace(/\.md$/i, ""), "rule");
          if (!parsed.body) continue;
          putNormalized(
            {
              key: `rule:${slug}`,
              id: `global:rule:${slug}`,
              kind: "rule",
              group: "rule",
              slug,
              title: parsed.name || slug,
              description: parsed.description || "",
              content: parsed.body,
              tags: ["全局"],
              linkMeta: null,
              source: "global_rule",
              relPath: `本机全局规范 / ${entry.name}`,
              updatedAt: st.mtimeMs || Date.now(),
            },
            raw,
            { onlyIfAbsent: true }
          );
        } catch {}
      }
    }
  }

  const order = { ai_disk: 0, personal: 1, agents_custom: 2, global_skill: 3, global_rule: 3, team_synced: 4 };
  return [...byKey.values()].sort(
    (a, b) => (order[a.source] ?? 9) - (order[b.source] ?? 9) || (b.updatedAt || 0) - (a.updatedAt || 0)
  );
}

/**
 * AI-friendly helper to create or update a local rule, method/skill, or doc inside any workspace
 * (works cleanly in both Personal and Team workspaces without interfering with synced team manifests).
 */
function saveLocalAiAsset(workspaceDir, input = {}) {
  const manifest = readWorkspaceManifest(workspaceDir);
  const rawCat = String(input.category || input.kind || "skill").trim().toLowerCase();
  const kind =
    rawCat === "rule"
      ? "rule"
      : rawCat === "skill" || rawCat === "workflow" || rawCat === "method"
        ? "skill"
        : "doc";
  const title = String(input.title || "").trim().slice(0, 80);
  const content = String(input.content || "").trim();
  const description = String(input.description || "").trim().slice(0, 240);
  const tags = Array.isArray(input.tags)
    ? input.tags
    : String(input.tags || "").split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
  if (!title || !content) throw new Error("请提供标题和正文内容");
  const slug = sanitizeSlug(input.slug || title, kind);

  if (!manifest || manifest.scope !== "team") {
    const res = upsertPersonalAsset(
      workspaceDir,
      { id: input.id && !String(input.id).includes(":") ? input.id : undefined, kind, slug, title, description, content, tags },
      { workspaceName: manifest?.workspaceName || path.basename(workspaceDir) }
    );
    const relPath =
      kind === "skill"
        ? `.agents/skills/${res.asset.slug}/SKILL.md`
        : kind === "workflow"
          ? `.cocollab/workflows/${res.asset.slug}.md`
          : kind === "rule"
            ? `.cocollab/rules/${res.asset.slug}.md`
            : `.cocollab/docs/${res.asset.slug}.md`;
    return { asset: res.asset, relPath, scope: "personal" };
  }

  // Inside a team workspace: write directly to standard disk path (not in team manifest.files so sync won't erase it!)
  let relPath;
  if (kind === "skill") {
    relPath = path.join(".agents", "skills", slug, "SKILL.md");
    const bodyWithHeading = /^#\s|^---/.test(content) ? content : `# ${title}\n\n${content}`;
    writeAtomic(path.join(workspaceDir, relPath), ensureFrontmatter(slug, description || title, bodyWithHeading));
  } else if (kind === "workflow") {
    relPath = path.join(".cocollab", "workflows", `${slug}.md`);
    const wfDoc = `# ${title}\n\n${description ? `> ${description}\n\n` : ""}${content}\n`;
    writeAtomic(path.join(workspaceDir, relPath), wfDoc);
    const companionSkill = path.join(".agents", "skills", `workflow-${slug}`, "SKILL.md");
    writeAtomic(
      path.join(workspaceDir, companionSkill),
      ensureFrontmatter(`workflow-${slug}`, `工作流：${description || title}`, wfDoc)
    );
  } else if (kind === "rule") {
    relPath = path.join(".cocollab", "rules", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, relPath), `# ${title}\n\n${description ? `> ${description}\n\n` : ""}${content}\n`);
    syncLocalRulesToAgentsMd(workspaceDir);
  } else {
    relPath = path.join(".cocollab", "docs", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, relPath), `# ${title}\n\n${description ? `> ${description}\n\n` : ""}${content}\n`);
  }
  return {
    asset: { id: `${kind}:${slug}`, kind, slug, title, description, content, tags, source: "ai_disk" },
    relPath: relPath.replace(/\\/g, "/"),
    scope: "team_local",
  };
}

function deleteLocalAiAsset(workspaceDir, slugOrKey) {
  const manifest = readWorkspaceManifest(workspaceDir);
  const scanned = scanLocalWorkspaceAssets(workspaceDir);
  const q = String(slugOrKey || "").trim().toLowerCase();
  const target = scanned.find(
    (x) =>
      String(x.id || "").toLowerCase() === q ||
      x.key.toLowerCase() === q ||
      x.slug.toLowerCase() === q ||
      x.title.toLowerCase() === q
  );
  if (!target) throw new Error("未找到对应的本地条目");
  if (target.source === "team_synced") {
    throw new Error("该条目属于团队同步内容，不能直接从本地删除（如需调整请在团队中修改或归档）");
  }
  if (target.source === "agents_custom") {
    throw new Error("AGENTS.md 中的个人手写区块请直接编辑 AGENTS.md，不支持整块删除");
  }
  if (!manifest || manifest.scope !== "team") {
    const personal = readPersonalAssets(workspaceDir);
    const match = personal.find((a) => a.id === target.id || (a.kind === target.kind && a.slug === target.slug));
    if (match) {
      deletePersonalAsset(workspaceDir, match.id, { workspaceName: manifest?.workspaceName || path.basename(workspaceDir) });
      return { deleted: target };
    }
  }
  safeUnlinkWithin(workspaceDir, target.relPath);
  if (target.kind === "workflow") {
    safeUnlinkWithin(workspaceDir, path.join(".agents", "skills", `workflow-${target.slug}`, "SKILL.md"));
  }
  if (target.kind === "rule") syncLocalRulesToAgentsMd(workspaceDir);
  return { deleted: target };
}

/**
 * Reverts a locally modified team-synced file back to the clean Origin snapshot in manifest.json.
 */
function revertLocalModifiedAsset(workspaceDir, assetKey) {
  const manifest = readWorkspaceManifest(workspaceDir);
  if (!manifest || manifest.scope !== "team") throw new Error("仅团队工作区支持还原原版");
  const q = String(assetKey || "").trim();
  const originAsset = (manifest.assets || []).find(
    (a) => a.id === q || `${a.kind}:${sanitizeSlug(a.slug || a.title, a.kind)}` === q
  );
  if (!originAsset) throw new Error("未在本地同步清单中找到该源条目");
  const slug = sanitizeSlug(originAsset.slug || originAsset.title, originAsset.kind);
  const itemKey = `${originAsset.kind}:${slug}`;
  const branchOrigins = readLocalBranchOrigins(workspaceDir);
  if (branchOrigins[itemKey]) {
    delete branchOrigins[itemKey];
    writeLocalBranchOrigins(workspaceDir, branchOrigins);
  }
  if (originAsset.kind === "skill") {
    const rel = path.join(".agents", "skills", slug, "SKILL.md");
    writeAtomic(path.join(workspaceDir, rel), ensureFrontmatter(slug, originAsset.description || originAsset.title, originAsset.content));
  } else if (originAsset.kind === "workflow") {
    const relDoc = path.join(".cocollab", "workflows", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, relDoc), `# ${originAsset.title}\n\n${originAsset.description ? `> ${originAsset.description}\n\n` : ""}${String(originAsset.content || "").trim()}\n`);
  } else if (originAsset.kind === "rule") {
    const rel = path.join(".cocollab", "rules", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, rel), `# ${originAsset.title}\n\n${originAsset.description ? `> ${originAsset.description}\n\n` : ""}${String(originAsset.content || "").trim()}\n`);
    const fileStatus = getLocalFileSyncStatus(workspaceDir, manifest.assets || []);
    updateAgentsMd(workspaceDir, buildAgentsManagedBlock(manifest.assets || [], { ...manifest, fileStatus }));
  } else if (originAsset.kind === "doc") {
    const rel = path.join(".cocollab", "docs", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, rel), `# ${originAsset.title}\n\n${originAsset.description ? `> ${originAsset.description}\n\n` : ""}${String(originAsset.content || "").trim()}\n`);
  }
  return { reverted: originAsset, key: itemKey };
}

/**
 * Pulls a cloud branch's content into the local team workspace so the user can edit & test it locally,
 * recording exact branch provenance in .cocollab/branch-origins.json for automatic derived branch upload.
 */
function pullBranchToWorkspace(workspaceDir, { teamId, teamName = "", asset, branch }) {
  if (!workspaceDir || !asset || !branch) throw new Error("缺少拉取分支所需信息");
  if (asset.kind === "file" || asset.kind === "link") throw new Error("该类型请使用文件拉取");
  const slug = sanitizeSlug(asset.slug || asset.title, asset.kind);
  const content = String(branch.headRevision?.content ?? branch.draft?.content ?? asset.content ?? "").trim();
  const title = String(branch.draft?.title || asset.title || slug).trim();
  const description = String(branch.draft?.description ?? asset.description ?? "").trim();
  const itemKey = `${asset.kind}:${slug}`;

  if (asset.kind === "skill") {
    const rel = path.join(".agents", "skills", slug, "SKILL.md");
    writeAtomic(path.join(workspaceDir, rel), ensureFrontmatter(slug, description || title, content));
  } else if (asset.kind === "workflow") {
    const relDoc = path.join(".cocollab", "workflows", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, relDoc), `# ${title}\n\n${description ? `> ${description}\n\n` : ""}${content}\n`);
  } else if (asset.kind === "rule") {
    const rel = path.join(".cocollab", "rules", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, rel), `# ${title}\n\n${description ? `> ${description}\n\n` : ""}${content}\n`);
    syncLocalRulesToAgentsMd(workspaceDir);
  } else {
    const rel = path.join(".cocollab", "docs", `${slug}.md`);
    writeAtomic(path.join(workspaceDir, rel), `# ${title}\n\n${description ? `> ${description}\n\n` : ""}${content}\n`);
  }

  const branchOrigins = readLocalBranchOrigins(workspaceDir);
  branchOrigins[itemKey] = {
    teamId: teamId || "",
    teamName: teamName || "",
    assetId: asset.id,
    title: asset.title,
    baseMainVersion: branch.baseMainVersion || asset.version || 1,
    baseMainRevisionId: branch.baseMainRevisionId || asset.mainHeadRevisionId || "",
    branchId: branch.id,
    branchRevisionId: branch.headRevisionId || "",
    branchName: branch.name || "",
    ownerName: branch.ownerName || "",
    pulledAt: Date.now(),
  };
  writeLocalBranchOrigins(workspaceDir, branchOrigins);
  return { key: itemKey, slug, origin: branchOrigins[itemKey] };
}

module.exports = {
  sanitizeSlug,
  normalizeTextContent,
  computeAssetContentSha256,
  computeManifestHash,
  syncManagedAssets,
  syncTeamBinaryFiles,
  syncSingleBinaryFile,
  recordLocalUploadedBinaryFile,
  getLocalFileSyncStatus,
  readLocalFileOrigins,
  readLocalBranchOrigins,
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
  savePersonalAssets,
  upsertPersonalAsset,
  deletePersonalAsset,
  scanLocalWorkspaceAssets,
  saveLocalAiAsset,
  deleteLocalAiAsset,
  validateAssetSubmissionFormat,
  buildAssetFormatPrompt,
  parseNormalizedAssetJson,
  MANAGED_START,
  MANAGED_END,
  NOTICE_START,
  NOTICE_END,
  LOCAL_RULES_START,
  LOCAL_RULES_END,
  MAX_LOCAL_BACKUPS,
};
