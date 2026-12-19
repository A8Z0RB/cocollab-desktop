/**
 * Cocollab Local Workspace & Asset Sync Engine
 *
 * Syncs standardized Markdown assets (skill | workflow | rule | doc) into a real
 * local workspace directory using DSH's native discovery paths:
 *   - skill    -> .agents/skills/<slug>/SKILL.md
 *   - workflow -> .cocollab/workflows/<slug>.md + .agents/skills/workflow-<slug>/SKILL.md
 *   - rule     -> .cocollab/rules/<slug>.md (+ inlined into managed block of AGENTS.md)
 *   - doc      -> .cocollab/docs/<slug>.md (+ indexed in managed block of AGENTS.md)
 *
 * Safety guarantee:
 *   Tracks managed paths in .cocollab/manifest.json and only modifies/removes
 *   Cocollab-managed files and the delimited managed block in AGENTS.md.
 *   Never touches or deletes user business files outside the manifest.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MANAGED_START = "<!-- COCOLLAB:MANAGED:START -->";
const MANAGED_END = "<!-- COCOLLAB:MANAGED:END -->";
const VALID_KINDS = new Set(["skill", "workflow", "rule", "doc"]);

function sanitizeSlug(raw, fallback = "item") {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || `${fallback}-${crypto.randomBytes(3).toString("hex")}`;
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
      // Clean up empty parent skill dir if inside .agents/skills/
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

  const lines = [MANAGED_START];
  if (meta.scope === "team") {
    lines.push(`# Cocollab 团队工作区：${meta.workspaceName || "未命名工作区"}`);
    lines.push(`- 所属团队：${meta.teamName || "团队"}${meta.school ? `（${meta.school}）` : ""}`);
    lines.push(`- 同步版本：rev ${meta.revision || 1}`);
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
    lines.push("\n## 可用工作流（Workflows）");
    lines.push("当用户提到以下工作流或任务场景时，请先读取对应工作流文档并按步骤执行：");
    for (const w of workflows) {
      lines.push(`- **${w.title}**（\`.cocollab/workflows/${w.slug}.md\`）：${w.description || "标准化执行流程"}`);
    }
  }

  if (docs.length) {
    lines.push("\n## 共享文档索引（Docs）");
    lines.push("以下参考文档已同步到本地目录，需要时直接读取对应文件，不要臆造文档内容：");
    for (const d of docs) {
      lines.push(`- **${d.title}**（\`.cocollab/docs/${d.slug}.md\`）：${d.description || "团队/工作区参考文档"}`);
    }
  }

  if (skills.length) {
    lines.push("\n## 已安装 Skills");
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
    next =
      existing.slice(0, startIdx) +
      managedBlock +
      existing.slice(endIdx + MANAGED_END.length);
  } else if (existing.trim()) {
    next = `${managedBlock}\n\n${existing.trim()}\n`;
  } else {
    next = `${managedBlock}\n`;
  }
  writeAtomic(agentsPath, next);
}

/**
 * Sync an array of standardized assets into a local workspace directory.
 */
function syncManagedAssets(workspaceDir, assets = [], meta = {}) {
  fs.mkdirSync(workspaceDir, { recursive: true });
  const cocollabDir = path.join(workspaceDir, ".cocollab");
  fs.mkdirSync(cocollabDir, { recursive: true });
  const manifestPath = path.join(cocollabDir, "manifest.json");

  let prevFiles = [];
  try {
    if (fs.existsSync(manifestPath)) {
      const prev = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (Array.isArray(prev?.files)) prevFiles = prev.files;
    }
  } catch {}

  const normalized = [];
  const nextFiles = new Set();

  for (const raw of assets) {
    if (!raw || !VALID_KINDS.has(raw.kind) || !raw.title || !raw.content) continue;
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
    }
  }

  // Remove orphaned previously managed files without touching user files
  for (const oldRel of prevFiles) {
    if (!nextFiles.has(oldRel)) {
      safeUnlinkWithin(workspaceDir, oldRel);
    }
  }

  updateAgentsMd(workspaceDir, buildAgentsManagedBlock(normalized, meta));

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
      content: a.content,
    })),
  };
  writeAtomic(manifestPath, JSON.stringify(manifest, null, 2));
  return { count: normalized.length, files: manifest.files, syncedAt: manifest.syncedAt };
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
  if (!VALID_KINDS.has(kind)) throw new Error("无效的资产类型");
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
  readWorkspaceManifest,
  readPersonalAssets,
  savePersonalAssets,
  upsertPersonalAsset,
  deletePersonalAsset,
  MANAGED_START,
  MANAGED_END,
};
