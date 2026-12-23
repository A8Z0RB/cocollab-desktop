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
  const fmtSize = (n) => {
    if (!n) return "";
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  };

  const KIND_LABELS = { rule: "规范", skill: "Skill", workflow: "Skill", doc: "资料", link: "外链", file: "文件" };
  const KIND_BADGE = { rule: "badge warn", skill: "badge", workflow: "badge", doc: "badge muted", link: "badge ok", file: "badge muted" };
  const GROUP_LABELS = { rule: "规范", skill: "Skills", material: "资料" };
  const assetGroup = (k) => (k === "rule" ? "rule" : k === "skill" || k === "workflow" ? "skill" : "material");
  const matchesGroup = (k, g) => !g || assetGroup(k) === g || k === g;
  const ROLE_LABELS = { owner: "负责人 / 导师", admin: "管理员", member: "成员" };
  const AVATAR_COLORS = ["#365d93", "#1b6a4d", "#6d4c9c", "#b55d2b", "#2a7b88", "#9c3d54"];
  const ROLE_TITLE_PRESETS = ["本科生", "硕士研究生", "博士生", "导师 / 教师", "助教", "课题组成员"];
  const TIMELINE_ACTION_LABELS = {
    create: { label: "上传", cls: "badge ok" },
    update: { label: "更新", cls: "badge" },
    submission_approved: { label: "采纳贡献", cls: "badge ok" },
    revert: { label: "版本恢复", cls: "badge warn" },
    asset_archived: { label: "归档下架", cls: "badge muted" },
    asset_restored: { label: "恢复启用", cls: "badge ok" },
    member_joined: { label: "新成员", cls: "badge" },
    team_rollback: { label: "整组回档", cls: "badge warn" },
    team_created: { label: "建队", cls: "badge muted" },
    team_cloned: { label: "传承新届", cls: "badge" },
    team_archived: { label: "结题归档", cls: "badge warn" },
    team_unarchived: { label: "解除归档", cls: "badge ok" },
  };
  function avatarInitial(name) {
    const s = String(name || "?").trim();
    if (!s) return "?";
    return s.slice(0, 1).toUpperCase();
  }
  function avatarColorFor(name, explicit) {
    if (explicit) return explicit;
    const s = String(name || "0");
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  }
  function avatarHtml(name, color, size = 22) {
    const bg = avatarColorFor(name, color);
    const fs = Math.max(10, Math.round(size * 0.48));
    return `<span class="av" style="width:${size}px;height:${size}px;font-size:${fs}px;background:${esc(bg)}" title="${esc(name || "")}">${esc(avatarInitial(name))}</span>`;
  }
  function shortRev(revId) {
    const s = String(revId || "");
    if (!s) return "";
    return s.length > 10 ? s.slice(0, 7) : s;
  }
  function getFormalContributors(a) {
    const list = Array.isArray(a?.contributors) ? a.contributors.filter((c) => c && c.name) : [];
    if (list.length) return list;
    if (a?.authorName) {
      return [{ uid: a.authorUid || "", name: a.authorName, avatarColor: a.authorAvatarColor, role: "member", mergeCount: 1, count: 1 }];
    }
    return [];
  }
  function renderContributorStackHtml(a, teamId = "") {
    const contribs = getFormalContributors(a);
    if (!contribs.length) return "";
    const shown = contribs.slice(0, 3);
    const extra = contribs.length - shown.length;
    const creatorName = contribs[0].name || a.authorName || "";
    const label = contribs.length === 1 ? creatorName : `${creatorName} 等 ${contribs.length} 人`;
    const tip = contribs.map((c) => `${c.name}（合入 ${c.mergeCount || c.count || 1} 次）`).join("、");
    const inner = `
      <span class="contrib-avs">
        ${shown.map((c) => avatarHtml(c.name, c.avatarColor, 20)).join("")}
        ${extra > 0 ? `<span class="av av-more" style="width:20px;height:20px">+${extra}</span>` : ""}
      </span>
      <span class="contrib-lbl">${esc(label)}</span>
    `;
    if (teamId && a.id) {
      return `<button type="button" class="contrib-row" data-do="openAssetDetail" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}" title="正式贡献者（仅统计合入主干）：${esc(tip)} · 点击查看详情">${inner}</button>`;
    }
    return `<span class="contrib-row" title="正式贡献者（仅统计合入主干）：${esc(tip)}">${inner}</span>`;
  }
  function isTeamWorkspaceOutdated(w, t) {
    if (!w || w.pinned || w.archived) return false;
    if (w.pendingUpdate?.hasChanges) return true;
    if (w.syncedManifestHash && t?.manifestHash) return w.syncedManifestHash !== t.manifestHash;
    return (w.syncedRevision || 0) < (t?.revision || 1);
  }
  function renderAttributionHtml(a, isFile = false, teamId = "") {
    if (teamId) {
      const parts = [];
      const stack = renderContributorStackHtml(a, teamId);
      if (stack) parts.push(stack);
      if (isFile && a.fileMeta) parts.push(`<span>${esc(a.fileMeta.fileName)} (${fmtSize(a.fileMeta.sizeBytes)})</span>`);
      if (a.updatedAt) parts.push(`<span>${fmtTime(a.updatedAt)}</span>`);
      if (!parts.length) return "";
      return `<div class="attrib-bar">${parts.join("")}</div>`;
    }
    const parts = [];
    const stack = renderContributorStackHtml(a, "");
    if (stack) parts.push(stack);
    if (a.relPath && !stack) parts.push(`<span>${esc(a.relPath)}</span>`);
    if (isFile && a.fileMeta) parts.push(`<span>${esc(a.fileMeta.fileName)} (${fmtSize(a.fileMeta.sizeBytes)})</span>`);
    if (a.updatedAt) parts.push(`<span>${fmtTime(a.updatedAt)}</span>`);
    if (!parts.length) return "";
    return `<div class="attrib-bar">${parts.join("")}</div>`;
  }

  const STORAGE_PRESETS = {
    jianguoyun: {
      mode: "webdav",
      label: "坚果云 WebDAV（推荐·最简单免费免绑卡）",
      endpoint: "https://dav.jianguoyun.com/dav",
      tip: "网页登录坚果云 → 右上角账户信息 → 安全选项 → 第三方应用管理 → 添加应用，把生成的「应用密码」填在下方（不是登录密码）。免费版免绑卡、国内极速。",
    },
    bitiful: {
      mode: "s3",
      label: "缤纷云 Bitiful S4（推荐·50GB免费免绑卡）",
      endpoint: "https://s3.bitiful.net",
      region: "cn-east-1",
      pathStyle: true,
      tip: "访问 bitiful.com 手机号+支付宝实名即可开通，常态免费 50 GiB 存储 + 10 GB/月流量，免信用卡、免自购域名。",
    },
    qiniu: {
      mode: "s3",
      label: "七牛云 Kodo（10GB免费·免域名）",
      endpoint: "https://s3.cn-east-1.qiniucs.com",
      region: "cn-east-1",
      pathStyle: true,
      tip: "支付宝实名即享 10 GB 存储 + 10 GB/月流量。华东用 s3.cn-east-1.qiniucs.com，华北 cn-north-1，华南 cn-south-1；在「密钥管理」取 AK/SK，无需绑定域名。",
    },
    supabase: {
      mode: "s3",
      label: "Supabase Storage（1GB免费·GitHub免实名）",
      endpoint: "",
      region: "ap-southeast-1",
      pathStyle: true,
      tip: "GitHub 账号一键登录，免绑卡免实名。Endpoint 填 https://<项目ID>.supabase.co/storage/v1/s3，在 Storage → Settings 生成 S3 Access Key。",
    },
    cos: {
      mode: "s3",
      label: "腾讯云 COS（微信实名·新人50GB）",
      endpoint: "https://cos.ap-shanghai.myqcloud.com",
      region: "ap-shanghai",
      pathStyle: false,
      tip: "微信/支付宝实名即可，新人有 50 GB（6个月）免费存储包；Endpoint 与 Region 按实际地域填写（如 ap-beijing / ap-guangzhou）。",
    },
    oss: {
      mode: "s3",
      label: "阿里云 OSS（支付宝实名）",
      endpoint: "https://oss-cn-hangzhou.aliyuncs.com",
      region: "cn-hangzhou",
      pathStyle: false,
      tip: "支付宝实名即可，Endpoint 与 Region 按实际地域填写（如 oss-cn-beijing.aliyuncs.com / cn-beijing）。",
    },
    webdav: {
      mode: "webdav",
      label: "通用 WebDAV（Alist / Nextcloud / 学校网盘）",
      endpoint: "",
      tip: "支持任意公网 HTTPS WebDAV 服务（如实验室自建 Nextcloud、Alist 或支持 WebDAV 的校园网盘）。",
    },
    r2: {
      mode: "s3",
      label: "Cloudflare R2（10GB免费·需绑卡）",
      endpoint: "",
      region: "auto",
      pathStyle: true,
      tip: "Endpoint 填 https://<AccountID>.r2.cloudflarestorage.com，Region 填 auto。",
    },
    b2: {
      mode: "s3",
      label: "Backblaze B2（10GB免费）",
      endpoint: "",
      region: "us-west-004",
      pathStyle: true,
      tip: "在 B2 Bucket 详情复制 S3 Endpoint（https://s3.xxx.backblazeb2.com）与 Application Key。",
    },
    minio: {
      mode: "s3",
      label: "实验室自建 MinIO / 自定义 S3",
      endpoint: "",
      region: "us-east-1",
      pathStyle: true,
      tip: "填写学校或实验室公网 HTTPS MinIO 地址与访问密钥。",
    },
  };

  // Compact zero-dependency LCS line diff with context collapsing
  function renderDiffHtml(oldText, newText) {
    const a = String(oldText || "").replace(/\r\n/g, "\n").split("\n");
    const b = String(newText || "").replace(/\r\n/g, "\n").split("\n");
    if (a.length * b.length > 160000) {
      return `<div class="diff-box"><div class="diff-del">旧版（${a.length} 行）</div><div class="diff-add">新版（${b.length} 行）</div></div>`;
    }
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const raw = [];
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) { raw.push({ t: "same", s: a[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { raw.push({ t: "del", s: a[i] }); i++; }
      else { raw.push({ t: "add", s: b[j] }); j++; }
    }
    while (i < m) { raw.push({ t: "del", s: a[i++] }); }
    while (j < n) { raw.push({ t: "add", s: b[j++] }); }
    if (!raw.some((x) => x.t !== "same")) {
      return '<div class="note">两版正文内容完全一致。</div>';
    }
    // Keep 2 context lines around every change
    const keep = new Array(raw.length).fill(false);
    for (let k = 0; k < raw.length; k++) {
      if (raw[k].t !== "same") {
        for (let d = -2; d <= 2; d++) if (k + d >= 0 && k + d < raw.length) keep[k + d] = true;
      }
    }
    const parts = [];
    let skipping = false;
    for (let k = 0; k < raw.length; k++) {
      if (!keep[k]) {
        if (!skipping) { parts.push('<div class="diff-sep">⋯ 未改动段落已折叠 ⋯</div>'); skipping = true; }
        continue;
      }
      skipping = false;
      const r = raw[k];
      if (r.t === "del") parts.push(`<div class="diff-line diff-del">- ${esc(r.s || " ")}</div>`);
      else if (r.t === "add") parts.push(`<div class="diff-line diff-add">+ ${esc(r.s || " ")}</div>`);
      else parts.push(`<div class="diff-line diff-same">  ${esc(r.s || " ")}</div>`);
    }
    return `<div class="diff-box">${parts.join("")}</div>`;
  }

  let id = "";
  let styleCss = "";
  let loading = null;
  let noticeTimer = null;

  // ---- Official China Higher Education Institutions Catalog (教育部全国高校名单) ----
  let schoolCatalog = null;
  let schoolCanonMap = null;
  let schoolCatalogPromise = null;

  function canonSchoolKey(str) {
    return String(str || "").trim().replace(/\(/g, "（").replace(/\)/g, "）").replace(/\s+/g, "");
  }

  async function ensureSchoolCatalog() {
    if (schoolCatalog) return schoolCatalog;
    if (!schoolCatalogPromise) {
      schoolCatalogPromise = call("schoolCatalog")
        .then((rows) => {
          const list = Array.isArray(rows) ? rows : [];
          const map = new Map();
          const parsed = list.map((r) => {
            const name = String(r[0] || "");
            const item = {
              name,
              province: String(r[1] || ""),
              city: String(r[2] || ""),
              level: String(r[3] || ""),
              py: String(r[4] || "").toLowerCase(),
              aliases: String(r[5] || ""),
            };
            map.set(canonSchoolKey(name), name);
            return item;
          });
          schoolCatalog = parsed;
          schoolCanonMap = map;
          return parsed;
        })
        .catch(() => {
          schoolCatalogPromise = null;
          return [];
        });
    }
    return schoolCatalogPromise;
  }

  function normalizeCatalogSchool(raw) {
    const key = canonSchoolKey(raw);
    if (!key || !schoolCanonMap) return "";
    return schoolCanonMap.get(key) || "";
  }

  function searchCatalogSchools(query = "", limit = 40) {
    const list = schoolCatalog || [];
    const q = String(query || "").trim().toLowerCase();
    if (!q) return list.slice(0, limit);
    const scored = [];
    for (const item of list) {
      const nameL = item.name.toLowerCase();
      const aliasL = item.aliases.toLowerCase();
      let score = 0;
      if (nameL === q) score = 1000;
      else if (aliasL && aliasL.split(/\s+/).includes(q)) score = 950;
      else if (nameL.startsWith(q)) score = 850;
      else if (item.py && item.py === q) score = 820;
      else if (item.py && item.py.startsWith(q)) score = 760;
      else if (nameL.includes(q)) score = 680 - nameL.indexOf(q);
      else if (aliasL && aliasL.includes(q)) score = 640;
      else if (item.py && item.py.includes(q)) score = 520;
      else if (item.province.toLowerCase().includes(q) || item.city.toLowerCase().includes(q)) score = 400;
      else continue;
      if (item.level === "本科") score += 20;
      scored.push({ score, item });
    }
    scored.sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length);
    return scored.slice(0, limit).map((x) => x.item);
  }

  function highlightMatch(text, query) {
    const q = String(query || "").trim();
    if (!q) return esc(text);
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return esc(text);
    return `${esc(text.slice(0, idx))}<mark class="sp-opt-hl">${esc(text.slice(idx, idx + q.length))}</mark>${esc(text.slice(idx + q.length))}`;
  }

  function schoolPickerHtml(inputId, value = "") {
    const initVal = String(value || "").trim();
    return `<div class="sp-wrap" data-school-picker>
      <div class="sp-input-row">
        <input id="${esc(inputId)}" class="sp-input" type="text" autocomplete="off" maxlength="40" value="${esc(initVal)}" data-canonical-school="${esc(initVal)}">
        <button type="button" class="sp-clear" data-sp-clear title="清空学校" aria-label="清空学校" ${initVal ? "" : "hidden"}>×</button>
      </div>
      <div class="sp-menu" data-sp-menu hidden></div>
      <div class="sp-err" data-sp-err hidden></div>
    </div>`;
  }

  function wireSchoolPickers(root) {
    if (!root) return;
    const wraps = root.querySelectorAll("[data-school-picker]");
    if (!wraps.length) return;
    ensureSchoolCatalog();

    for (const wrap of wraps) {
      const inp = wrap.querySelector("input.sp-input");
      const menu = wrap.querySelector("[data-sp-menu]");
      const errEl = wrap.querySelector("[data-sp-err]");
      const clearBtn = wrap.querySelector("[data-sp-clear]");
      if (!inp || !menu) continue;

      let activeIdx = 0;
      let currentItems = [];

      const setError = (msg) => {
        if (!errEl) return;
        if (msg) {
          errEl.textContent = msg;
          errEl.hidden = false;
          inp.classList.add("is-invalid");
          inp.classList.remove("is-valid");
        } else {
          errEl.textContent = "";
          errEl.hidden = true;
          inp.classList.remove("is-invalid");
        }
      };

      const syncClearBtn = () => {
        if (clearBtn) clearBtn.hidden = !inp.value.trim();
      };

      const commitSelection = (schoolName) => {
        inp.value = schoolName;
        inp.dataset.canonicalSchool = schoolName;
        menu.hidden = true;
        setError("");
        inp.classList.toggle("is-valid", Boolean(schoolName));
        syncClearBtn();
      };

      const renderMenu = async () => {
        await ensureSchoolCatalog();
        const q = inp.value.trim();
        currentItems = searchCatalogSchools(q, 40);
        activeIdx = 0;
        if (!currentItems.length) {
          menu.innerHTML = '<div class="sp-empty">未匹配到中国高校库中的院校，请核对名称后重试</div>';
        } else {
          menu.innerHTML = currentItems
            .map((it, i) => {
              const loc = it.city && it.city !== it.province ? `${it.province} · ${it.city}` : it.province;
              const meta = [loc, it.level].filter(Boolean).join(" · ");
              return `<button type="button" class="sp-opt ${i === 0 ? "active" : ""}" data-sp-idx="${i}">
                <span class="sp-opt-name">${highlightMatch(it.name, q)}</span>
                <span class="sp-opt-meta">${esc(meta)}</span>
              </button>`;
            })
            .join("");
        }
        menu.hidden = false;
      };

      const updateActive = (nextIdx) => {
        if (!currentItems.length) return;
        activeIdx = (nextIdx + currentItems.length) % currentItems.length;
        const btns = menu.querySelectorAll(".sp-opt");
        btns.forEach((btn, i) => btn.classList.toggle("active", i === activeIdx));
        btns[activeIdx]?.scrollIntoView({ block: "nearest" });
      };

      inp.addEventListener("focus", () => { renderMenu(); });
      inp.addEventListener("input", () => {
        const canonical = normalizeCatalogSchool(inp.value);
        inp.dataset.canonicalSchool = canonical;
        inp.classList.toggle("is-valid", Boolean(canonical));
        setError("");
        syncClearBtn();
        renderMenu();
      });
      inp.addEventListener("keydown", (ev) => {
        if (menu.hidden && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
          ev.preventDefault();
          renderMenu();
          return;
        }
        if (menu.hidden) return;
        if (ev.key === "ArrowDown") { ev.preventDefault(); updateActive(activeIdx + 1); }
        else if (ev.key === "ArrowUp") { ev.preventDefault(); updateActive(activeIdx - 1); }
        else if (ev.key === "Enter") {
          if (currentItems[activeIdx]) {
            ev.preventDefault();
            commitSelection(currentItems[activeIdx].name);
          }
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          menu.hidden = true;
        }
      });
      inp.addEventListener("blur", () => {
        setTimeout(() => {
          menu.hidden = true;
          const raw = inp.value.trim();
          if (!raw) {
            inp.dataset.canonicalSchool = "";
            inp.classList.remove("is-valid");
            setError("");
            syncClearBtn();
            return;
          }
          const canonical = normalizeCatalogSchool(raw);
          if (canonical) {
            commitSelection(canonical);
          } else {
            inp.dataset.canonicalSchool = "";
            setError("请从列表中点击选择中国高校库内的正规院校，不支持自定义填写");
          }
        }, 120);
      });

      menu.addEventListener("mousedown", (ev) => {
        const opt = ev.target.closest("[data-sp-idx]");
        if (!opt) return;
        ev.preventDefault();
        ev.stopPropagation();
        const item = currentItems[Number(opt.dataset.spIdx)];
        if (item) commitSelection(item.name);
      });

      if (clearBtn) {
        clearBtn.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          commitSelection("");
          inp.focus();
        });
      }
    }
  }

  async function readStrictSchoolInput(container, selector) {
    const inp = container?.querySelector(selector);
    if (!inp) return { ok: true, value: "" };
    const raw = inp.value.trim();
    if (!raw) return { ok: true, value: "" };
    await ensureSchoolCatalog();
    const canonical = normalizeCatalogSchool(raw);
    if (!canonical) {
      const wrap = inp.closest("[data-school-picker]");
      const errEl = wrap?.querySelector("[data-sp-err]");
      if (errEl) {
        errEl.textContent = "请从列表中点击选择中国高校库内的正规院校，不支持自定义填写";
        errEl.hidden = false;
      }
      inp.classList.add("is-invalid");
      inp.focus();
      notice("请从中国高校库中搜索并点击选择正规大学或学院，不支持自定义填写");
      return { ok: false, value: "" };
    }
    inp.value = canonical;
    inp.dataset.canonicalSchool = canonical;
    return { ok: true, value: canonical };
  }

  const state = {
    sidebarMode: "personal",
    showArchivedSidebar: false,
    wsSectionOpen: true,
    teamSectionOpen: true,
    chatSearchOpen: false,
    chatSearchQ: "",
    prefs: { collabVisibility: "auto", teamUpdateReminders: true },
    workspaces: [],
    activeWorkspaceId: "",
    activeWsCounts: { rule: 0, skill: 0, material: 0, total: 0 },
    activeWsLocalCounts: { rule: 0, skill: 0, material: 0, total: 0 },
    wsCountsMap: {},
    dshState: { activeSessionId: "", activeWorkspacePath: "", workspaces: [], rows: [] },
    me: null,
    meError: "",
    page: "",
    wsAssetsWsId: "",
    wsAssetsList: [],
    wsLocalAssets: [],
    wsSyncedAssets: [],
    wsFileStatus: {},
    wsAssetsBackups: [],
    wsAssetsKind: "rule",
    selectedTeamId: "",
    teamDetail: null,
    teamTab: "assets", // "assets" | "members" | "workspaces" | "submissions" | "history" | "settings"
    teamAssetKind: "",
    teamHistoryKind: "",
    teamContributorUid: "",
    profAvatarColor: "",
    profFocusSchool: false,
    assetHistoryData: null, // legacy fallback
    assetDetailData: null, // { teamId, asset, main, branches, pendingMerges, staleDays, filterContributorUid, selectedBranchId, viewingBranchId, detailTab, selectedGraphNodeId, graphNodeDiffOpen, showBranchDiff, syncPreview, editingMainDraft, compareVersion }
    localDetailData: null, // { workspaceId, assetKey }
    mergePreviewMap: {}, // { [subId]: { loading, preview, editedContent } }
    joinTab: "code",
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
    editor: null,
    uploadPicker: null,
    teamModelApiEditor: null, // { mode: "create"|"edit", teamId, connId, displayName, baseUrl, apiKey, models: [{id, modelId, displayName, tools, thinking, image}] }
    teamModelApiTestResult: null, // { ok, category, message }
    teamModelUsage: null, // { teamId, data }
    teamModelUsageTab: "member", // "member" | "api" | "model"
  };

  const call = (action, args) => ipcRenderer.invoke("study", action, { id, ...args });

  function notice(text, sticky = false) {
    let n = document.querySelector("[data-collab-notice]");
    if (!n) {
      n = document.createElement("div");
      n.dataset.collabNotice = "";
      n.setAttribute("role", "status");
      n.style.cssText =
        'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#2B2B2E;color:#ECECEC;border:1px solid rgba(255,255,255,.12);max-width:74vw;border-radius:10px;padding:10px 16px;box-shadow:0 12px 32px rgba(0,0,0,.48);z-index:2147483647;font:400 13px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
      document.body.append(n);
    }
    n.textContent = text;
    clearTimeout(noticeTimer);
    if (!sticky) noticeTimer = setTimeout(() => n.remove(), 4500);
  }

  // Electron does not support window.prompt(); provide a crisp in-app modal dialog instead.
  function askInput({
    title = "请输入",
    message = "",
    placeholder = "",
    defaultValue = "",
    confirmText = "确定",
    cancelText = "取消",
    multiline = false,
    maxLength = 240,
  } = {}) {
    return new Promise((resolve) => {
      document.querySelectorAll("[data-collab-dialog]").forEach((el) => el.remove());
      const wrap = document.createElement("div");
      wrap.dataset.collabDialog = "";
      wrap.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
      const root = wrap.attachShadow({ mode: "closed" });
      const st = document.createElement("style");
      st.textContent = `
        :host{color-scheme:dark;font:400 13px/1.55 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#ECECEC}
        *{box-sizing:border-box}
        .mask{position:fixed;inset:0;background:rgba(0,0,0,.56);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:20px}
        .box{width:min(440px,92vw);background:#1C1C1E;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:18px 20px;box-shadow:0 20px 56px rgba(0,0,0,.56)}
        h3{margin:0 0 6px;font-size:16px;font-weight:600;color:#ECECEC}
        p{margin:0 0 12px;font-size:12px;color:#9E9E9E;line-height:1.55}
        input,textarea{width:100%;font:inherit;color:#ECECEC;background:#242426;border:1px solid rgba(255,255,255,.13);border-radius:8px;padding:8px 11px;outline:none}
        input:focus,textarea:focus{border-color:rgba(138,180,248,.52);box-shadow:0 0 0 3px rgba(138,180,248,.14)}
        textarea{resize:vertical;min-height:84px;line-height:1.55}
        .btns{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
        button{font:inherit;font-size:13px;font-weight:500;padding:6px 14px;border-radius:8px;cursor:pointer;border:1px solid rgba(255,255,255,.13);background:#242426;color:#ECECEC}
        button:hover{background:#2B2B2E}
        button.primary{background:#EAEAEA;border-color:#EAEAEA;color:#121213;font-weight:600}
        button.primary:hover{background:#FFFFFF}
      `;
      const mask = document.createElement("div");
      mask.className = "mask";
      mask.innerHTML = `
        <div class="box" role="dialog" aria-modal="true">
          <h3>${esc(title)}</h3>
          ${message ? `<p>${esc(message)}</p>` : ""}
          ${
            multiline
              ? `<textarea id="dlgInp" maxlength="${maxLength}" placeholder="${esc(placeholder)}">${esc(defaultValue)}</textarea>`
              : `<input id="dlgInp" type="text" maxlength="${maxLength}" value="${esc(defaultValue)}" placeholder="${esc(placeholder)}">`
          }
          <div class="btns">
            <button type="button" data-dlg="cancel">${esc(cancelText)}</button>
            <button type="button" class="primary" data-dlg="ok">${esc(confirmText)}</button>
          </div>
        </div>
      `;
      root.append(st, mask);
      document.body.append(wrap);
      const inp = root.querySelector("#dlgInp");
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey, true);
        wrap.remove();
        resolve(val);
      };
      const onKey = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          done(null);
        } else if (ev.key === "Enter" && (!multiline || ev.ctrlKey || ev.metaKey)) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          done(inp.value);
        }
      };
      document.addEventListener("keydown", onKey, true);
      mask.addEventListener("click", (ev) => {
        if (ev.target === mask) return done(null);
        const btn = ev.target.closest("[data-dlg]");
        if (!btn) return;
        done(btn.dataset.dlg === "ok" ? inp.value : null);
      });
      setTimeout(() => {
        try {
          inp.focus();
          if (!multiline && inp.select) inp.select();
        } catch {}
      }, 20);
    });
  }

  const icons = {
    user: "M4 20C4 13 20 13 20 20M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8",
    folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
    team: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    globe: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z",
    tools: "M4 4H10V10H4ZM14 4H20V10H14ZM4 14H10V20H4ZM17 14V20M14 17H20",
    rule: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
    skill: "M12 2L2 7l10 5 10-5-10-5ZM2 17l10 5 10-5M2 12l10 5 10-5",
    workflow: "M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 9a9 9 0 0 1-9 9",
    method: "M12 2L2 7l10 5 10-5-10-5ZM2 17l10 5 10-5M2 12l10 5 10-5",
    material: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 13h8M8 17h5",
    sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z",
    upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
    sync: "M21 12a9 9 0 0 1-15.5 6.3M3 12A9 9 0 0 1 18.5 5.7M21 3v6h-6M3 21v-6h6",
    lock: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
    link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
    sliders: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
    local: "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM2 20h20",
    cloud: "M17.5 19H7a5 5 0 0 1-.5-9.98A7 7 0 0 1 20 11a4 4 0 0 1-2.5 8Z",
    fork: "M7 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7 5v3a4 4 0 0 0 4 4h2a4 4 0 0 0 4-4V5M12 12v5",
    pr: "M6 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 5v12M18 17V9a4 4 0 0 0-4-4h-3M13 2l-2 3 2 3",
    history: "M12 8v4l3 2M3.05 11a9 9 0 1 1 .5 4M3 20v-5h5",
    chevron: "M9 6l6 6-6 6",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM21 21l-4.35-4.35",
  };
  const icon = (k, size = 16) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k] || icons.folder}"/></svg>`;

  const controlsCss = `
    :host{color-scheme:dark;font:400 13px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#ECECEC}
    *{box-sizing:border-box}
    button,select{font:inherit;color:inherit;border:0;cursor:pointer;background:none;border-radius:8px}
    button{display:flex;align-items:center;width:100%;gap:8px;padding:7px 9px;text-align:left;white-space:nowrap}
    button:hover,button:focus-visible{background:rgba(255,255,255,.06)}
    svg{flex:none}span{overflow:hidden;text-overflow:ellipsis;flex:1}
    .compact{width:32px;height:32px;padding:0;justify-content:center}
    .nav{padding:3px 0;display:grid;justify-items:center;gap:2px}
    .nav button{font-weight:500;height:34px;color:#9E9E9E}
    .nav button:hover{color:#ECECEC}
    .nav button.acct-btn{height:auto;padding:6px 8px;gap:8px;align-items:center;border-radius:8px}
    .nav button.acct-btn.compact{width:34px;height:34px;padding:0;justify-content:center}
    .av{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;color:#fff;font-weight:600;flex:none;user-select:none}
    .acct-meta{display:flex;flex-direction:column;min-width:0;flex:1;overflow:hidden}
    .acct-meta strong{display:block;font-size:12px;font-weight:600;color:#ECECEC;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .acct-meta small{display:block;font-size:11px;color:#6E6E73;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0;margin:0}
    .menu{position:fixed;inset:auto;margin:0;width:236px;background:#1C1C1E;color:#ECECEC;padding:6px;border-radius:12px;border:1px solid rgba(255,255,255,.12);box-shadow:0 16px 40px rgba(0,0,0,.52);max-height:85vh;overflow:auto}
    .menu button{padding:7px 10px;color:#ECECEC}
    .menu small{display:block;font-size:12px;color:#6E6E73;padding:6px 10px 3px;overflow-wrap:anywhere}
    .menu strong{display:block;padding:4px 10px;font-size:14px;font-weight:600;color:#ECECEC}
    .menu hr{border:0;border-top:1px solid rgba(255,255,255,.08);margin:4px}
    select{width:100%;padding:7px;background:#242426;color:#ECECEC}
  `;

  const navigation = document.createElement("section");
  navigation.id = "collabPanel";
  navigation.className = "sidebar";

  const surface = document.createElement("div");
  surface.dataset.collabSurface = "";
  surface.style.cssText =
    "position:fixed;top:0;bottom:0;right:0;z-index:15;background:#121213;overflow:auto;border-left:1px solid rgba(255,255,255,.07)";
  const surfaceRoot = host(surface);

  const updateBar = document.createElement("div");
  updateBar.dataset.collabUpdateBar = "";
  updateBar.style.cssText =
    "position:fixed;top:10px;right:18px;z-index:14;pointer-events:auto;max-width:860px";
  const updateBarRoot = host(updateBar);

  function getSurfaceLeftPx() {
    const bounds = document.querySelector("[data-course-library]")?.getBoundingClientRect();
    return bounds?.right ? Math.round(bounds.right + 8) : 56;
  }

  function fitSurface() {
    const leftPx = getSurfaceLeftPx();
    surface.style.left = leftPx + "px";
    updateBar.style.left = (leftPx + 14) + "px";
  }
  window.addEventListener("resize", fitSurface);

  function renderUpdateBar() {
    const aw = activeWorkspace();
    const muted = state.prefs?.teamUpdateReminders === false || state.prefs?.collabVisibility === "hide";
    const u = !muted && aw && aw.scope === "team" && !aw.pinned && !aw.archived ? aw.pendingUpdate : null;
    if (state.page || !u || !u.hasChanges) {
      updateBar.remove();
      return;
    }
    fitSurface();
    if (!updateBar.isConnected) document.body.append(updateBar);
    updateBarRoot.replaceChildren();
    sheet(
      updateBarRoot,
      `
      :host{color-scheme:dark;font:400 13px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#ECECEC}
      *{box-sizing:border-box}
      .bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 12px;border-radius:12px;background:rgba(28,28,30,.96);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.12);box-shadow:0 12px 32px rgba(0,0,0,.48)}
      .tag{display:inline-flex;align-items:center;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:500;background:#253047;color:#B9D4FF;white-space:nowrap}
      .txt{flex:1;min-width:180px;font-size:13px;color:#ECECEC;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .btns{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      button{font:inherit;font-size:12px;font-weight:500;padding:4px 10px;border-radius:8px;cursor:pointer;border:1px solid rgba(255,255,255,.13);background:#242426;color:#ECECEC;transition:background-color .15s}
      button:hover:not(:disabled){background:#2B2B2E}
      button.primary{background:#EAEAEA;color:#121213;border-color:#EAEAEA;font-weight:600}
      button.primary:hover:not(:disabled){background:#FFFFFF}
      button.ghost{border-color:transparent;background:transparent;color:#9E9E9E}
      button.ghost:hover:not(:disabled){background:rgba(255,255,255,.06);color:#ECECEC}
      button:disabled{opacity:.42;cursor:not-allowed}
      `
    );
    const hasFiles = (u.fileChanges || []).length > 0;
    const bar = document.createElement("div");
    bar.className = "bar";
    bar.innerHTML = `
      <span class="tag">● 更新</span>
      <span class="txt" title="${esc(u.summaryText || "")}"><strong>${esc(aw.teamName)}</strong> · ${esc(u.summaryText || "")}</span>
      <div class="btns">
        <button class="primary" data-ub="syncText" title="同步团队最新规范、方法与文件目录索引">同步</button>
        ${hasFiles ? '<button data-ub="syncAll" title="同步全部内容并下载新增专业附件">含附件</button>' : ""}
        <button data-ub="detail" title="查看本次变更详情">明细</button>
        <button class="ghost" data-ub="dismiss" title="暂缓本次更新，AI 将不再提醒">×</button>
      </div>
    `;
    bar.onclick = async (ev) => {
      const btn = ev.target.closest("[data-ub]");
      if (!btn) return;
      const act = btn.dataset.ub;
      if (act === "detail") {
        state.wsAssetsKind = "";
        state.wsAssetsWsId = aw.id;
        showPage("wsAssets");
        await loadWorkspaceAssets(aw.id);
        return;
      }
      if (act === "dismiss") {
        btn.disabled = true;
        const r = await call("dismissTeamUpdate", { workspaceId: aw.id, revision: u.revision });
        if (!r?.error && r?.data?.workspaces) state.workspaces = r.data.workspaces;
        renderUpdateBar();
        renderNav();
        notice("已暂缓本次更新，AI 将不再提醒；随时可在工作区资料中手动同步");
        return;
      }
      btn.disabled = true;
      const includeFiles = act === "syncAll";
      const r = await call("syncTeamWorkspace", { workspaceId: aw.id, force: true, includeFiles });
      btn.disabled = false;
      if (r?.error) return notice(r.error);
      if (r?.data?.workspaces) state.workspaces = r.data.workspaces;
      renderUpdateBar();
      renderNav();
      const extra = includeFiles && r.data?.fileSync?.downloaded ? `，已拉取 ${r.data.fileSync.downloaded} 份专业文件` : "";
      notice(`已同步团队「${aw.teamName}」最新资料（共 ${r.data?.assetCount ?? ""} 份${extra}）`);
    };
    updateBarRoot.append(bar);
  }

  function closePage() {
    state.page = "";
    surface.remove();
    surfaceRoot.replaceChildren();
    renderNav();
    renderUpdateBar();
  }
  function showPage(name) {
    state.page = name;
    updateBar.remove();
    renderNav();
    renderPage();
  }

  function activeWorkspace() {
    return (
      state.workspaces.find((w) => w.id === state.activeWorkspaceId && !w.archived) ||
      state.workspaces.find((w) => normPath(w.dir) === normPath(state.dshState.activeWorkspacePath)) ||
      state.workspaces.find((w) => !w.archived) ||
      state.workspaces[0] ||
      null
    );
  }

  function getWsLocalCounts(wsId) {
    const entry = state.wsCountsMap?.[wsId];
    if (entry?.local) return entry.local;
    if (wsId && wsId === activeWorkspace()?.id) return state.activeWsLocalCounts || { rule: 0, skill: 0, material: 0, total: 0 };
    return { rule: 0, skill: 0, material: 0, total: 0 };
  }

  function pickBestLocalWorkspaceForTeam(teamId, filterGroup = "") {
    const active = state.workspaces.filter((w) => !w.archived);
    if (!active.length) return null;
    const score = (w) => {
      const lc = getWsLocalCounts(w.id);
      if (filterGroup === "rule") return lc.rule || 0;
      if (filterGroup === "skill") return lc.skill || 0;
      if (filterGroup === "material") return lc.material || 0;
      return lc.total || 0;
    };
    const sameTeam = teamId ? active.filter((w) => w.scope === "team" && w.teamId === teamId) : [];
    const sameTeamWithGroup = sameTeam.filter((w) => score(w) > 0).sort((a, b) => score(b) - score(a));
    if (sameTeamWithGroup.length) return sameTeamWithGroup[0];
    const sameTeamWithAny = sameTeam
      .filter((w) => (getWsLocalCounts(w.id).total || 0) > 0)
      .sort((a, b) => (getWsLocalCounts(b.id).total || 0) - (getWsLocalCounts(a.id).total || 0));
    if (sameTeamWithAny.length) return sameTeamWithAny[0];
    const aw = activeWorkspace();
    if (aw && score(aw) > 0) return aw;
    const anyWithGroup = active.filter((w) => score(w) > 0).sort((a, b) => score(b) - score(a));
    if (anyWithGroup.length) return anyWithGroup[0];
    const anyWithLocal = active
      .filter((w) => (getWsLocalCounts(w.id).total || 0) > 0)
      .sort((a, b) => (getWsLocalCounts(b.id).total || 0) - (getWsLocalCounts(a.id).total || 0));
    if (anyWithLocal.length) return anyWithLocal[0];
    if (sameTeam.length) return sameTeam[0];
    return aw || active[0];
  }

  let refreshSidebarAccount = null;

  function applyReconciledWorkspaces(res) {
    if (res?.data?.workspaces) state.workspaces = res.data.workspaces;
    if (res?.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
    renderNav();
    renderUpdateBar();
  }

  let lastCountRefreshAt = 0;
  async function refreshCounts(wsId = "", { force = false, reloadOpenList = false } = {}) {
    if (!id) return;
    const now = Date.now();
    if (!force && now - lastCountRefreshAt < 1500) return;
    lastCountRefreshAt = now;
    const targetWsId = wsId || activeWorkspace()?.id || "";
    const prevKey = JSON.stringify(state.wsCountsMap || {});
    const res = await call("refreshWorkspaceCounts", { workspaceId: targetWsId }).catch(() => null);
    if (!res || res.error || !res.data) return;
    if (res.data.workspaces) state.workspaces = res.data.workspaces;
    if (res.data.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
    if (res.data.counts) state.activeWsCounts = res.data.counts;
    if (res.data.localCounts) state.activeWsLocalCounts = res.data.localCounts;
    const nextKey = JSON.stringify(state.wsCountsMap || {});
    renderNav();
    renderUpdateBar();
    if (reloadOpenList && nextKey !== prevKey) {
      if (state.page === "wsAssets" && state.wsAssetsWsId) await loadWorkspaceAssets(state.wsAssetsWsId);
      else if (state.page === "localUploadPicker" && state.uploadPicker) await loadUploadPicker(state.uploadPicker.sourceWsId);
      else if (state.page === "teamDetail") renderPage();
    } else if (state.page === "teamDetail" && nextKey !== prevKey) {
      renderPage();
    }
  }

  window.addEventListener("focus", () => { refreshCounts("", { reloadOpenList: true }); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshCounts("", { reloadOpenList: true });
  });

  async function initData(force = false) {
    if (id && !force) return;
    if (!loading) {
      loading = Promise.all([call("init"), styleCss ? Promise.resolve(styleCss) : call("style")])
        .then(([res, css]) => {
          styleCss = css;
          id = res.id;
          state.workspaces = res.workspaces || [];
          state.activeWorkspaceId = res.activeWorkspaceId || state.workspaces[0]?.id || "";
          if (res.wsCountsMap) state.wsCountsMap = res.wsCountsMap;
          if (res.activeWsCounts) state.activeWsCounts = res.activeWsCounts;
          if (res.activeWsLocalCounts) state.activeWsLocalCounts = res.activeWsLocalCounts;
          state.me = res.me || null;
          state.meError = res.meError || "";
          if (res.prefs && typeof res.prefs === "object") {
            state.prefs = {
              collabVisibility: ["auto", "show", "hide"].includes(res.prefs.collabVisibility) ? res.prefs.collabVisibility : "auto",
              teamUpdateReminders: typeof res.prefs.teamUpdateReminders === "boolean" ? res.prefs.teamUpdateReminders : true,
            };
          }
          if (state.me?.user?.school && !state.hubSchool) state.hubSchool = state.me.user.school;
          ensureSchoolCatalog().catch(() => {});
          renderNav();
          if (typeof refreshSidebarAccount === "function") refreshSidebarAccount();
          if (state.page) renderPage();
          renderUpdateBar();
          const aw = activeWorkspace();
          notifyTeamModelsContext(aw, true);
          if (
            aw &&
            aw.scope === "team" &&
            aw.teamId &&
            !aw.pinned &&
            !aw.archived &&
            state.prefs.teamUpdateReminders !== false &&
            state.prefs.collabVisibility !== "hide"
          ) {
            call("checkTeamUpdate", { workspaceId: aw.id })
              .then((r) => {
                if (r?.data?.workspaces) state.workspaces = r.data.workspaces;
                renderNav();
                renderUpdateBar();
              })
              .catch(() => {});
          }
        })
        .finally(() => { loading = null; });
    }
    await loading;
  }

  async function refreshMe() {
    const res = await call("collabMe");
    if (!res?.error && res?.data) {
      state.me = res.data;
      state.meError = "";
      renderNav();
      if (typeof refreshSidebarAccount === "function") refreshSidebarAccount();
      if (state.page) renderPage();
    }
  }

  function notifyTeamModelsContext(ws = null, force = false) {
    const target = ws || activeWorkspace();
    const detail = target && target.scope === "team" && target.teamId && !target.archived
      ? { teamId: target.teamId, teamName: target.teamName || "", workspacePath: target.dir || "", force }
      : { teamId: "", teamName: "", workspacePath: target?.dir || "", force };
    document.dispatchEvent(new CustomEvent("collab:syncTeamModels", { detail: JSON.stringify(detail) }));
  }

  function readModelApiFormIntoEditor(area) {
    if (!state.teamModelApiEditor || !area) return;
    const ed = state.teamModelApiEditor;
    const dn = area.querySelector("#mapiDisplayName");
    const bu = area.querySelector("#mapiBaseUrl");
    const ak = area.querySelector("#mapiApiKey");
    if (dn) ed.displayName = dn.value;
    if (bu) ed.baseUrl = bu.value;
    if (ak) ed.apiKey = ak.value;
    const rows = [...area.querySelectorAll("[data-mapi-row]")];
    if (rows.length) {
      ed.models = rows.map((row) => ({
        id: row.dataset.mid || "",
        modelId: row.querySelector("[data-mapi-mid]")?.value || "",
        displayName: row.querySelector("[data-mapi-mname]")?.value || "",
        tools: row.querySelector("[data-mapi-tools]")?.checked !== false,
        thinking: Boolean(row.querySelector("[data-mapi-thinking]")?.checked),
        image: Boolean(row.querySelector("[data-mapi-image]")?.checked),
      }));
    }
  }

  async function loadTeamModelUsage(teamId, days = 7) {
    if (!teamId) return;
    const res = await call("collabTeamModelUsage", { teamId, days });
    if (res?.error) return notice(res.error);
    state.teamModelUsage = { teamId, data: res.data };
    if (state.page === "teamDetail" && state.teamTab === "settings") renderPage();
  }

  function openDshWorkspace(ws, forceNewSession = false, initialPrompt = "") {
    if (!ws?.dir) return;
    notifyTeamModelsContext(ws, true);
    document.dispatchEvent(
      new CustomEvent("collab:openWorkspace", {
        detail: JSON.stringify({
          dir: ws.dir,
          title: ws.scope === "team" ? `${ws.teamName} / ${ws.name}` : ws.name,
          forceNewSession,
          initialPrompt: initialPrompt || "",
        }),
      })
    );
  }

  async function startChatAssetWorkflow(ws, kind, existingItem = null) {
    const targetWs = ws || activeWorkspace();
    if (!targetWs) return notice("请先创建一个工作区");
    const k = kind === "rule" ? "rule" : "skill";
    const label = k === "rule" ? "规范" : "Skill";
    const prompt = existingItem
      ? `我想在当前工作区迭代优化本地${label}「${existingItem.title}」（标识：${existingItem.slug}）。请先查看它当前内容，简要点出可优化方向并问我本次想改进什么；修改确认后用同一标识通过 collab_save_local_asset 保存新版。`
      : k === "rule"
        ? "我想在当前工作区创建一条新的「规范」。请按 Cocollab 规范创建流程先简短问我 1-2 个关键问题，生成符合提交标准的草案供我确认，再用 collab_save_local_asset 写入本地（之后我可以继续在对话里优化它）。"
        : "我想在当前工作区创建一个新的「Skill」（可以是专业能力，也可以是带步骤的工作流 SOP）。请按 Cocollab Skill 创建流程先简短问我 1-2 个关键问题（适用场景、触发条件与核心方法/步骤），生成标准草案供我确认，再用 collab_save_local_asset 写入本地 .agents/skills/（之后可以持续优化）。";
    state.activeWorkspaceId = targetWs.id;
    const setRes = await call("setActiveWorkspace", { workspaceId: targetWs.id });
    if (setRes?.data?.wsCountsMap) state.wsCountsMap = setRes.data.wsCountsMap;
    if (setRes?.data?.counts) state.activeWsCounts = setRes.data.counts;
    if (setRes?.data?.localCounts) state.activeWsLocalCounts = setRes.data.localCounts;
    closePage();
    openDshWorkspace(targetWs, true, prompt);
    updateHeroBadge();
    notice(`已进入「${targetWs.name}」对话，由 AI 引导${existingItem ? "优化" : "创建"}${label}`);
  }

  async function activateWorkspace(ws, forceNewSession = false) {
    if (!ws) return;
    state.activeWorkspaceId = ws.id;
    const setRes = await call("setActiveWorkspace", { workspaceId: ws.id });
    if (setRes?.data?.wsCountsMap) state.wsCountsMap = setRes.data.wsCountsMap;
    if (setRes?.data?.counts) state.activeWsCounts = setRes.data.counts;
    if (setRes?.data?.localCounts) state.activeWsLocalCounts = setRes.data.localCounts;
    closePage();
    openDshWorkspace(ws, forceNewSession);
    if (ws.scope === "team" && ws.teamId && !ws.pinned && !ws.archived) {
      const checkRes = await call("checkTeamUpdate", { workspaceId: ws.id });
      if (checkRes?.data?.workspaces) state.workspaces = checkRes.data.workspaces;
      if (checkRes?.data?.autoSynced && checkRes.data.diff?.summaryText) {
        notice(`已自动同步团队「${ws.teamName}」最新规范与索引：${checkRes.data.diff.summaryText}`);
      }
      renderNav();
      renderUpdateBar();
    } else {
      renderUpdateBar();
    }
    updateHeroBadge();
  }

  async function loadWorkspaceAssets(workspaceId) {
    state.wsAssetsWsId = workspaceId;
    const res = await call("getWorkspaceAssets", { workspaceId });
    if (res?.error) return notice(res.error);
    state.wsAssetsList = res.data.assets || [];
    state.wsLocalAssets = res.data.localAssets || state.wsAssetsList.filter((a) => a.source !== "team_synced");
    state.wsSyncedAssets = res.data.syncedAssets || state.wsAssetsList.filter((a) => a.source === "team_synced");
    state.wsFileStatus = res.data.fileStatus || {};
    state.wsAssetsBackups = res.data.backups || [];
    if (res.data.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
    if (workspaceId === activeWorkspace()?.id) {
      if (res.data.counts) state.activeWsCounts = res.data.counts;
      if (res.data.localCounts) state.activeWsLocalCounts = res.data.localCounts;
    }
    renderNav();
    if (state.page === "wsAssets") renderPage();
  }

  async function loadTeamDetail(teamId) {
    state.selectedTeamId = teamId;
    const res = await call("collabTeamDetail", { teamId });
    if (res?.error) return notice(res.error);
    state.teamDetail = res.data.team;
    if (state.teamDetail?.role === "owner" && state.teamTab === "settings") {
      call("collabTeamModelUsage", { teamId, days: 7 })
        .then((ur) => {
          if (!ur?.error && ur?.data) {
            state.teamModelUsage = { teamId, data: ur.data };
            if (state.page === "teamDetail" && state.teamTab === "settings") renderPage();
          }
        })
        .catch(() => {});
    }
    refreshCounts("", { force: true });
    if (state.page === "teamDetail") renderPage();
  }

  async function loadAssetDetail(teamId, assetId, opts = {}) {
    if (!state.teamDetail || state.teamDetail.id !== teamId) {
      const td = await call("collabTeamDetail", { teamId });
      if (!td?.error && td?.data?.team) state.teamDetail = td.data.team;
    }
    const res = await call("collabAssetBranches", { teamId, assetId });
    if (res?.error) return notice(res.error);
    const prev = state.assetDetailData && state.assetDetailData.asset?.id === assetId ? state.assetDetailData : null;
    const branches = res.data.branches || [];
    const myActive = branches.filter((b) => b.isMine && !b.isMerged && b.status !== "closed");
    const defaultSel = opts.selectedBranchId !== undefined
      ? opts.selectedBranchId
      : prev?.selectedBranchId && branches.some((b) => b.id === prev.selectedBranchId)
        ? prev.selectedBranchId
        : myActive[0]?.id || "";
    const viewingBranchId = opts.viewingBranchId !== undefined
      ? opts.viewingBranchId
      : prev?.viewingBranchId && branches.some((b) => b.id === prev.viewingBranchId)
        ? prev.viewingBranchId
        : "";
    state.assetDetailData = {
      teamId,
      asset: res.data.asset,
      main: res.data.main || { branchId: "main", headRevisionId: "", version: res.data.asset?.version || 1, draft: null, revisions: [] },
      branches,
      pendingMerges: res.data.pendingMerges || [],
      staleDays: res.data.staleDays || 30,
      filterContributorUid: opts.filterContributorUid !== undefined ? opts.filterContributorUid : prev?.filterContributorUid || "",
      selectedBranchId: defaultSel,
      viewingBranchId,
      detailTab: opts.detailTab || prev?.detailTab || "content",
      selectedGraphNodeId: opts.selectedGraphNodeId !== undefined ? opts.selectedGraphNodeId : prev?.selectedGraphNodeId || "",
      graphNodeDiffOpen: opts.graphNodeDiffOpen !== undefined ? Boolean(opts.graphNodeDiffOpen) : false,
      showBranchDiff: opts.showBranchDiff !== undefined ? opts.showBranchDiff : Boolean(prev?.showBranchDiff),
      syncPreview: opts.syncPreview !== undefined ? opts.syncPreview : null,
      editingMainDraft: opts.editingMainDraft !== undefined ? opts.editingMainDraft : Boolean(prev?.editingMainDraft),
      compareVersion: opts.compareVersion !== undefined ? opts.compareVersion : 0,
    };
    showPage("assetDetail");
  }

  async function loadUploadPicker(sourceWsId) {
    if (!state.uploadPicker) return;
    state.uploadPicker.loading = true;
    if (sourceWsId) state.uploadPicker.sourceWsId = sourceWsId;
    if (state.page === "localUploadPicker") renderPage();
    const res = await call("scanWorkspaceLocalAssets", { workspaceId: state.uploadPicker.sourceWsId });
    state.uploadPicker.loading = false;
    if (res?.error) {
      notice(res.error);
      state.uploadPicker.items = [];
    } else {
      state.uploadPicker.sourceWsId = res.data.workspace?.id || state.uploadPicker.sourceWsId;
      state.uploadPicker.items = res.data.items || [];
      if (res.data.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
      // Keep only still-existing keys selected
      const valid = new Set(state.uploadPicker.items.map((x) => x.key));
      state.uploadPicker.selectedKeys = (state.uploadPicker.selectedKeys || []).filter((k) => valid.has(k));
    }
    renderNav();
    if (state.page === "localUploadPicker") renderPage();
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
      const matched = state.workspaces.find((w) => normPath(w.dir) === normPath(state.dshState.activeWorkspacePath));
      let changedWs = false;
      if (matched && matched.id !== state.activeWorkspaceId) {
        state.activeWorkspaceId = matched.id;
        changedWs = true;
      }
      renderNav();
      renderUpdateBar();
      updateHeroBadge();
      if (changedWs && matched) refreshCounts(matched.id, { force: true });
    } catch {}
  });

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

  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.page) closePage(); }, true);

  let heroBtn = null;
  function updateHeroBadge() {
    if (!heroBtn || !heroBtn.isConnected) return;
    const ws = activeWorkspace();
    const span = heroBtn.querySelector("span");
    if (span) {
      span.textContent = ws
        ? ws.scope === "team"
          ? `${ws.teamName} / ${ws.name}${ws.pinned ? "（已锁定）" : ""}`
          : ws.name
        : "工作区资料";
    }
  }

  function getWsTotalCounts(wsId) {
    const entry = state.wsCountsMap?.[wsId];
    if (entry?.total) return entry.total;
    if (wsId && wsId === activeWorkspace()?.id) return state.activeWsCounts || { rule: 0, skill: 0, material: 0, total: 0 };
    return getWsLocalCounts(wsId);
  }

  function shouldShowSidebarTeams() {
    const vis = state.prefs?.collabVisibility || "auto";
    if (vis === "hide") return false;
    if (vis === "show") return true;
    const teams = state.me?.teams || [];
    return teams.length > 0;
  }

  function emitDockState() {
    const aw = activeWorkspace();
    const allTeams = state.me?.teams || [];
    const activeTeams = allTeams.filter((t) => !t.archived);
    const vis = state.prefs?.collabVisibility || "auto";
    const totalCounts = aw ? getWsTotalCounts(aw.id) : { rule: 0, skill: 0, material: 0, total: 0 };
    const localCounts = aw ? getWsLocalCounts(aw.id) : { rule: 0, skill: 0, material: 0, total: 0 };
    const payload = {
      pageOpen: Boolean(state.page),
      workspaceId: aw?.id || "",
      workspaceName: aw?.name || "默认工作区",
      workspaceScope: aw?.scope || "personal",
      workspaceDir: aw?.dir || "",
      teamId: aw?.teamId || "",
      teamName: aw?.teamName || "",
      counts: totalCounts,
      localCounts,
      collabVisibility: vis,
      teamUpdateReminders: state.prefs?.teamUpdateReminders !== false,
      showCollabTrigger: vis === "show" || (vis === "auto" && activeTeams.length > 0),
      teams: activeTeams.map((t) => ({
        id: t.id,
        name: t.name,
        role: t.role,
        pendingApprovals: t.pendingApprovals || 0,
      })),
      pendingApprovalsCount: state.me?.pendingApprovalsCount || 0,
      school: state.me?.user?.school || "",
    };
    document.dispatchEvent(new CustomEvent("collab:workspaceDock", { detail: JSON.stringify(payload) }));
  }

  // ---- Sidebar Render (Pure Navigation: Workspaces + Optional Collapsible Teams + Conversations) ----
  function renderNav() {
    const aw = activeWorkspace();
    const allTeams = state.me?.teams || [];
    const activeTeams = allTeams.filter((t) => !t.archived);
    const archivedTeams = allTeams.filter((t) => t.archived);
    const totalPending = state.me?.pendingApprovalsCount || 0;
    const personalWs = state.workspaces.filter((w) => w.scope === "personal" && !w.archived);
    const archivedWs = state.workspaces.filter((w) => w.archived);
    const teamWsList = state.workspaces.filter((w) => w.scope === "team" && !w.archived);
    const remindersOn = state.prefs?.teamUpdateReminders !== false && state.prefs?.collabVisibility !== "hide";
    const showTeamsSec = shouldShowSidebarTeams();
    const activeRows = (state.dshState.rows || []).filter(
      (r) => !r.blank && (!aw || normPath(r.workspacePath) === normPath(aw.dir))
    );
    const q = (state.chatSearchQ || "").trim().toLowerCase();
    const shownRows = q
      ? activeRows.filter((r) => String(r.title || "").toLowerCase().includes(q))
      : activeRows;

    const wsSectionHtml = `
      <div class="sec-head">
        <button class="sec-toggle ${state.wsSectionOpen ? "is-open" : ""}" data-do="toggleWsSection" title="${state.wsSectionOpen ? "收起工作区" : "展开工作区"}">
          <span class="chev">▸</span><span>工作区</span>${personalWs.length > 1 ? `<span class="sec-cnt">${personalWs.length}</span>` : ""}
        </button>
        <button class="plain sm" data-do="openCreatePersonalWs" title="新建工作区">＋</button>
      </div>
      ${
        state.wsSectionOpen
          ? `<div class="side-ws-list">
              ${personalWs
                .map((w) => {
                  const isSel = aw?.id === w.id && !state.page;
                  return `<div class="ws-row">
                    <button class="entry ${isSel ? "selected" : ""}" data-do="switchWs" data-wid="${esc(w.id)}" title="${esc(w.dir)}">
                      ${icon("folder", 14)}<span class="clip">${esc(w.name)}</span>
                    </button>
                    <button class="gear" data-do="openWsAssets" data-wid="${esc(w.id)}" aria-label="工作区资料" title="工作区规范、Skills 与资料">${icon("sliders", 13)}</button>
                  </div>`;
                })
                .join("")}
              ${
                archivedWs.length
                  ? `<div style="margin-top:4px"><button class="plain sm" data-do="toggleArchSide" title="展开或收起已归档工作区">${state.showArchivedSidebar ? "已归档 ▴" : `已归档 (${archivedWs.length}) ▾`}</button>
                     ${
                       state.showArchivedSidebar
                         ? archivedWs
                             .map(
                               (w) => `<div class="ws-row">
                                 <button class="entry" style="opacity:.72" data-do="openWsAssets" data-wid="${esc(w.id)}" title="${esc(w.dir)}">${icon("folder", 14)}<span class="clip">${esc(w.name)}</span></button>
                               </div>`
                             )
                             .join("")
                         : ""
                     }</div>`
                  : ""
              }
            </div>`
          : ""
      }
    `;

    const teamSectionHtml = showTeamsSec
      ? `
        <div class="sec-head">
          <button class="sec-toggle ${state.teamSectionOpen ? "is-open" : ""}" data-do="toggleTeamSection" title="${state.teamSectionOpen ? "收起团队" : "展开团队"}">
            <span class="chev">▸</span><span>团队</span>${activeTeams.length ? `<span class="sec-cnt">${activeTeams.length}</span>` : ""}
            ${!state.teamSectionOpen && totalPending ? `<span class="dot-count" title="${totalPending} 条待审阅">${totalPending}</span>` : ""}
          </button>
          <div class="row" style="gap:2px">
            <button class="plain sm" data-do="openTeamsJoin" data-jtab="code" title="输入邀请码或搜索加入团队">加入</button>
            <button class="plain sm" data-do="openTeamsJoin" data-jtab="create" title="创建新团队">＋</button>
          </div>
        </div>
        ${
          state.teamSectionOpen
            ? `<div class="side-team-list">
                ${
                  activeTeams.length === 0
                    ? '<small style="padding:2px 10px">暂无团队，点右侧加入或创建</small>'
                    : activeTeams
                        .map((t) => {
                          const childWs = teamWsList.filter((w) => w.teamId === t.id);
                          return `<div class="team-block">
                            <div class="team-head">
                              ${icon("cloud", 14)}
                              <button class="team-name" data-do="openTeamDetail" data-tid="${esc(t.id)}" title="${esc(ROLE_LABELS[t.role] || "成员")} · 云端 ${t.assetCount ?? 0} 项">${esc(t.name)}</button>
                              ${t.pendingApprovals ? `<span class="dot-count" title="${t.pendingApprovals} 条待审阅">${t.pendingApprovals}</span>` : ""}
                            </div>
                            ${childWs
                              .map((w) => {
                                const isSel = aw?.id === w.id && !state.page;
                                const outdated = remindersOn && isTeamWorkspaceOutdated(w, t);
                                return `<div class="ws-row">
                                  <button class="entry ${isSel ? "selected" : ""}" data-do="switchWs" data-wid="${esc(w.id)}" title="${esc(w.dir)}">
                                    ${icon("folder", 14)}<span class="clip">${esc(w.name)}</span>
                                    ${w.pinned ? '<span class="s-dot" title="已锁定版本"></span>' : outdated ? '<span class="s-dot warn" title="团队有新更新"></span>' : ""}
                                  </button>
                                  <button class="gear" data-do="openWsAssets" data-wid="${esc(w.id)}" aria-label="工作区资料" title="工作区规范、Skills 与资料">${icon("sliders", 13)}</button>
                                </div>`;
                              })
                              .join("")}
                            <button class="plain sm wide" style="text-align:left;margin-top:2px;color:var(--cc-ink-3)" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" title="在此团队下创建同步工作区">＋ 新工作区</button>
                          </div>`;
                        })
                        .join("")
                }
                ${
                  archivedTeams.length
                    ? `<div style="margin-top:4px"><button class="plain sm" data-do="toggleArchSide" title="查看已结题归档的团队">${state.showArchivedSidebar ? "往届归档 ▴" : `往届归档 (${archivedTeams.length}) ▾`}</button>
                       ${
                         state.showArchivedSidebar
                           ? archivedTeams
                               .map(
                                 (t) => `<button class="entry" style="opacity:.75" data-do="openTeamDetail" data-tid="${esc(t.id)}">${icon("team", 14)}<span class="clip">${esc(t.name)}</span><span class="badge muted">归档</span></button>`
                               )
                               .join("")
                           : ""
                       }</div>`
                    : ""
                }
              </div>`
            : ""
        }
      `
      : "";

    navigation.innerHTML = `
      <div class="side-top">
        ${wsSectionHtml}
        ${teamSectionHtml}
      </div>
      <div class="sec-head" style="flex:0 0 auto">
        <small>对话</small>
        <button class="ico-mini ${state.chatSearchOpen ? "active" : ""}" data-do="toggleChatSearch" aria-label="筛选对话" title="筛选对话">${icon("search", 12)}</button>
      </div>
      ${
        state.chatSearchOpen
          ? `<div class="side-search-wrap"><input id="inpSideChatSearch" class="side-search" type="search" value="${esc(state.chatSearchQ)}" aria-label="筛选对话"></div>`
          : ""
      }
      <div class="side-chats">
        ${
          shownRows.length
            ? shownRows
                .slice(0, 100)
                .map((r) => `<button class="entry ${state.dshState.activeSessionId === r.id && !state.page ? "selected" : ""}" data-do="openChat" data-sid="${esc(r.id)}" title="${esc(r.title)}"><span class="clip">${esc(r.title)}</span></button>`)
                .join("")
            : `<small style="padding:2px 10px">${q ? "无匹配对话" : "暂无对话"}</small>`
        }
      </div>
    `;

    if (state.chatSearchOpen) {
      const inp = navigation.querySelector("#inpSideChatSearch");
      if (inp) {
        inp.oninput = () => {
          state.chatSearchQ = inp.value;
          const pos = inp.selectionStart ?? inp.value.length;
          renderNav();
          const nextInp = navigation.querySelector("#inpSideChatSearch");
          if (nextInp) {
            nextInp.focus();
            try { nextInp.setSelectionRange(pos, pos); } catch {}
          }
        };
        inp.onkeydown = (ev) => {
          if (ev.key === "Escape") {
            state.chatSearchOpen = false;
            state.chatSearchQ = "";
            renderNav();
          }
        };
      }
    }

    updateHeroBadge();
    emitDockState();
  }

  const LANE_COLORS = ["#6DD5A0", "#C09CF7", "#F2A679", "#7CC8E8", "#F28B82", "#E5D07B"];

  function buildAssetHistoryGraph(asset, main, branches = []) {
    const rawMainRevs = Array.isArray(main?.revisions) && main.revisions.length
      ? main.revisions
      : [{
          revisionId: main?.headRevisionId || `v${asset?.version || 1}`,
          version: asset?.version || 1,
          action: "create",
          authorUid: asset?.authorUid || "",
          authorName: asset?.authorName || "",
          authorAvatarColor: asset?.authorAvatarColor || "",
          changeNote: "初始版本",
          content: asset?.content || "",
          createdAt: asset?.createdAt || asset?.updatedAt || Date.now(),
        }];

    const mainRevsAsc = [...rawMainRevs].sort(
      (a, b) => (a.version || 0) - (b.version || 0) || (a.createdAt || 0) - (b.createdAt || 0)
    );

    const lanes = [
      {
        index: 0,
        id: "main",
        name: "主分支",
        sub: `v${asset?.version || mainRevsAsc[mainRevsAsc.length - 1]?.version || 1}`,
        color: "#8AB4F8",
        isMain: true,
        status: "main",
      },
    ];

    const nodes = [];
    const nodeById = new Map();
    const mainByRevId = new Map();
    const mainByVer = new Map();
    const edges = [];

    const addNode = (n) => {
      nodes.push(n);
      nodeById.set(n.id, n);
      return n;
    };

    const mainNodes = mainRevsAsc.map((rev, idx) => {
      const n = addNode({
        id: `main:${rev.revisionId || `v${rev.version || idx + 1}`}`,
        type: "main",
        lane: 0,
        col: idx,
        color: "#8AB4F8",
        label: `v${rev.version || idx + 1}`,
        subLabel: rev.authorName || "",
        version: rev.version || idx + 1,
        revisionId: rev.revisionId || "",
        isCurrent: (rev.version || idx + 1) === (asset?.version || 1),
        isMerge: Boolean(rev.sourceBranchId),
        isDraft: false,
        authorName: rev.authorName || "",
        authorAvatarColor: rev.authorAvatarColor || "",
        approvedBy: rev.approvedBy || "",
        note: rev.changeNote || (rev.action === "create" ? "首次上传" : rev.action === "revert" ? `回退自 v${rev.revertedFrom || "?"}` : "更新内容"),
        content: rev.content ?? "",
        createdAt: rev.createdAt || 0,
        rev,
        branch: null,
      });
      if (rev.revisionId) mainByRevId.set(rev.revisionId, n);
      mainByVer.set(n.version, n);
      return n;
    });

    for (let i = 1; i < mainNodes.length; i++) {
      edges.push({ from: mainNodes[i - 1].id, to: mainNodes[i].id, kind: "main", color: "#8AB4F8" });
    }

    const sortedBranches = [...(branches || [])].sort((a, b) => {
      const rank = (x) => (x.isMerged ? 0 : x.hasPendingMerge ? 1 : x.isMine ? 2 : !x.isStale30d && x.status !== "closed" ? 3 : 4);
      return rank(a) - rank(b) || (a.mergedAt || a.createdAt || 0) - (b.mergedAt || b.createdAt || 0);
    });

    const branchNodesMap = new Map();
    const branchMeta = [];

    sortedBranches.forEach((b, idx) => {
      const laneIdx = idx + 1;
      const color = LANE_COLORS[idx % LANE_COLORS.length];
      const statusText = b.isMerged
        ? b.promotedAssetId ? "已转正" : "已合并"
        : b.hasPendingMerge ? "待合并"
          : b.isStale30d || b.status === "closed" ? "已静置"
            : "活跃";
      lanes.push({
        index: laneIdx,
        id: b.id,
        name: b.name || "分支",
        sub: `${b.ownerName || ""} · ${statusText}`,
        color,
        isMain: false,
        status: b.isMerged ? "merged" : b.hasPendingMerge ? "pending" : b.isStale30d || b.status === "closed" ? "stale" : "active",
        branch: b,
      });

      const bRevsAsc = [...(b.revisions || [])].sort(
        (x, y) => (x.seq || 0) - (y.seq || 0) || (x.createdAt || 0) - (y.createdAt || 0)
      );
      const bNodes = [];
      if (bRevsAsc.length > 0) {
        for (const r of bRevsAsc) {
          bNodes.push(addNode({
            id: `br:${b.id}:${r.revisionId || `r${r.seq}`}`,
            type: "branch",
            lane: laneIdx,
            col: 0,
            color,
            label: `r${r.seq || 1}`,
            subLabel: b.ownerName || "",
            revisionId: r.revisionId || "",
            isCurrent: false,
            isMerge: false,
            isDraft: false,
            authorName: r.authorName || b.ownerName || "",
            authorAvatarColor: r.authorAvatarColor || b.ownerAvatarColor || "",
            approvedBy: "",
            note: r.note || `分支提交 r${r.seq || 1}`,
            content: r.content ?? b.draft?.content ?? "",
            createdAt: r.createdAt || b.updatedAt || 0,
            rev: r,
            branch: b,
          }));
        }
      } else {
        bNodes.push(addNode({
          id: `br:${b.id}:head`,
          type: "branch",
          lane: laneIdx,
          col: 0,
          color,
          label: b.isMerged ? "已合并" : b.draftDirty ? "草稿*" : "草稿",
          subLabel: b.ownerName || "",
          revisionId: b.headRevisionId || "",
          isCurrent: false,
          isMerge: false,
          isDraft: !b.isMerged,
          authorName: b.ownerName || "",
          authorAvatarColor: b.ownerAvatarColor || "",
          approvedBy: "",
          note: b.isMerged
            ? `已合入主分支${b.mergedIntoRevisionId ? `（${shortRev(b.mergedIntoRevisionId)}）` : ""}`
            : b.draftDirty
              ? "分支草稿有未提交修改"
              : "已派生分支，等待提交",
          content: b.headRevision?.content ?? b.draft?.content ?? "",
          createdAt: b.mergedAt || b.updatedAt || b.createdAt || 0,
          rev: b.headRevision || null,
          branch: b,
        }));
      }
      for (let j = 1; j < bNodes.length; j++) {
        edges.push({ from: bNodes[j - 1].id, to: bNodes[j].id, kind: "branch", color });
      }
      branchNodesMap.set(b.id, bNodes);
      branchMeta.push({ branch: b, laneIdx, color, bNodes });
    });

    const pendingArrows = [];

    for (const { branch: b, color, bNodes } of branchMeta) {
      let mergeTarget = null;
      if (b.isMerged) {
        if (b.mergedIntoRevisionId && mainByRevId.has(b.mergedIntoRevisionId)) {
          mergeTarget = mainByRevId.get(b.mergedIntoRevisionId);
        } else {
          mergeTarget = mainNodes.find((mn) => mn.rev?.sourceBranchId === b.id) || null;
        }
        if (mergeTarget) mergeTarget.isMerge = true;
      }

      let forkParent = null;
      if (b.derivedFromBranchId && branchNodesMap.has(b.derivedFromBranchId)) {
        const pNodes = branchNodesMap.get(b.derivedFromBranchId);
        forkParent = (b.derivedFromRevisionId && pNodes.find((x) => x.revisionId === b.derivedFromRevisionId)) || pNodes[pNodes.length - 1] || null;
      }
      if (!forkParent) {
        if (b.baseMainRevisionId && mainByRevId.has(b.baseMainRevisionId)) {
          forkParent = mainByRevId.get(b.baseMainRevisionId);
        } else if (b.baseMainVersion && mainByVer.has(b.baseMainVersion)) {
          forkParent = mainByVer.get(b.baseMainVersion);
        } else if (mergeTarget) {
          const mIdx = mainNodes.indexOf(mergeTarget);
          forkParent = mIdx > 0 ? mainNodes[mIdx - 1] : mainNodes[0];
        } else {
          forkParent = mainNodes[mainNodes.length - 1] || mainNodes[0] || null;
        }
      }

      // Guard against cycles when legacy merged branch has baseMain >= mergeTarget
      if (forkParent && mergeTarget && forkParent.type === "main") {
        const fIdx = mainNodes.indexOf(forkParent);
        const mIdx = mainNodes.indexOf(mergeTarget);
        if (fIdx >= mIdx && mIdx > 0) {
          forkParent = mainNodes[mIdx - 1];
        } else if (fIdx >= mIdx) {
          mergeTarget = null;
        }
      }

      if (forkParent && bNodes.length) {
        edges.push({ from: forkParent.id, to: bNodes[0].id, kind: "fork", color });
      }
      if (mergeTarget && bNodes.length) {
        edges.push({ from: bNodes[bNodes.length - 1].id, to: mergeTarget.id, kind: "merge", color });
      }
      if (b.hasPendingMerge && !b.isMerged && bNodes.length) {
        pendingArrows.push({ fromId: bNodes[bNodes.length - 1].id, color, branch: b });
      }
    }

    // Longest-path topological relaxation: guarantees every fork & merge flows strictly left -> right
    for (const n of nodes) n.col = 0;
    const maxIters = Math.max(nodes.length + 2, 10);
    for (let iter = 0; iter < maxIters; iter++) {
      let changed = false;
      for (const e of edges) {
        const u = nodeById.get(e.from);
        const v = nodeById.get(e.to);
        if (!u || !v) continue;
        if (v.col <= u.col) {
          v.col = u.col + 1;
          changed = true;
        }
      }
      if (!changed) break;
    }

    const maxNodeCol = nodes.reduce((m, n) => Math.max(m, n.col), 0);
    const totalCols = maxNodeCol + (pendingArrows.length > 0 ? 2 : 1);
    return { lanes, nodes, nodeById, edges, pendingArrows, totalCols, mainNodes };
  }

  function renderAssetHistoryGraphHtml(ad, { isTeamAdmin, isTeamArchived }) {
    const { teamId, asset, main, branches = [], selectedGraphNodeId = "", graphNodeDiffOpen = false } = ad;
    const isFile = asset.kind === "file";
    const graph = buildAssetHistoryGraph(asset, main, branches);
    const ROW_H = 54;
    const COL_W = 92;
    const PAD_X = 36;
    const PAD_Y = 27;
    const svgW = Math.max(440, PAD_X * 2 + Math.max(graph.totalCols - 1, 1) * COL_W + 36);
    const svgH = Math.max(ROW_H, graph.lanes.length * ROW_H);
    const xOf = (col) => PAD_X + col * COL_W;
    const yOf = (lane) => PAD_Y + lane * ROW_H;

    const defaultNode = graph.mainNodes[graph.mainNodes.length - 1] || graph.nodes[0] || null;
    const selectedNode = (selectedGraphNodeId && graph.nodeById.get(selectedGraphNodeId)) || defaultNode;

    const guidesSvg = graph.lanes
      .map((ln) => `<line x1="0" y1="${yOf(ln.index)}" x2="${svgW}" y2="${yOf(ln.index)}" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>`)
      .join("");

    const edgesSvg = graph.edges
      .map((e) => {
        const u = graph.nodeById.get(e.from);
        const v = graph.nodeById.get(e.to);
        if (!u || !v) return "";
        const x1 = xOf(u.col);
        const y1 = yOf(u.lane);
        const x2 = xOf(v.col);
        const y2 = yOf(v.lane);
        const sw = e.kind === "main" ? 2.6 : 2;
        if (y1 === y2) {
          return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${e.color}" stroke-width="${sw}" stroke-linecap="round"/>`;
        }
        const dx = Math.max(26, (x2 - x1) * 0.55);
        const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        return `<path d="${d}" fill="none" stroke="${e.color}" stroke-width="${sw}" stroke-linecap="round" opacity="0.9"/>`;
      })
      .join("");

    const pendingSvg = graph.pendingArrows
      .map((p, pIdx) => {
        const u = graph.nodeById.get(p.fromId);
        if (!u) return "";
        const x1 = xOf(u.col);
        const y1 = yOf(u.lane);
        const x2 = xOf(u.col + 1);
        const y2 = yOf(0) + 10 + Math.min(pIdx, 2) * 14;
        const dx = Math.max(24, (x2 - x1) * 0.55);
        const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        return `<g>
          <path d="${d}" fill="none" stroke="#F2C16B" stroke-width="1.8" stroke-dasharray="4 3" stroke-linecap="round"/>
          <circle cx="${x2}" cy="${y2}" r="3.5" fill="#F2C16B"/>
          <text x="${x2 + 7}" y="${y2 + 3.5}" font-size="11" font-weight="500" fill="#F2C16B">待合并</text>
        </g>`;
      })
      .join("");

    const nodesSvg = graph.nodes
      .map((n) => {
        const cx = xOf(n.col);
        const cy = yOf(n.lane);
        const isSel = selectedNode && selectedNode.id === n.id;
        const lbl = n.isMerge ? `${n.label}·合` : n.label;
        const tip = `${n.type === "main" ? "主分支" : n.branch?.name || "分支"} ${n.label}${n.authorName ? ` · ${n.authorName}` : ""}${n.note ? ` · ${n.note}` : ""}`;
        let circleSvg;
        if (n.isDraft) {
          circleSvg = `<circle class="hg-node-core" cx="${cx}" cy="${cy}" r="7.5" fill="#1C1C1E" stroke="${n.color}" stroke-width="2" stroke-dasharray="3 2"/>`;
        } else if (n.isMerge) {
          circleSvg = `<circle class="hg-node-core" cx="${cx}" cy="${cy}" r="9" fill="#1C1C1E" stroke="${n.color}" stroke-width="2.6"/><circle cx="${cx}" cy="${cy}" r="4.2" fill="${n.color}"/>`;
        } else {
          circleSvg = `<circle class="hg-node-core" cx="${cx}" cy="${cy}" r="7.5" fill="${n.color}" stroke="#1C1C1E" stroke-width="2.2"/>`;
        }
        return `<g class="hg-node" data-do="selectGraphNode" data-nid="${esc(n.id)}">
          <title>${esc(tip)}</title>
          ${isSel ? `<circle cx="${cx}" cy="${cy}" r="14" fill="${n.color}" opacity="0.22"/>` : ""}
          ${circleSvg}
          <text x="${cx}" y="${cy + 21}" text-anchor="middle" font-size="11" font-weight="${isSel || n.isCurrent ? "600" : "500"}" fill="${isSel ? "#ECECEC" : "#9E9E9E"}">${esc(lbl)}</text>
        </g>`;
      })
      .join("");

    const lanesHtml = graph.lanes
      .map((ln) => {
        const clickAttr = ln.isMain
          ? `data-do="selectGraphNode" data-nid="${esc(graph.mainNodes[graph.mainNodes.length - 1]?.id || "")}"`
          : `data-do="openBranchDetail" data-bid="${esc(ln.id)}"`;
        return `<button type="button" class="hg-lane-lbl" ${clickAttr} title="${esc(ln.name)} · ${esc(ln.sub)}${ln.isMain ? "" : "（点击进入分支详情）"}">
          <span class="hg-lane-dot" style="background:${ln.color}"></span>
          <div class="hg-lane-txt">
            <strong>${esc(ln.name)}</strong>
            <span>${esc(ln.sub)}</span>
          </div>
        </button>`;
      })
      .join("");

    let inspectorHtml = "";
    if (selectedNode) {
      const sn = selectedNode;
      const isMainNode = sn.type === "main";
      const canDiff = !isFile && (isMainNode ? !sn.isCurrent : true);
      const diffBase = isMainNode ? sn.content || "" : asset.content || "";
      const diffTarget = isMainNode ? asset.content || "" : sn.content || "";
      const diffTitle = isMainNode ? `v${sn.version} → 当前主分支 v${asset.version}` : `当前主分支 v${asset.version} → ${sn.branch?.name || "分支"} (${sn.label})`;
      inspectorHtml = `<div class="hg-inspector">
        <div class="row wrap" style="gap:6px">
          <span class="badge ${isMainNode ? (sn.isCurrent ? "ok" : "") : sn.branch?.isMerged ? "ok" : sn.isDraft ? "warn" : "muted"}">${isMainNode ? `主分支 ${esc(sn.label)}` : `${esc(sn.branch?.name || "分支")} · ${esc(sn.label)}`}</span>
          ${sn.isMerge ? '<span class="badge">合并节点</span>' : ""}
          ${sn.revisionId ? `<code>${esc(shortRev(sn.revisionId))}</code>` : ""}
          <strong class="grow clip" style="font-size:13px">${esc(sn.note || "")}</strong>
          ${sn.createdAt ? `<small style="margin:0;white-space:nowrap">${fmtTime(sn.createdAt)}</small>` : ""}
        </div>
        <div class="attrib-bar" style="margin-top:6px">
          ${sn.authorName ? `<span class="attrib-pill">${avatarHtml(sn.authorName, sn.authorAvatarColor, 16)}${esc(sn.authorName)}</span>` : ""}
          ${sn.approvedBy && sn.approvedBy !== sn.authorName ? `<span class="badge muted" style="font-size:11px">审阅合并：${esc(sn.approvedBy)}</span>` : ""}
          <span class="grow"></span>
          ${canDiff ? `<button class="sm" data-do="toggleGraphNodeDiff">${graphNodeDiffOpen ? "收起差异" : "差异对比"}</button>` : ""}
          ${!isMainNode && sn.branch ? `<button class="sm primary" data-do="openBranchDetail" data-bid="${esc(sn.branch.id)}">进入分支 →</button>` : ""}
          ${!isMainNode && isTeamAdmin && sn.branch?.pendingSubmissionId ? `<button class="sm" data-do="openTeamSubmissions" data-tid="${esc(teamId)}">去审阅合并</button>` : ""}
          ${isMainNode && isTeamAdmin && !isTeamArchived && !sn.isCurrent ? `<button class="sm" data-do="revertAssetVer" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-ver="${sn.version}">回退至此版</button>` : ""}
        </div>
        ${
          graphNodeDiffOpen && canDiff
            ? `<div style="margin-top:8px"><small style="margin:0 0 4px">差异对比：${esc(diffTitle)}</small>${renderDiffHtml(diffBase, diffTarget)}</div>`
            : ""
        }
      </div>`;
    }

    return `<div class="hg-wrap">
      <div class="hg-head">
        <strong>变更图谱</strong>
        <div class="grow"></div>
        <div class="hg-legend">
          <span class="hg-legend-item"><span class="hg-lane-dot" style="background:#8AB4F8"></span>主分支</span>
          <span class="hg-legend-item"><span class="hg-lane-dot" style="background:#6DD5A0"></span>分支</span>
          <span class="hg-legend-item"><span style="display:inline-block;width:8px;height:8px;border-radius:999px;border:2px solid #8AB4F8;background:#1C1C1E"></span>合并</span>
          <span class="hg-legend-item"><span style="display:inline-block;width:8px;height:8px;border-radius:999px;border:1.5px dashed #6DD5A0;background:#1C1C1E"></span>草稿</span>
        </div>
      </div>
      <div class="hg-body">
        <div class="hg-lanes">${lanesHtml}</div>
        <div class="hg-canvas">
          <svg class="hg-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">
            ${guidesSvg}
            ${edgesSvg}
            ${pendingSvg}
            ${nodesSvg}
          </svg>
        </div>
      </div>
      ${inspectorHtml}
    </div>`;
  }

  // ---- Reusable Slim GitHub-Style Horizontal Asset List ----
  function renderAssetCards(assets, { isTeamAdmin, teamId = "", workspaceId = "", fileStatus = null, emptyText = "" }) {
    if (!assets.length) {
      return `<div class="note">${esc(emptyText || "暂无条目")}</div>`;
    }
    const ws = workspaceId ? state.workspaces.find((w) => w.id === workspaceId) : null;
    const rowsHtml = assets
      .map((a) => {
        const isFile = a.kind === "file";
        const isLink = a.kind === "link";
        const lm = a.linkMeta || {};
        const fst = isFile && fileStatus ? fileStatus[a.id] : null;
        const needsFormat = Boolean(workspaceId && !isFile && !isLink && a.source !== "team_synced" && a.formatCheck && !a.formatCheck.ok);
        const fmtIssues = (a.formatCheck?.issues || []).join("；");
        const assetRef = a.key || a.id;
        const targetTeamId = teamId || (a.source === "team_synced" ? ws?.teamId || "" : "");
        const openAttr =
          a.source === "team_modified" && workspaceId
            ? `data-do="openLocalAssetDetail" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}"`
            : targetTeamId
              ? `data-do="openAssetDetail" data-tid="${esc(targetTeamId)}" data-aid="${esc(a.id)}"`
              : `data-do="openLocalAssetDetail" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}"`;
        const kindIco = a.kind === "rule" ? "rule" : a.kind === "skill" || a.kind === "workflow" ? "skill" : isLink ? "link" : "material";
        const kindTxt = isFile ? "附件" : isLink ? lm.provider || "外链" : KIND_LABELS[a.kind] || a.kind;
        // Strict anti-clutter budget: at most 1 actionable status badge per row
        const statusBadge =
          a.localModified
            ? '<span class="badge">本地已改</span>'
            : isTeamAdmin && a.pendingMergeCount
              ? `<span class="badge warn">${a.pendingMergeCount} 待合并</span>`
              : needsFormat
                ? `<span class="badge warn" title="格式待整理：${esc(fmtIssues)}">待规范</span>`
                : isFile && fst && fst.downloaded && fst.outdated
                  ? '<span class="badge warn">旧版</span>'
                  : "";
        const subDesc =
          a.description ||
          (isFile && a.fileMeta ? `${a.fileMeta.fileName} (${fmtSize(a.fileMeta.sizeBytes)})` : "") ||
          (isLink && lm.url ? lm.url : "") ||
          (workspaceId && a.relPath ? a.relPath : "");
        return `<button type="button" class="gh-row" ${openAttr} title="${esc(a.title)}${subDesc ? ` — ${esc(subDesc)}` : ""}">
          <div class="gh-row-main">
            <span class="kind-tag">${icon(kindIco, 13)}${esc(kindTxt)}</span>
            <span class="gh-row-title">${esc(a.title)}</span>
            ${subDesc ? `<span class="gh-row-desc">${esc(subDesc)}</span>` : ""}
          </div>
          <div class="gh-row-meta">
            ${statusBadge}
            ${a.branchCount ? `<span class="gh-pill-num" title="${a.branchCount} 条分支">${icon("fork", 12)}${a.branchCount}</span>` : ""}
            ${a.version ? `<span>v${a.version}</span>` : ""}
            ${a.updatedAt ? `<span style="white-space:nowrap">${fmtTime(a.updatedAt)}</span>` : ""}
            <span class="gh-chev">${icon("chevron", 14)}</span>
          </div>
        </button>`;
      })
      .join("");
    return `<div class="gh-list">${rowsHtml}</div>`;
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

    const topBar = `<div class="bc-bar"><button class="bc-btn" data-do="closePage" title="返回工作区对话">← 返回</button></div>`;

    if (state.page === "wsAssets") {
      const ws = state.workspaces.find((w) => w.id === state.wsAssetsWsId) || activeWorkspace();
      if (!ws) {
        area.innerHTML = `${topBar}<h1>工作区</h1><div class="note">未找到工作区。</div>`;
      } else {
        const isTeam = ws.scope === "team";
        const activeTab = state.wsAssetsKind || "rule";
        const localAll = state.wsLocalAssets || state.wsAssetsList.filter((a) => a.source !== "team_synced");
        const syncedAll = state.wsSyncedAssets || state.wsAssetsList.filter((a) => a.source === "team_synced");
        const localFiltered = activeTab === "all" ? localAll : localAll.filter((a) => matchesGroup(a.kind, activeTab));
        const syncedFiltered = activeTab === "all" ? syncedAll : syncedAll.filter((a) => matchesGroup(a.kind, activeTab));
        const teams = (state.me?.teams || []).filter((t) => !t.archived);
        const allowTeamActions = teams.length > 0 && state.prefs?.collabVisibility !== "hide";
        const allowHubEntry = state.prefs?.collabVisibility !== "hide";
        const fileAssets = syncedAll.filter((a) => a.kind === "file");
        const unpulledCount = fileAssets.filter((a) => !state.wsFileStatus[a.id]?.downloaded || state.wsFileStatus[a.id]?.outdated).length;
        const pu = isTeam && !ws.pinned && !ws.archived && state.prefs?.teamUpdateReminders !== false && state.prefs?.collabVisibility !== "hide" ? ws.pendingUpdate : null;
        const ruleCnt = localAll.filter((a) => matchesGroup(a.kind, "rule")).length + syncedAll.filter((a) => matchesGroup(a.kind, "rule")).length;
        const skillCnt = localAll.filter((a) => matchesGroup(a.kind, "skill")).length + syncedAll.filter((a) => matchesGroup(a.kind, "skill")).length;
        const matCnt = localAll.filter((a) => matchesGroup(a.kind, "material")).length + syncedAll.filter((a) => matchesGroup(a.kind, "material")).length;
        const localEmptyHint = {
          rule: "本地暂无规范 · 点右侧「对话创建」由 AI 引导生成",
          skill: allowHubEntry ? "本地暂无 Skills · 点右侧「对话创建」由 AI 引导生成，或从公共资源库获取" : "本地暂无 Skills · 点右侧「对话创建」由 AI 引导生成",
          material: "本地暂无文本资料",
          all: "本地暂无条目",
        }[activeTab] || "本地暂无条目";
        const cloudEmptyHint = {
          rule: "团队云端暂无同步规范",
          skill: "团队云端暂无同步 Skills",
          material: "团队云端暂无同步资料",
          all: "团队云端暂无同步条目",
        }[activeTab] || "团队云端暂无同步条目";

        const localActionsHtml =
          activeTab === "rule"
            ? `<button class="primary sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="rule" title="跳转到对话，由 AI 按标准流程引导创建规范并可持续优化">${icon("sparkle", 13)}对话创建</button>
               ${allowTeamActions ? `<button class="sm ico-btn" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="rule" title="从本地规范列表勾选上传到团队">${icon("upload", 13)}上传到团队</button>` : ""}`
            : activeTab === "skill"
              ? `<button class="primary sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="skill" title="跳转到对话，由 AI 按标准流程引导创建 Skill 并可持续优化">${icon("sparkle", 13)}对话创建</button>
                 ${allowTeamActions ? `<button class="sm ico-btn" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="skill" title="从本地 Skills 列表勾选上传到团队">${icon("upload", 13)}上传到团队</button>` : ""}`
              : activeTab === "material"
                ? `<button class="sm primary" data-do="openNewLocalAsset" data-wid="${esc(ws.id)}" data-kind="doc" title="新建本地文本资料">＋ 文本</button>
                   ${allowTeamActions ? `<button class="sm" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="material" title="选择本地文本资料上传到团队">上传文本</button>` : ""}`
                : `<button class="primary sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="skill" title="跳转到对话创建 Skill">${icon("sparkle", 13)}创建 Skill</button>
                   <button class="sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="rule" title="跳转到对话创建规范">${icon("rule", 13)}创建规范</button>
                   ${allowTeamActions ? `<button class="sm ico-btn" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="" title="勾选本地条目批量上传到团队">${icon("upload", 13)}上传</button>` : ""}`;

        const activeWsOptions = state.workspaces.filter((w) => !w.archived);
        area.innerHTML = `
          ${topBar}
          <div class="row wrap" style="margin-top:8px">
            <h1 class="grow" style="margin:0">${esc(ws.name)}</h1>
            ${
              activeWsOptions.length > 1
                ? `<select id="wsSwitchSelect" style="padding:4px 10px;font-size:12px;max-width:240px" title="切换工作区">
                     ${activeWsOptions
                       .map((w) => {
                         const lc = getWsLocalCounts(w.id).total || 0;
                         return `<option value="${esc(w.id)}" ${w.id === ws.id ? "selected" : ""}>${w.scope === "team" ? `${esc(w.teamName)} / ` : ""}${esc(w.name)}${lc ? `（${lc}）` : ""}</option>`;
                       })
                       .join("")}
                   </select>`
                : ""
            }
            ${isTeam ? `<span class="badge ok" title="所属团队：${esc(ws.teamName)}">${esc(ws.teamName)}</span>` : ""}
            ${ws.pinned ? '<span class="badge warn" title="已锁定版本，暂停接收团队更新">已锁定</span>' : isTeam ? `<span class="badge muted" title="点击下方切换更新策略">${ws.autoSyncText ? "自动同步" : "更新询问"}</span>` : ""}
            ${ws.archived ? '<span class="badge muted">已归档</span>' : ""}
          </div>
          ${
            pu?.hasChanges
              ? `<div class="bar-sub" style="margin-top:10px">
                  <span class="s-dot warn"></span>
                  <strong class="meta-num">#${pu.revision}</strong>
                  <span class="grow clip" title="${esc(pu.summaryText)}">${esc(pu.summaryText)}</span>
                  <button class="primary sm" data-do="forceSyncWs" data-wid="${esc(ws.id)}" data-files="0" title="同步团队最新规范、Skills 与文件索引">同步</button>
                  ${(pu.fileChanges || []).length ? `<button class="sm" data-do="forceSyncWs" data-wid="${esc(ws.id)}" data-files="1" title="同时下载新增的专业附件">含附件</button>` : ""}
                  <button class="plain sm" data-do="dismissWsUpdate" data-wid="${esc(ws.id)}" data-rev="${pu.revision}" title="暂缓本次更新，AI 将不再提醒">忽略</button>
                </div>`
              : ""
          }
          <div class="row wrap" style="margin:10px 0 4px">
            ${!ws.archived ? `<button class="primary sm" data-do="switchWs" data-wid="${esc(ws.id)}" title="进入此工作区对话">对话</button>` : ""}
            <button class="sm ico-btn" data-do="openFolder" data-dir="${esc(ws.dir)}" title="打开本地目录：${esc(ws.dir)}">${icon("folder", 14)}目录</button>
            <button class="sm ico-btn" data-do="refreshWsAssets" data-wid="${esc(ws.id)}" title="重新扫描本地文件">${icon("sync", 13)}刷新</button>
            ${!isTeam && allowHubEntry ? `<button class="sm ico-btn" data-do="openHub" title="浏览公共资源库并安装 Skills 与规范">${icon("globe", 13)}公共资源库</button>` : ""}
            ${
              isTeam
                ? `<button class="sm ico-btn" data-do="forceSyncWs" data-wid="${esc(ws.id)}" data-files="0" title="检查并同步团队云端最新规范与索引">${icon("cloud", 13)}同步云端</button>
                   ${unpulledCount > 0 ? `<button class="sm" data-do="forceSyncWs" data-wid="${esc(ws.id)}" data-files="1" title="下载全部未拉取的专业附件">拉取附件 (${unpulledCount})</button>` : ""}
                   <button class="sm" data-do="toggleWsAutoSync" data-wid="${esc(ws.id)}" title="${ws.autoSyncText ? "当前：自动同步团队规范与 Skills。点击改为更新前先询问" : "当前：更新前先询问。点击开启自动同步"}">${ws.autoSyncText ? "自动:开" : "自动:关"}</button>
                   <button class="sm ico-btn" data-do="toggleWsPin" data-wid="${esc(ws.id)}" title="${ws.pinned ? "解除版本锁定，恢复检测团队更新" : "锁定当前版本，暂停接收团队更新"}">${icon("lock", 13)}${ws.pinned ? "解锁" : "锁定"}</button>
                   <button class="sm" data-do="openTeamDetail" data-tid="${esc(ws.teamId)}" title="进入所属团队云端空间">团队云端</button>`
                : ""
            }
            <div class="grow"></div>
            <button class="plain sm" data-do="archiveWs" data-wid="${esc(ws.id)}" data-arch="${ws.archived ? "0" : "1"}" title="归档仅收起工作区，本地文件原封不动保留">${ws.archived ? "恢复" : "归档"}</button>
          </div>

          <div class="tabs">
            <button class="${activeTab === "rule" ? "active" : ""}" data-do="wsKind" data-kind="rule" title="每次对话始终遵守的规范">规范 (${ruleCnt})</button>
            <button class="${activeTab === "skill" ? "active" : ""}" data-do="wsKind" data-kind="skill" title="专业能力与多步流程（Skills）">Skills (${skillCnt})</button>
            <button class="${activeTab === "material" ? "active" : ""}" data-do="wsKind" data-kind="material" title="参考文档、网盘外链与专业附件">资料 (${matCnt})</button>
            <button class="${activeTab === "all" ? "active" : ""}" data-do="wsKind" data-kind="all">全部 (${localAll.length + syncedAll.length})</button>
          </div>

          ${
            isTeam && state.wsAssetsBackups.length
              ? `<details style="margin:4px 0 10px"><summary title="每次团队覆盖前自动保留最近 5 次轻量快照，绝不改动你的论文与代码">本机备份 (${state.wsAssetsBackups.length})</summary>
                  <div class="row wrap" style="margin-top:6px">
                    ${state.wsAssetsBackups
                      .map(
                        (bk) => `<button class="sm" data-do="restoreWsBackup" data-wid="${esc(ws.id)}" data-bname="${esc(bk.name)}" title="恢复至第 ${bk.revision} 次变更前并锁定版本">#${bk.revision} · ${fmtTime(bk.savedAt)}</button>`
                      )
                      .join("")}
                  </div>
                </details>`
              : ""
          }

          <div class="zone-box local">
            <div class="zone-head">
              <span class="zone-title" title="仅包含本机工作区磁盘与本机全局条目">${icon("local", 15)}本地列表</span>
              <span class="badge muted">${localFiltered.length}</span>
              <div class="grow"></div>
              <div class="row wrap">${localActionsHtml}</div>
            </div>
            ${renderAssetCards(localFiltered, {
              editable: true,
              allowLocalEdit: true,
              canShareHub: allowHubEntry,
              canSubmitTeam: allowTeamActions,
              isTeamAdmin: false,
              workspaceId: ws.id,
              workspaceDir: ws.dir,
              fileStatus: null,
              emptyText: localEmptyHint,
            })}
          </div>

          ${
            isTeam
              ? `<div class="zone-box cloud">
                  <div class="zone-head">
                    <span class="zone-title" title="由团队云端资料库同步而来的只读镜像（第 ${ws.syncedRevision || 0} 次变更）">${icon("cloud", 15)}团队云端 · ${esc(ws.teamName)}</span>
                    <span class="badge muted">${syncedFiltered.length}</span>
                    <div class="grow"></div>
                    ${activeTab === "material" ? `<button class="sm ico-btn" data-do="uploadTeamFile" data-tid="${esc(ws.teamId)}" data-sub="${(state.me?.teams || []).find((x) => x.id === ws.teamId)?.isAdmin ? "0" : "1"}" title="选择本地文件直传团队存储">${icon("upload", 13)}上传文件</button>` : ""}
                    <button class="sm ico-btn" data-do="forceSyncWs" data-wid="${esc(ws.id)}" data-files="0" title="拉取团队云端最新变更">${icon("sync", 13)}同步</button>
                    <button class="sm plain" data-do="openTeamDetail" data-tid="${esc(ws.teamId)}" title="管理团队云端资料库">云端库</button>
                  </div>
                  ${renderAssetCards(syncedFiltered, {
                    editable: false,
                    allowLocalEdit: false,
                    canShareHub: false,
                    canSubmitTeam: false,
                    isTeamAdmin: false,
                    workspaceId: ws.id,
                    workspaceDir: ws.dir,
                    fileStatus: state.wsFileStatus,
                    emptyText: cloudEmptyHint,
                  })}
                </div>`
              : ""
          }
        `;
        const wsSel = area.querySelector("#wsSwitchSelect");
        if (wsSel) {
          wsSel.onchange = async () => {
            if (wsSel.value) await loadWorkspaceAssets(wsSel.value);
          };
        }
      }
    } else if (state.page === "localAssetDetail" && state.localDetailData) {
      const ws = state.workspaces.find((w) => w.id === state.localDetailData.workspaceId) || activeWorkspace();
      const ref = state.localDetailData.assetKey;
      const a = (state.wsAssetsList || []).find((x) => x.key === ref || x.id === ref);
      if (!ws || !a) {
        area.innerHTML = `${topBar}<h1>条目详情</h1><div class="note">未找到该本地条目，可能已被删除或移动。</div><button class="sm" data-do="openWsAssets" data-wid="${esc(ws?.id || "")}">← 返回列表</button>`;
      } else {
        const isFile = a.kind === "file";
        const isLink = a.kind === "link";
        const lm = a.linkMeta || {};
        const teams = (state.me?.teams || []).filter((t) => !t.archived);
        const isLocallyOwned = a.source === "personal" || a.source === "ai_disk" || a.source === "team_modified";
        const isModifiedTeam = a.source === "team_modified";
        const needsFormat = Boolean(!isFile && !isLink && a.source !== "team_synced" && a.formatCheck && !a.formatCheck.ok);
        const fmtIssues = (a.formatCheck?.issues || []).join("；");
        const assetRef = a.key || a.id;
        const SRC_ZH = {
          ai_disk: "本地工作区",
          personal: "个人工作区",
          agents_custom: "AGENTS.md 自定义",
          global_skill: "本机全局",
          global_rule: "本机全局",
          team_synced: "团队云端同步",
          team_modified: "本地已修改",
        };
        area.innerHTML = `
          <div class="bc-bar">
            <button class="bc-btn" data-do="openWsAssets" data-wid="${esc(ws.id)}">← ${esc(ws.name)}</button>
            <span class="bc-sep">/</span>
            <span class="bc-cur">${KIND_LABELS[a.kind] || a.kind} · ${SRC_ZH[a.source] || "本地"}</span>
            ${needsFormat ? `<span class="badge warn" title="${esc(fmtIssues)}">待规范</span>` : ""}
            <div class="grow"></div>
            ${isModifiedTeam ? `<button class="sm" data-do="revertLocalModified" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}" title="放弃本地改动并还原为团队原版">还原原版</button>` : ""}
            ${teams.length && !isFile && !isLink && a.source !== "team_synced" ? `<button class="primary sm ico-btn" data-do="uploadSingleLocalToTeam" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}">${icon("upload", 13)}${isModifiedTeam ? "上传分支" : "上传团队"}</button>` : ""}
          </div>
          <h1 style="margin:4px 0 4px">${esc(a.title)}</h1>
          ${
            isModifiedTeam && a.origin?.assetId
              ? `<div class="gh-lineage">${icon("fork", 13)}<span>派生自</span><button type="button" class="gh-link" data-do="openAssetDetail" data-tid="${esc(a.origin.teamId)}" data-aid="${esc(a.origin.assetId)}">${esc(a.origin.teamName || "团队")} / ${esc(a.origin.title || a.title)} (v${a.origin.version || 1})</button><span>· 上传将自动创建分支（免审核）</span></div>`
              : ""
          }
          ${a.description ? `<p style="margin:2px 0 8px">${esc(a.description)}</p>` : ""}
          ${
            needsFormat
              ? `<div class="bar-sub" style="border-color:rgba(138,86,23,.28);background:var(--cc-warn-bg)">
                   <span class="s-dot warn"></span>
                   <span class="grow">格式待规范：${esc(fmtIssues)}</span>
                   <button class="sm pill-ai ico-btn" data-do="aiNormalizeAsset" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}">${icon("sparkle", 13)}AI 规范化</button>
                 </div>`
              : ""
          }
          <div class="gh-detail-grid">
            <div class="gh-main">
              <div class="gh-box">
                <div class="gh-box-head">
                  <code class="grow clip">${esc(a.relPath || a.slug || a.title)}</code>
                  ${a.updatedAt ? `<span>更新于 ${fmtTime(a.updatedAt)}</span>` : ""}
                </div>
                <div class="gh-box-body">
                  ${
                    isLink
                      ? `<div class="row wrap">
                           <code class="grow clip">${esc(lm.url || "")}</code>
                           ${lm.extractCode ? `<button class="sm" data-do="copyText" data-text="${esc(lm.extractCode)}" data-label="提取码">提取码: ${esc(lm.extractCode)}</button>` : ""}
                           <button class="primary sm" data-do="openExtLink" data-url="${esc(lm.url || "")}">打开外链</button>
                         </div>
                         ${a.content ? `<div class="code-box" style="margin-top:10px">${esc(a.content)}</div>` : ""}`
                      : `<div class="code-box">${esc(a.content || "")}</div>`
                  }
                </div>
              </div>
            </div>
            <aside class="gh-aside">
              <div class="gh-aside-sec">
                <h4>关于</h4>
                <small style="margin:0">${esc(a.description || "暂无简介")}</small>
                ${a.tags?.length ? `<div class="chip-bar" style="margin-top:8px">${a.tags.map((tg) => `<span class="tag"># ${esc(tg)}</span>`).join("")}</div>` : ""}
              </div>
              <div class="gh-aside-sec">
                <h4>变更记录</h4>
                <small style="margin:0;color:var(--cc-ink-3)">本地工作区单文件模式${a.updatedAt ? ` · 最近修改 ${fmtTime(a.updatedAt)}` : ""}。上传到团队后即可开启单文件分支、合并与从左到右变更图谱。</small>
              </div>
              <div class="gh-aside-sec">
                <h4>操作</h4>
                <div class="row wrap" style="gap:6px">
                  ${needsFormat ? `<button class="sm pill-ai ico-btn wide" data-do="aiNormalizeAsset" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}">${icon("sparkle", 13)}AI 规范化</button>` : ""}
                  ${isLocallyOwned && !isFile && !isLink && a.kind !== "doc" ? `<button class="sm ico-btn wide" data-do="refineInChat" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}">${icon("sparkle", 13)}在对话中优化</button>` : ""}
                  ${isLocallyOwned && !isFile && !isLink ? `<button class="sm wide" data-do="editLocalAsset" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}">直接编辑文本</button>` : ""}
                  ${isLocallyOwned && !isFile && !isLink ? `<button class="sm wide" data-do="shareToHub" data-kind="${esc(a.kind)}" data-title="${esc(a.title)}" data-desc="${esc(a.description || "")}" data-tags="${esc((a.tags || []).join(" "))}" data-aid="${esc(assetRef)}" data-src="personal" data-wid="${esc(ws.id)}" data-tid="">分享到全校公共区</button>` : ""}
                  <button class="sm wide" data-do="openFolder" data-dir="${esc(ws.dir)}">打开所在目录</button>
                  ${isLocallyOwned ? `<button class="sm danger wide" data-do="delLocalAsset" data-wid="${esc(ws.id)}" data-aid="${esc(assetRef)}">删除本地条目</button>` : ""}
                </div>
              </div>
            </aside>
          </div>
        `;
      }
    } else if (state.page === "assetDetail" && state.assetDetailData) {
      const ad = state.assetDetailData;
      const {
        teamId,
        asset,
        main,
        branches = [],
        pendingMerges = [],
        staleDays = 30,
        filterContributorUid = "",
        viewingBranchId = "",
        detailTab = "content",
        showBranchDiff = false,
        syncPreview = null,
        editingMainDraft = false,
        compareVersion = 0,
      } = ad;
      const teamName = state.teamDetail?.name || "团队资料库";
      const isTeamAdmin = Boolean(state.teamDetail?.isAdmin);
      const isTeamArchived = Boolean(state.teamDetail?.archived);
      const isFile = asset.kind === "file";
      const isLink = asset.kind === "link";
      const contribs = getFormalContributors(asset);
      const allRevs = main?.revisions || [];
      const filteredRevs = filterContributorUid
        ? allRevs.filter((v) => String(v.authorUid || "") === String(filterContributorUid))
        : allRevs;
      const cmp = compareVersion ? allRevs.find((v) => v.version === compareVersion) : null;
      const activeTeamWs = state.workspaces.find((w) => w.scope === "team" && w.teamId === teamId && !w.archived) || null;
      const mainDraft = main?.draft || null;
      const mainEdSrc = mainDraft || asset;
      const viewingBranch = viewingBranchId ? branches.find((b) => b.id === viewingBranchId) || null : null;

      const branchStatusMeta = (b) =>
        b.isMerged
          ? { text: b.promotedAssetId ? "已转为独立条目" : "已合并", cls: "ok" }
          : b.hasPendingMerge
            ? { text: "合并请求审核中", cls: "warn" }
            : b.isStale30d || b.status === "closed"
              ? { text: "已静置", cls: "muted" }
              : b.draftDirty
                ? { text: "草稿未提交", cls: "warn" }
                : b.revisionCount > 0
                  ? { text: `已提交 ${b.revisionCount} 次`, cls: "ok" }
                  : { text: "新建分支", cls: "muted" };

      const renderForkRow = (b) => {
        const st = branchStatusMeta(b);
        const parentBr = b.derivedFromBranchId ? branches.find((x) => x.id === b.derivedFromBranchId) : null;
        const childCnt = branches.filter((x) => x.derivedFromBranchId === b.id).length;
        const parentText = parentBr
          ? `派生自：${parentBr.name}（${parentBr.ownerName}）`
          : b.derivedFromAuthorName
            ? `派生自：${b.derivedFromAuthorName} 的分支`
            : `派生自：主分支 v${b.baseMainVersion || 1}`;
        return `<button type="button" class="gh-row" data-do="openBranchDetail" data-bid="${esc(b.id)}" title="查看分支「${esc(b.name)}」详情">
          <div class="gh-row-main">
            ${avatarHtml(b.ownerName, b.ownerAvatarColor, 20)}
            <span class="gh-row-title">${esc(b.name)}</span>
            ${b.isMine ? '<span class="badge">我的</span>' : ""}
            <span class="badge ${st.cls}">${st.text}</span>
            <span class="gh-row-desc">${esc(parentText)}</span>
          </div>
          <div class="gh-row-meta">
            ${b.behindMain && !b.isMerged ? '<span class="badge warn">落后主分支</span>' : ""}
            ${childCnt > 0 ? `<span class="gh-pill-num" title="有 ${childCnt} 条分支由此派生">${icon("fork", 11)}${childCnt}</span>` : ""}
            <span>${esc(b.ownerName)}</span>
            <span style="white-space:nowrap">${fmtTime(b.updatedAt)}</span>
            <span class="gh-chev">${icon("chevron", 14)}</span>
          </div>
        </button>`;
      };

      if (viewingBranch) {
        // ---- GitHub-Style Dedicated Branch Detail View ----
        const b = viewingBranch;
        const d = b.draft || {};
        const st = branchStatusMeta(b);
        const parentBr = b.derivedFromBranchId ? branches.find((x) => x.id === b.derivedFromBranchId) : null;
        const childForks = branches.filter((x) => x.derivedFromBranchId === b.id);
        const branchContent = b.headRevision?.content || d.content || "";
        const canEditThisFork = Boolean(b.isMine && !b.isMerged && !isTeamArchived);

        area.innerHTML = `
          <div class="bc-bar">
            <button class="bc-btn" data-do="backToMainAsset">← ${esc(asset.title)}</button>
            <span class="bc-sep">/</span>
            <span class="bc-cur">分支</span>
            <div class="grow"></div>
            ${!isTeamArchived && !isFile && !isLink ? `<button class="sm ico-btn" data-do="pullBranchToLocal" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" title="拉取此分支到本地工作区，修改后上传将自动派生为你的分支">${icon("upload", 13)}拉取到本地</button>` : ""}
            ${canEditThisFork ? `<button class="sm ico-btn" data-do="submitBranchMerge" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" title="向管理员发起合并到主分支的请求">${icon("pr", 13)}合并请求</button>` : ""}
            ${isTeamAdmin && b.pendingSubmissionId ? `<button class="primary sm ico-btn" data-do="openTeamSubmissions" data-tid="${esc(teamId)}">${icon("pr", 13)}审阅合并</button>` : ""}
            <button class="sm ico-btn" data-do="viewBranchInGraph" data-bid="${esc(b.id)}" title="在变更图中查看此分支">${icon("history", 13)}变更图</button>
            <button class="sm ico-btn" data-do="refreshAssetDetail" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" aria-label="刷新" title="刷新">${icon("sync", 13)}</button>
          </div>

          <div class="row wrap" style="margin-top:4px;gap:10px">
            ${avatarHtml(b.ownerName, b.ownerAvatarColor, 26)}
            <h1 style="margin:0">${esc(b.name)}</h1>
            <span class="badge ${st.cls}">${st.text}</span>
            ${!b.isMerged && b.behindMain ? `<span class="badge warn">落后主分支 v${b.baseMainVersion || 1}</span>` : ""}
          </div>

          <div class="gh-lineage">
            <span>${icon("fork", 13)}</span>
            <span>派生自</span>
            ${
              parentBr
                ? `<button type="button" class="gh-link" data-do="openBranchDetail" data-bid="${esc(parentBr.id)}">${esc(parentBr.ownerName)} / ${esc(parentBr.name)}</button>
                   <span>· 上游主分支：</span>
                   <button type="button" class="gh-link" data-do="backToMainAsset">${esc(teamName)} / ${esc(asset.title)} (v${b.baseMainVersion || 1})</button>`
                : b.derivedFromAuthorName
                  ? `<span><strong>${esc(b.derivedFromAuthorName)}</strong> 的分支 · 上游主分支：</span>
                     <button type="button" class="gh-link" data-do="backToMainAsset">${esc(teamName)} / ${esc(asset.title)} (v${b.baseMainVersion || 1})</button>`
                  : `<button type="button" class="gh-link" data-do="backToMainAsset">主分支 · ${esc(teamName)} / ${esc(asset.title)} (v${b.baseMainVersion || 1})</button>`
            }
          </div>

          <div class="gh-detail-grid">
            <div class="gh-main">
              ${
                canEditThisFork && b.behindMain
                  ? `<div class="bar-sub" style="margin-top:0;border-color:rgba(138,86,23,.26);background:var(--cc-warn-bg)">
                       <span class="s-dot warn"></span>
                       <span class="grow">上游主分支已更新至 v${asset.version}，可一键同步上游最新内容到此分支草稿</span>
                       <button class="sm primary" data-do="syncBranchFromMain" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}">同步上游更新</button>
                     </div>`
                  : ""
              }
              ${
                syncPreview && syncPreview.branchId === b.id
                  ? `<div class="merge-panel" style="margin-bottom:12px">
                       <div class="row wrap">
                         <strong class="grow">${syncPreview.hasConflict ? `同步上游时存在 ${syncPreview.conflicts?.length || 1} 处冲突，请编辑确认后应用` : "已生成三方合并结果，确认应用到分支草稿"}</strong>
                         <button class="sm plain" data-do="clearBranchSyncPreview">取消</button>
                       </div>
                       ${
                         syncPreview.isBinary
                           ? `<div class="row wrap" style="margin-top:8px">
                                <button class="primary sm" data-do="applyBranchSyncMain" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" data-usemain="1">采用主分支文件并对齐</button>
                                <button class="sm" data-do="applyBranchSyncMain" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" data-usemain="0">保留本分支文件仅对齐基准</button>
                              </div>`
                           : `<textarea id="brSyncResolved" rows="8">${esc(syncPreview.mergedContent || "")}</textarea>
                              <div class="row wrap" style="margin-top:8px">
                                <button class="primary sm" data-do="applyBranchSyncMain" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}">应用到草稿</button>
                              </div>`
                       }
                     </div>`
                  : ""
              }

              <div class="gh-box">
                <div class="gh-box-head">
                  ${avatarHtml(b.ownerName, b.ownerAvatarColor, 18)}
                  <strong>${esc(b.ownerName)}</strong>
                  <span class="grow clip">${esc(b.headRevision?.note || (b.revisionCount > 0 ? `最新提交 r${b.revisionCount}` : "尚未创建提交"))}</span>
                  ${!isFile ? `<button class="sm plain" data-do="toggleBranchDiff">${showBranchDiff ? "查看内容" : "与主分支差异对比"}</button>` : ""}
                </div>
                <div class="gh-box-body">
                  ${
                    showBranchDiff && !isFile
                      ? renderDiffHtml(asset.content || "", branchContent)
                      : canEditThisFork
                        ? isFile
                          ? `<p style="margin:0 0 10px">当前分支附件：<strong>${esc(d.fileMeta?.fileName || asset.fileMeta?.fileName || "沿用主分支附件")}</strong>${d.fileMeta?.sizeBytes ? ` (${fmtSize(d.fileMeta.sizeBytes)})` : ""}</p>
                             <div class="row wrap">
                               <button class="sm" data-do="uploadFileToBranch" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" data-commit="0">上传文件到草稿</button>
                               <button class="primary sm" data-do="uploadFileToBranch" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" data-commit="1">上传并创建提交</button>
                               <button class="sm" data-do="submitBranchMerge" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" ${b.revisionCount > 0 ? "" : "disabled"}>发起合并请求</button>
                             </div>`
                          : `<label class="field" style="margin:0 0 8px">标题<input id="brTitle" maxlength="80" value="${esc(d.title || asset.title)}"></label>
                             <label class="field" style="margin:0 0 8px">简介<input id="brDesc" maxlength="240" value="${esc(d.description || "")}"></label>
                             ${
                               isLink
                                 ? `<div class="grid2" style="margin:0 0 8px">
                                      <label class="field" style="margin:0">外链网址<input id="brLinkUrl" value="${esc(d.linkMeta?.url || "")}"></label>
                                      <label class="field" style="margin:0">提取码<input id="brLinkCode" value="${esc(d.linkMeta?.extractCode || "")}"></label>
                                    </div>`
                                 : ""
                             }
                             <label class="field" style="margin:0 0 8px">内容<textarea id="brContent" rows="11">${esc(d.content || "")}</textarea></label>
                             <label class="field" style="margin:0 0 10px">提交说明<input id="brNote" maxlength="240"></label>
                             <div class="row wrap">
                               <button class="sm" data-do="saveBranchDraft" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" title="仅保存草稿，不生成新提交">保存草稿</button>
                               <button class="primary sm" data-do="commitBranchRevision" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}" title="在当前分支上记录一次不可变提交">创建提交</button>
                               <button class="sm ico-btn" data-do="submitBranchMerge" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-bid="${esc(b.id)}">${icon("pr", 13)}发起合并请求</button>
                             </div>`
                        : isFile
                          ? `<p style="margin:0">分支附件：<strong>${esc(d.fileMeta?.fileName || asset.fileMeta?.fileName || "未替换")}</strong></p>`
                          : `<div class="code-box">${esc(branchContent || "（暂无内容）")}</div>`
                  }
                </div>
              </div>

              <h3 style="margin:16px 0 6px">本分支提交记录（${(b.revisions || []).length}）</h3>
              ${
                !(b.revisions || []).length
                  ? '<div class="note">尚无正式提交记录；编辑后点击「创建提交」即可生成版本快照。</div>'
                  : `<div class="gh-list">
                      ${b.revisions
                        .map(
                          (r) => `<div class="gh-commit-row">
                            <span class="badge muted">r${r.seq}</span>
                            <code>${esc(shortRev(r.revisionId))}</code>
                            <strong class="grow clip" style="font-size:13px">${esc(r.note || `提交 r${r.seq}`)}</strong>
                            <small style="margin:0;white-space:nowrap">${fmtTime(r.createdAt)}</small>
                          </div>`
                        )
                        .join("")}
                    </div>`
              }
            </div>

            <aside class="gh-aside">
              <div class="gh-aside-sec">
                <h4>父级来源</h4>
                ${
                  parentBr
                    ? `<button type="button" class="gh-mini-item" data-do="openBranchDetail" data-bid="${esc(parentBr.id)}" title="查看父分支详情">
                         ${icon("fork", 13)}
                         <span class="grow clip">${esc(parentBr.name)}</span>
                         <small style="margin:0">${esc(parentBr.ownerName)}</small>
                       </button>`
                    : ""
                }
                <button type="button" class="gh-mini-item" data-do="backToMainAsset" title="返回上游主分支">
                  ${icon("cloud", 13)}
                  <span class="grow clip">主分支 · ${esc(asset.title)}</span>
                  <span class="badge muted">v${b.baseMainVersion || 1}</span>
                </button>
              </div>
              <div class="gh-aside-sec">
                <h4><span>衍生分支</span><span class="badge muted">${childForks.length}</span></h4>
                ${
                  childForks.length === 0
                    ? '<small style="margin:0">暂无由此分支派生的分支。</small>'
                    : childForks
                        .map(
                          (cf) => `<button type="button" class="gh-mini-item" data-do="openBranchDetail" data-bid="${esc(cf.id)}">
                            ${avatarHtml(cf.ownerName, cf.ownerAvatarColor, 18)}
                            <span class="grow clip">${esc(cf.name)}</span>
                            <small style="margin:0">${esc(cf.ownerName)}</small>
                          </button>`
                        )
                        .join("")
                }
              </div>
              <div class="gh-aside-sec">
                <h4>分支信息</h4>
                <small style="margin:2px 0">创建者：${esc(b.ownerName)}</small>
                <small style="margin:2px 0">基准主分支：v${b.baseMainVersion || 1}</small>
                <small style="margin:2px 0">提交次数：${b.revisionCount || 0} 次</small>
                <small style="margin:2px 0">最近更新：${fmtTime(b.updatedAt)}</small>
              </div>
            </aside>
          </div>
        `;
      } else {
        // ---- GitHub-Style Main Asset Detail View ----
        const activeBranches = branches.filter((b) => !b.isMerged && !b.isStale30d && b.status !== "closed");
        const mergedBranches = branches.filter((b) => b.isMerged);
        const staleBranches = branches.filter((b) => !b.isMerged && (b.isStale30d || b.status === "closed"));
        const latestRev = allRevs[0] || null;

        let tabContent = "";
        if (detailTab === "forks") {
          tabContent = `
            <div class="row wrap" style="margin-bottom:8px">
              <strong class="grow">分支（${branches.length}）</strong>
              <small style="margin:0">在本地工作区修改并上传时自动匹配溯源并免审核生成分支</small>
            </div>
            ${
              activeBranches.length === 0
                ? '<div class="note">暂无活跃分支。在本地团队工作区中修改此条目后再上传，系统会自动溯源并免审核创建分支；合并到主分支时再提交审阅。</div>'
                : `<div class="gh-list">${activeBranches.map(renderForkRow).join("")}</div>`
            }
            ${
              mergedBranches.length > 0
                ? `<details style="margin-top:12px"><summary>已合并分支（${mergedBranches.length}）</summary>
                     <div class="gh-list" style="margin-top:6px">${mergedBranches.map(renderForkRow).join("")}</div>
                   </details>`
                : ""
            }
            ${
              staleBranches.length > 0
                ? `<details style="margin-top:8px"><summary>超过 ${staleDays} 天未更新的分支（${staleBranches.length}）</summary>
                     <div class="gh-list" style="margin-top:6px">${staleBranches.map(renderForkRow).join("")}</div>
                   </details>`
                : ""
            }
          `;
        } else if (detailTab === "prs") {
          tabContent = `
            <div class="row wrap" style="margin-bottom:8px">
              <strong class="grow">待审阅合并请求（${pendingMerges.length}）</strong>
              <button class="sm" data-do="openTeamSubmissions" data-tid="${esc(teamId)}">查看团队全部合并请求 →</button>
            </div>
            ${
              pendingMerges.length === 0
                ? '<div class="note">当前条目暂无待处理的合并请求。</div>'
                : pendingMerges
                    .map(
                      (s) => `<div class="card white compact">
                        <div class="row wrap">
                          ${avatarHtml(s.submitterName, s.submitterAvatarColor, 20)}
                          <strong class="grow clip">${esc(s.title)}</strong>
                          <span class="badge warn">待审阅</span>
                          ${s.branchName ? `<span class="badge muted">${icon("fork", 11)} ${esc(s.branchName)}</span>` : ""}
                        </div>
                        <small style="margin:4px 0">${esc(s.submitterName)} · ${fmtTime(s.createdAt)}${s.note ? ` · ${esc(s.note)}` : ""}</small>
                        <div class="row wrap" style="margin-top:6px">
                          ${s.branchId ? `<button class="sm" data-do="openBranchDetail" data-bid="${esc(s.branchId)}">查看分支</button>` : ""}
                          <button class="primary sm" data-do="openTeamSubmissions" data-tid="${esc(teamId)}">去审阅与合并</button>
                        </div>
                      </div>`
                    )
                    .join("")
            }
          `;
        } else if (detailTab === "commits") {
          tabContent = `
            ${renderAssetHistoryGraphHtml(ad, { isTeamAdmin, isTeamArchived })}
            <div class="row wrap" style="margin:14px 0 8px">
              <strong class="grow">主分支变更明细（${filteredRevs.length}${filterContributorUid ? ` / 共 ${allRevs.length}` : ""}）</strong>
              ${filterContributorUid ? '<button class="sm plain" data-do="filterAssetContrib" data-uid="">清除贡献者筛选</button>' : ""}
            </div>
            ${
              cmp && !isFile
                ? `<div class="card compact" style="margin-bottom:10px">
                     <div class="row wrap"><strong>差异对比：v${cmp.version} → 当前 v${asset.version}</strong><button class="sm plain" data-do="clearDetailCompare">关闭对比</button></div>
                     ${renderDiffHtml(cmp.content, asset.content)}
                   </div>`
                : ""
            }
            ${
              filteredRevs.length === 0
                ? '<div class="note">暂无匹配的变更记录。</div>'
                : `<div class="gh-list">
                    ${filteredRevs
                      .map(
                        (v) => `<div class="gh-commit-row">
                          <span class="badge ${v.version === asset.version ? "ok" : "muted"}">v${v.version}</span>
                          <code>${esc(shortRev(v.revisionId))}</code>
                          <div class="grow" style="min-width:0">
                            <div class="row wrap" style="gap:6px">
                              <strong class="clip" style="font-size:13px">${esc(v.changeNote || (v.action === "create" ? "首次上传" : "更新内容"))}</strong>
                              ${v.sourceBranchId ? '<span class="badge">分支合并</span>' : v.action === "revert" ? `<span class="badge warn">回退自 v${v.revertedFrom || "?"}</span>` : ""}
                            </div>
                            <div class="attrib-bar" style="margin-top:2px">
                              <span class="attrib-pill">${avatarHtml(v.authorName, v.authorAvatarColor, 15)}${esc(v.authorName)}</span>
                              ${v.approvedBy && v.approvedBy !== v.authorName ? `<span>审阅合并：${esc(v.approvedBy)}</span>` : ""}
                              <span>${fmtTime(v.createdAt)}</span>
                            </div>
                          </div>
                          ${v.version !== asset.version && !isFile ? `<button class="sm" data-do="compareDetailVer" data-ver="${v.version}">对比</button>` : ""}
                          ${isTeamAdmin && !isTeamArchived && v.version !== asset.version ? `<button class="sm" data-do="revertAssetVer" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-ver="${v.version}">回退</button>` : ""}
                        </div>`
                      )
                      .join("")}
                  </div>`
            }
          `;
        } else {
          // Default "content" tab: GitHub 2-column Repo + Sidebar layout
          tabContent = `
            <div class="gh-detail-grid">
              <div class="gh-main">
                ${
                  editingMainDraft && isTeamAdmin && !isTeamArchived && !isFile
                    ? `<div class="gh-box" style="margin-bottom:12px">
                         <div class="gh-box-head">
                           <strong class="grow">编辑主分支内容</strong>
                           ${mainDraft ? '<span class="badge warn">含未发布草稿</span>' : ""}
                           <button class="sm plain" data-do="toggleMainDraftEditor">取消</button>
                         </div>
                         <div class="gh-box-body">
                           <label class="field" style="margin:0 0 8px">标题<input id="mainTitle" maxlength="80" value="${esc(mainEdSrc.title || asset.title)}"></label>
                           <label class="field" style="margin:0 0 8px">简介<input id="mainDesc" maxlength="240" value="${esc(mainEdSrc.description || "")}"></label>
                           <label class="field" style="margin:0 0 8px">标签（空格分隔）<input id="mainTags" maxlength="80" value="${esc(Array.isArray(mainEdSrc.tags) ? mainEdSrc.tags.join(" ") : "")}"></label>
                           ${
                             isLink
                               ? `<div class="grid2" style="margin:0 0 8px">
                                    <label class="field" style="margin:0">外链网址<input id="mainLinkUrl" value="${esc(mainEdSrc.linkMeta?.url || "")}"></label>
                                    <label class="field" style="margin:0">提取码<input id="mainLinkCode" value="${esc(mainEdSrc.linkMeta?.extractCode || "")}"></label>
                                  </div>`
                               : ""
                           }
                           <label class="field" style="margin:0 0 8px">正文内容<textarea id="mainContent" rows="11">${esc(mainEdSrc.content || "")}</textarea></label>
                           <label class="field" style="margin:0 0 10px">提交说明<input id="mainNote" maxlength="240"></label>
                           <div class="row wrap">
                             <button class="sm" data-do="saveMainDraft" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}">保存草稿</button>
                             <button class="primary sm" data-do="publishMainDraft" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}">提交并发布</button>
                             ${mainDraft ? `<button class="sm plain danger" data-do="discardMainDraft" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}">丢弃草稿</button>` : ""}
                           </div>
                         </div>
                       </div>`
                    : ""
                }
                <div class="gh-box">
                  <div class="gh-box-head">
                    ${latestRev ? avatarHtml(latestRev.authorName, latestRev.authorAvatarColor, 18) : ""}
                    <strong>${esc(latestRev?.authorName || asset.updatedByName || asset.authorName || "主分支")}</strong>
                    <span class="grow clip">${esc(latestRev?.changeNote || `当前版本 v${asset.version || 1}`)}</span>
                    <code>${esc(shortRev(main?.headRevisionId))}</code>
                    <span>${fmtTime(asset.updatedAt)}</span>
                    <button type="button" class="gh-link" data-do="assetDetailTab" data-dtab="commits" title="查看此条目的从左到右分支与合并变更图">${icon("history", 13)}变更图 (${allRevs.length})</button>
                  </div>
                  <div class="gh-box-body">
                    ${
                      isFile
                        ? `<div class="row wrap">
                             <div class="grow">
                               <strong>${esc(asset.fileMeta?.fileName || asset.title)}</strong>
                               <small style="margin:2px 0 0">${fmtSize(asset.fileMeta?.sizeBytes)}</small>
                             </div>
                             <button class="primary sm" data-do="downloadTeamFile" data-tid="${esc(teamId)}" data-key="${esc(asset.fileMeta?.objectKey || "")}" data-fname="${esc(asset.fileMeta?.fileName || asset.title)}">另存下载</button>
                             ${activeTeamWs ? `<button class="sm" data-do="pullWsFile" data-wid="${esc(activeTeamWs.id)}" data-aid="${esc(asset.id)}">拉取到工作区</button>` : ""}
                           </div>`
                        : isLink
                          ? `<div class="row wrap">
                               <code class="grow clip">${esc(asset.linkMeta?.url || "")}</code>
                               ${asset.linkMeta?.extractCode ? `<button class="sm" data-do="copyText" data-text="${esc(asset.linkMeta.extractCode)}" data-label="提取码">提取码: ${esc(asset.linkMeta.extractCode)}</button>` : ""}
                               <button class="primary sm" data-do="openExtLink" data-url="${esc(asset.linkMeta?.url || "")}">打开外链</button>
                             </div>
                             ${asset.content ? `<div class="code-box" style="margin-top:10px">${esc(asset.content)}</div>` : ""}`
                          : `<div class="code-box">${esc(asset.content || "")}</div>`
                    }
                  </div>
                </div>
              </div>

              <aside class="gh-aside">
                <div class="gh-aside-sec">
                  <h4>关于</h4>
                  <small style="margin:0;color:var(--cc-ink-2)">${esc(asset.description || "暂无简介")}</small>
                  ${asset.tags?.length ? `<div class="chip-bar" style="margin-top:8px">${asset.tags.map((tg) => `<span class="tag"># ${esc(tg)}</span>`).join("")}</div>` : ""}
                </div>

                <div class="gh-aside-sec">
                  <h4><span>分支</span><span class="badge muted">${branches.length}</span></h4>
                  ${
                    branches.length === 0
                      ? '<small style="margin:0">暂无分支</small>'
                      : `${branches
                          .slice(0, 6)
                          .map((b) => {
                            const st = branchStatusMeta(b);
                            return `<button type="button" class="gh-mini-item" data-do="openBranchDetail" data-bid="${esc(b.id)}" title="${esc(b.name)} · ${esc(b.ownerName)}">
                              ${avatarHtml(b.ownerName, b.ownerAvatarColor, 18)}
                              <span class="grow clip">${esc(b.name)}</span>
                              <span class="badge ${st.cls}">${b.isMerged ? "已合并" : `r${b.revisionCount || 0}`}</span>
                            </button>`;
                          })
                          .join("")}
                        ${branches.length > 0 ? `<button type="button" class="gh-link" style="margin-top:4px" data-do="assetDetailTab" data-dtab="forks">查看全部分支 (${branches.length}) →</button>` : ""}`
                  }
                </div>

                <div class="gh-aside-sec">
                  <h4><span>贡献者</span><span class="badge muted">${contribs.length}</span></h4>
                  ${contribs
                    .map(
                      (c) => `<button type="button" class="gh-mini-item" data-do="filterAssetContrib" data-uid="${esc(c.uid)}" title="按 ${esc(c.name)} 筛选提交历史">
                        ${avatarHtml(c.name, c.avatarColor, 20)}
                        <span class="grow clip">${esc(c.name)}</span>
                        <small style="margin:0">合入 ${c.mergeCount || c.count || 1} 次</small>
                      </button>`
                    )
                    .join("")}
                </div>

                <div class="gh-aside-sec">
                  <h4>操作</h4>
                  <div class="row wrap" style="gap:6px">
                    ${isTeamAdmin && !isFile && !isLink ? `<button class="sm wide" data-do="shareToHub" data-kind="${esc(asset.kind)}" data-title="${esc(asset.title)}" data-desc="${esc(asset.description || "")}" data-tags="${esc((asset.tags || []).join(" "))}" data-aid="${esc(asset.id)}" data-src="team" data-wid="" data-tid="${esc(teamId)}">分享到全校公共区</button>` : ""}
                    ${isTeamAdmin && !isTeamArchived ? `<button class="sm danger wide" data-do="archiveTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-arch="1">归档下架</button>` : ""}
                    ${!isTeamAdmin && !isTeamArchived ? `<button class="sm wide" data-do="submitArchiveAsset" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}">建议归档</button>` : ""}
                  </div>
                </div>
              </aside>
            </div>
          `;
        }

        area.innerHTML = `
          <div class="bc-bar">
            <button class="bc-btn" data-do="openTeamDetail" data-tid="${esc(teamId)}">← ${esc(teamName)}</button>
            <span class="bc-sep">/</span>
            <span class="bc-cur">${KIND_LABELS[asset.kind] || asset.kind} · v${asset.version || 1}</span>
            <div class="grow"></div>
            ${!isTeamArchived && !isFile && !isLink ? `<button class="sm ico-btn" data-do="editAssetLocally" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" title="在本地工作区编辑副本；改完上传将自动匹配并免审核创建分支">${icon("folder", 13)}本地编辑</button>` : ""}
            ${isTeamAdmin && !isTeamArchived && !isFile ? `<button class="primary sm" data-do="toggleMainDraftEditor">${editingMainDraft ? "收起编辑" : "编辑主分支"}</button>` : ""}
            ${isTeamAdmin && !isTeamArchived && isFile ? `<button class="primary sm" data-do="uploadNewMainFile" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}">上传新版</button>` : ""}
            <button class="sm ico-btn" data-do="refreshAssetDetail" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" aria-label="刷新" title="刷新">${icon("sync", 13)}</button>
          </div>
          <h1 style="margin:4px 0 4px">${esc(asset.title)}</h1>

          <div class="tabs" style="margin-top:12px">
            <button class="${detailTab === "content" ? "active" : ""}" data-do="assetDetailTab" data-dtab="content">${icon("material", 14)}内容</button>
            <button class="${detailTab === "commits" ? "active" : ""}" data-do="assetDetailTab" data-dtab="commits">${icon("history", 14)}变更记录 <span class="meta-num">(${allRevs.length})</span></button>
            <button class="${detailTab === "forks" ? "active" : ""}" data-do="assetDetailTab" data-dtab="forks">${icon("fork", 14)}分支 <span class="meta-num">(${branches.length})</span></button>
            <button class="${detailTab === "prs" ? "active" : ""}" data-do="assetDetailTab" data-dtab="prs">${icon("pr", 14)}合并请求 ${pendingMerges.length ? `<span class="dot-count">${pendingMerges.length}</span>` : '<span class="meta-num">(0)</span>'}</button>
          </div>
          ${tabContent}
        `;
      }
    } else if (state.page === "assetHistory" && state.assetHistoryData) {
      const { teamId, asset, versions, compareVersion } = state.assetHistoryData;
      const isTeamAdmin = Boolean(state.teamDetail?.isAdmin);
      const isTeamArchived = Boolean(state.teamDetail?.archived);
      const cmp = compareVersion ? versions.find((v) => v.version === compareVersion) : null;
      area.innerHTML = `
        ${topBar}
        <div class="row wrap" style="margin-top:6px">
          <button class="plain" data-do="openTeamDetail" data-tid="${esc(teamId)}">← 返回团队资料库</button>
          <span class="${KIND_BADGE[asset.kind] || "badge"}">${KIND_LABELS[asset.kind] || asset.kind}</span>
        </div>
        <h1>历史版本 · ${esc(asset.title)}</h1>
        ${renderAttributionHtml(asset, asset.kind === "file")}
        ${
          cmp && asset.kind !== "file"
            ? `<div class="card">
                <div class="row wrap"><strong>修改对比：第 ${cmp.version} 版 → 当前第 ${asset.version} 版</strong><button class="sm" data-do="clearHistCompare">关闭对比</button></div>
                ${renderDiffHtml(cmp.content, asset.content)}
              </div>`
            : ""
        }
        ${versions
          .map(
            (v) => `<div class="card white compact">
              <div class="row wrap">
                <strong>v${v.version}</strong>
                ${v.version === asset.version ? '<span class="badge ok">当前启用</span>' : ""}
                ${v.action === "create" ? '<span class="badge ok">首次上传</span>' : v.action === "revert" ? `<span class="badge warn">恢复自 v${v.revertedFrom || "?"}</span>` : '<span class="badge">内容更新</span>'}
                <span class="attrib-pill">${avatarHtml(v.authorName, v.authorAvatarColor, 16)}${v.action === "create" ? "上传" : "贡献"} ${esc(v.authorName)}</span>
                ${v.approvedBy && v.approvedBy !== v.authorName ? `<span class="badge muted" title="由管理员审阅采纳入库">审阅 ${esc(v.approvedBy)}</span>` : ""}
                <span class="grow"></span>
                <small style="margin:0">${fmtTime(v.createdAt)}</small>
              </div>
              ${v.changeNote ? `<p style="font-size:12.5px;margin:6px 0">${esc(v.changeNote)}</p>` : ""}
              ${
                v.kind === "file" && v.fileMeta
                  ? `<small>附件：${esc(v.fileMeta.fileName)}（${fmtSize(v.fileMeta.sizeBytes)}）</small>`
                  : `<details><summary style="cursor:pointer;color:#3d6094;font-size:12.5px">查看此版正文</summary><div class="code-box">${esc(v.content)}</div></details>`
              }
              <div class="row wrap" style="margin-top:8px">
                ${v.version !== asset.version && asset.kind !== "file" ? `<button class="sm" data-do="compareHistVer" data-ver="${v.version}">与当前版对比</button>` : ""}
                ${isTeamAdmin && !isTeamArchived && v.version !== asset.version ? `<button class="primary sm" data-do="revertAssetVer" data-tid="${esc(teamId)}" data-aid="${esc(asset.id)}" data-ver="${v.version}">恢复为此版本</button>` : ""}
              </div>
            </div>`
          )
          .join("")}
      `;
    } else if (state.page === "teamDetail") {
      const t = state.teamDetail;
      if (!t) {
        area.innerHTML = `${topBar}<h1>团队空间</h1><div class="note">正在加载团队详情…</div>`;
      } else {
        const pendingSubs = (t.submissions || []).filter((s) => s.status === "pending");
        const pendingJoins = t.joinRequests || [];
        const myTeamWs = state.workspaces.filter((w) => w.scope === "team" && w.teamId === t.id && !w.archived);
        let tabBody = "";

        if (state.teamTab === "assets") {
          const filterUid = state.teamContributorUid || "";
          const filterMember = filterUid ? (t.members || []).find((m) => String(m.uid) === String(filterUid)) : null;
          const list = (t.assets || []).filter((a) => {
            if (!matchesGroup(a.kind, state.teamAssetKind)) return false;
            if (filterUid) {
              const hit =
                String(a.authorUid || "") === String(filterUid) ||
                String(a.updatedByUid || "") === String(filterUid) ||
                (Array.isArray(a.contributors) && a.contributors.some((c) => String(c.uid) === String(filterUid)));
              if (!hit) return false;
            }
            return true;
          });
          const verb = t.isAdmin ? "上传" : "投稿";
          const subFlag = t.isAdmin ? "0" : "1";
          const actionBtns = !t.archived
            ? state.teamAssetKind === "rule"
              ? `<button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="rule" title="从本地规范列表选择${verb}">${icon("upload", 13)}${verb}规范</button>`
              : state.teamAssetKind === "skill"
                ? `<button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="skill" title="从本地 Skills 列表选择${verb}">${icon("upload", 13)}${verb} Skill</button>`
                : state.teamAssetKind === "material"
                  ? `<details class="cc-dd"><summary>${icon("upload", 13)}＋ ${verb}资料 ▾</summary><div class="cc-dd-menu">
                       <button type="button" class="cc-dd-item" data-do="uploadTeamFile" data-tid="${esc(t.id)}" data-sub="${subFlag}">${icon("upload", 13)}${verb}文件</button>
                       <button type="button" class="cc-dd-item" data-do="${t.isAdmin ? "openNewTeamLink" : "openSubmitTeamLink"}" data-tid="${esc(t.id)}">${icon("link", 13)}添加外链</button>
                       <button type="button" class="cc-dd-item" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="material">${icon("material", 13)}从本地选择</button>
                     </div></details>`
                  : `<details class="cc-dd"><summary>＋ ${verb} ▾</summary><div class="cc-dd-menu">
                       <button type="button" class="cc-dd-item" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="rule">${icon("rule", 13)}${verb}规范</button>
                       <button type="button" class="cc-dd-item" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="skill">${icon("skill", 13)}${verb} Skill</button>
                       <button type="button" class="cc-dd-item" data-do="uploadTeamFile" data-tid="${esc(t.id)}" data-sub="${subFlag}">${icon("upload", 13)}${verb}文件</button>
                       <button type="button" class="cc-dd-item" data-do="${t.isAdmin ? "openNewTeamLink" : "openSubmitTeamLink"}" data-tid="${esc(t.id)}">${icon("link", 13)}添加外链</button>
                     </div></details>`
            : "";
          const bestLocalWs = pickBestLocalWorkspaceForTeam(t.id, state.teamAssetKind);
          const bestLc = bestLocalWs ? getWsLocalCounts(bestLocalWs.id) : { rule: 0, skill: 0, material: 0, total: 0 };
          const localSummaryParts = [
            bestLc.rule ? `${bestLc.rule} 条规范` : "",
            bestLc.skill ? `${bestLc.skill} 个 Skills` : "",
            bestLc.material ? `${bestLc.material} 份文本` : "",
          ].filter(Boolean);
          tabBody = `
            <div class="row wrap" style="margin-bottom:10px">
              <div class="chip-bar grow" style="margin:0">
                ${["", "rule", "skill", "material"]
                  .map(
                    (g) =>
                      `<button class="chip ${state.teamAssetKind === g ? "active" : ""}" data-do="teamAssetKind" data-kind="${g}">${g ? GROUP_LABELS[g] : "全部"} (${g ? (t.assets || []).filter((a) => matchesGroup(a.kind, g)).length : (t.assets || []).length})</button>`
                  )
                  .join("")}
              </div>
              ${actionBtns}
            </div>
            ${
              filterMember
                ? `<div class="bar-sub">
                     ${avatarHtml(filterMember.displayName, filterMember.avatarColor, 20)}
                     <span class="grow">仅查看 <strong>${esc(filterMember.displayName)}</strong> 上传或参与更新的条目（${list.length} 项）</span>
                     <button class="sm plain" data-do="clearTeamContributor">显示全部</button>
                   </div>`
                : ""
            }
            ${
              !t.archived && bestLocalWs && bestLc.total > 0 && list.length === 0 && !filterMember
                ? `<div class="bar-sub" style="border-color:rgba(27,106,77,.24);background:#f3fbf7">
                     <span class="s-dot ok"></span>
                     <span class="grow">本机「<strong>${esc(bestLocalWs.name)}</strong>」已有 ${esc(localSummaryParts.join(" · "))}（尚未上传云端）</span>
                     <button class="sm" data-do="openWsAssets" data-wid="${esc(bestLocalWs.id)}" title="查看本机本地列表">看本地</button>
                     <button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-wid="${esc(bestLocalWs.id)}" data-group="${esc(state.teamAssetKind || "")}" title="从本机「${esc(bestLocalWs.name)}」选择${verb}到团队云端">${icon("upload", 13)}选本地${verb}</button>
                   </div>`
                : ""
            }
            ${
              !t.storage?.configured && state.teamAssetKind === "material"
                ? `<div class="bar-sub">
                     <span class="s-dot"></span>
                     <span class="grow">外链与文本开箱即用；传本地大文件需先接入团队免费网盘存储</span>
                     ${t.isAdmin ? '<button class="sm" data-do="teamTab" data-tab="settings" title="支持坚果云 WebDAV、缤纷云 50GB、七牛云 10GB（均免绑卡）">去配置</button>' : ""}
                   </div>`
                : ""
            }
            ${renderAssetCards(list, {
              editable: false,
              canShareHub: t.isAdmin,
              canSubmitTeam: false,
              isTeamAdmin: t.isAdmin,
              teamId: t.id,
              teamArchived: t.archived,
              emptyText: "团队云端暂无条目",
            })}
          `;
        } else if (state.teamTab === "workspaces") {
          tabBody = `
            <div class="row wrap" style="margin-bottom:10px">
              ${!t.archived ? `<button class="primary sm" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" title="在该团队下创建自动同步的本地工作区">＋ 新工作区</button>` : ""}
              <div class="grow"></div>
            </div>
            ${
              myTeamWs.length === 0
                ? '<div class="note">暂无本地工作区</div>'
                : myTeamWs
                    .map((w) => {
                      const outdated = isTeamWorkspaceOutdated(w, t);
                      return `<div class="card white compact">
                        <div class="row wrap">
                          <span class="s-dot ${w.pinned ? "" : outdated ? "warn" : "ok"}"></span>
                          <strong class="grow clip">${esc(w.name)}</strong>
                          <span class="badge ${w.pinned ? "muted" : outdated ? "warn" : "ok"}">${w.pinned ? "已锁定" : outdated ? "有更新" : "最新"}</span>
                        </div>
                        <small>${esc(w.dir)}</small>
                        <div class="row wrap" style="margin-top:8px">
                          <button class="primary sm" data-do="switchWs" data-wid="${esc(w.id)}">对话</button>
                          <button class="sm" data-do="forceSyncWs" data-wid="${esc(w.id)}">同步</button>
                          <button class="sm" data-do="openWsAssets" data-wid="${esc(w.id)}">配置</button>
                          <button class="sm" data-do="openFolder" data-dir="${esc(w.dir)}">目录</button>
                        </div>
                      </div>`;
                    })
                    .join("")
            }
          `;
        } else if (state.teamTab === "submissions") {
          const subs = t.submissions || [];
          tabBody = `
            <div class="row wrap" style="margin-bottom:10px">
              ${!t.archived ? `<button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="" title="从本地列表选择投稿">${icon("upload", 13)}选择投稿</button>` : ""}
              <div class="grow"></div>

            </div>
            ${
              subs.length === 0
                ? '<div class="note">暂无投稿记录</div>'
                : subs
                    .map((s) => {
                      const actLabel = s.action === "archive" ? "归档建议" : s.branchId ? "分支合并" : s.action === "update" ? "修订" : "新投稿";
                      const stBadge =
                        s.status === "approved"
                          ? `<span class="badge ok">${s.mergeStrategy === "promote_new" ? "已转正为独立条目" : "已合并入主干"}</span>`
                          : s.status === "rejected"
                            ? `<span class="badge err">${s.mergeStrategy === "keep_main" ? "保留主干" : "已退回"}</span>`
                            : '<span class="badge warn">待合并审阅</span>';
                      const isMine = state.me?.user?.uid && String(s.submitterUid) === String(state.me.user.uid);
                      const mp = state.mergePreviewMap?.[s.id] || null;
                      const isBinaryUpdate = s.kind === "file" && s.action === "update" && s.targetAssetId;
                      return `<div class="card white compact">
                        <div class="row wrap">
                          <span class="${KIND_BADGE[s.kind] || "badge"}">${KIND_LABELS[s.kind] || s.kind}</span>
                          <span class="badge muted">${actLabel}</span>
                          ${s.branchName ? `<span class="badge">${esc(s.branchName)}</span>` : ""}
                          ${s.derivedFromRevisionId ? `<span class="badge muted" title="该分支衍生自节点 ${esc(shortRev(s.derivedFromRevisionId))}">含溯源</span>` : ""}
                          <strong class="grow clip">${esc(s.title)}</strong>
                          ${stBadge}
                        </div>
                        <small>${esc(s.submitterName)} · ${fmtTime(s.createdAt)}${s.sourceRevisionId ? ` · 节点 ${esc(shortRev(s.sourceRevisionId))}` : ""}${s.note ? ` · ${esc(s.note)}` : ""}</small>
                        ${s.hasConflict ? `<div class="note err">主干已更新至 v${s.currentVersion}（本分支基于 v${s.baseVersion}），${s.kind === "file" ? "请选择覆盖主干、保留主干或转正为独立条目。" : "请点下方「三方合并审阅」核对并解决冲突后再合并。"}</div>` : ""}
                        ${
                          s.action === "archive"
                            ? `<small>建议归档下架此项（历史版本保留）。</small>`
                            : s.kind === "file" && s.fileMeta
                              ? `<div class="row wrap" style="margin-top:6px">
                                   <small class="grow">投稿文件：${esc(s.fileMeta.fileName)} (${fmtSize(s.fileMeta.sizeBytes)})${s.currentFileMeta ? ` · 当前主干：${esc(s.currentFileMeta.fileName)} (${fmtSize(s.currentFileMeta.sizeBytes)})` : ""}</small>
                                   <button class="sm" data-do="downloadTeamFile" data-tid="${esc(t.id)}" data-key="${esc(s.fileMeta.objectKey)}" data-fname="${esc(s.fileMeta.fileName)}">下载预览</button>
                                 </div>`
                              : s.action === "update" && s.currentContent
                                ? `${renderDiffHtml(s.currentContent, s.content)}`
                                : `<details open><summary>正文</summary><div class="code-box">${esc(s.content)}</div></details>`
                        }
                        ${
                          mp && t.isAdmin && s.status === "pending" && !s.isBinary && s.kind !== "file"
                            ? `<div class="merge-panel">
                                 ${
                                   mp.loading
                                     ? '<small>正在计算三方合并预览…</small>'
                                     : `<div class="row wrap">
                                          <strong class="grow">${mp.preview?.hasConflict ? `三方合并检测到 ${mp.preview.conflicts?.length || 1} 处冲突（请编辑下方最终结果后确认合并）` : "三方自动合并无冲突，请核对下方最终正文"}</strong>
                                          <button class="sm plain" data-do="closeMergePreview" data-sid="${esc(s.id)}">收起</button>
                                        </div>
                                        ${
                                          mp.preview?.hasConflict
                                            ? `<div class="row wrap" style="margin-top:6px">
                                                 <button class="sm" data-do="mergeUseOurs" data-sid="${esc(s.id)}">全部保留主干</button>
                                                 <button class="sm" data-do="mergeUseTheirs" data-sid="${esc(s.id)}">全部采用投稿</button>
                                                 <button class="sm plain" data-do="mergeResetAuto" data-sid="${esc(s.id)}">恢复三方标记</button>
                                               </div>`
                                            : ""
                                        }
                                        <textarea id="mergeText_${esc(s.id)}" rows="9">${esc(mp.editedContent ?? mp.preview?.mergedContent ?? s.content ?? "")}</textarea>
                                        <div class="row wrap" style="margin-top:8px">
                                          <button class="primary sm" data-do="confirmThreeWayMerge" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}">确认合并到主干</button>
                                          <button class="danger sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="reject">退回修改</button>
                                        </div>`
                                 }
                               </div>`
                            : ""
                        }
                        ${
                          s.comments?.length
                            ? `<div class="cmt-list">${s.comments.map((c) => `<div class="cmt-item"><strong>${esc(c.authorName)}${c.isAdmin ? "（管理）" : ""}：</strong>${esc(c.text)} <span style="color:#8aa0bd;font-size:11px">${fmtTime(c.createdAt)}</span></div>`).join("")}</div>`
                            : ""
                        }
                        <div class="row wrap" style="margin-top:8px">
                          ${
                            t.isAdmin && !t.archived && s.status === "pending"
                              ? isBinaryUpdate || s.kind === "file"
                                ? `<button class="primary sm" data-do="reviewBinaryStrategy" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-strategy="overwrite_main" title="用此文件版本更新官方主干">覆盖主干</button>
                                   <button class="sm" data-do="reviewBinaryStrategy" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-strategy="keep_main" title="保留现有主干文件，不合入本次投稿">保留主干</button>
                                   <button class="sm" data-do="reviewBinaryStrategy" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-strategy="promote_new" title="不覆盖原主干，将此文件转正为团队资料库的新独立条目">转正为独立条目</button>`
                                : s.action === "update"
                                  ? `<button class="primary sm" data-do="openMergePreview" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}">三方合并审阅</button>
                                     ${!s.hasConflict ? `<button class="sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="approve" data-conflict="0">直接合并</button>` : ""}
                                     <button class="danger sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="reject">退回</button>`
                                  : `<button class="primary sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="approve" data-conflict="${s.hasConflict ? "1" : "0"}">${s.hasConflict ? "覆盖采纳" : "采纳入主干"}</button>
                                     <button class="danger sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="reject">退回</button>`
                              : ""
                          }
                          ${s.targetAssetId ? `<button class="sm plain" data-do="openAssetDetail" data-tid="${esc(t.id)}" data-aid="${esc(s.targetAssetId)}">看资料与分支</button>` : ""}
                          ${!t.archived && isMine && s.status !== "approved" && s.action !== "archive" && s.kind !== "file" && !s.branchId ? `<button class="sm" data-do="editResubmit" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}">修改重提</button>` : ""}
                          ${!t.archived ? `<button class="sm plain" data-do="commentSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}">留言</button>` : ""}
                        </div>
                      </div>`;
                    })
                    .join("")
            }
          `;
        } else if (state.teamTab === "history") {
          const tl = t.timeline || [];
          const activeAssets = (t.assets || []).map((a) => ({ ...a, _archived: false }));
          const archivedAssets = (t.archivedAssets || []).map((a) => ({ ...a, _archived: true }));
          const allTracked = [...activeAssets, ...archivedAssets];
          const hk = state.teamHistoryKind || "";
          const filteredTracked =
            hk === "archived"
              ? archivedAssets
              : hk
                ? activeAssets.filter((a) => matchesGroup(a.kind, hk))
                : allTracked;
          tabBody = `
            <div class="chip-bar" style="margin:0 0 10px">
              <button class="chip ${hk === "" ? "active" : ""}" data-do="teamHistoryKind" data-kind="">全部 (${allTracked.length})</button>
              <button class="chip ${hk === "rule" ? "active" : ""}" data-do="teamHistoryKind" data-kind="rule">规范 (${activeAssets.filter((a) => matchesGroup(a.kind, "rule")).length})</button>
              <button class="chip ${hk === "skill" ? "active" : ""}" data-do="teamHistoryKind" data-kind="skill">Skills (${activeAssets.filter((a) => matchesGroup(a.kind, "skill")).length})</button>
              <button class="chip ${hk === "material" ? "active" : ""}" data-do="teamHistoryKind" data-kind="material">资料 (${activeAssets.filter((a) => matchesGroup(a.kind, "material")).length})</button>
              ${archivedAssets.length ? `<button class="chip ${hk === "archived" ? "active" : ""}" data-do="teamHistoryKind" data-kind="archived">已归档 (${archivedAssets.length})</button>` : ""}
            </div>
            ${
              filteredTracked.length === 0
                ? '<div class="note">当前分类暂无条目。</div>'
                : `<div class="gh-list">${filteredTracked
                    .map((a) => {
                      const kindIco = a.kind === "rule" ? "rule" : a.kind === "skill" || a.kind === "workflow" ? "skill" : a.kind === "link" ? "link" : "material";
                      const upName = a.updatedByName || a.authorName || "";
                      const brCnt = Number(a.branchCount || 0);
                      const pmCnt = Number(a.pendingMergeCount || 0);
                      return `<div class="gh-row" style="cursor:default">
                        <button type="button" class="gh-row-main" style="border:0;background:transparent;padding:0;cursor:pointer;text-align:left;min-height:24px" data-do="openAssetHistory" data-tid="${esc(t.id)}" data-aid="${esc(a.id)}" title="查看「${esc(a.title)}」的变更图谱与历史记录">
                          <span class="kind-tag">${icon(kindIco, 13)}${KIND_LABELS[a.kind] || a.kind}</span>
                          <span class="gh-row-title">${esc(a.title)}</span>
                          ${a._archived ? '<span class="badge muted">已归档</span>' : pmCnt > 0 ? `<span class="badge warn">${pmCnt} 待合并</span>` : ""}
                        </button>
                        <div class="gh-row-meta">
                          ${brCnt > 0 ? `<span class="gh-pill-num" title="${brCnt} 条分支">${icon("fork", 12)}${brCnt}</span>` : ""}
                          <span>v${a.version || 1}</span>
                          ${upName ? `<span>${esc(upName)}</span>` : ""}
                          <span style="white-space:nowrap">${fmtTime(a.archivedAt || a.updatedAt)}</span>
                          <button type="button" class="plain sm" data-do="openAssetHistory" data-tid="${esc(t.id)}" data-aid="${esc(a.id)}">变更图 →</button>
                          ${a._archived && t.isAdmin && !t.archived ? `<button type="button" class="sm" data-do="archiveTeamAsset" data-tid="${esc(t.id)}" data-aid="${esc(a.id)}" data-arch="0">恢复</button>` : ""}
                        </div>
                      </div>`;
                    })
                    .join("")}</div>`
            }
            <details class="gh-box" style="margin-top:16px">
              <summary class="gh-box-head" style="cursor:pointer">
                <strong>团队整库动态与整组回档</strong>
                <span class="badge muted">${tl.length} 条记录</span>
              </summary>
              <div class="gh-box-body">
                ${
                  tl.length === 0
                    ? '<small style="margin:0">暂无整库动态。</small>'
                    : tl
                        .map((e) => {
                          const actMeta = TIMELINE_ACTION_LABELS[e.action] || { label: "变更", cls: "badge muted" };
                          const contribName = e.contributorName || e.actorName || "";
                          const revName = e.reviewerName && e.reviewerName !== contribName ? e.reviewerName : "";
                          return `<div class="tl-item">
                            <div class="grow">
                              <div class="row wrap" style="gap:6px">
                                <span class="badge muted">#${e.revision}</span>
                                <span class="${actMeta.cls}">${actMeta.label}</span>
                                <strong>${esc(e.summary)}</strong>
                              </div>
                              <div class="attrib-bar">
                                ${contribName ? `<span class="attrib-pill">${avatarHtml(contribName, e.actorAvatarColor, 16)}${e.action === "submission_approved" ? "贡献" : "操作"} ${esc(contribName)}</span>` : ""}
                                ${revName ? `<span class="badge muted" style="font-size:11px;padding:1px 7px">审阅 ${esc(revName)}</span>` : ""}
                                <span>${fmtTime(e.createdAt)}</span>
                                <span>当时生效 ${e.assetCount} 项</span>
                              </div>
                            </div>
                            ${t.isAdmin && !t.archived && e.revision !== t.revision ? `<button class="sm" data-do="rollbackTeam" data-tid="${esc(t.id)}" data-rev="${e.revision}" title="无损恢复整组资料至此节点">整组回档</button>` : e.revision === t.revision ? '<span class="badge ok">当前</span>' : ""}
                          </div>`;
                        })
                        .join("")
                }
              </div>
            </details>
          `;
        } else if (state.teamTab === "members") {
          const members = t.members || [];
          const totalContribs = members.reduce((s, m) => s + (m.contributions?.totalContributions || 0), 0);
          tabBody = `
            <div class="row wrap" style="margin-bottom:8px">
              <strong class="grow">团队成员（${members.length} 人 · 累计贡献 ${totalContribs} 次）</strong>
              ${t.isAdmin && !t.archived ? `<button class="sm" data-do="copyInvite" data-code="${esc(t.inviteCode || "")}" title="复制 8 位邀请码发给新成员">复制邀请码：${esc(t.inviteCode || "")}</button>` : ""}
            </div>
            ${
              t.isAdmin && !t.archived && pendingJoins.length > 0
                ? `<div class="card" style="margin-bottom:14px">
                    <h3 style="margin:0 0 8px">待审核加入申请（${pendingJoins.length}）</h3>
                    ${pendingJoins
                      .map((r) => {
                        const meta = [r.roleTitle, r.school, r.college, r.major, r.grade].filter(Boolean).join(" · ");
                        return `<div class="card white compact row wrap">
                          ${avatarHtml(r.displayName, r.avatarColor, 32)}
                          <div class="grow">
                            <strong>${esc(r.displayName)}</strong>
                            ${meta ? `<small style="margin:1px 0">${esc(meta)}</small>` : ""}
                            <small style="margin:0">${fmtTime(r.createdAt)}${r.message ? ` · 申请说明：${esc(r.message)}` : ""}</small>
                          </div>
                          <button class="primary sm" data-do="reviewJoin" data-tid="${esc(t.id)}" data-rid="${esc(r.id)}" data-dec="approve">同意</button>
                          <button class="danger sm" data-do="reviewJoin" data-tid="${esc(t.id)}" data-rid="${esc(r.id)}" data-dec="reject">拒绝</button>
                        </div>`;
                      })
                      .join("")}
                  </div>`
                : ""
            }
            ${members
              .map((m) => {
                const c = m.contributions || { uploaded: 0, updates: 0, approvedSubs: 0, reviewed: 0, totalContributions: 0 };
                const eduLine = [m.school, m.college, m.major, m.grade].filter(Boolean).join(" · ");
                const isSelf = state.me?.user?.uid && String(m.uid) === String(state.me.user.uid);
                return `<div class="card white compact">
                  <div class="row wrap" style="align-items:flex-start">
                    ${avatarHtml(m.displayName, m.avatarColor, 38)}
                    <div class="grow" style="min-width:180px">
                      <div class="row wrap" style="gap:6px">
                        <strong>${esc(m.displayName)}</strong>
                        ${isSelf ? '<span class="badge muted">我</span>' : ""}
                        <span class="badge ${m.role === "owner" ? "ok" : m.role === "admin" ? "" : "muted"}">${ROLE_LABELS[m.role] || "成员"}</span>
                        ${m.roleTitle ? `<span class="tag">${esc(m.roleTitle)}</span>` : ""}
                      </div>
                      ${eduLine ? `<small style="margin:3px 0 0;color:#4a5e78">${esc(eduLine)}</small>` : ""}
                      ${m.bio ? `<p style="font-size:12.5px;margin:4px 0 2px">${esc(m.bio)}</p>` : ""}
                      <div class="attrib-bar">
                        <span class="badge ${c.uploaded ? "ok" : "muted"}" title="首次上传并入库的规范/Skills/资料数">上传 ${c.uploaded || 0}</span>
                        <span class="badge ${c.updates ? "" : "muted"}" title="参与修订更新的版本次数">更新 ${c.updates || 0}</span>
                        ${c.reviewed ? `<span class="badge muted" title="审阅采纳成员投稿次数">审阅 ${c.reviewed}</span>` : ""}
                        ${m.studentNo ? `<span title="学号/工号（仅团队内可见）">编号 ${esc(m.studentNo)}</span>` : ""}
                        ${m.contact ? `<span title="联系方式（仅团队内可见）">联系 ${esc(m.contact)}</span>` : ""}
                        <span>加入 ${fmtTime(m.joinedAt)}</span>
                      </div>
                    </div>
                    <div class="row wrap">
                      ${c.totalContributions > 0 ? `<button class="sm" data-do="filterTeamByContributor" data-uid="${esc(m.uid)}" title="在资料库筛选此成员贡献的内容">看贡献</button>` : ""}
                      ${
                        t.role === "owner" && !t.archived && m.role !== "owner"
                          ? `<button class="sm" data-do="setRole" data-tid="${esc(t.id)}" data-uid="${esc(m.uid)}" data-role="${m.role === "admin" ? "member" : "admin"}">${m.role === "admin" ? "撤回管理" : "设为管理"}</button>
                             <button class="sm danger" data-do="setRole" data-tid="${esc(t.id)}" data-uid="${esc(m.uid)}" data-role="remove">移出</button>`
                          : ""
                      }
                    </div>
                  </div>
                </div>`;
              })
              .join("")}
          `;
        } else if (state.teamTab === "settings") {
          const st = t.storage || { configured: false };
          const isOwner = t.role === "owner";
          const apis = Array.isArray(t.modelApis) ? t.modelApis : [];
          const enabledApiCount = apis.filter((c) => c && c.enabled !== false).length;
          const limits = t.modelApiLimits || { teamDailyRequests: 200, memberDailyRequests: 50, teamMaxConcurrency: 3, maxOutputTokens: 4096 };
          const ed = state.teamModelApiEditor && state.teamModelApiEditor.teamId === t.id ? state.teamModelApiEditor : null;
          const testRes = state.teamModelApiTestResult && state.teamModelApiTestResult.teamId === t.id ? state.teamModelApiTestResult : null;
          const usageData = state.teamModelUsage && state.teamModelUsage.teamId === t.id ? state.teamModelUsage.data : null;
          const fmtNum = (n) => Number(n || 0).toLocaleString("zh-CN");
          const capBadges = (caps = {}) => {
            const out = [];
            if (caps.tools !== false) out.push("工具");
            if (caps.thinking) out.push("思考");
            if (caps.image) out.push("识图");
            return out.length ? out.join("/") : "纯文本";
          };
          const catLabels = {
            config: "配置问题",
            auth: "鉴权失败",
            rate_limit: "上游限流/余额",
            model_unsupported: "模型不支持",
            upstream_error: "上游异常",
            ok: "连接成功",
          };

          const renderModelApiSection = () => {
            if (!isOwner) {
              return `<div class="card" style="margin-top:16px">
                <div class="row wrap">
                  <h3 style="margin:0" class="grow">团队模型 API</h3>
                  <span class="badge ${enabledApiCount ? "ok" : "muted"}">${enabledApiCount ? `已启用 ${enabledApiCount} 个` : "暂未配置"}</span>
                </div>
                <small>仅团队负责人可新增、编辑、测试、停用或删除模型 API。你在本团队工作区的桌面模型选择器中可直接选用「${esc(t.name)} · API名」分组，免密钥使用团队额度（不会消耗个人平台余额或免费额度）。</small>
                ${
                  apis.length
                    ? `<div class="mapi-models" style="margin-top:10px">${apis
                        .map((c) =>
                          (c.models || [])
                            .filter((m) => m.enabled !== false)
                            .map(
                              (m) =>
                                `<span class="mapi-chip"><strong>${esc(t.name)} · ${esc(c.displayName)}</strong> ${esc(m.displayName || m.modelId)} <small style="margin:0">(${esc(capBadges(m.capabilities))})</small></span>`
                            )
                            .join("")
                        )
                        .join("")}</div>`
                    : ""
                }
              </div>`;
            }

            const usageHtml = usageData
              ? (() => {
                  const uTab = state.teamModelUsageTab || "member";
                  const rows =
                    uTab === "api"
                      ? (usageData.byApi || []).map(
                          (r) =>
                            `<tr><td>${esc(r.displayName)}${r.deleted ? ' <span class="badge muted">已删</span>' : ""}</td><td class="num">${fmtNum(r.requests)}</td><td class="num">${fmtNum(r.success)} / ${fmtNum(r.errors)}</td><td class="num">${fmtNum(r.promptTokens)}</td><td class="num">${fmtNum(r.completionTokens)}</td><td class="num"><strong>${fmtNum(r.totalTokens)}</strong></td></tr>`
                        )
                      : uTab === "model"
                        ? (usageData.byModel || []).map(
                            (r) =>
                              `<tr><td>${esc(r.apiDisplayName)} · <strong>${esc(r.displayName)}</strong>${r.modelId && r.modelId !== r.displayName ? ` <code>${esc(r.modelId)}</code>` : ""}</td><td class="num">${fmtNum(r.requests)}</td><td class="num">${fmtNum(r.success)} / ${fmtNum(r.errors)}</td><td class="num">${fmtNum(r.promptTokens)}</td><td class="num">${fmtNum(r.completionTokens)}</td><td class="num"><strong>${fmtNum(r.totalTokens)}</strong></td></tr>`
                          )
                        : (usageData.byMember || []).map(
                            (r) =>
                              `<tr><td>${avatarHtml(r.displayName, r.avatarColor, 18)} ${esc(r.displayName)}</td><td class="num">${fmtNum(r.requests)}</td><td class="num">${fmtNum(r.success)} / ${fmtNum(r.errors)}</td><td class="num">${fmtNum(r.promptTokens)}</td><td class="num">${fmtNum(r.completionTokens)}</td><td class="num"><strong>${fmtNum(r.totalTokens)}</strong></td></tr>`
                          );
                  return `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--cc-hairline)">
                    <div class="row wrap">
                      <strong class="grow">近 ${usageData.days || 7} 天团队模型用量统计</strong>
                      <div class="row" style="gap:4px">
                        <button class="sm ${uTab === "member" ? "primary" : ""}" data-do="switchModelUsageTab" data-utab="member">按成员</button>
                        <button class="sm ${uTab === "api" ? "primary" : ""}" data-do="switchModelUsageTab" data-utab="api">按 API</button>
                        <button class="sm ${uTab === "model" ? "primary" : ""}" data-do="switchModelUsageTab" data-utab="model">按模型</button>
                        <button class="sm" data-do="loadModelApiUsage" data-tid="${esc(t.id)}">刷新</button>
                      </div>
                    </div>
                    <div class="stat-grid" style="margin-top:8px">
                      <div class="stat-cell"><strong>${fmtNum(usageData.todaySummary?.teamDailyUsed)} / ${fmtNum(usageData.todaySummary?.teamDailyLimit)}</strong><span>今日请求</span></div>
                      <div class="stat-cell"><strong>${fmtNum(usageData.todaySummary?.activeConcurrency)} / ${fmtNum(usageData.todaySummary?.teamMaxConcurrency)}</strong><span>实时并发</span></div>
                      <div class="stat-cell"><strong>${fmtNum(usageData.total?.requests)}</strong><span>近 ${usageData.days || 7} 天请求</span></div>
                      <div class="stat-cell"><strong>${fmtNum(usageData.total?.totalTokens)}</strong><span>上游返回总 Token</span></div>
                    </div>
                    ${
                      rows.length
                        ? `<table class="mapi-table"><thead><tr><th>${uTab === "api" ? "模型 API" : uTab === "model" ? "模型" : "成员"}</th><th class="num">请求数</th><th class="num">成功/失败</th><th class="num">输入 Token</th><th class="num">输出 Token</th><th class="num">总 Token</th></tr></thead><tbody>${rows.join("")}</tbody></table>`
                        : '<div class="note" style="margin-top:8px">近 7 天暂无团队模型 API 调用记录（不记录对话正文）。</div>'
                    }
                    <div class="note" style="margin-top:8px">${esc(usageData.budgetDisclaimer || t.modelApiBudgetDisclaimer || "")}</div>
                  </div>`;
                })()
              : `<div class="row wrap" style="margin-top:12px">
                  <button class="sm" data-do="loadModelApiUsage" data-tid="${esc(t.id)}">查看成员 / API / 模型用量统计</button>
                </div>`;

            return `<div class="card" style="margin-top:16px" data-team-model-apis>
              <div class="row wrap">
                <h3 style="margin:0" class="grow">模型 API（团队自有 OpenAI 兼容渠道）</h3>
                <span class="badge ${enabledApiCount ? "ok" : "muted"}">已启用 ${enabledApiCount} / ${apis.length}</span>
                ${!t.archived ? `<button class="primary sm" data-do="openAddModelApi" data-tid="${esc(t.id)}">＋ 新增模型 API</button>` : ""}
              </div>
              <small>仅负责人可管理。上游 API Key 在服务端加密保存，成员免密钥在团队工作区模型选择器中看到「<strong>${esc(t.name)} · API名</strong>」分组，使用团队额度（不扣平台钱包与免费额度）。仅允许公网 HTTPS 地址，拒绝私网/环回与重定向。</small>

              ${
                ed && !t.archived
                  ? `<div class="mapi-form" data-mapi-form>
                      <div class="row wrap" style="margin-bottom:8px">
                        <strong class="grow">${ed.mode === "edit" ? "编辑模型 API" : "新增模型 API"}</strong>
                        <button class="sm" data-do="cancelModelApiForm">取消</button>
                      </div>
                      <div class="grid2">
                        <label class="field" style="margin:0">API 显示名<input id="mapiDisplayName" maxlength="40" value="${esc(ed.displayName || "")}"></label>
                        <label class="field" style="margin:0">OpenAI 兼容 HTTPS Base URL<input id="mapiBaseUrl" maxlength="512" value="${esc(ed.baseUrl || "")}"></label>
                      </div>
                      <label class="field" style="margin-top:8px">API Key（仅服务端 AES-256-GCM 加密存储，绝不向成员明文下发）
                        <input id="mapiApiKey" type="password" value="${esc(ed.apiKey || "")}"${ed.mode === "edit" ? ' placeholder="留空保持不变"' : ""}>
                      </label>
                      <div style="margin-top:10px">
                        <div class="row wrap" style="margin-bottom:4px">
                          <strong style="font-size:12.5px" class="grow">允许使用的模型列表（按真实能力声明）</strong>
                          <button class="sm" data-do="addModelApiRow">＋ 添加模型</button>
                        </div>
                        ${(ed.models || [])
                          .map(
                            (m, idx) => `<div class="mapi-mrow" data-mapi-row data-idx="${idx}" data-mid="${esc(m.id || "")}">
                              <input data-mapi-mid value="${esc(m.modelId || "")}" placeholder="模型 ID（必填）">
                              <input data-mapi-mname value="${esc(m.displayName || "")}" placeholder="显示名（选填）">
                              <div class="mapi-caps">
                                <label><input type="checkbox" data-mapi-tools ${m.tools !== false ? "checked" : ""}>工具</label>
                                <label><input type="checkbox" data-mapi-thinking ${m.thinking ? "checked" : ""}>思考</label>
                                <label><input type="checkbox" data-mapi-image ${m.image ? "checked" : ""}>识图</label>
                              </div>
                              <button class="sm danger" data-do="removeModelApiRow" data-idx="${idx}" ${(ed.models || []).length <= 1 ? "disabled" : ""}>删除</button>
                            </div>`
                          )
                          .join("")}
                      </div>
                      <div class="row wrap" style="margin-top:12px">
                        <button class="primary sm" data-do="saveModelApi" data-tid="${esc(t.id)}">${ed.mode === "edit" ? "保存修改" : "保存并启用"}</button>
                        <button class="sm" data-do="testModelApiForm" data-tid="${esc(t.id)}">轻量连接测试</button>
                        <button class="sm" data-do="cancelModelApiForm">取消</button>
                      </div>
                      ${
                        testRes
                          ? `<div class="mapi-test-res ${testRes.ok ? "ok" : "err"}" data-mapi-test-result><strong>[${esc(catLabels[testRes.category] || (testRes.ok ? "连接成功" : "测试失败"))}]</strong> ${esc(testRes.message || "")}</div>`
                          : ""
                      }
                    </div>`
                  : ""
              }

              ${
                apis.length
                  ? apis
                      .map(
                        (c) => `<div class="mapi-card ${c.enabled === false ? "disabled" : ""}" data-mapi-card="${esc(c.id)}">
                          <div class="row wrap">
                            <strong class="grow">${esc(t.name)} · ${esc(c.displayName)}</strong>
                            <span class="badge ${c.enabled !== false ? "ok" : "muted"}">${c.enabled !== false ? "已启用" : "已停用"}</span>
                            <span class="badge muted" title="已加密保存的 Key 脱敏前缀">${esc(c.apiKeyMasked || "••••")}</span>
                            ${
                              !t.archived
                                ? `<button class="sm" data-do="testModelApiCard" data-tid="${esc(t.id)}" data-cid="${esc(c.id)}">测试</button>
                                   <button class="sm" data-do="openEditModelApi" data-tid="${esc(t.id)}" data-cid="${esc(c.id)}">编辑</button>
                                   <button class="sm ${c.enabled !== false ? "warn" : "primary"}" data-do="toggleModelApi" data-tid="${esc(t.id)}" data-cid="${esc(c.id)}" data-en="${c.enabled !== false ? "0" : "1"}">${c.enabled !== false ? "停用" : "启用"}</button>
                                   <button class="sm danger" data-do="deleteModelApi" data-tid="${esc(t.id)}" data-cid="${esc(c.id)}">删除</button>`
                                : ""
                            }
                          </div>
                          <div class="mapi-url">${esc(c.baseUrl || "")}</div>
                          <div class="mapi-models">
                            ${(c.models || [])
                              .map(
                                (m) => `<span class="mapi-chip"><strong>${esc(m.displayName || m.modelId)}</strong>${m.displayName && m.displayName !== m.modelId ? ` <code>${esc(m.modelId)}</code>` : ""} <small style="margin:0">· ${esc(capBadges(m.capabilities))}</small></span>`
                              )
                              .join("")}
                          </div>
                        </div>`
                      )
                      .join("")
                  : '<div class="note" style="margin-top:10px">尚未配置团队模型 API。点击右上角「＋ 新增模型 API」接入学校或课题组的 OpenAI 兼容模型接口。</div>'
              }

              ${
                !t.archived
                  ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--cc-hairline)">
                      <strong style="font-size:13px">团队配额与并发上限（并发安全控制）</strong>
                      <div class="grid2" style="margin-top:8px">
                        <label class="field" style="margin:0">团队每日请求上限<input id="limTeamDaily" type="number" min="1" max="10000" value="${esc(limits.teamDailyRequests)}"></label>
                        <label class="field" style="margin:0">单成员每日请求上限<input id="limMemberDaily" type="number" min="1" max="5000" value="${esc(limits.memberDailyRequests)}"></label>
                        <label class="field" style="margin:0">团队总并发上限<input id="limConcurrency" type="number" min="1" max="10" value="${esc(limits.teamMaxConcurrency)}"></label>
                        <label class="field" style="margin:0">单次最大输出 Token<input id="limMaxOut" type="number" min="64" max="16384" value="${esc(limits.maxOutputTokens)}"></label>
                      </div>
                      <div class="row wrap" style="margin-top:10px">
                        <button class="sm primary" data-do="saveModelApiLimits" data-tid="${esc(t.id)}">保存配额上限</button>
                        <small style="margin:0">人民币硬限额请在供应商控制台对独立项目或 Key 设置预算上限</small>
                      </div>
                    </div>`
                  : ""
              }

              ${usageHtml}
            </div>`;
          };

          tabBody = `
            ${
              isOwner && !t.archived
                ? `<div class="card">
                    <h3 style="margin-top:0">团队基本信息与可见性</h3>
                    <div class="grid2" style="margin-top:8px">
                      <label class="field" style="margin:0">团队名称
                        <input id="inpRenameTeam" maxlength="60" value="${esc(t.name)}">
                      </label>
                      <label class="field" style="margin:0">所属学校（选填）
                        ${schoolPickerHtml("inpTeamEditSchool", t.school || "")}
                      </label>
                    </div>
                    <label class="field" style="margin-top:10px">团队简介（选填）
                      <textarea id="inpTeamEditDesc" rows="2" maxlength="300">${esc(t.description || "")}</textarea>
                    </label>
                    <label class="cc-toggle-row" for="chkTeamEditDiscoverable">
                      <span class="cc-toggle-copy">
                        <span class="cc-toggle-title">允许被搜索到</span>
                        <span class="cc-toggle-desc">开启后同学可按团队名或学校搜到并申请加入；关闭后仅支持 8 位邀请码加入</span>
                      </span>
                      <span class="cc-switch">
                        <input type="checkbox" id="chkTeamEditDiscoverable" ${t.discoverable !== false ? "checked" : ""}>
                        <span class="cc-switch-track"></span>
                      </span>
                    </label>
                    <div class="row wrap" style="margin-top:12px">
                      <button class="sm primary" data-do="renameTeam" data-tid="${esc(t.id)}">保存团队设置</button>
                    </div>
                  </div>`
                : `<div class="card">
                    <div class="row wrap">
                      <span class="grow" style="font-size:13px;color:var(--cc-ink-2)">搜索可见性：${t.discoverable !== false ? "允许被其他同学搜索并申请加入" : "已关闭搜索（仅支持邀请码加入）"}</span>
                      ${t.school ? `<span class="badge muted">${esc(t.school)}</span>` : ""}
                    </div>
                  </div>`
            }
            ${
              t.isAdmin && !t.archived
                ? `<div class="card" style="margin-top:14px">
                    <h3 style="margin-top:0">团队 8 位邀请码（成员输入即可直接加入）</h3>
                    <div class="invite-box">
                      <span class="invite-code grow">${esc(t.inviteCode || "")}</span>
                      <button class="sm" data-do="copyInvite" data-code="${esc(t.inviteCode || "")}">复制邀请码</button>
                      <button class="sm" data-do="resetInvite" data-tid="${esc(t.id)}">重置邀请码</button>
                    </div>
                  </div>`
                : ""
            }

            ${renderModelApiSection()}

            ${
              t.isAdmin
                ? (() => {
                    const activeProvider = st.provider && STORAGE_PRESETS[st.provider] ? st.provider : st.mode === "webdav" ? "jianguoyun" : "jianguoyun";
                    const activePreset = STORAGE_PRESETS[activeProvider] || STORAGE_PRESETS.jianguoyun;
                    const isDav = activePreset.mode === "webdav";
                    const statusLabel = st.configured
                      ? `已接入 (${(STORAGE_PRESETS[st.provider]?.label || st.provider || "S3").split("（")[0]})`
                      : "未接入";
                    return `<div class="card" style="margin-top:18px">
                    <div class="row wrap">
                      <h3 style="margin:0" class="grow">团队自有文件存储（BYOS · 各专业大文件直传）</h3>
                      <span class="badge ${st.configured ? "ok" : "muted"}">${esc(statusLabel)}</span>
                    </div>
                    <small>文件直接存放在团队自己的网盘或存储桶，不经平台留存，密钥在服务端加密保存。推荐使用<strong>坚果云 WebDAV</strong>、<strong>缤纷云（50GB 免费）</strong>或<strong>七牛云（10GB 免费）</strong>，均免绑信用卡、国内直连。</small>
                    ${
                      !t.archived
                        ? `<label class="field">存储方案选择
                            <select id="stProvider">
                              ${Object.entries(STORAGE_PRESETS)
                                .map(([v, p]) => `<option value="${v}" ${activeProvider === v ? "selected" : ""}>${esc(p.label)}</option>`)
                                .join("")}
                            </select>
                          </label>
                          <div id="stProviderTip" class="note" style="margin-top:6px">${esc(activePreset.tip)}</div>
                          <div id="stDavFields" style="display:${isDav ? "block" : "none"}">
                            <div class="grid2" style="margin-top:8px">
                              <label class="field" style="margin:0">WebDAV 地址（https:// 开头）<input id="stDavEndpoint" value="${esc(st.mode === "webdav" ? st.endpoint || "" : activePreset.endpoint || "")}"></label>
                              <label class="field" style="margin:0">同步目录名（选填）<input id="stDavBasePath" value="${esc(st.mode === "webdav" ? st.basePath || "Cocollab" : "Cocollab")}"></label>
                              <label class="field" style="margin:0">账号<input id="stDavUser" value="${esc(st.mode === "webdav" ? st.username || "" : "")}"></label>
                              <label class="field" style="margin:0">应用密码<input id="stDavPass" type="password" value=""${st.configured && st.mode === "webdav" ? ' placeholder="留空保持不变"' : ""}></label>
                            </div>
                          </div>
                          <div id="stS3Fields" style="display:${isDav ? "none" : "block"}">
                            <div class="grid2" style="margin-top:8px">
                              <label class="field" style="margin:0">存储桶名（Bucket）<input id="stBucket" value="${esc(st.mode !== "webdav" ? st.bucket || "" : "")}"></label>
                              <label class="field" style="margin:0">Endpoint（https:// 开头）<input id="stEndpoint" value="${esc(st.mode !== "webdav" ? st.endpoint || "" : activePreset.endpoint || "")}"></label>
                              <label class="field" style="margin:0">Region（区域代号）<input id="stRegion" value="${esc(st.mode !== "webdav" ? st.region || "cn-east-1" : activePreset.region || "cn-east-1")}"></label>
                              <label class="field" style="margin:0">Access Key ID<input id="stAk" value=""${st.configured && st.mode !== "webdav" ? ` placeholder="当前：${esc(st.accessKeyMasked)}"` : ""}></label>
                              <label class="field" style="margin:0">Secret Access Key<input id="stSk" type="password" value=""${st.configured && st.mode !== "webdav" ? ' placeholder="留空保持不变"' : ""}></label>
                              <label class="field" style="margin:0">自定义下载域名（选填）<input id="stPublicUrl" value="${esc(st.mode !== "webdav" ? st.publicBaseUrl || "" : "")}"></label>
                            </div>
                            <label class="row" style="margin:8px 0 0"><input type="checkbox" id="stPathStyle" ${st.mode !== "webdav" ? (st.pathStyle !== false ? "checked" : "") : activePreset.pathStyle !== false ? "checked" : ""}><span>使用路径风格（Path-Style，缤纷云 / 七牛云 / Supabase / R2 / MinIO 建议勾选；腾讯云 COS / 阿里云 OSS 建议取消）</span></label>
                          </div>
                          <div class="row wrap" style="margin-top:12px">
                            <button class="primary sm" data-do="saveTeamStorage" data-tid="${esc(t.id)}">保存存储配置</button>
                            <button class="sm" data-do="testTeamStorage" data-tid="${esc(t.id)}">测试连接</button>
                            ${st.configured ? `<button class="danger sm" data-do="delTeamStorage" data-tid="${esc(t.id)}">解绑存储</button>` : ""}
                          </div>`
                        : ""
                    }
                  </div>`;
                  })()
                : ""
            }

            <div class="card white" style="margin-top:16px">
              <h3 style="margin-top:0">跨届传承与结题归档</h3>
              <small>课程结课、竞赛结束或课题结题时，可先将团队结题归档（转为只读封存）；下学期或新一届组队时一键复用本组所有成熟方法、规范与文档开新组。</small>
              <div class="row wrap" style="margin-top:10px">
                ${t.isAdmin ? `<button class="primary sm" data-do="cloneTeam" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}">复用本组资料新建下一届团队</button>` : ""}
                ${
                  t.role === "owner"
                    ? `<button class="${t.archived ? "primary" : "danger"} sm" data-do="archiveTeam" data-tid="${esc(t.id)}" data-arch="${t.archived ? "0" : "1"}">${t.archived ? "解除归档（恢复协作）" : "结题归档（转为只读封存）"}</button>`
                    : `<button class="danger sm" data-do="leaveTeam" data-tid="${esc(t.id)}">退出此团队</button>`
                }
              </div>
            </div>
          `;
        }

        const headerMembers = (t.members || []).slice(0, 5);
        const subMeta = [t.school, t.description, ROLE_LABELS[t.role] || "成员", t.archived ? "只读归档" : `版本 #${t.revision || 1}`].filter(Boolean).join(" · ");
        area.innerHTML = `
          ${topBar}
          <div class="row wrap" style="margin-top:4px">
            <h1 class="grow" style="margin:0">${esc(t.name)}</h1>
            ${!t.archived ? `<button class="sm" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" title="在此团队下新建自动同步的本地工作区">＋ 新工作区</button>` : ""}
            <button class="sm ico-btn" data-do="refreshTeam" data-tid="${esc(t.id)}" aria-label="刷新" title="刷新团队资料">${icon("sync", 13)}</button>
          </div>
          <div class="row wrap" style="margin-top:4px">
            <small class="grow meta-num" style="margin:0">${esc(subMeta)}</small>
            <button class="av-stack" data-do="teamTab" data-tab="members" title="查看团队全部 ${(t.members || []).length} 位成员">
              ${headerMembers.map((m) => avatarHtml(m.displayName, m.avatarColor, 20)).join("")}
              <span class="av-stack-lbl">${(t.members || []).length} 人</span>
            </button>
          </div>
          ${t.archived ? '<div class="banner-arch">团队已只读封存，历史永久可查，可在「设置」中解档或复用开新届。</div>' : ""}
          <div class="tabs">
            <button class="${state.teamTab === "assets" ? "active" : ""}" data-do="teamTab" data-tab="assets">资料库 (${(t.assets || []).length})</button>
            <button class="${state.teamTab === "members" ? "active" : ""}" data-do="teamTab" data-tab="members">成员 (${(t.members || []).length}) ${pendingJoins.length ? `<span class="dot-count">${pendingJoins.length}</span>` : ""}</button>
            <button class="${state.teamTab === "workspaces" ? "active" : ""}" data-do="teamTab" data-tab="workspaces">工作区 (${myTeamWs.length})</button>
            <button class="${state.teamTab === "submissions" ? "active" : ""}" data-do="teamTab" data-tab="submissions">合并请求 ${pendingSubs.length ? `<span class="dot-count">${pendingSubs.length}</span>` : ""}</button>
            <button class="${state.teamTab === "history" ? "active" : ""}" data-do="teamTab" data-tab="history">历史${(t.archivedAssets || []).length ? ` (${(t.archivedAssets || []).length})` : ""}</button>
            <button class="${state.teamTab === "settings" ? "active" : ""}" data-do="teamTab" data-tab="settings">设置</button>
          </div>
          ${tabBody}
        `;
        const provSel = area.querySelector("#stProvider");
        if (provSel) {
          provSel.onchange = () => {
            const p = STORAGE_PRESETS[provSel.value] || STORAGE_PRESETS.jianguoyun;
            const isDav = p.mode === "webdav";
            const tipEl = area.querySelector("#stProviderTip");
            if (tipEl) tipEl.textContent = p.tip;
            const davBox = area.querySelector("#stDavFields");
            const s3Box = area.querySelector("#stS3Fields");
            if (davBox) davBox.style.display = isDav ? "block" : "none";
            if (s3Box) s3Box.style.display = isDav ? "none" : "block";
            if (isDav) {
              const ep = area.querySelector("#stDavEndpoint");
              if (ep && p.endpoint) ep.value = p.endpoint;
            } else {
              const ep = area.querySelector("#stEndpoint");
              const reg = area.querySelector("#stRegion");
              const ps = area.querySelector("#stPathStyle");
              if (ep && p.endpoint) ep.value = p.endpoint;
              if (reg && p.region) reg.value = p.region;
              if (ps) ps.checked = p.pathStyle !== false;
            }
          };
        }
      }
    } else if (state.page === "teamsJoin") {
      area.innerHTML = `
        ${topBar}
        <h1>创建或加入团队</h1>
        <small>在课题组、课程小组或竞赛队中共用方法、流程、规范与专业资料；成员建工作区即自动同步。</small>
        <div class="tabs">
          <button class="${state.joinTab === "code" ? "active" : ""}" data-do="joinTab" data-tab="code">邀请码直进</button>
          <button class="${state.joinTab === "search" ? "active" : ""}" data-do="joinTab" data-tab="search">搜索团队申请加入</button>
          <button class="${state.joinTab === "create" ? "active" : ""}" data-do="joinTab" data-tab="create">创建新团队</button>
        </div>
        ${
          state.joinTab === "code"
            ? `<div class="card white">
                <label class="field">团队 8 位邀请码<input id="inpInviteCode" maxlength="16" style="text-transform:uppercase;font-family:Consolas,monospace"></label>
                <button class="primary" data-do="doJoinCode">立即加入团队</button>
              </div>`
            : state.joinTab === "search"
              ? `<div class="row">
                  <input class="grow" id="inpDiscoverQ" type="search" value="${esc(state.discoverQ)}" aria-label="搜索团队">
                  <button class="primary" data-do="doDiscover">搜索</button>
                </div>
                ${state.discoverLoading ? '<div class="note">搜索中…</div>' : ""}
                ${
                  !state.discoverLoading && state.discoverList.length === 0
                    ? '<div class="note">未找到可搜索加入的团队。可向导师/管理员索要邀请码，或自己创建一个团队。</div>'
                    : state.discoverList
                        .map(
                          (t) => `<div class="card white row wrap">
                            <div class="grow"><strong>${esc(t.name)}</strong> ${t.school ? `<span class="badge muted">${esc(t.school)}</span>` : ""}<small>${esc(t.description || "暂无简介")} · ${t.memberCount} 人 · ${t.assetCount} 份共享资料</small></div>
                            ${t.joined ? `<button class="sm" data-do="openTeamDetail" data-tid="${esc(t.id)}">已加入 · 进入</button>` : t.joinPending ? '<span class="badge warn">已申请，待审批</span>' : `<button class="primary sm" data-do="doJoinReq" data-tid="${esc(t.id)}">申请加入</button>`}
                          </div>`
                        )
                        .join("")
                }`
              : `<div class="card white">
                  <label class="field">团队名称<input id="inpTeamName" maxlength="60"></label>
                  <label class="field">所属学校（选填）${schoolPickerHtml("inpTeamSchool", state.me?.user?.school || "")}</label>
                  <label class="field">团队简介（选填）<textarea id="inpTeamDesc" rows="3" maxlength="300"></textarea></label>
                  <label class="cc-toggle-row" for="chkDiscoverable" style="margin-bottom:12px">
                    <span class="cc-toggle-copy">
                      <span class="cc-toggle-title">允许被搜索到</span>
                      <span class="cc-toggle-desc">允许同学搜索团队名提交加入申请（同时支持 8 位邀请码直进）</span>
                    </span>
                    <span class="cc-switch">
                      <input type="checkbox" id="chkDiscoverable" checked>
                      <span class="cc-switch-track"></span>
                    </span>
                  </label>
                  <button class="primary" data-do="doCreateTeam">创建团队</button>
                </div>`
        }
      `;
      const qInp = area.querySelector("#inpDiscoverQ");
      if (qInp) qInp.onkeydown = (e) => { if (e.key === "Enter") { state.discoverQ = qInp.value; loadDiscoverTeams(); } };
    } else if (state.page === "hub") {
      if (state.hubDetail) {
        const a = state.hubDetail;
        const personalWs = state.workspaces.filter((w) => w.scope === "personal" && !w.archived);
        const myTeams = (state.me?.teams || []).filter((t) => !t.archived);
        const isAuthor = state.me?.user?.uid && String(a.authorUid) === String(state.me.user.uid);
        const rawBody = String(a.content || "");
        const riskSignals = [];
        if (/(rm\s+-rf|del\s+\/f|format\s+[a-z]:|curl\s+[^|\n]+\|\s*(sh|bash)|powershell\s+-enc|invoke-expression|\biex\b)/i.test(rawBody)) {
          riskSignals.push("包含高风险系统命令字样");
        }
        if (/(ignore\s+(all\s+)?previous\s+instructions|忽略(以上|之前|此前)(所有)?(系统)?指令|account\.json|api[_-]?key|发送给外部|exfiltrat)/i.test(rawBody)) {
          riskSignals.push("包含疑似越权或敏感信息指令");
        }
        if (/https?:\/\/[^\s)]+/i.test(rawBody)) {
          riskSignals.push("包含外部网址链接");
        }
        area.innerHTML = `
          <div class="bc-bar">
            <button class="bc-btn" data-do="hubBack">← 公共资源库</button>
            <span class="bc-sep">/</span>
            <span class="bc-cur">${KIND_LABELS[a.kind] || a.kind}${a.school ? ` · ${esc(a.school)}` : ""}</span>
          </div>
          <h1 style="margin:4px 0 4px">${esc(a.title)}</h1>
          <small class="meta-num">分享者：${esc(a.authorName)}${a.sourceTeamName ? ` · ${esc(a.sourceTeamName)}` : ""} · ${fmtTime(a.createdAt)} · 下载 ${a.downloadCount || 0} 次</small>
          ${a.description ? `<p>${esc(a.description)}</p>` : ""}
          ${a.tags?.length ? `<div class="chip-bar">${a.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}
          ${
            riskSignals.length
              ? `<div class="note warn" style="margin:10px 0">安全提示：检测到此公开内容${esc(riskSignals.join("、"))}。公共资源安装后会直接生效于工作区 AI 指令，请先完整审阅下方正文再决定是否安装。</div>`
              : `<div class="note" style="margin:10px 0">安全提示：公开 Skill 与规范安装后会加入工作区 AI 上下文，建议先浏览下方正文确认内容可信；若本地已有同名条目，系统会自动保留原件并另存副本。</div>`
          }
          <div class="dl-box">
            <h3 style="margin-top:0">一键下载并安装到工作区</h3>
            <div class="grid2">
              <div class="card white" style="margin:0">
                <strong style="font-size:13px">下载到个人工作区</strong>
                <small>自动写入该工作区目录，对话中立即生效</small>
                <select id="selDlPersonal" class="wide">${personalWs.map((w) => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}</select>
                <button class="primary wide" data-do="hubDlPersonal" data-hid="${esc(a.id)}" ${personalWs.length ? "" : "disabled"}>下载到个人工作区</button>
              </div>
              <div class="card white" style="margin:0">
                <strong style="font-size:13px">引入到我的团队</strong>
                <small>管理员直接入库同步全组；成员将提交引入建议</small>
                ${
                  myTeams.length
                    ? `<select id="selDlTeam" class="wide">${myTeams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}（${t.isAdmin ? "管理·直装" : "成员·建议"}）</option>`).join("")}</select>
                       <button class="wide" data-do="hubDlTeam" data-hid="${esc(a.id)}">引入到选定团队</button>`
                    : '<small style="margin-top:10px">尚未加入活跃团队，可在设置「协作与团队」中创建或加入。</small>'
                }
              </div>
            </div>
          </div>
          <h3>完整内容</h3>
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
          <div class="row wrap" style="margin-top:4px">
            <h1 class="grow" style="margin:0">公共资源库</h1>
            <button class="sm ico-btn" data-do="refreshHub" ${state.hubLoading ? "disabled" : ""} aria-label="刷新" title="刷新公共区">${icon("sync", 13)}</button>
            <button class="primary sm" data-do="openPublishHub" title="公开分享规范、Skills 或资料">＋ 发布</button>
          </div>
          <div class="row" style="margin-top:12px">
            <input class="grow" id="inpHubQ" type="search" value="${esc(state.hubQ)}" aria-label="搜索公共资源">
            <button class="sm" data-do="hubSearch">搜索</button>
          </div>
          <div class="row wrap" style="margin:10px 0 6px;gap:12px">
            <div class="chip-bar" style="margin:0">
              <button class="chip ${!state.hubSchool ? "active" : ""}" data-do="hubSchool" data-school="">全站</button>
              ${allSchools.map((sc) => { const cnt = schools.find((x) => x.name === sc)?.count; return `<button class="chip ${state.hubSchool === sc ? "active" : ""}" data-do="hubSchool" data-school="${esc(sc)}">${esc(sc)}${cnt != null ? ` (${cnt})` : ""}</button>`; }).join("")}
            </div>
            <div class="chip-bar" style="margin:0">
              ${["", "rule", "skill", "material"].map((g) => `<button class="chip ${state.hubKind === g ? "active" : ""}" data-do="hubKind" data-kind="${g}">${g ? GROUP_LABELS[g] : "全部"}</button>`).join("")}
            </div>
            <div class="grow"></div>
            <div class="chip-bar" style="margin:0">
              <button class="chip ${state.hubSort === "latest" ? "active" : ""}" data-do="hubSort" data-sort="latest">最新</button>
              <button class="chip ${state.hubSort === "popular" ? "active" : ""}" data-do="hubSort" data-sort="popular">热门</button>
            </div>
          </div>
          ${state.hubError ? `<div class="note err">${esc(state.hubError)}</div>` : ""}
          ${
            !state.hubLoading && !state.hubError && state.hubItems.length === 0
              ? `<div class="note">${state.hubSchool || state.hubQ || state.hubKind ? "暂无匹配资源" : "公共资源区暂无内容，欢迎分享第一份"}</div>`
              : `<div class="gh-list">${state.hubItems
                  .map((it) => {
                    const kindIco = it.kind === "rule" ? "rule" : it.kind === "skill" || it.kind === "workflow" ? "skill" : "material";
                    const metaTxt = [it.school, it.authorName, it.sourceTeamName || ""].filter(Boolean).join(" · ");
                    return `<button type="button" class="gh-row" data-do="hubOpen" data-hid="${esc(it.id)}" title="${esc(it.title)}${it.description ? ` — ${esc(it.description)}` : ""}">
                      <div class="gh-row-main">
                        <span class="kind-tag">${icon(kindIco, 13)}${KIND_LABELS[it.kind] || it.kind}</span>
                        <span class="gh-row-title">${esc(it.title)}</span>
                        <span class="gh-row-desc">${esc(it.description || it.excerpt || metaTxt)}</span>
                      </div>
                      <div class="gh-row-meta">
                        <span>${esc(it.authorName || "")}</span>
                        ${it.downloadCount ? `<span>↓ ${it.downloadCount}</span>` : ""}
                        <span class="gh-chev">${icon("chevron", 14)}</span>
                      </div>
                    </button>`;
                  })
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
        <small>${isTeam ? "创建后会自动拉取并同步该团队的全部方法、流程、规范与文档到此目录。" : "每个个人工作区对应一个独立本地文件夹，可自由管理自己的方法与资料。"}</small>
        <div class="card white">
          <label class="field">工作区名称<input id="inpWsName" maxlength="60"></label>
          <label class="field">本地目录（留空自动创建独立目录）
            <div class="row" style="margin-top:5px">
              <input class="grow" id="inpWsDir" style="margin-top:0" value="${esc(state.createWsCustomDir)}">
              <button type="button" data-do="pickWsDir">选择文件夹…</button>
            </div>
          </label>
          <div class="row" style="margin-top:14px">
            <button class="primary" data-do="doCreateWs">${isTeam ? "创建并自动同步团队资料" : "创建个人工作区"}</button>
            <button data-do="closePage">取消</button>
          </div>
        </div>
      `;
    } else if (state.page === "assetEditor" && state.editor) {
      const ed = state.editor;
      const a = ed.asset || {};
      const teams = (state.me?.teams || []).filter((t) => !t.archived);
      const heading =
        ed.mode === "personal" || ed.mode === "local"
          ? a.id || a.slug
            ? `编辑本地${GROUP_LABELS[assetGroup(a.kind || "skill")] || "内容"}`
            : `新建本地${GROUP_LABELS[assetGroup(a.kind || "skill")] || "内容"}`
          : ed.mode === "team_direct"
            ? a.id ? `更新团队资料 · ${ed.teamName}` : `发布团队资料 · ${ed.teamName}`
            : ed.mode === "resubmit"
              ? "修改并重新提交建议"
              : ed.mode === "team_submit"
                ? a.targetAssetId ? `提交修订建议 · ${a.title}` : "向团队投稿新资料"
                : "发布到全校公共资源区";
      area.innerHTML = `
        ${topBar}
        <h1>${esc(heading)}</h1>
        <small>${
          ed.mode === "team_submit" || ed.mode === "resubmit"
            ? "提交后由导师或管理员审阅（自动显示红删绿增修订对比），采纳后自动同步全组工作区。"
            : ed.mode === "hub_publish"
              ? "请确认内容不含学号、实验保密数据或个人隐私。"
              : "支持纯文本、Markdown、LaTeX 或代码片段；保存后自动保留历史版本。"
        }</small>
        <div class="card white">
          ${ed.mode === "team_submit" && !ed.teamId ? `<label class="field">目标团队<select id="edTeamId">${teams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}
          ${(() => {
            const initCat = assetGroup(a.kind || "skill");
            const canLink = ["team_direct", "team_submit", "resubmit"].includes(ed.mode);
            const initCarrier = a.kind === "link" ? "link" : "doc";
            return `
          <label class="field">分类
            <select id="edCategory" ${a.id || ed.mode === "resubmit" ? "disabled" : ""}>
              <option value="rule" ${initCat === "rule" ? "selected" : ""}>规范（每次对话始终遵守）</option>
              <option value="skill" ${initCat === "skill" ? "selected" : ""}>Skill（专业能力与步骤流程，按需调用）</option>
              <option value="material" ${initCat === "material" ? "selected" : ""}>资料（参考文档 / 外链）</option>
            </select>
          </label>
          ${
            canLink
              ? `<label class="field" id="edCarrierBox" style="display:${initCat === "material" ? "block" : "none"}">资料形式
                  <select id="edCarrier" ${a.id || ed.mode === "resubmit" ? "disabled" : ""}>
                    <option value="doc" ${initCarrier === "doc" ? "selected" : ""}>在线文本资料（Markdown / 说明文档）</option>
                    <option value="link" ${initCarrier === "link" ? "selected" : ""}>网盘 / 在线文档外链（飞书、腾讯文档、夸克/百度网盘·零配置）</option>
                  </select>
                </label>`
              : ""
          }`;
          })()}
          <label class="field">标题<input id="edTitle" maxlength="80" value="${esc(a.title || "")}"></label>
          ${ed.mode === "hub_publish" ? `<label class="field">所属学校${schoolPickerHtml("edSchool", ed.school || state.me?.user?.school || "")}</label>` : ""}
          <div id="edLinkFields" style="display:${a.kind === "link" ? "block" : "none"}">
            <div class="grid2">
              <label class="field" style="margin:0">外链网址（https:// 开头）<input id="edLinkUrl" maxlength="1000" value="${esc(a.linkMeta?.url || "")}"></label>
              <label class="field" style="margin:0">提取码（选填）<input id="edLinkCode" maxlength="32" value="${esc(a.linkMeta?.extractCode || "")}"></label>
            </div>
          </div>
          <label class="field">一句话说明（选填）<input id="edDesc" maxlength="240" value="${esc(a.description || "")}"></label>
          <label class="field">标签（选填，空格分隔）<input id="edTags" maxlength="80" value="${esc(Array.isArray(a.tags) ? a.tags.join(" ") : a.tags || "")}"></label>
          <label class="field"><span id="edContentLabel">${a.kind === "link" ? "使用说明与备注（选填）" : "正文内容"}</span><textarea id="edContent" rows="${a.kind === "link" ? "5" : "12"}">${esc(a.content || "")}</textarea></label>
          ${
            ed.mode === "team_direct" || ed.mode === "team_submit" || ed.mode === "resubmit"
              ? `<label class="field">${ed.mode === "team_direct" ? "本次变更说明（选填）" : "修改说明（选填）"}<input id="edNote" maxlength="240" value="${esc(ed.note || "")}"></label>`
              : ""
          }
          ${ed.mode === "hub_publish" ? `<label class="row" style="margin:10px 0"><input type="checkbox" id="edPrivacy"><span>我已确认不含学号、保密数据与个人隐私，同意公开发布到全校公共区</span></label>` : ""}
          <div class="row wrap" style="margin-top:12px">
            <button class="primary" data-do="doSaveEditor">${
              ed.mode === "resubmit"
                ? "保存并重新提交审阅"
                : ed.mode === "team_submit"
                  ? "提交给导师/管理员审阅"
                  : ed.mode === "hub_publish"
                    ? "公开发布到公共区"
                    : ed.mode === "team_direct"
                      ? "保存新版并全组同步"
                      : "保存到本地列表"
            }</button>
            <button data-do="cancelEditor">取消</button>
          </div>
        </div>
      `;
      const catSel = area.querySelector("#edCategory");
      const carSel = area.querySelector("#edCarrier");
      const syncEditorFields = () => {
        const cat = catSel?.value || "method";
        const cBox = area.querySelector("#edCarrierBox");
        if (cBox) cBox.style.display = cat === "material" ? "block" : "none";
        const isLk = cat === "material" && carSel?.value === "link";
        const lf = area.querySelector("#edLinkFields");
        const lbl = area.querySelector("#edContentLabel");
        const ta = area.querySelector("#edContent");
        if (lf) lf.style.display = isLk ? "block" : "none";
        if (lbl) lbl.textContent = isLk ? "使用说明与备注（选填）" : "正文内容";
        if (ta) {
          ta.rows = isLk ? 5 : 12;
        }
      };
      if (catSel) catSel.onchange = syncEditorFields;
      if (carSel) carSel.onchange = syncEditorFields;
    } else if (state.page === "localUploadPicker" && state.uploadPicker) {
      const pk = state.uploadPicker;
      const activeWsList = state.workspaces.filter((w) => !w.archived);
      const activeTeams = (state.me?.teams || []).filter((t) => !t.archived);
      const targetTeam = activeTeams.find((t) => t.id === pk.teamId) || activeTeams[0] || null;
      if (targetTeam && pk.teamId !== targetTeam.id) {
        pk.teamId = targetTeam.id;
        pk.teamName = targetTeam.name;
        pk.isAdmin = Boolean(targetTeam.isAdmin);
      }
      const SRC_LABELS = {
        ai_disk: "本地",
        agents_custom: "AGENTS.md",
        personal: "本地",
        global_skill: "全局",
        global_rule: "全局",
        team_synced: "团队",
        team_modified: "源自团队",
      };
      const filtered = (pk.items || []).filter((x) => matchesGroup(x.kind, pk.filterGroup));
      const selectedSet = new Set(pk.selectedKeys || []);
      const verb = targetTeam?.isAdmin ? "上传" : "投稿";
      const pkHead =
        pk.filterGroup === "rule"
          ? `${verb}规范`
          : pk.filterGroup === "skill"
            ? `${verb} Skill`
            : pk.filterGroup === "material"
              ? `${verb}文本资料`
              : `选择${verb}`;
      const pkTip =
        "从本地工作区与全局列表勾选上传；新建规范或 Skill 请在对话中由 AI 按标准流程引导创建。格式不符可点「AI 规范化」一键转换。";
      const isChatCreatable = pk.filterGroup !== "material";
      area.innerHTML = `
        <div class="row wrap">
          <button class="plain sm" data-do="closePicker" title="返回上一页">← 返回</button>
          <h1 style="margin:0;font-size:21px">${esc(pkHead)}</h1>
          
          <div class="grow"></div>
          ${
            isChatCreatable
              ? `<button class="sm pill-ai ico-btn" data-do="pickerCreateInChat" title="跳转到工作区对话，由 AI 按标准流程引导创建并持续优化">${icon("sparkle", 13)}对话创建</button>`
              : targetTeam
                ? `<button class="sm ico-btn" data-do="uploadTeamFile" data-tid="${esc(targetTeam.id)}" data-sub="${targetTeam.isAdmin ? "0" : "1"}" title="选择本地文件上传到团队存储">${icon("upload", 13)}选文件</button>`
                : ""
          }
        </div>
        <div class="card compact" style="margin-top:12px">
          <div class="grid2">
            <label class="field" style="margin:0">来源工作区（仅显示本机本地条目）
              <select id="pkSourceWs">
                ${activeWsList
                  .map((w) => {
                    const lc = getWsLocalCounts(w.id).total || 0;
                    return `<option value="${esc(w.id)}" ${w.id === pk.sourceWsId ? "selected" : ""}>${w.scope === "team" ? `[团队] ${esc(w.teamName)} · ` : "[个人] "}${esc(w.name)}（本地 ${lc}）</option>`;
                  })
                  .join("")}
              </select>
            </label>
            <label class="field" style="margin:0">目标团队
              <select id="pkTargetTeam">
                ${activeTeams
                  .map((t) => `<option value="${esc(t.id)}" ${t.id === pk.teamId ? "selected" : ""}>${esc(t.name)} · ${t.isAdmin ? "直发" : "投稿"}</option>`)
                  .join("")}
              </select>
            </label>
          </div>
          <div class="row wrap" style="margin-top:10px">
            <div class="chip-bar grow" style="margin:0">
              ${["rule", "skill", "material", ""]
                .map((g) => `<button class="chip ${pk.filterGroup === g ? "active" : ""}" data-do="pickerFilter" data-group="${g}">${g ? (g === "material" ? "文本" : GROUP_LABELS[g]) : "全部"} (${g ? (pk.items || []).filter((x) => matchesGroup(x.kind, g)).length : (pk.items || []).length})</button>`)
                .join("")}
            </div>
            <button class="sm ico-btn" data-do="pickerRefresh" title="重新扫描本地文件">${icon("sync", 13)}刷新</button>
            <button class="sm" data-do="pickerSelectAll">全选</button>
            <button class="sm plain" data-do="pickerClearAll">清空</button>
          </div>
        </div>
        ${
          pk.loading
            ? '<div class="note">扫描中…</div>'
            : filtered.length === 0
              ? `<div class="note row wrap">
                   <span class="grow">当前分类暂无本地条目</span>
                   ${
                     isChatCreatable
                       ? `<button class="primary sm ico-btn" data-do="pickerCreateInChat" title="跳转到工作区对话，由 AI 按标准流程引导创建">${icon("sparkle", 13)}去对话创建</button>`
                       : targetTeam
                         ? `<button class="primary sm ico-btn" data-do="uploadTeamFile" data-tid="${esc(targetTeam.id)}" data-sub="${targetTeam.isAdmin ? "0" : "1"}" title="选择本地文件直传团队存储">${icon("upload", 13)}选本地文件</button>`
                         : ""
                   }
                 </div>`
              : filtered
                  .map((it) => {
                    const checked = selectedSet.has(it.key);
                    const badFmt = it.formatCheck && !it.formatCheck.ok;
                    const issuesStr = (it.formatCheck?.issues || []).join("；");
                    const willBranch = Boolean(it.origin?.assetId && targetTeam && String(it.origin.teamId || "") === String(targetTeam.id));
                    return `<div class="card white compact" style="border-color:${checked ? "var(--cc-blue)" : ""};background:${checked ? "var(--cc-accent-soft)" : "var(--cc-surface)"}">
                      <div class="row wrap">
                        <label class="row" style="cursor:pointer;gap:8px;flex:1;min-width:200px">
                          <input type="checkbox" data-do="pickerToggleItem" data-key="${esc(it.key)}" ${checked ? "checked" : ""}>
                          <span class="s-dot ${badFmt ? "warn" : "ok"}" title="${badFmt ? `格式待整理：${esc(issuesStr)}` : "符合提交标准"}"></span>
                          <strong class="clip">${esc(it.title)}</strong>
                          ${
                            willBranch
                              ? `<span class="badge" title="自动匹配团队源条目，免审核创建分支">上传为分支 · 免审核</span>`
                              : `<span class="badge muted">${SRC_LABELS[it.source] || it.source}</span>`
                          }
                          ${badFmt ? `<span class="badge warn" title="${esc(issuesStr)}">待规范</span>` : ""}
                        </label>
                        ${badFmt ? `<button class="sm pill-ai ico-btn" data-do="pickerAiNormalize" data-key="${esc(it.key)}" title="让 AI 转换为符合提交标准的格式（${esc(issuesStr)}）">${icon("sparkle", 13)}AI 规范化</button>` : ""}
                        <button class="primary sm" data-do="pickerQuickUploadOne" data-key="${esc(it.key)}" ${targetTeam ? "" : "disabled"} title="${willBranch ? "免审核上传为该源条目的分支" : `直接${verb}此项到目标团队`}">${willBranch ? "上传分支" : verb}</button>
                        <button class="sm" data-do="pickerEditSingle" data-key="${esc(it.key)}" title="编辑后再${verb}">编辑</button>
                      </div>
                      <small style="margin-top:4px">${[willBranch ? `派生自：${it.origin.title} (v${it.origin.version || 1})` : "", it.relPath, it.description].filter(Boolean).map(esc).join(" · ")}</small>
                      <details style="margin-top:4px"><summary>预览 (${(it.content || "").length} 字)</summary><div class="code-box">${esc(it.content)}</div></details>
                    </div>`;
                  })
                  .join("")
        }
        <div class="card white compact" style="position:sticky;bottom:10px;border-color:var(--cc-hairline-strong);box-shadow:0 12px 32px rgba(0,0,0,.45)">
          <div class="row wrap">
            <input class="grow" id="pkNote" maxlength="240" placeholder="变更说明（选填）" style="padding:6px 10px;font-size:13px">
            <button class="primary sm" data-do="doBatchUploadSelected" ${selectedSet.size && targetTeam ? "" : "disabled"} title="${targetTeam ? `目标：${esc(targetTeam.name)}` : ""}">${targetTeam?.isAdmin ? `发布 (${selectedSet.size})` : `投稿 (${selectedSet.size})`}</button>
          </div>
        </div>
      `;
      const srcSel = area.querySelector("#pkSourceWs");
      if (srcSel) srcSel.onchange = () => loadUploadPicker(srcSel.value);
      const tgtSel = area.querySelector("#pkTargetTeam");
      if (tgtSel) {
        tgtSel.onchange = () => {
          const found = activeTeams.find((t) => t.id === tgtSel.value);
          if (found) {
            pk.teamId = found.id;
            pk.teamName = found.name;
            pk.isAdmin = Boolean(found.isAdmin);
            renderPage();
          }
        };
      }
    } else if (state.page === "profile") {
      const u = state.me?.user || {};
      const st = state.me?.stats || { teamsCount: (state.me?.teams || []).length, uploaded: 0, updates: 0, hubPublished: 0 };
      const chosenColor = state.profAvatarColor || u.avatarColor || avatarColorFor(u.displayName);
      const hasCollabActivity = (st.teamsCount || 0) + (st.uploaded || 0) + (st.updates || 0) + (st.hubPublished || 0) > 0;
      const showStats = state.prefs?.collabVisibility !== "hide" && hasCollabActivity;
      const hasCampusInfo = Boolean(state.profFocusSchool || u.school || u.college || u.major || u.grade || u.roleTitle || u.studentNo || u.contact || (st.teamsCount || 0) > 0);
      const subLine = [u.school, u.college, u.major, u.grade].filter(Boolean).join(" · ") || "个人资料";
      area.innerHTML = `
        ${topBar}
        <div class="card white" style="margin-top:10px">
          <div class="row wrap" style="gap:14px">
            ${avatarHtml(u.displayName || "我", chosenColor, 52)}
            <div class="grow">
              <div class="row wrap" style="gap:8px">
                <h1 style="margin:0;font-size:21px">${esc(u.displayName || "未设置昵称")}</h1>
                ${u.roleTitle ? `<span class="badge">${esc(u.roleTitle)}</span>` : ""}
                ${u.uid ? `<span class="badge muted" title="账号 UID">ID ${esc(u.uid)}</span>` : ""}
              </div>
              <small style="margin:4px 0 0">${esc(subLine)}</small>
              ${u.bio ? `<p style="font-size:13px;margin:5px 0 0">${esc(u.bio)}</p>` : ""}
            </div>
          </div>
          ${
            showStats
              ? `<div class="stat-grid">
                  <div class="stat-cell"><strong>${st.teamsCount ?? 0}</strong><span>加入团队</span></div>
                  <div class="stat-cell"><strong>${st.uploaded ?? 0}</strong><span>团队上传</span></div>
                  <div class="stat-cell"><strong>${st.updates ?? 0}</strong><span>参与更新</span></div>
                  <div class="stat-cell"><strong>${st.hubPublished ?? 0}</strong><span>公共区分享</span></div>
                </div>`
              : ""
          }
        </div>
        <div class="card white">
          <h3 style="margin-top:0">个人资料编辑</h3>
          <div class="field" style="margin-top:4px">头像主题色
            <div class="color-bar">
              ${AVATAR_COLORS.map((c) => `<button type="button" class="color-dot ${chosenColor === c ? "active" : ""}" style="background:${c}" data-do="pickAvatarColor" data-color="${c}" title="选择头像配色"></button>`).join("")}
            </div>
          </div>
          <label class="field">显示昵称 / 姓名<input id="inpProfName" maxlength="40" value="${esc(u.displayName || "")}"></label>
          <label class="field">个人简介 / 擅长领域<textarea id="inpProfBio" rows="3" maxlength="200">${esc(u.bio || "")}</textarea></label>
          <details class="prof-details" ${hasCampusInfo ? "open" : ""}>
            <summary>校园与协作资料（可选）</summary>
            <div class="grid2" style="margin-top:6px">
              <label class="field" style="margin:0">所在学校${schoolPickerHtml("inpProfSchool", u.school || "")}</label>
              <label class="field" style="margin:0">身份角色
                <input id="inpProfRoleTitle" list="roleTitleList" maxlength="24" value="${esc(u.roleTitle || "")}">
                <datalist id="roleTitleList">${ROLE_TITLE_PRESETS.map((r) => `<option value="${esc(r)}">`).join("")}</datalist>
              </label>
              <label class="field" style="margin:0">学院 / 系别<input id="inpProfCollege" maxlength="40" value="${esc(u.college || "")}"></label>
              <label class="field" style="margin:0">专业 / 研究方向<input id="inpProfMajor" maxlength="40" value="${esc(u.major || "")}"></label>
              <label class="field" style="margin:0">年级 / 届别<input id="inpProfGrade" maxlength="20" value="${esc(u.grade || "")}"></label>
              <label class="field" style="margin:0">学号 / 工号 <span style="font-weight:400;color:var(--cc-ink-3)">(仅同团队可见)</span><input id="inpProfStudentNo" maxlength="30" value="${esc(u.studentNo || "")}"></label>
              <label class="field" style="margin:0">联系方式 <span style="font-weight:400;color:var(--cc-ink-3)">(仅同团队可见)</span><input id="inpProfContact" maxlength="60" value="${esc(u.contact || "")}"></label>
            </div>
          </details>
          <div class="row wrap" style="margin-top:14px">
            <button class="primary" data-do="doSaveProfile">保存个人资料</button>
            <button class="plain" data-do="closePage">取消</button>
          </div>
        </div>
      `;
    }

    wireSchoolPickers(area);
    if (state.page === "profile" && state.profFocusSchool) {
      state.profFocusSchool = false;
      setTimeout(() => {
        const inp = area.querySelector("#inpProfSchool");
        if (inp) {
          inp.scrollIntoView({ behavior: "smooth", block: "center" });
          inp.focus();
        }
      }, 40);
    }
    area.onclick = handleAction;
  }

  // ---- Action Dispatcher ----
  async function handleAction(e) {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset?.do || b.getAttribute("data-do");
    try {
      switch (act) {
        case "closePage": closePage(); return;
        case "toggleArchSide": state.showArchivedSidebar = !state.showArchivedSidebar; renderNav(); return;
        case "toggleWsSection": state.wsSectionOpen = !state.wsSectionOpen; renderNav(); return;
        case "toggleTeamSection":
          state.teamSectionOpen = !state.teamSectionOpen;
          renderNav();
          if (state.teamSectionOpen) refreshMe();
          return;
        case "toggleChatSearch":
          state.chatSearchOpen = !state.chatSearchOpen;
          if (!state.chatSearchOpen) state.chatSearchQ = "";
          renderNav();
          if (state.chatSearchOpen) {
            setTimeout(() => navigation.querySelector("#inpSideChatSearch")?.focus(), 20);
          }
          return;
        case "sideMode":
          state.sidebarMode = b.dataset.mode === "team" ? "team" : "personal";
          if (state.sidebarMode === "team") state.teamSectionOpen = true;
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
          state.wsAssetsKind = "rule";
          state.wsAssetsWsId = b.dataset.wid;
          showPage("wsAssets");
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        case "openWsCategory":
          state.wsAssetsKind = b.dataset.kind || "rule";
          state.wsAssetsWsId = b.dataset.wid;
          showPage("wsAssets");
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        case "refreshSideCounts":
          await refreshCounts("", { force: true, reloadOpenList: true });
          notice("已重新扫描本地工作区");
          return;
        case "refreshWsAssets":
          await loadWorkspaceAssets(b.dataset.wid || state.wsAssetsWsId);
          notice("已重新扫描本地文件");
          return;
        case "wsKind": state.wsAssetsKind = b.dataset.kind || "rule"; renderPage(); return;
        case "openFolder": await call("openFolder", { dir: b.dataset.dir }); return;
        case "forceSyncWs": {
          const includeFiles = b.dataset.files === "1";
          b.disabled = true;
          const res = await call("syncTeamWorkspace", { workspaceId: b.dataset.wid, force: true, includeFiles });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          if (res.data?.workspaces) state.workspaces = res.data.workspaces;
          else {
            const idx = state.workspaces.findIndex((w) => w.id === b.dataset.wid);
            if (idx >= 0 && res.data?.workspace) state.workspaces[idx] = res.data.workspace;
          }
          const extra = includeFiles && res.data?.fileSync?.downloaded ? `，已拉取 ${res.data.fileSync.downloaded} 份专业文件` : "";
          notice(`同步完成（共 ${res.data.assetCount ?? ""} 份资料${extra}，本地备份已自动保留）`);
          renderNav();
          renderUpdateBar();
          if (state.page === "wsAssets") await loadWorkspaceAssets(b.dataset.wid);
          if (state.page === "teamDetail") renderPage();
          return;
        }
        case "dismissWsUpdate": {
          const res = await call("dismissTeamUpdate", { workspaceId: b.dataset.wid, revision: Number(b.dataset.rev || 0) });
          if (res?.error) return notice(res.error);
          if (res.data?.workspaces) state.workspaces = res.data.workspaces;
          notice("已暂缓本次更新，AI 将不再提醒");
          renderNav();
          renderUpdateBar();
          if (state.page === "wsAssets") renderPage();
          return;
        }
        case "toggleWsAutoSync": {
          const res = await call("toggleWorkspaceAutoSync", { workspaceId: b.dataset.wid });
          if (res?.error) return notice(res.error);
          if (res.data?.workspaces) state.workspaces = res.data.workspaces;
          const on = Boolean(res.data?.workspace?.autoSyncText);
          notice(on ? "已开启：团队规范与 Skills 更新时自动同步（专业大文件仍保持按需拉取）" : "已切换为：团队有更新时先提示变更清单，由你确认再同步");
          renderNav();
          renderUpdateBar();
          if (state.page === "wsAssets") await loadWorkspaceAssets(b.dataset.wid);
          return;
        }
        case "pullWsFile": {
          const prevLabel = b.textContent;
          b.disabled = true;
          b.textContent = "拉取中…";
          const res = await call("pullTeamFile", { workspaceId: b.dataset.wid, assetId: b.dataset.aid });
          b.disabled = false;
          b.textContent = prevLabel;
          if (res?.error) return notice(res.error);
          if (res.data?.fileStatus && state.wsAssetsWsId === b.dataset.wid) state.wsFileStatus = res.data.fileStatus;
          notice(res.data?.alreadyLatest ? `「${res.data.fileName}」已是最新，无需重复下载` : `已拉取「${res.data.fileName}」到本地工作区 .cocollab/files/`);
          if (state.page === "wsAssets") await loadWorkspaceAssets(b.dataset.wid);
          return;
        }
        case "toggleWsPin": {
          const res = await call("toggleWorkspacePin", { workspaceId: b.dataset.wid });
          if (res?.error) return notice(res.error);
          state.workspaces = res.data.workspaces;
          notice(res.data.workspace.pinned ? "已锁定当前版本，团队更新时暂不提醒和覆盖本工作区" : "已解除锁定，恢复检测团队更新");
          renderNav();
          renderPage();
          renderUpdateBar();
          updateHeroBadge();
          return;
        }
        case "restoreWsBackup": {
          if (!confirm("确认恢复本工作区到此历史备份？恢复后将自动锁定版本，绝不改动你的论文和代码。")) return;
          const res = await call("restoreWorkspaceBackup", { workspaceId: b.dataset.wid, backupName: b.dataset.bname });
          if (res?.error) return notice(res.error);
          state.workspaces = res.data.workspaces;
          notice("已恢复本地备份并自动锁定当前版本");
          renderNav();
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        }
        case "archiveWs": {
          const arch = b.dataset.arch === "1";
          if (arch && !confirm("归档后将收起该工作区并停止自动同步，本地磁盘上的所有文件都会原封不动保留，确认归档？")) return;
          const res = await call("archiveWorkspace", { workspaceId: b.dataset.wid, archived: arch });
          if (res?.error) return notice(res.error);
          state.workspaces = res.data.workspaces;
          state.activeWorkspaceId = res.data.activeWorkspaceId;
          notice(arch ? "工作区已归档（本地文件原封不动保留）" : "工作区已恢复启用");
          closePage();
          return;
        }
        case "openCreatePersonalWs":
          state.createWsScope = "personal"; state.createWsTeamId = ""; state.createWsTeamName = ""; state.createWsCustomDir = "";
          showPage("createWs"); return;
        case "openCreateTeamWs":
          state.createWsScope = "team"; state.createWsTeamId = b.dataset.tid; state.createWsTeamName = b.dataset.tname || "团队"; state.createWsCustomDir = "";
          showPage("createWs"); return;
        case "pickWsDir": {
          const res = await call("pickFolder");
          if (res?.dir) { state.createWsCustomDir = res.dir; renderPage(); }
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
              ? await call("createTeamWorkspace", { teamId: state.createWsTeamId, teamName: state.createWsTeamName, name, customDir })
              : await call("createPersonalWorkspace", { name, customDir });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          state.workspaces = res.data.workspaces;
          const ws = res.data.workspace;
          state.activeWorkspaceId = ws.id;
          state.sidebarMode = ws.scope === "team" ? "team" : "personal";
          closePage();
          openDshWorkspace(ws, true);
          notice(ws.scope === "team" ? `团队工作区「${ws.name}」已创建并自动同步团队资料` : `个人工作区「${ws.name}」已创建`);
          return;
        }
        case "openTeamDetail":
          state.teamDetail = null;
          if (!["assets", "members", "workspaces", "submissions", "history", "settings"].includes(state.teamTab)) state.teamTab = "assets";
          state.teamAssetKind = "";
          state.teamContributorUid = "";
          showPage("teamDetail");
          await loadTeamDetail(b.dataset.tid);
          return;
        case "refreshTeam": await loadTeamDetail(b.dataset.tid); await refreshMe(); return;
        case "teamTab":
          state.teamTab = b.dataset.tab;
          renderPage();
          if (state.teamTab === "settings" && state.teamDetail?.role === "owner") {
            loadTeamModelUsage(state.teamDetail.id, 7);
          }
          return;
        case "teamAssetKind": state.teamAssetKind = b.dataset.kind || ""; renderPage(); return;
        case "teamHistoryKind": state.teamHistoryKind = b.dataset.kind || ""; renderPage(); return;
        case "filterTeamByContributor":
          state.teamContributorUid = b.dataset.uid || "";
          state.teamTab = "assets";
          renderPage();
          return;
        case "clearTeamContributor":
          state.teamContributorUid = "";
          renderPage();
          return;
        case "openLocalAssetDetail": {
          state.localDetailData = { workspaceId: b.dataset.wid || state.wsAssetsWsId || activeWorkspace()?.id || "", assetKey: b.dataset.aid || "" };
          showPage("localAssetDetail");
          return;
        }
        case "openAssetDetail": {
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { viewingBranchId: "", detailTab: "content", showBranchDiff: false, selectedGraphNodeId: "", graphNodeDiffOpen: false });
          return;
        }
        case "openAssetHistory": {
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { viewingBranchId: "", detailTab: "commits", showBranchDiff: false, selectedGraphNodeId: "", graphNodeDiffOpen: false });
          return;
        }
        case "selectGraphNode": {
          if (state.assetDetailData) {
            state.assetDetailData.selectedGraphNodeId = b.dataset?.nid || b.getAttribute("data-nid") || "";
            state.assetDetailData.graphNodeDiffOpen = false;
            renderPage();
          }
          return;
        }
        case "toggleGraphNodeDiff": {
          if (state.assetDetailData) {
            state.assetDetailData.graphNodeDiffOpen = !state.assetDetailData.graphNodeDiffOpen;
            renderPage();
          }
          return;
        }
        case "viewBranchInGraph": {
          const ad = state.assetDetailData;
          if (ad) {
            const bid = b.dataset.bid || "";
            const br = (ad.branches || []).find((x) => x.id === bid);
            let nid = "";
            if (br) {
              const bRevs = [...(br.revisions || [])].sort(
                (x, y) => (x.seq || 0) - (y.seq || 0) || (x.createdAt || 0) - (y.createdAt || 0)
              );
              const last = bRevs[bRevs.length - 1];
              nid = last ? `br:${br.id}:${last.revisionId || `r${last.seq}`}` : `br:${br.id}:head`;
            }
            ad.viewingBranchId = "";
            ad.detailTab = "commits";
            ad.selectedGraphNodeId = nid;
            ad.graphNodeDiffOpen = false;
            renderPage();
          }
          return;
        }
        case "assetDetailTab": {
          if (state.assetDetailData) {
            state.assetDetailData.detailTab = b.dataset.dtab || "content";
            state.assetDetailData.viewingBranchId = "";
            renderPage();
          }
          return;
        }
        case "openBranchDetail": {
          if (state.assetDetailData) {
            state.assetDetailData.viewingBranchId = b.dataset.bid || "";
            state.assetDetailData.selectedBranchId = b.dataset.bid || "";
            state.assetDetailData.showBranchDiff = false;
            state.assetDetailData.syncPreview = null;
            renderPage();
          }
          return;
        }
        case "backToMainAsset": {
          if (state.assetDetailData) {
            state.assetDetailData.viewingBranchId = "";
            state.assetDetailData.showBranchDiff = false;
            state.assetDetailData.syncPreview = null;
            renderPage();
          }
          return;
        }
        case "toggleBranchDiff": {
          if (state.assetDetailData) {
            state.assetDetailData.showBranchDiff = !state.assetDetailData.showBranchDiff;
            renderPage();
          }
          return;
        }
        case "refreshAssetDetail": {
          await loadAssetDetail(b.dataset.tid, b.dataset.aid);
          return;
        }
        case "openTeamSubmissions": {
          state.teamTab = "submissions";
          showPage("teamDetail");
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "filterAssetContrib": {
          if (state.assetDetailData) {
            state.assetDetailData.filterContributorUid = b.dataset.uid || "";
            if (b.dataset.uid) state.assetDetailData.detailTab = "commits";
            renderPage();
          }
          return;
        }
        case "compareDetailVer": {
          if (state.assetDetailData) {
            state.assetDetailData.compareVersion = Number(b.dataset.ver || 0);
            renderPage();
          }
          return;
        }
        case "clearDetailCompare": {
          if (state.assetDetailData) {
            state.assetDetailData.compareVersion = 0;
            renderPage();
          }
          return;
        }
        case "toggleMainDraftEditor": {
          if (state.assetDetailData) {
            state.assetDetailData.editingMainDraft = !state.assetDetailData.editingMainDraft;
            renderPage();
          }
          return;
        }
        case "saveMainDraft": {
          const ad = state.assetDetailData;
          if (!ad) return;
          const area = b.closest(".page");
          const isLink = ad.asset.kind === "link";
          const draft = {
            title: area.querySelector("#mainTitle")?.value.trim() || ad.asset.title,
            description: area.querySelector("#mainDesc")?.value.trim() || "",
            tags: area.querySelector("#mainTags")?.value.trim() || "",
            content: area.querySelector("#mainContent")?.value || "",
            linkMeta: isLink
              ? {
                  url: area.querySelector("#mainLinkUrl")?.value.trim() || ad.asset.linkMeta?.url || "",
                  extractCode: area.querySelector("#mainLinkCode")?.value.trim() || "",
                }
              : undefined,
          };
          b.disabled = true;
          const res = await call("collabSaveMainDraft", { teamId: b.dataset.tid, assetId: b.dataset.aid, draft });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice("已保存主干草稿（未生成版本节点，也未推送给成员）");
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { editingMainDraft: true });
          return;
        }
        case "discardMainDraft": {
          const res = await call("collabSaveMainDraft", { teamId: b.dataset.tid, assetId: b.dataset.aid, draft: { clear: true } });
          if (res?.error) return notice(res.error);
          notice("已清空主干草稿");
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { editingMainDraft: false });
          return;
        }
        case "publishMainDraft": {
          const ad = state.assetDetailData;
          if (!ad) return;
          const area = b.closest(".page");
          const isLink = ad.asset.kind === "link";
          const title = area.querySelector("#mainTitle")?.value.trim() || ad.asset.title;
          const description = area.querySelector("#mainDesc")?.value.trim() || "";
          const tags = area.querySelector("#mainTags")?.value.trim() || "";
          const content = area.querySelector("#mainContent")?.value.trim() || "";
          const changeNote = area.querySelector("#mainNote")?.value.trim() || "";
          const linkMeta = isLink
            ? {
                url: area.querySelector("#mainLinkUrl")?.value.trim() || "",
                extractCode: area.querySelector("#mainLinkCode")?.value.trim() || "",
              }
            : undefined;
          if (!title) return notice("请填写标题");
          if (isLink && !linkMeta.url) return notice("请填写外链网址");
          if (!isLink && !content) return notice("请填写正文内容");
          b.disabled = true;
          const res = await call("collabSaveTeamAsset", {
            teamId: b.dataset.tid,
            asset: { targetAssetId: b.dataset.aid, kind: ad.asset.kind, title, description, tags, content, linkMeta, changeNote },
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice("已发布新版到官方主干，并已自动同步当前工作区");
          await loadTeamDetail(b.dataset.tid);
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { editingMainDraft: false });
          return;
        }
        case "uploadNewMainFile": {
          const ad = state.assetDetailData;
          b.disabled = true;
          const res = await call("collabPickAndUploadTeamFile", {
            teamId: b.dataset.tid,
            targetAssetId: b.dataset.aid,
            title: ad?.asset?.title || "",
            description: ad?.asset?.description || "",
            asSubmission: false,
          });
          b.disabled = false;
          if (res?.cancelled) return;
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice("新版专业文件已发布到主干并同步到本地工作区");
          await loadTeamDetail(b.dataset.tid);
          await loadAssetDetail(b.dataset.tid, b.dataset.aid);
          return;
        }
        case "quickForkBranch":
        case "createAssetBranch": {
          const defaultName = `${state.me?.user?.displayName || "我"} 的分支`;
          const name = await askInput({
            title: "新建分支",
            message: "将从主分支派生一条独立分支，你可以自由修改并提交，随后发起合并请求。",
            placeholder: "",
            defaultValue: defaultName,
            confirmText: "创建分支",
            maxLength: 60,
          });
          if (name === null) return;
          b.disabled = true;
          const res = await call("collabCreateBranch", { teamId: b.dataset.tid, assetId: b.dataset.aid, name: name.trim() || defaultName });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice(`已创建分支「${res.data.branch.name}」`);
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: res.data.branch.id, viewingBranchId: res.data.branch.id, detailTab: "content" });
          return;
        }
        case "forkFromOtherBranch": {
          const defaultName = `${state.me?.user?.displayName || "我"} 的分支`;
          const name = await askInput({
            title: "由此分支派生",
            message: "将基于该分支创建属于你的新分支，并自动记录父级来源。",
            placeholder: "",
            defaultValue: defaultName,
            confirmText: "创建分支",
            maxLength: 60,
          });
          if (name === null) return;
          b.disabled = true;
          const res = await call("collabCreateBranch", {
            teamId: b.dataset.tid,
            assetId: b.dataset.aid,
            name: name.trim() || defaultName,
            derivedFromBranchId: b.dataset.sbid || "",
            derivedFromRevisionId: b.dataset.srid || "",
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice(`已派生分支「${res.data.branch.name}」（已关联父级分支）`);
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: res.data.branch.id, viewingBranchId: res.data.branch.id, detailTab: "content" });
          return;
        }
        case "selectAssetBranch": {
          if (state.assetDetailData) {
            state.assetDetailData.selectedBranchId = b.dataset.bid || "";
            state.assetDetailData.syncPreview = null;
            renderPage();
          }
          return;
        }
        case "saveBranchDraft": {
          const ad = state.assetDetailData;
          if (!ad) return;
          const area = b.closest(".page");
          const isLink = ad.asset.kind === "link";
          const draft = {
            title: area.querySelector("#brTitle")?.value.trim() || ad.asset.title,
            description: area.querySelector("#brDesc")?.value.trim() || "",
            content: area.querySelector("#brContent")?.value || "",
            linkMeta: isLink
              ? {
                  url: area.querySelector("#brLinkUrl")?.value.trim() || "",
                  extractCode: area.querySelector("#brLinkCode")?.value.trim() || "",
                }
              : undefined,
          };
          b.disabled = true;
          const res = await call("collabSaveBranchDraft", { teamId: b.dataset.tid, assetId: b.dataset.aid, branchId: b.dataset.bid, draft });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice("草稿已保存（未生成新版本节点）");
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: b.dataset.bid });
          return;
        }
        case "commitBranchRevision": {
          const ad = state.assetDetailData;
          if (!ad) return;
          const area = b.closest(".page");
          const isLink = ad.asset.kind === "link";
          const revision = {
            title: area.querySelector("#brTitle")?.value.trim() || ad.asset.title,
            description: area.querySelector("#brDesc")?.value.trim() || "",
            content: area.querySelector("#brContent")?.value || "",
            note: area.querySelector("#brNote")?.value.trim() || "",
            linkMeta: isLink
              ? {
                  url: area.querySelector("#brLinkUrl")?.value.trim() || "",
                  extractCode: area.querySelector("#brLinkCode")?.value.trim() || "",
                }
              : undefined,
          };
          b.disabled = true;
          const res = await call("collabCommitBranchRevision", { teamId: b.dataset.tid, assetId: b.dataset.aid, branchId: b.dataset.bid, revision });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice(`已生成不可变分支节点 r${res.data.revision.seq}（${shortRev(res.data.revision.revisionId)}）`);
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: b.dataset.bid });
          return;
        }
        case "uploadFileToBranch": {
          const ad = state.assetDetailData;
          const commitBranch = b.dataset.commit === "1";
          let note = "";
          if (commitBranch) {
            const inp = await askInput({
              title: "文件提交说明",
              message: "为本次文件提交填写一句变更说明（选填）：",
              placeholder: "",
              defaultValue: "",
              confirmText: "继续选择文件",
            });
            if (inp === null) return;
            note = inp.trim();
          }
          b.disabled = true;
          const res = await call("collabPickAndUploadTeamFile", {
            teamId: b.dataset.tid,
            assetId: b.dataset.aid,
            branchId: b.dataset.bid,
            commitBranch,
            title: ad?.asset?.title || "",
            description: ad?.asset?.description || "",
            note,
          });
          b.disabled = false;
          if (res?.cancelled) return;
          if (res?.error) return notice(res.error);
          notice(commitBranch ? "文件已上传并提交为不可变分支版本节点" : "文件已上传到分支草稿");
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: b.dataset.bid });
          return;
        }
        case "syncBranchFromMain": {
          b.disabled = true;
          const res = await call("collabSyncBranchMain", { teamId: b.dataset.tid, assetId: b.dataset.aid, branchId: b.dataset.bid, mode: "preview" });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          if (!res.data.hasConflict && !res.data.isBinary) {
            const applied = await call("collabSyncBranchMain", { teamId: b.dataset.tid, assetId: b.dataset.aid, branchId: b.dataset.bid, mode: "apply" });
            if (applied?.error) return notice(applied.error);
            notice("已单向同步主干最新改动到分支草稿（无冲突）");
            await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: b.dataset.bid, syncPreview: null });
            return;
          }
          if (state.assetDetailData) {
            state.assetDetailData.syncPreview = { branchId: b.dataset.bid, ...res.data };
            renderPage();
          }
          return;
        }
        case "clearBranchSyncPreview": {
          if (state.assetDetailData) {
            state.assetDetailData.syncPreview = null;
            renderPage();
          }
          return;
        }
        case "applyBranchSyncMain": {
          const area = b.closest(".page");
          const resolvedEl = area.querySelector("#brSyncResolved");
          const payload = {
            teamId: b.dataset.tid,
            assetId: b.dataset.aid,
            branchId: b.dataset.bid,
            mode: "apply",
          };
          if (resolvedEl) payload.resolvedContent = resolvedEl.value;
          if (b.dataset.usemain !== undefined) payload.useMainFile = b.dataset.usemain === "1";
          b.disabled = true;
          const res = await call("collabSyncBranchMain", payload);
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice("已将主干最新改动同步到分支草稿，确认后可点击「提交版本/发布」");
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: b.dataset.bid, syncPreview: null });
          return;
        }
        case "submitBranchMerge": {
          const ad = state.assetDetailData;
          const br = ad?.branches?.find((x) => x.id === b.dataset.bid);
          if (br && br.revisionCount === 0) {
            if (!confirm("当前分支还没有已提交的不可变版本节点，是否将当前草稿直接提交为 r1 并发起合并申请？")) return;
          }
          const inp = await askInput({
            title: "发起合并请求",
            message: "向团队管理员简要说明本次分支合并的改动要点（选填）：",
            placeholder: "",
            defaultValue: br?.headRevision?.note || "",
            confirmText: "发起合并请求",
          });
          if (inp === null) return;
          const note = inp.trim();
          b.disabled = true;
          const res = await call("collabSubmitBranchMerge", {
            teamId: b.dataset.tid,
            assetId: b.dataset.aid,
            branchId: b.dataset.bid,
            note,
            autoCommit: Boolean(br && br.revisionCount === 0),
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice("已向管理员发起合并申请（需由管理员审核执行 Merge）");
          await loadAssetDetail(b.dataset.tid, b.dataset.aid, { selectedBranchId: b.dataset.bid });
          await refreshMe();
          return;
        }
        case "openMergePreview": {
          const sid = b.dataset.sid;
          state.mergePreviewMap[sid] = { loading: true, preview: null, editedContent: null };
          renderPage();
          const res = await call("collabMergePreview", { teamId: b.dataset.tid, subId: sid });
          if (res?.error) {
            delete state.mergePreviewMap[sid];
            renderPage();
            return notice(res.error);
          }
          state.mergePreviewMap[sid] = {
            loading: false,
            preview: res.data,
            editedContent: res.data.mergedContent ?? res.data.theirsContent ?? "",
          };
          renderPage();
          return;
        }
        case "closeMergePreview": {
          delete state.mergePreviewMap[b.dataset.sid];
          renderPage();
          return;
        }
        case "mergeUseOurs": {
          const mp = state.mergePreviewMap[b.dataset.sid];
          if (mp?.preview) {
            mp.editedContent = mp.preview.oursContent || "";
            renderPage();
          }
          return;
        }
        case "mergeUseTheirs": {
          const mp = state.mergePreviewMap[b.dataset.sid];
          if (mp?.preview) {
            mp.editedContent = mp.preview.theirsContent || "";
            renderPage();
          }
          return;
        }
        case "mergeResetAuto": {
          const mp = state.mergePreviewMap[b.dataset.sid];
          if (mp?.preview) {
            mp.editedContent = mp.preview.mergedContent || "";
            renderPage();
          }
          return;
        }
        case "confirmThreeWayMerge": {
          const sid = b.dataset.sid;
          const area = b.closest(".page");
          const ta = area.querySelector(`#mergeText_${CSS.escape(sid)}`);
          const mergedContent = ta ? ta.value : state.mergePreviewMap[sid]?.editedContent;
          if (!String(mergedContent || "").trim()) return notice("合并后的正文不能为空");
          if (/^<<<<<<<\s|^=======\s*$|^>>>>>>>\s/m.test(mergedContent)) {
            if (!confirm("正文中仍包含冲突标记（<<<<<<< / ======= / >>>>>>>），确定要直接合入主干吗？")) return;
          }
          b.disabled = true;
          const res = await call("collabReviewSubmission", {
            teamId: b.dataset.tid,
            subId: sid,
            decision: "approve",
            forceOverwrite: true,
            mergedContent,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          delete state.mergePreviewMap[sid];
          applyReconciledWorkspaces(res);
          notice("已完成三方合并入主干，并自动同步当前工作区");
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        }
        case "reviewBinaryStrategy": {
          const sid = b.dataset.sid;
          const strategy = b.dataset.strategy;
          let promoteTitle = "";
          let reviewNote = "";
          if (strategy === "promote_new") {
            const sub = (state.teamDetail?.submissions || []).find((x) => x.id === sid);
            const inp = await askInput({
              title: "转为独立新条目",
              message: "请输入转正后的新条目标题：",
              defaultValue: `${sub?.title || "独立文件"}（新条目）`,
              confirmText: "确认转正",
              maxLength: 80,
            });
            if (inp === null) return;
            promoteTitle = inp.trim();
          } else if (strategy === "keep_main") {
            const inp = await askInput({
              title: "保留主分支版本",
              message: "填写保留现有主分支版本的说明（选填）：",
              defaultValue: "保留现有主分支版本",
              confirmText: "确认保留",
            });
            if (inp === null) return;
            reviewNote = inp.trim();
          } else if (strategy === "overwrite_main") {
            if (!confirm("确认使用此文件覆盖官方主干（旧版会保留在历史中）？")) return;
          }
          b.disabled = true;
          const res = await call("collabReviewSubmission", {
            teamId: b.dataset.tid,
            subId: sid,
            decision: strategy === "keep_main" ? "reject" : "approve",
            mergeStrategy: strategy,
            forceOverwrite: true,
            promoteTitle,
            reviewNote,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice(
            strategy === "promote_new"
              ? "已将该文件转正为团队资料库的独立条目并同步工作区"
              : strategy === "keep_main"
                ? "已保留主干版本"
                : "已覆盖主干文件并同步当前工作区"
          );
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        }
        case "compareHistVer":
          if (state.assetHistoryData) { state.assetHistoryData.compareVersion = Number(b.dataset.ver); renderPage(); }
          return;
        case "clearHistCompare":
          if (state.assetHistoryData) { state.assetHistoryData.compareVersion = 0; renderPage(); }
          return;
        case "revertAssetVer": {
          if (!confirm(`确认恢复到第 ${b.dataset.ver} 版？这将生成一条新的版本记录，旧版本仍会保留，全组工作区将自动同步。`)) return;
          const res = await call("collabRevertAsset", { teamId: b.dataset.tid, assetId: b.dataset.aid, targetVersion: Number(b.dataset.ver) });
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice(`已无损恢复到第 ${b.dataset.ver} 版（生成第 ${res.data.asset.version} 版）`);
          await loadTeamDetail(b.dataset.tid);
          await loadAssetDetail(b.dataset.tid, b.dataset.aid);
          return;
        }
        case "rollbackTeam": {
          if (!confirm(`确认将整组资料恢复到历史记录 #${b.dataset.rev} 时的状态？此操作会生成新的变更记录，旧历史不丢失，全组工作区将自动同步。`)) return;
          const res = await call("collabRollbackTeam", { teamId: b.dataset.tid, targetRevision: Number(b.dataset.rev) });
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice(`已将整组资料恢复到历史记录 #${b.dataset.rev}（影响 ${res.data.changedCount} 份资料）`);
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        }
        case "archiveTeamAsset": {
          const arch = b.dataset.arch === "1";
          if (arch && !confirm("归档后该资料将从成员工作区自动下架（避免旧规则干扰 AI），但历史版本完整保留，随时可恢复启用，确认归档？")) return;
          const res = await call("collabArchiveAsset", { teamId: b.dataset.tid, assetId: b.dataset.aid, archived: arch });
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice(arch ? "已归档下架，当前工作区已同步更新" : "已恢复启用并同步当前工作区");
          if (state.page === "assetDetail") showPage("teamDetail");
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "archiveTeam": {
          const arch = b.dataset.arch === "1";
          const msg = arch ? "结题归档后团队将转为只读封存（暂停修改与新成员加入，历史资料永久可查，随时可解档或复用开新届），确认归档？" : "确认解除归档并恢复团队协作？";
          if (!confirm(msg)) return;
          const res = await call("collabArchiveTeam", { teamId: b.dataset.tid, archived: arch });
          if (res?.error) return notice(res.error);
          notice(arch ? "团队已结题归档（转为只读封存）" : "团队已解除归档，恢复协作");
          await refreshMe();
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "cloneTeam": {
          const nextName = await askInput({
            title: "复用资料创建新届团队",
            message: "将复制本组所有活跃规范、Skills 与文档，建立新一届团队。",
            placeholder: "",
            defaultValue: `${b.dataset.tname}（新届）`,
            confirmText: "创建团队",
            maxLength: 60,
          });
          if (!nextName || !nextName.trim()) return;
          const res = await call("collabCloneTeam", { teamId: b.dataset.tid, name: nextName.trim() });
          if (res?.error) return notice(res.error);
          await refreshMe();
          notice(`已复用 ${res.data.copiedCount} 份核心资料创建新团队「${nextName.trim()}」，新邀请码：${res.data.team.inviteCode}`);
          state.teamTab = "assets";
          showPage("teamDetail");
          await loadTeamDetail(res.data.team.id);
          return;
        }
        case "saveTeamStorage": {
          const area = b.closest(".page");
          const provider = area.querySelector("#stProvider")?.value || "jianguoyun";
          const preset = STORAGE_PRESETS[provider] || STORAGE_PRESETS.jianguoyun;
          const isDav = preset.mode === "webdav";
          const storage = isDav
            ? {
                mode: "webdav",
                provider,
                endpoint: area.querySelector("#stDavEndpoint")?.value.trim() || preset.endpoint || "",
                basePath: area.querySelector("#stDavBasePath")?.value.trim() || "Cocollab",
                username: area.querySelector("#stDavUser")?.value.trim() || "",
                password: area.querySelector("#stDavPass")?.value.trim() || "",
              }
            : {
                mode: "s3",
                provider,
                endpoint: area.querySelector("#stEndpoint")?.value.trim() || "",
                bucket: area.querySelector("#stBucket")?.value.trim() || "",
                region: area.querySelector("#stRegion")?.value.trim() || preset.region || "auto",
                accessKeyId: area.querySelector("#stAk")?.value.trim() || "",
                secretAccessKey: area.querySelector("#stSk")?.value.trim() || "",
                publicBaseUrl: area.querySelector("#stPublicUrl")?.value.trim() || "",
                pathStyle: area.querySelector("#stPathStyle")?.checked !== false,
              };
          if (!isDav && !storage.accessKeyId && state.teamDetail?.storage?.configured && state.teamDetail.storage.mode !== "webdav") {
            return notice("修改 S3 配置时请重新填写 Access Key ID");
          }
          b.disabled = true;
          const res = await call("collabSaveStorage", { teamId: b.dataset.tid, storage });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          notice(isDav ? "团队 WebDAV 存储已保存（应用密码已加密），现在可直接上传并同步各专业文件" : "团队对象存储已保存（密钥已加密），现在可直接上传各专业文件");
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "testTeamStorage": {
          const area = b.closest(".page");
          const provider = area.querySelector("#stProvider")?.value || "jianguoyun";
          const preset = STORAGE_PRESETS[provider] || STORAGE_PRESETS.jianguoyun;
          const isDav = preset.mode === "webdav";
          const storage = isDav
            ? {
                mode: "webdav",
                provider,
                endpoint: area.querySelector("#stDavEndpoint")?.value.trim() || preset.endpoint || "",
                basePath: area.querySelector("#stDavBasePath")?.value.trim() || "Cocollab",
                username: area.querySelector("#stDavUser")?.value.trim() || "",
                password: area.querySelector("#stDavPass")?.value.trim() || "",
              }
            : {
                mode: "s3",
                provider,
                endpoint: area.querySelector("#stEndpoint")?.value.trim() || "",
                bucket: area.querySelector("#stBucket")?.value.trim() || "",
                region: area.querySelector("#stRegion")?.value.trim() || preset.region || "auto",
                accessKeyId: area.querySelector("#stAk")?.value.trim() || "",
                secretAccessKey: area.querySelector("#stSk")?.value.trim() || "",
                pathStyle: area.querySelector("#stPathStyle")?.checked !== false,
              };
          b.disabled = true;
          b.textContent = "测试中…";
          const res = await call("collabTestStorage", { teamId: b.dataset.tid, storage });
          b.disabled = false;
          b.textContent = "测试连接";
          if (res?.error) return notice(res.error);
          notice(res.data?.message || "连接测试成功！");
          return;
        }
        case "delTeamStorage": {
          if (!confirm("确认解绑团队自有存储？不会删除你们网盘或存储桶里已上传的文件。")) return;
          const res = await call("collabDeleteStorage", { teamId: b.dataset.tid });
          if (res?.error) return notice(res.error);
          notice("已解绑团队存储");
          await loadTeamDetail(b.dataset.tid);
          return;
        }
        case "renameTeam": {
          const area = b.closest(".page");
          const name = area?.querySelector("#inpRenameTeam")?.value.trim() || "";
          if (!name) return notice("团队名称不能为空");
          const schoolRes = await readStrictSchoolInput(area, "#inpTeamEditSchool");
          if (!schoolRes.ok) return;
          const descriptionEl = area?.querySelector("#inpTeamEditDesc");
          const discEl = area?.querySelector("#chkTeamEditDiscoverable");
          const payload = { teamId: b.dataset.tid, name, school: schoolRes.value };
          if (descriptionEl) payload.description = descriptionEl.value.trim();
          if (discEl) payload.discoverable = Boolean(discEl.checked);
          b.disabled = true;
          const res = await call("collabUpdateTeam", payload);
          b.disabled = false;
          if (res?.error) return notice(res.error);
          for (const w of state.workspaces) {
            if (w.scope === "team" && w.teamId === b.dataset.tid) w.teamName = name;
          }
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          notifyTeamModelsContext(activeWorkspace(), true);
          notice("团队设置已保存");
          return;
        }
        case "openAddModelApi": {
          state.teamModelApiTestResult = null;
          state.teamModelApiEditor = {
            mode: "create",
            teamId: b.dataset.tid,
            connId: "",
            displayName: "",
            baseUrl: "",
            apiKey: "",
            models: [{ id: "", modelId: "", displayName: "", tools: true, thinking: false, image: false }],
          };
          renderPage();
          return;
        }
        case "openEditModelApi": {
          const conn = (state.teamDetail?.modelApis || []).find((c) => c.id === b.dataset.cid);
          if (!conn) return notice("未找到该模型 API 配置");
          state.teamModelApiTestResult = null;
          state.teamModelApiEditor = {
            mode: "edit",
            teamId: b.dataset.tid,
            connId: conn.id,
            displayName: conn.displayName || "",
            baseUrl: conn.baseUrl || "",
            apiKey: "",
            models: (conn.models || []).map((m) => ({
              id: m.id || "",
              modelId: m.modelId || "",
              displayName: m.displayName || "",
              tools: m.capabilities?.tools !== false,
              thinking: Boolean(m.capabilities?.thinking),
              image: Boolean(m.capabilities?.image),
            })),
          };
          if (!state.teamModelApiEditor.models.length) {
            state.teamModelApiEditor.models.push({ id: "", modelId: "", displayName: "", tools: true, thinking: false, image: false });
          }
          renderPage();
          return;
        }
        case "cancelModelApiForm": {
          state.teamModelApiEditor = null;
          state.teamModelApiTestResult = null;
          renderPage();
          return;
        }
        case "addModelApiRow": {
          readModelApiFormIntoEditor(b.closest(".page"));
          if (state.teamModelApiEditor) {
            state.teamModelApiEditor.models.push({ id: "", modelId: "", displayName: "", tools: true, thinking: false, image: false });
            renderPage();
          }
          return;
        }
        case "removeModelApiRow": {
          readModelApiFormIntoEditor(b.closest(".page"));
          const idx = Number(b.dataset.idx);
          if (state.teamModelApiEditor && state.teamModelApiEditor.models.length > 1 && idx >= 0) {
            state.teamModelApiEditor.models.splice(idx, 1);
            renderPage();
          }
          return;
        }
        case "saveModelApi": {
          const area = b.closest(".page");
          readModelApiFormIntoEditor(area);
          const ed = state.teamModelApiEditor;
          if (!ed) return;
          const payloadApi = {
            displayName: ed.displayName.trim(),
            baseUrl: ed.baseUrl.trim(),
            ...(ed.apiKey.trim() ? { apiKey: ed.apiKey.trim() } : {}),
            models: (ed.models || []).map((m) => ({
              ...(m.id ? { id: m.id } : {}),
              modelId: m.modelId.trim(),
              displayName: m.displayName.trim(),
              capabilities: { tools: m.tools !== false, thinking: Boolean(m.thinking), image: Boolean(m.image) },
            })),
          };
          b.disabled = true;
          const res =
            ed.mode === "edit"
              ? await call("collabUpdateTeamModelApi", { teamId: b.dataset.tid, connId: ed.connId, api: payloadApi })
              : await call("collabCreateTeamModelApi", { teamId: b.dataset.tid, api: payloadApi });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          state.teamModelApiEditor = null;
          state.teamModelApiTestResult = null;
          await loadTeamDetail(b.dataset.tid);
          notifyTeamModelsContext(activeWorkspace(), true);
          notice(ed.mode === "edit" ? "模型 API 配置已保存" : "模型 API 已新增并启用，成员在团队工作区模型选择器即可选用");
          return;
        }
        case "testModelApiForm": {
          const area = b.closest(".page");
          readModelApiFormIntoEditor(area);
          const ed = state.teamModelApiEditor;
          if (!ed) return;
          const firstModel = (ed.models || []).find((m) => m.modelId.trim())?.modelId.trim() || "";
          b.disabled = true;
          b.textContent = "测试中…";
          const res = await call("collabTestTeamModelApi", {
            teamId: b.dataset.tid,
            api: {
              ...(ed.connId ? { connId: ed.connId } : {}),
              baseUrl: ed.baseUrl.trim(),
              ...(ed.apiKey.trim() ? { apiKey: ed.apiKey.trim() } : {}),
              testModelId: firstModel,
            },
          });
          b.disabled = false;
          b.textContent = "轻量连接测试";
          if (res?.error) {
            state.teamModelApiTestResult = {
              teamId: b.dataset.tid,
              ok: false,
              category: res.errorCategory || "config",
              message: res.error,
            };
          } else {
            state.teamModelApiTestResult = {
              teamId: b.dataset.tid,
              ok: true,
              category: "ok",
              message: res.data?.message || "连接测试成功",
            };
          }
          renderPage();
          return;
        }
        case "testModelApiCard": {
          b.disabled = true;
          b.textContent = "测试中…";
          const res = await call("collabTestTeamModelApi", {
            teamId: b.dataset.tid,
            api: { connId: b.dataset.cid },
          });
          b.disabled = false;
          b.textContent = "测试";
          if (res?.error) return notice(`测试失败：${res.error}`);
          notice(res.data?.message || "连接测试成功");
          return;
        }
        case "toggleModelApi": {
          const nextEnabled = b.dataset.en === "1";
          b.disabled = true;
          const res = await call("collabToggleTeamModelApi", {
            teamId: b.dataset.tid,
            connId: b.dataset.cid,
            enabled: nextEnabled,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          await loadTeamDetail(b.dataset.tid);
          notifyTeamModelsContext(activeWorkspace(), true);
          notice(nextEnabled ? "已重新启用该模型 API" : "已停用该模型 API（进行中的连接已中止，新请求立即拒绝）");
          return;
        }
        case "deleteModelApi": {
          if (!confirm("确认删除此模型 API 配置？删除后成员将立即无法使用该渠道。")) return;
          const res = await call("collabDeleteTeamModelApi", {
            teamId: b.dataset.tid,
            connId: b.dataset.cid,
          });
          if (res?.error) return notice(res.error);
          await loadTeamDetail(b.dataset.tid);
          notifyTeamModelsContext(activeWorkspace(), true);
          notice("已删除该模型 API 配置");
          return;
        }
        case "saveModelApiLimits": {
          const area = b.closest(".page");
          const limits = {
            teamDailyRequests: Number(area?.querySelector("#limTeamDaily")?.value || 200),
            memberDailyRequests: Number(area?.querySelector("#limMemberDaily")?.value || 50),
            teamMaxConcurrency: Number(area?.querySelector("#limConcurrency")?.value || 3),
            maxOutputTokens: Number(area?.querySelector("#limMaxOut")?.value || 4096),
          };
          b.disabled = true;
          const res = await call("collabUpdateTeamModelLimits", { teamId: b.dataset.tid, limits });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          await loadTeamDetail(b.dataset.tid);
          await loadTeamModelUsage(b.dataset.tid, 7);
          notice("团队模型配额与并发上限已保存");
          return;
        }
        case "loadModelApiUsage": {
          await loadTeamModelUsage(b.dataset.tid, 7);
          return;
        }
        case "switchModelUsageTab": {
          state.teamModelUsageTab = b.dataset.utab || "member";
          renderPage();
          return;
        }
        case "editAssetLocally": {
          const ad = state.assetDetailData;
          const tid = b.dataset.tid || ad?.teamId || "";
          const teamWs = state.workspaces.find((w) => w.scope === "team" && w.teamId === tid && !w.archived);
          if (!teamWs) {
            notice("请先在该团队下创建一个本地工作区，同步后即可在本地自由编辑并自动溯源上传分支");
            state.createWsScope = "team";
            state.createWsTeamId = tid;
            state.createWsTeamName = state.teamDetail?.name || "团队";
            state.createWsCustomDir = "";
            showPage("createWs");
            return;
          }
          const a = ad?.asset;
          if (!a) return;
          state.editor = {
            mode: "local",
            workspaceId: teamWs.id,
            asset: {
              id: a.id,
              kind: a.kind,
              slug: a.slug,
              title: a.title,
              description: a.description || "",
              tags: a.tags || [],
              content: a.content || "",
            },
          };
          showPage("assetEditor");
          return;
        }
        case "pullBranchToLocal": {
          const ad = state.assetDetailData;
          if (!ad) return;
          const br = (ad.branches || []).find((x) => x.id === b.dataset.bid);
          if (!br) return;
          const teamWs = state.workspaces.find((w) => w.scope === "team" && w.teamId === ad.teamId && !w.archived);
          if (!teamWs) {
            notice("请先在该团队下创建一个本地工作区，再拉取分支到本地");
            return;
          }
          b.disabled = true;
          const res = await call("pullBranchToLocalWorkspace", {
            workspaceId: teamWs.id,
            teamId: ad.teamId,
            teamName: state.teamDetail?.name || teamWs.teamName || "",
            asset: ad.asset,
            branch: br,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          if (res.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
          renderNav();
          notice(`已拉取分支「${br.name}」到工作区「${teamWs.name}」，修改后上传将自动派生为你的分支`);
          return;
        }
        case "revertLocalModified": {
          if (!confirm("确认放弃本地改动并还原为团队原版内容？")) return;
          const res = await call("revertWorkspaceLocalModified", { workspaceId: b.dataset.wid, assetKey: b.dataset.aid });
          if (res?.error) return notice(res.error);
          if (res.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
          renderNav();
          notice("已还原为团队原版");
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        }
        case "uploadTeamFile": {
          const asSubmission = b.dataset.sub === "1";
          const res = await call("collabPickAndUploadTeamFile", { teamId: b.dataset.tid, asSubmission });
          if (res?.cancelled) return;
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          if (res.data?.mode === "branch") {
            notice(`已自动匹配源文件并上传为分支「${res.data.branch?.name || "我的分支"}」（免审核）`);
          } else {
            notice(asSubmission ? "专业文件已直传团队存储并提交审阅" : "专业文件已直传团队存储并同步当前工作区");
          }
          await loadTeamDetail(b.dataset.tid);
          await refreshMe();
          return;
        }
        case "downloadTeamFile": {
          b.disabled = true;
          const res = await call("collabDownloadTeamFile", { teamId: b.dataset.tid, objectKey: b.dataset.key, fileName: b.dataset.fname });
          b.disabled = false;
          if (res?.cancelled) return;
          if (res?.error) return notice(res.error);
          if (res?.data?.savedPath) notice("已下载保存到：" + res.data.savedPath);
          return;
        }
        case "openExtLink": {
          if (!b.dataset.url) return;
          const res = await call("openExternal", { url: b.dataset.url });
          if (res?.error) return notice(res.error);
          return;
        }
        case "copyText": {
          try { await navigator.clipboard.writeText(b.dataset.text || ""); notice(`已复制${b.dataset.label || "内容"}：${b.dataset.text}`); }
          catch { notice(`${b.dataset.label || "内容"}：${b.dataset.text}`); }
          return;
        }
        case "openTeamsJoin":
          state.joinTab = b.dataset.jtab || "code"; showPage("teamsJoin");
          if (state.joinTab === "search") await loadDiscoverTeams();
          return;
        case "joinTab":
          state.joinTab = b.dataset.tab; renderPage();
          if (state.joinTab === "search") await loadDiscoverTeams();
          return;
        case "doDiscover":
          state.discoverQ = b.closest(".page").querySelector("#inpDiscoverQ")?.value.trim() || "";
          await loadDiscoverTeams(); return;
        case "doJoinCode": {
          const code = b.closest(".page").querySelector("#inpInviteCode")?.value.trim() || "";
          if (!code) return notice("请输入邀请码");
          const res = await call("collabJoinByCode", { inviteCode: code });
          if (res?.error) return notice(res.error);
          await refreshMe(); state.sidebarMode = "team";
          notice(`已加入团队「${res.data.team.name}」`);
          state.teamTab = "assets"; showPage("teamDetail"); await loadTeamDetail(res.data.team.id);
          return;
        }
        case "doJoinReq": {
          const msg = await askInput({
            title: "申请加入团队",
            message: "填写简短申请说明，方便导师或管理员核实身份（选填）：",
            placeholder: "",
            defaultValue: "",
            confirmText: "提交申请",
            maxLength: 200,
          });
          if (msg === null) return;
          const res = await call("collabJoinRequest", { teamId: b.dataset.tid, message: msg.trim() });
          if (res?.error) return notice(res.error);
          notice("已提交加入申请，等待导师/管理员审核");
          await loadDiscoverTeams(); return;
        }
        case "doCreateTeam": {
          const area = b.closest(".page");
          const name = area.querySelector("#inpTeamName")?.value.trim() || "";
          const schoolRes = await readStrictSchoolInput(area, "#inpTeamSchool");
          if (!schoolRes.ok) return;
          const school = schoolRes.value;
          const description = area.querySelector("#inpTeamDesc")?.value.trim() || "";
          const discoverable = area.querySelector("#chkDiscoverable")?.checked !== false;
          if (!name) return notice("请填写团队名称");
          const res = await call("collabCreateTeam", { name, school, description, discoverable });
          if (res?.error) return notice(res.error);
          await refreshMe(); state.sidebarMode = "team";
          notice(`团队「${name}」已创建，邀请码：${res.data.team.inviteCode}`);
          state.teamTab = "assets"; showPage("teamDetail"); await loadTeamDetail(res.data.team.id);
          return;
        }
        case "copyInvite":
          try { await navigator.clipboard.writeText(b.dataset.code); notice("已复制邀请码：" + b.dataset.code); }
          catch { notice("邀请码：" + b.dataset.code); }
          return;
        case "resetInvite": {
          if (!confirm("重置后旧邀请码立即失效，确认重置？")) return;
          const res = await call("collabResetInvite", { teamId: b.dataset.tid });
          if (res?.error) return notice(res.error);
          notice("已生成新邀请码：" + res.data.inviteCode);
          await loadTeamDetail(b.dataset.tid); return;
        }
        case "reviewJoin": {
          const res = await call("collabReviewJoin", { teamId: b.dataset.tid, reqId: b.dataset.rid, decision: b.dataset.dec });
          if (res?.error) return notice(res.error);
          notice(b.dataset.dec === "approve" ? "已同意加入团队" : "已拒绝申请");
          await loadTeamDetail(b.dataset.tid); await refreshMe(); return;
        }
        case "setRole": {
          if (b.dataset.role === "remove" && !confirm("确认将该成员移出团队？")) return;
          const res = await call("collabSetMemberRole", { teamId: b.dataset.tid, targetUid: b.dataset.uid, role: b.dataset.role });
          if (res?.error) return notice(res.error);
          notice("成员角色已更新"); await loadTeamDetail(b.dataset.tid); return;
        }
        case "leaveTeam": {
          if (!confirm("确认退出该团队？本地已有工作区文件不会被删除。")) return;
          const res = await call("collabLeaveTeam", { teamId: b.dataset.tid });
          if (res?.error) return notice(res.error);
          await refreshMe(); closePage(); notice("已退出团队"); return;
        }
        case "reviewSub": {
          const isConflict = b.dataset.conflict === "1";
          if (b.dataset.dec === "approve" && isConflict && !confirm("该资料在提交后已有更新版本，确认直接用本合并请求覆盖主分支？")) return;
          let reviewNote = "";
          if (b.dataset.dec === "reject") {
            const inp = await askInput({
              title: "退回合并请求",
              message: "填写退回评语，方便成员修改后重新发起（选填）：",
              placeholder: "",
              defaultValue: "",
              confirmText: "确认退回",
              multiline: true,
            });
            if (inp === null) return;
            reviewNote = inp.trim();
          }
          b.disabled = true;
          const res = await call("collabReviewSubmission", {
            teamId: b.dataset.tid,
            subId: b.dataset.sid,
            decision: b.dataset.dec,
            reviewNote,
            forceOverwrite: isConflict,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice(b.dataset.dec === "approve" ? "已采纳合并并同步当前工作区" : "已退回，成员可在分支/原单继续修改");
          await loadTeamDetail(b.dataset.tid); await refreshMe(); return;
        }
        case "commentSub": {
          const inp = await askInput({
            title: "添加评审留言",
            message: "输入留言或评审意见：",
            placeholder: "",
            defaultValue: "",
            confirmText: "发送留言",
            multiline: true,
            maxLength: 500,
          });
          const text = (inp || "").trim();
          if (!text) return;
          const res = await call("collabCommentSubmission", { teamId: b.dataset.tid, subId: b.dataset.sid, text });
          if (res?.error) return notice(res.error);
          await loadTeamDetail(b.dataset.tid); return;
        }
        case "editResubmit": {
          const s = (state.teamDetail?.submissions || []).find((x) => x.id === b.dataset.sid);
          if (!s) return;
          state.editor = { mode: "resubmit", teamId: b.dataset.tid, subId: s.id, note: s.note || "", asset: s };
          showPage("assetEditor"); return;
        }
        case "submitArchiveAsset": {
          const note = await askInput({
            title: "建议归档条目",
            message: "请简要说明为什么建议归档这份资料：",
            defaultValue: "已过时，建议归档",
            confirmText: "提交归档建议",
          });
          if (note === null) return;
          const res = await call("collabSubmitAsset", {
            teamId: b.dataset.tid,
            submission: { action: "archive", targetAssetId: b.dataset.aid, note },
          });
          if (res?.error) return notice(res.error);
          notice("已提交归档建议给导师/管理员");
          state.teamTab = "submissions"; await loadTeamDetail(b.dataset.tid); return;
        }
        case "createInChat": {
          const ws = state.workspaces.find((w) => w.id === b.dataset.wid) || activeWorkspace();
          await startChatAssetWorkflow(ws, b.dataset.kind || "skill", null);
          return;
        }
        case "refineInChat": {
          const ws = state.workspaces.find((w) => w.id === b.dataset.wid) || activeWorkspace();
          const ref = b.dataset.aid;
          const item = state.wsAssetsList.find((x) => x.key === ref || x.id === ref);
          await startChatAssetWorkflow(ws, item?.kind || "skill", item || null);
          return;
        }
        case "pickerCreateInChat": {
          const pk = state.uploadPicker;
          const ws = state.workspaces.find((w) => w.id === pk?.sourceWsId) || activeWorkspace();
          const kind = pk?.filterGroup === "rule" ? "rule" : "skill";
          await startChatAssetWorkflow(ws, kind, null);
          return;
        }
        case "openNewPersonalAsset":
        case "openNewLocalAsset":
          state.editor = { mode: "local", workspaceId: b.dataset.wid, asset: { kind: b.dataset.kind || "doc" } }; showPage("assetEditor"); return;
        case "editPersonalAsset":
        case "editLocalAsset": {
          const ref = b.dataset.aid;
          const a = state.wsAssetsList.find((x) => x.key === ref || x.id === ref);
          if (a) { state.editor = { mode: "local", workspaceId: b.dataset.wid, asset: a }; showPage("assetEditor"); }
          return;
        }
        case "delPersonalAsset":
        case "delLocalAsset": {
          if (!confirm("确认从本工作区本地列表删除此条目？（不影响已上传到团队的内容）")) return;
          const res = await call("deleteWorkspaceLocalAsset", { workspaceId: b.dataset.wid, assetKey: b.dataset.aid, assetId: b.dataset.aid });
          if (res?.error) return notice(res.error);
          if (res.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
          if (b.dataset.wid === activeWorkspace()?.id) {
            if (res.data?.counts) state.activeWsCounts = res.data.counts;
            if (res.data?.localCounts) state.activeWsLocalCounts = res.data.localCounts;
          }
          notice("已删除");
          if (state.page === "localAssetDetail") showPage("wsAssets");
          await loadWorkspaceAssets(b.dataset.wid);
          return;
        }
        case "aiNormalizeAsset": {
          const orig = b.innerHTML;
          b.disabled = true;
          b.textContent = "转换中…";
          const res = await call("aiNormalizeLocalAsset", { workspaceId: b.dataset.wid, assetKey: b.dataset.aid });
          b.disabled = false;
          b.innerHTML = orig;
          if (res?.error) return notice(res.error);
          if (res.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
          if (b.dataset.wid === activeWorkspace()?.id) {
            if (res.data?.counts) state.activeWsCounts = res.data.counts;
            if (res.data?.localCounts) state.activeWsLocalCounts = res.data.localCounts;
          }
          notice(`已由 AI 转换为标准格式：「${res.data?.item?.title || "已完成"}」`);
          await loadWorkspaceAssets(b.dataset.wid);
          if (state.page === "localAssetDetail" && state.localDetailData) {
            if (res.data?.item?.key) state.localDetailData.assetKey = res.data.item.key;
            renderPage();
          }
          return;
        }
        case "pickerAiNormalize": {
          const pk = state.uploadPicker;
          if (!pk) return;
          const orig = b.innerHTML;
          b.disabled = true;
          b.textContent = "转换中…";
          const res = await call("aiNormalizeLocalAsset", { workspaceId: pk.sourceWsId, assetKey: b.dataset.key });
          b.disabled = false;
          b.innerHTML = orig;
          if (res?.error) return notice(res.error);
          if (res.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
          if (pk.sourceWsId === activeWorkspace()?.id) {
            if (res.data?.counts) state.activeWsCounts = res.data.counts;
            if (res.data?.localCounts) state.activeWsLocalCounts = res.data.localCounts;
            renderNav();
          }
          const newKey = res.data?.item?.key;
          if (newKey) {
            const set = new Set((pk.selectedKeys || []).filter((k) => k !== b.dataset.key));
            set.add(newKey);
            pk.selectedKeys = [...set];
          }
          notice(`已转换为标准格式：「${res.data?.item?.title || "已完成"}」`);
          await loadUploadPicker(pk.sourceWsId);
          return;
        }
        case "uploadSingleLocalToTeam": {
          const teams = (state.me?.teams || []).filter((t) => !t.archived);
          if (!teams.length) return notice("请先创建或加入一个团队");
          const ref = b.dataset.aid;
          const item = state.wsAssetsList.find((x) => x.key === ref || x.id === ref);
          if (!item) return;
          const ws = state.workspaces.find((w) => w.id === b.dataset.wid) || activeWorkspace();
          const defaultTeam = (ws?.teamId && teams.find((t) => t.id === ws.teamId)) || teams[0];
          const itemKey = item.key || `${item.kind}:${item.slug}`;
          state.uploadPicker = {
            teamId: defaultTeam.id,
            teamName: defaultTeam.name,
            isAdmin: Boolean(defaultTeam.isAdmin),
            sourceWsId: ws?.id || "",
            filterGroup: assetGroup(item.kind),
            items: [],
            selectedKeys: [itemKey],
            loading: true,
            backPage: "wsAssets",
          };
          showPage("localUploadPicker");
          await loadUploadPicker(state.uploadPicker.sourceWsId);
          return;
        }
        case "openNewTeamAsset":
          state.editor = { mode: "team_direct", teamId: b.dataset.tid, teamName: state.teamDetail?.name || "团队", asset: { kind: b.dataset.kind || "skill" } };
          showPage("assetEditor"); return;
        case "openNewTeamLink":
          state.editor = { mode: "team_direct", teamId: b.dataset.tid, teamName: state.teamDetail?.name || "团队", asset: { kind: "link" } };
          showPage("assetEditor"); return;
        case "editTeamAsset": {
          const a = (state.teamDetail?.assets || []).find((x) => x.id === b.dataset.aid);
          if (a) { state.editor = { mode: "team_direct", teamId: b.dataset.tid, teamName: state.teamDetail?.name || "团队", asset: a }; showPage("assetEditor"); }
          return;
        }
        case "openSubmitTeamAsset":
          state.editor = { mode: "team_submit", teamId: b.dataset.tid || "", asset: { kind: b.dataset.kind || "skill" } }; showPage("assetEditor"); return;
        case "openSubmitTeamLink":
          state.editor = { mode: "team_submit", teamId: b.dataset.tid || "", asset: { kind: "link" } }; showPage("assetEditor"); return;
        case "openLocalPickerFromTeam": {
          const tid = b.dataset.tid || state.teamDetail?.id || "";
          const t = state.teamDetail?.id === tid ? state.teamDetail : (state.me?.teams || []).find((x) => x.id === tid) || state.teamDetail;
          const filterGroup = b.dataset.group !== undefined ? b.dataset.group : (state.teamAssetKind || "");
          await refreshCounts("", { force: true });
          const explicitWs = b.dataset.wid ? state.workspaces.find((w) => w.id === b.dataset.wid) : null;
          const bestWs = explicitWs || pickBestLocalWorkspaceForTeam(tid, filterGroup) || activeWorkspace() || state.workspaces[0];
          state.uploadPicker = {
            teamId: t?.id || tid,
            teamName: t?.name || "团队",
            isAdmin: Boolean(t?.isAdmin),
            sourceWsId: bestWs?.id || "",
            filterGroup,
            items: [],
            selectedKeys: [],
            loading: true,
            backPage: "teamDetail",
          };
          showPage("localUploadPicker");
          await loadUploadPicker(state.uploadPicker.sourceWsId);
          return;
        }
        case "openLocalPickerFromWs": {
          const teams = (state.me?.teams || []).filter((t) => !t.archived);
          if (!teams.length) return notice("请先创建或加入一个团队");
          const ws = state.workspaces.find((w) => w.id === b.dataset.wid) || activeWorkspace();
          const defaultTeam = (ws?.teamId && teams.find((t) => t.id === ws.teamId)) || teams[0];
          state.uploadPicker = {
            teamId: defaultTeam.id,
            teamName: defaultTeam.name,
            isAdmin: Boolean(defaultTeam.isAdmin),
            sourceWsId: ws?.id || "",
            filterGroup: b.dataset.group !== undefined ? b.dataset.group : (state.wsAssetsKind === "all" ? "" : state.wsAssetsKind || ""),
            items: [],
            selectedKeys: [],
            loading: true,
            backPage: "wsAssets",
          };
          showPage("localUploadPicker");
          await loadUploadPicker(state.uploadPicker.sourceWsId);
          return;
        }
        case "closePicker": {
          const back = state.uploadPicker?.backPage;
          const tid = state.uploadPicker?.teamId;
          const wid = state.uploadPicker?.sourceWsId;
          if (back === "wsAssets" && wid) { showPage("wsAssets"); await loadWorkspaceAssets(wid); }
          else if (tid) { showPage("teamDetail"); await loadTeamDetail(tid); }
          else closePage();
          return;
        }
        case "pickerFilter":
          if (state.uploadPicker) { state.uploadPicker.filterGroup = b.dataset.group || ""; renderPage(); }
          return;
        case "pickerRefresh":
          if (state.uploadPicker) await loadUploadPicker(state.uploadPicker.sourceWsId);
          return;
        case "pickerToggleItem": {
          if (!state.uploadPicker) return;
          const k = b.dataset.key;
          const set = new Set(state.uploadPicker.selectedKeys || []);
          if (set.has(k)) set.delete(k);
          else set.add(k);
          state.uploadPicker.selectedKeys = [...set];
          renderPage();
          return;
        }
        case "pickerSelectAll": {
          if (!state.uploadPicker) return;
          const pk = state.uploadPicker;
          const set = new Set(pk.selectedKeys || []);
          for (const it of (pk.items || []).filter((x) => matchesGroup(x.kind, pk.filterGroup))) set.add(it.key);
          pk.selectedKeys = [...set];
          renderPage();
          return;
        }
        case "pickerClearAll":
          if (state.uploadPicker) { state.uploadPicker.selectedKeys = []; renderPage(); }
          return;
        case "pickerCreateNewInCategory": {
          const pk = state.uploadPicker;
          if (!pk) return;
          const kind = pk.filterGroup === "rule" ? "rule" : pk.filterGroup === "material" ? "doc" : "skill";
          state.editor = {
            mode: pk.isAdmin ? "team_direct" : "team_submit",
            teamId: pk.teamId,
            teamName: pk.teamName,
            asset: { kind },
          };
          showPage("assetEditor");
          return;
        }
        case "pickerCreateNewLocal": {
          const pk = state.uploadPicker;
          if (!pk) return;
          const kind = pk.filterGroup === "rule" ? "rule" : pk.filterGroup === "material" ? "doc" : "skill";
          state.wsAssetsKind = pk.filterGroup || "rule";
          state.editor = {
            mode: "local",
            workspaceId: pk.sourceWsId || activeWorkspace()?.id || "",
            asset: { kind },
          };
          showPage("assetEditor");
          return;
        }
        case "pickerQuickUploadOne": {
          const pk = state.uploadPicker;
          if (!pk || !pk.teamId) return notice("请选择目标团队");
          const item = (pk.items || []).find((x) => x.key === b.dataset.key);
          if (!item) return;
          if (item.formatCheck && !item.formatCheck.ok) {
            const issues = item.formatCheck.issues || [];
            if (issues.some((x) => /密钥|隐私/.test(x))) {
              return notice("检测到疑似密钥或私密信息，请先点击「AI 规范化」自动脱敏后再上传");
            }
            if (!confirm(`「${item.title}」格式待整理（${issues.join("；")}）。\n\n建议取消后点「AI 规范化」一键转换；确定要按原样直接上传吗？`)) {
              return;
            }
          }
          const note = b.closest(".page").querySelector("#pkNote")?.value.trim() || "";
          b.disabled = true;
          const res = await call("collabUploadSelectedToTeam", {
            teamId: pk.teamId,
            items: [item],
            asSubmission: !pk.isAdmin,
            note,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          if (res.data?.failed?.length) return notice(`上传失败：${res.data.failed.join("；")}`);
          applyReconciledWorkspaces(res);
          const brList = res.data?.branched || [];
          if (brList.length > 0) {
            const firstBr = brList[0];
            notice(`已自动匹配源条目「${firstBr.originTitle}」并免审核上传为分支（合并到主分支时再提交审阅）`);
            await loadTeamDetail(pk.teamId);
            await refreshMe();
            await loadAssetDetail(pk.teamId, firstBr.assetId, { detailTab: "commits", viewingBranchId: "" });
            return;
          }
          notice(pk.isAdmin ? `已将「${item.title}」发布到团队「${pk.teamName}」并同步本地` : `已将「${item.title}」投稿给「${pk.teamName}」管理员审阅`);
          state.teamTab = pk.isAdmin ? "assets" : "submissions";
          showPage("teamDetail");
          await loadTeamDetail(pk.teamId);
          await refreshMe();
          return;
        }
        case "pickerEditSingle": {
          const pk = state.uploadPicker;
          const item = (pk?.items || []).find((x) => x.key === b.dataset.key);
          if (!item) return;
          state.editor = {
            mode: pk.isAdmin ? "team_direct" : "team_submit",
            teamId: pk.teamId,
            teamName: pk.teamName,
            asset: { kind: item.kind, slug: item.slug, title: item.title, description: item.description, tags: item.tags, content: item.content, linkMeta: item.linkMeta },
          };
          showPage("assetEditor");
          return;
        }
        case "doBatchUploadSelected": {
          const pk = state.uploadPicker;
          if (!pk || !pk.teamId) return notice("请选择目标团队");
          const set = new Set(pk.selectedKeys || []);
          const chosen = (pk.items || []).filter((x) => set.has(x.key));
          if (!chosen.length) return notice("请至少勾选一项要上传的内容");
          const leakItems = chosen.filter((x) => (x.formatCheck?.issues || []).some((m) => /密钥|隐私/.test(m)));
          if (leakItems.length) {
            return notice(`「${leakItems.map((x) => x.title).join("、")}」含疑似密钥或隐私信息，请先点「AI 规范化」脱敏`);
          }
          const warnItems = chosen.filter((x) => x.formatCheck && !x.formatCheck.ok);
          if (warnItems.length && !confirm(`有 ${warnItems.length} 项格式待整理（${warnItems.map((x) => x.title).join("、")}），建议先点「AI 规范化」。确定按原样直接上传？`)) {
            return;
          }
          const note = b.closest(".page").querySelector("#pkNote")?.value.trim() || "";
          b.disabled = true;
          const res = await call("collabUploadSelectedToTeam", {
            teamId: pk.teamId,
            items: chosen,
            asSubmission: !pk.isAdmin,
            note,
          });
          b.disabled = false;
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          const okN = res.data?.succeeded?.length || 0;
          const brN = res.data?.branched?.length || 0;
          const newN = Math.max(0, okN - brN);
          const failN = res.data?.failed?.length || 0;
          const parts = [];
          if (brN > 0) parts.push(`${brN} 项已自动匹配源条目上传为分支（免审核）`);
          if (newN > 0) parts.push(pk.isAdmin ? `${newN} 项已直接发布到主分支` : `${newN} 项新条目已提交审阅`);
          if (failN > 0) parts.push(`失败 ${failN} 项：${res.data.failed.join("；")}`);
          notice(parts.join("；") || `已处理 ${okN} 项`);
          state.teamTab = newN > 0 && !pk.isAdmin ? "submissions" : "assets";
          showPage("teamDetail");
          await loadTeamDetail(pk.teamId);
          await refreshMe();
          return;
        }
        case "submitUpdateTeamAsset": {
          const a = (state.teamDetail?.assets || []).find((x) => x.id === b.dataset.aid);
          if (a) { state.editor = { mode: "team_submit", teamId: b.dataset.tid, asset: { ...a, targetAssetId: a.id, baseVersion: a.version || 1 } }; showPage("assetEditor"); }
          return;
        }
        case "submitFromPersonal": {
          const a = state.wsAssetsList.find((x) => x.id === b.dataset.aid);
          if (a) { state.editor = { mode: "team_submit", teamId: "", asset: { kind: a.kind, title: a.title, description: a.description, content: a.content, tags: a.tags } }; showPage("assetEditor"); }
          return;
        }
        case "shareToHub": {
          const ref = b.dataset.aid;
          const content = b.dataset.src === "team"
            ? (state.teamDetail?.assets || []).find((x) => x.id === ref)?.content || ""
            : state.wsAssetsList.find((x) => x.key === ref || x.id === ref)?.content || "";
          state.editor = {
            mode: "hub_publish",
            school: state.teamDetail?.school || state.me?.user?.school || "",
            sourceTeamName: b.dataset.src === "team" ? state.teamDetail?.name || "" : "",
            asset: { kind: b.dataset.kind, title: b.dataset.title, description: b.dataset.desc, tags: b.dataset.tags, content },
          };
          showPage("assetEditor"); return;
        }
        case "openPublishHub":
          state.editor = { mode: "hub_publish", school: state.me?.user?.school || "", asset: { kind: "skill" } }; showPage("assetEditor"); return;
        case "cancelEditor":
          if (state.editor?.mode === "personal" || state.editor?.mode === "local") { showPage("wsAssets"); await loadWorkspaceAssets(state.editor.workspaceId); }
          else if (state.editor?.teamId) { showPage("teamDetail"); await loadTeamDetail(state.editor.teamId); }
          else { showPage("hub"); await loadHub(); }
          return;
        case "doSaveEditor": {
          const ed = state.editor;
          const area = b.closest(".page");
          const cat = area.querySelector("#edCategory")?.value || assetGroup(ed.asset?.kind || "skill");
          const carrier = area.querySelector("#edCarrier")?.value || (ed.asset?.kind === "link" ? "link" : "doc");
          const kind =
            cat === "rule"
              ? "rule"
              : cat === "skill"
                ? "skill"
                : cat === "workflow"
                  ? "workflow"
                  : carrier === "link"
                    ? "link"
                    : "doc";
          const title = area.querySelector("#edTitle")?.value.trim() || "";
          const description = area.querySelector("#edDesc")?.value.trim() || "";
          const tags = area.querySelector("#edTags")?.value.trim() || "";
          const content = area.querySelector("#edContent")?.value.trim() || "";
          const note = area.querySelector("#edNote")?.value.trim() || "";
          const linkUrl = area.querySelector("#edLinkUrl")?.value.trim() || "";
          const linkCode = area.querySelector("#edLinkCode")?.value.trim() || "";
          const linkMeta = kind === "link" ? { url: linkUrl, extractCode: linkCode } : undefined;
          if (!title) return notice("请填写标题");
          if (kind === "link") {
            if (!linkUrl) return notice("请填写外链网址（https:// 开头）");
          } else if (!content) {
            return notice("请填写正文内容");
          }
          b.disabled = true;
          if (ed.mode === "personal" || ed.mode === "local") {
            const res = await call("saveWorkspaceLocalAsset", {
              workspaceId: ed.workspaceId,
              asset: { id: ed.asset?.id, slug: ed.asset?.slug, kind, title, description, tags, content },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            if (res.data?.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
            if (ed.workspaceId === activeWorkspace()?.id) {
              if (res.data?.counts) state.activeWsCounts = res.data.counts;
              if (res.data?.localCounts) state.activeWsLocalCounts = res.data.localCounts;
            }
            state.wsAssetsKind = assetGroup(kind);
            notice("已保存到本地列表并立即生效"); showPage("wsAssets"); await loadWorkspaceAssets(ed.workspaceId);
          } else if (ed.mode === "team_direct") {
            const res = await call("collabSaveTeamAsset", {
              teamId: ed.teamId,
              asset: { targetAssetId: ed.asset?.id || "", kind, title, description, tags, content, linkMeta, changeNote: note },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            applyReconciledWorkspaces(res);
            notice("已发布新版并同步当前工作区"); showPage("teamDetail"); await loadTeamDetail(ed.teamId); await refreshMe();
          } else if (ed.mode === "resubmit") {
            const res = await call("collabResubmitSubmission", {
              teamId: ed.teamId,
              subId: ed.subId,
              update: { title, description, tags, content, linkMeta, note },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice("已更新并重新提交审阅"); state.teamTab = "submissions"; showPage("teamDetail"); await loadTeamDetail(ed.teamId);
          } else if (ed.mode === "team_submit") {
            const targetTeamId = ed.teamId || area.querySelector("#edTeamId")?.value || "";
            if (!targetTeamId) { b.disabled = false; return notice("请选择目标团队"); }
            const res = await call("collabSubmitAsset", {
              teamId: targetTeamId,
              submission: {
                action: ed.asset?.targetAssetId ? "update" : "create",
                targetAssetId: ed.asset?.targetAssetId || "",
                baseVersion: ed.asset?.baseVersion || 0,
                kind, title, description, tags, content, linkMeta, note,
              },
            });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice("已提交给导师/管理员审阅"); state.teamTab = "submissions"; showPage("teamDetail"); await loadTeamDetail(targetTeamId);
          } else if (ed.mode === "hub_publish") {
            if (!area.querySelector("#edPrivacy")?.checked) { b.disabled = false; return notice("请先勾选隐私与公开发布确认"); }
            const schoolRes = await readStrictSchoolInput(area, "#edSchool");
            if (!schoolRes.ok) { b.disabled = false; return; }
            const school = schoolRes.value;
            const res = await call("collabHubPublish", { asset: { kind, title, description, tags, content, school, sourceTeamName: ed.sourceTeamName || "" } });
            b.disabled = false;
            if (res?.error) return notice(res.error);
            notice("已公开发布到全校公共资源区"); state.hubDetail = null; showPage("hub"); await loadHub();
          }
          return;
        }
        case "openHub": state.hubDetail = null; showPage("hub"); await loadHub(); return;
        case "refreshHub": await loadHub(); return;
        case "hubSearch": state.hubQ = b.closest(".page").querySelector("#inpHubQ")?.value.trim() || ""; await loadHub(); return;
        case "hubSchool": state.hubSchool = b.dataset.school || ""; await loadHub(); return;
        case "hubKind": state.hubKind = b.dataset.kind || ""; await loadHub(); return;
        case "hubSort": state.hubSort = b.dataset.sort || "latest"; await loadHub(); return;
        case "hubBack": state.hubDetail = null; renderPage(); return;
        case "hubOpen": {
          const res = await call("collabHubDetail", { hubId: b.dataset.hid });
          if (res?.error) return notice(res.error);
          state.hubDetail = res.data.asset; renderPage(); return;
        }
        case "hubDlPersonal": {
          const wid = b.closest(".page").querySelector("#selDlPersonal")?.value;
          if (!wid) return notice("请选择目标个人工作区");
          const res = await call("collabHubDownloadPersonal", { hubId: b.dataset.hid, workspaceId: wid });
          if (res?.error) return notice(res.error);
          notice(`已下载并安装到个人工作区「${res.data.workspace.name}」`);
          if (state.hubDetail) state.hubDetail.downloadCount = (state.hubDetail.downloadCount || 0) + 1;
          renderPage(); return;
        }
        case "hubDlTeam": {
          const tid = b.closest(".page").querySelector("#selDlTeam")?.value;
          if (!tid) return notice("请选择目标团队");
          const res = await call("collabHubDownloadTeam", { hubId: b.dataset.hid, teamId: tid });
          if (res?.error) return notice(res.error);
          applyReconciledWorkspaces(res);
          notice(res.data.mode === "team_installed" ? "已入库到团队并同步当前工作区" : "已提交引入建议给团队管理员");
          if (state.hubDetail) state.hubDetail.downloadCount = res.data.downloadCount || (state.hubDetail.downloadCount || 0) + 1;
          renderPage(); return;
        }
        case "hubRevoke": {
          if (!confirm("确认从公共区撤回此资源？")) return;
          const res = await call("collabHubRevoke", { hubId: b.dataset.hid });
          if (res?.error) return notice(res.error);
          state.hubDetail = null; await loadHub(); return;
        }
        case "hubReport": {
          const inp = await askInput({
            title: "举报公共区资源",
            message: "请填写举报原因：",
            placeholder: "",
            defaultValue: "",
            confirmText: "提交举报",
            multiline: true,
            maxLength: 300,
          });
          const reason = (inp || "").trim();
          if (!reason) return;
          const res = await call("collabHubReport", { hubId: b.dataset.hid, reason });
          if (res?.error) return notice(res.error);
          notice(res.data.autoHidden ? "举报已受理，该资源已触发自动隐藏" : "已收到举报");
          if (res.data.autoHidden) { state.hubDetail = null; await loadHub(); }
          return;
        }
        case "openProfile":
          state.profAvatarColor = state.me?.user?.avatarColor || "";
          showPage("profile");
          await refreshMe();
          return;
        case "pickAvatarColor":
          state.profAvatarColor = b.dataset.color || "";
          renderPage();
          return;
        case "doSaveProfile": {
          const area = b.closest(".page");
          const displayName = area.querySelector("#inpProfName")?.value.trim() || "";
          const roleTitle = area.querySelector("#inpProfRoleTitle")?.value.trim() || "";
          const schoolRes = await readStrictSchoolInput(area, "#inpProfSchool");
          if (!schoolRes.ok) return;
          const school = schoolRes.value;
          const college = area.querySelector("#inpProfCollege")?.value.trim() || "";
          const major = area.querySelector("#inpProfMajor")?.value.trim() || "";
          const grade = area.querySelector("#inpProfGrade")?.value.trim() || "";
          const studentNo = area.querySelector("#inpProfStudentNo")?.value.trim() || "";
          const contact = area.querySelector("#inpProfContact")?.value.trim() || "";
          const bio = area.querySelector("#inpProfBio")?.value.trim() || "";
          const avatarColor = state.profAvatarColor || state.me?.user?.avatarColor || "";
          const res = await call("collabSaveProfile", {
            displayName,
            avatarColor,
            roleTitle,
            school,
            college,
            major,
            grade,
            studentNo,
            contact,
            bio,
          });
          if (res?.error) return notice(res.error);
          await refreshMe();
          if (school) state.hubSchool = school;
          notice("个人资料已保存，将在所属团队中同步显示"); closePage(); return;
        }
      }
    } catch (err) {
      notice(err?.message || "操作失败，请重试");
    }
  }

  navigation.onclick = handleAction;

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
      b.title = label; b.setAttribute("aria-label", label);
      b.className = large ? "" : "compact";
      b.innerHTML = icon(key, 17) + (large ? "<span>" + esc(label) + "</span>" : "");
      b.onclick = async (e) => { if (!e.isTrusted) return; try { await run(b); } catch { notice("操作未完成，请稍后重试"); } };
      nav.append(b);
      return b;
    }

    function showPop(b) {
      const r = b.getBoundingClientRect();
      menu.showPopover();
      menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 8, r.left)) + "px";
      menu.style.top = Math.max(6, Math.min(innerHeight - menu.offsetHeight - 8, r.top > menu.offsetHeight + 8 ? r.top - menu.offsetHeight - 6 : r.bottom + 6)) + "px";
    }

    async function popup(b) {
      const p = await call("profile");
      if (!node.isConnected) return;
      if (side) {
        const u = state.me?.user;
        const acctTitle = u?.displayName || p.name;
        menu.innerHTML = `<small>${esc(acctTitle)} · 账户余额</small><strong>${esc(p.balance)}</strong><button data-act="profile">个人资料与协作统计</button><button data-act="btnRefresh">刷新余额</button><button data-act="btnTopup">充值与兑换</button><hr><button data-act="btnLogout">${esc(p.logout)}</button>`;
      } else {
        await initData();
        const aw = activeWorkspace();
        menu.innerHTML = `<small>${esc(aw ? (aw.scope === "team" ? `${aw.teamName} / ${aw.name}` : aw.name) : "当前工作区")}</small><button data-act="wsAssets">工作区资料</button>${aw?.scope === "team" ? '<button data-act="syncNow">同步团队更新</button>' : ""}<hr><small>默认生图模型</small><select aria-label="默认生图模型">${(p.models || []).map(([v, l]) => `<option value="${esc(v)}" ${v === p.image ? "selected" : ""}>${esc(l)}</option>`).join("")}</select><hr><button data-act="openSettings">偏好与账号设置</button>`;
        menu.querySelector("select").onchange = async (ev) => {
          if (!ev.isTrusted) return;
          await call("image", { model: ev.target.value });
          if (typeof refreshSidebarAccount === "function") refreshSidebarAccount(true);
        };
      }
      menu.onclick = async (ev) => {
        const act = ev.target.dataset.act;
        if (!act || !ev.isTrusted) return;
        if (act === "btnRefresh") { await call(act); return popup(b); }
        menu.hidePopover();
        if (act === "openSettings") {
          document.dispatchEvent(new CustomEvent("collab:openSettings", { detail: JSON.stringify({}) }));
          return;
        }
        if (act === "profile") { state.profAvatarColor = state.me?.user?.avatarColor || ""; showPage("profile"); return refreshMe(); }
        if (act === "hub") { state.hubDetail = null; showPage("hub"); return loadHub(); }
        if (act === "teams") { state.joinTab = "code"; return showPage("teamsJoin"); }
        if (act === "wsRule" || act === "wsSkill" || act === "wsMaterial" || act === "wsAssets") {
          const aw = activeWorkspace();
          if (aw) {
            state.wsAssetsKind = act === "wsSkill" ? "skill" : act === "wsMaterial" ? "material" : act === "wsRule" ? "rule" : "";
            state.wsAssetsWsId = aw.id;
            showPage("wsAssets");
            return loadWorkspaceAssets(aw.id);
          }
          return;
        }
        if (act === "syncNow") { const aw = activeWorkspace(); if (aw?.scope === "team") { const r = await call("syncTeamWorkspace", { workspaceId: aw.id, force: true }); applyReconciledWorkspaces(r); notice(r?.error || "团队工作区已同步至最新"); } return; }
        if (side) { if (act !== "btnLogout" || confirm("确认退出当前账号？")) await call(act); }
      };
      showPop(b);
    }

    if (role === "hero") {
      nav.style.cssText = "display:flex;gap:4px;color:#9E9E9E;font-size:12px";
      await initData();
      heroBtn = button("folder", "工作区资料", async () => {
        await initData();
        const aw = activeWorkspace();
        if (aw) { state.wsAssetsKind = ""; state.wsAssetsWsId = aw.id; showPage("wsAssets"); await loadWorkspaceAssets(aw.id); }
      }, true);
      updateHeroBadge();
    } else if (side) {
      await initData();
      const list = document.querySelector('[class$="_panelList"],[class*="_panelList "]');
      if (wide && list) {
        const box = document.createElement("div");
        box.dataset.courseLibrary = "";
        list.parentElement.querySelector("[data-course-library]")?.remove();
        box.style.gridArea = "2 / 2 / -1 / 2";
        box.style.minHeight = "0";
        box.style.height = "100%";
        box.style.display = "flex";
        box.style.flexDirection = "column";
        box.style.overflow = "hidden";
        list.style.gridArea = "5 / 2";
        list.before(box);
        const library = host(box);
        sheet(library, styleCss);
        library.append(navigation);
        new ResizeObserver(fitSurface).observe(box);
        list.style.display = "none";
        if (!window.__cocollabDshMountedSent) {
          window.__cocollabDshMountedSent = true;
          requestAnimationFrame(() => requestAnimationFrame(() => ipcRenderer.send("brand:dshMounted")));
        }
      } else {
        document.querySelector("[data-course-library]")?.remove();
        if (list) { list.style.gridArea = ""; list.style.display = ""; }
      }
      let cachedProfile = null;
      const emitAccountState = () => {
        const u = state.me?.user || {};
        const st = state.me?.stats || { teamsCount: (state.me?.teams || []).length, uploaded: 0, updates: 0, hubPublished: 0 };
        const p = cachedProfile || { name: "", balance: "--", logout: "切换账号", image: "", models: [], appVersion: "" };
        const dispName = p.logout && p.logout !== "切换账号" ? p.logout : (u.displayName || p.name || "我的账号");
        const payload = {
          displayName: dispName,
          username: p.name || "",
          balance: p.balance || "--",
          logoutLabel: p.logout || "切换账号",
          roleTitle: u.roleTitle || "",
          school: u.school || "",
          college: u.college || "",
          major: u.major || "",
          grade: u.grade || "",
          uid: u.uid || "",
          avatarColor: u.avatarColor || avatarColorFor(dispName),
          stats: st,
          imageModel: p.image || "",
          imageModels: Array.isArray(p.models) ? p.models : [],
          appVersion: p.appVersion || "",
          prefs: {
            collabVisibility: state.prefs?.collabVisibility || "auto",
            teamUpdateReminders: state.prefs?.teamUpdateReminders !== false,
          },
        };
        document.dispatchEvent(new CustomEvent("collab:account", { detail: JSON.stringify(payload) }));
      };
      const syncProfile = async () => {
        cachedProfile = await call("profile").catch(() => cachedProfile);
        emitAccountState();
      };
      refreshSidebarAccount = (forceProfile = false) => {
        if (forceProfile) syncProfile().catch(() => {});
        else emitAccountState();
      };
      await syncProfile();
      emitDockState();
      if (!window.__cocollabAccountBridgeInstalled) {
        window.__cocollabAccountBridgeInstalled = true;
        document.addEventListener("collab:requestAccount", () => {
          if (typeof refreshSidebarAccount === "function") refreshSidebarAccount(true);
        });
        document.addEventListener("collab:requestDock", () => {
          emitDockState();
        });
        document.addEventListener("collab:dockAction", async (ev) => {
          try {
            const req = JSON.parse(ev.detail || "{}");
            await initData();
            const aw = activeWorkspace();
            if (req.action === "openWsAssets") {
              if (!aw) return notice("请先创建一个工作区");
              state.wsAssetsKind = req.kind || "rule";
              state.wsAssetsWsId = aw.id;
              showPage("wsAssets");
              await loadWorkspaceAssets(aw.id);
            } else if (req.action === "createInChat") {
              await startChatAssetWorkflow(aw, req.kind === "rule" ? "rule" : "skill");
            } else if (req.action === "refreshWsCounts") {
              await refreshCounts("", { force: true, reloadOpenList: true });
              emitDockState();
              notice("已重新扫描本地工作区");
            } else if (req.action === "openFolder") {
              if (aw?.dir) await call("openFolder", { dir: aw.dir });
            } else if (req.action === "openHub") {
              if (typeof req.school === "string") state.hubSchool = req.school;
              state.hubDetail = null;
              showPage("hub");
              await loadHub();
            } else if (req.action === "openTeamsJoin") {
              state.joinTab = req.tab || "code";
              showPage("teamsJoin");
            } else if (req.action === "openTeamDetail" && req.teamId) {
              state.teamTab = "assets";
              showPage("teamDetail");
              await loadTeamDetail(req.teamId);
            } else if (req.action === "savePrefs") {
              const res = await call("savePrefs", {
                prefs: {
                  ...(req.collabVisibility !== undefined ? { collabVisibility: req.collabVisibility } : {}),
                  ...(req.teamUpdateReminders !== undefined ? { teamUpdateReminders: Boolean(req.teamUpdateReminders) } : {}),
                },
              });
              if (res?.error) return notice(res.error);
              if (res?.data?.prefs) state.prefs = res.data.prefs;
              renderNav();
              renderUpdateBar();
              if (typeof refreshSidebarAccount === "function") refreshSidebarAccount(false);
              if (state.page) renderPage();
              notice("协作显示偏好已更新");
            }
          } catch {
            notice("操作未完成，请稍后重试");
          }
        });
        document.addEventListener("collab:accountAction", async (ev) => {
          try {
            const req = JSON.parse(ev.detail || "{}");
            if (req.action === "refresh") {
              await call("btnRefresh");
              await refreshMe().catch(() => {});
              if (typeof refreshSidebarAccount === "function") refreshSidebarAccount(true);
              notice("余额与账户信息已刷新");
            } else if (req.action === "topup") {
              await call("btnTopup");
            } else if (req.action === "logout") {
              if (confirm("确认退出当前账号？")) await call("btnLogout");
            } else if (req.action === "openProfile") {
              state.profAvatarColor = state.me?.user?.avatarColor || "";
              state.profFocusSchool = Boolean(req.focusSchool);
              showPage("profile");
              await refreshMe();
            } else if (req.action === "setImageModel" && typeof req.model === "string") {
              await call("image", { model: req.model });
              if (typeof refreshSidebarAccount === "function") refreshSidebarAccount(true);
              notice("默认生图模型已更新");
            }
          } catch {
            notice("操作未完成，请稍后重试");
          }
        });
      }
      const timer = setInterval(() => { if (!node.isConnected) clearInterval(timer); else syncProfile().catch(() => {}); }, 15000);
    } else if (role === "tools") {
      button("tools", "快捷工具与生图模型", popup, false);
    }
  }

  document.addEventListener("cocollab:mount", ({ target }) => {
    const role = target.dataset?.cocollabSeat;
    if (role === "sidebar" || role === "tools" || role === "hero") mountControls(target).catch(console.error);
  });
})();
