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
  function renderAttributionHtml(a, isFile = false) {
    const parts = [];
    const creator = a.authorName || "";
    const updater = a.updatedByName || "";
    const reviewer = a.approvedByName || "";
    const contribs = Array.isArray(a.contributors) ? a.contributors.filter((c) => c && c.name) : [];
    if (creator) {
      if (updater && updater !== creator) {
        parts.push(`<span class="attrib-pill" title="最初上传/创建者">${avatarHtml(creator, a.authorAvatarColor, 16)}首创 ${esc(creator)}</span>`);
        parts.push(`<span class="attrib-pill" title="最近一次内容更新者">${avatarHtml(updater, a.updatedByAvatarColor, 16)}更新 ${esc(updater)}</span>`);
      } else {
        const verb = a.version > 1 ? "上传/更新" : "上传";
        parts.push(`<span class="attrib-pill" title="由 ${esc(creator)} 上传与维护">${avatarHtml(creator, a.authorAvatarColor, 16)}${verb} ${esc(creator)}</span>`);
      }
    }
    if (reviewer && reviewer !== (updater || creator)) {
      parts.push(`<span class="badge muted" style="font-size:11px;padding:1px 7px" title="经团队管理员审阅入库">审阅 ${esc(reviewer)}</span>`);
    }
    if (contribs.length >= 2) {
      const tip = contribs.map((c) => `${c.name}（${c.count || 1}次）`).join("、");
      parts.push(`<span title="全部贡献者：${esc(tip)}">共 ${contribs.length} 人贡献</span>`);
    }
    if (a.relPath && !creator) parts.push(`<span>${esc(a.relPath)}</span>`);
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

  const state = {
    sidebarMode: "personal",
    showArchivedSidebar: false,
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
    teamContributorUid: "",
    profAvatarColor: "",
    assetHistoryData: null, // { teamId, asset, versions, compareVersion }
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
  };

  const call = (action, args) => ipcRenderer.invoke("study", action, { id, ...args });

  function notice(text, sticky = false) {
    let n = document.querySelector("[data-collab-notice]");
    if (!n) {
      n = document.createElement("div");
      n.dataset.collabNotice = "";
      n.setAttribute("role", "status");
      n.style.cssText =
        "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1f3756;color:#fff;max-width:74vw;border-radius:12px;padding:11px 18px;box-shadow:0 6px 26px #1829382a;z-index:2147483647;font:13.5px/1.55 system-ui";
      document.body.append(n);
    }
    n.textContent = text;
    clearTimeout(noticeTimer);
    if (!sticky) noticeTimer = setTimeout(() => n.remove(), 4500);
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
    .menu{position:fixed;inset:auto;margin:0;width:240px;background:#fff;color:#243954;padding:6px;border-radius:13px;border:1px solid #dfe6ef;box-shadow:0 6px 28px #1d395522;max-height:85vh;overflow:auto}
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
    const u = aw && aw.scope === "team" && !aw.pinned && !aw.archived ? aw.pendingUpdate : null;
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
      :host{font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#18283e}
      *{box-sizing:border-box}
      .bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 13px;border-radius:12px;background:rgba(255,255,255,.96);backdrop-filter:blur(10px);border:1px solid rgba(54,93,147,.22);box-shadow:0 8px 26px rgba(24,42,68,.09)}
      .tag{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:#edf3fc;color:#365d93;white-space:nowrap}
      .txt{flex:1;min-width:180px;font-size:13px;color:#223856;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .btns{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      button{font:inherit;font-size:12.5px;font-weight:500;padding:5px 10px;border-radius:8px;cursor:pointer;border:1px solid rgba(46,79,126,.2);background:#fff;color:#2e4f7e;transition:background-color .15s}
      button:hover:not(:disabled){background:#f3f7fd}
      button.primary{background:#365d93;color:#fff;border-color:#365d93}
      button.primary:hover:not(:disabled){background:#294b7d}
      button.ghost{border-color:transparent;color:#5e7390}
      button.ghost:hover:not(:disabled){background:rgba(54,93,147,.06);color:#18283e}
      button:disabled{opacity:.5;cursor:not-allowed}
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
    if (res.data.wsCountsMap) state.wsCountsMap = res.data.wsCountsMap;
    if (res.data.counts) state.activeWsCounts = res.data.counts;
    if (res.data.localCounts) state.activeWsLocalCounts = res.data.localCounts;
    const nextKey = JSON.stringify(state.wsCountsMap || {});
    renderNav();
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
          if (state.me?.user?.school && !state.hubSchool) state.hubSchool = state.me.user.school;
          renderNav();
          if (state.page) renderPage();
          renderUpdateBar();
          const aw = activeWorkspace();
          if (aw && aw.scope === "team" && aw.teamId && !aw.pinned && !aw.archived) {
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
      if (state.page) renderPage();
    }
  }

  function openDshWorkspace(ws, forceNewSession = false, initialPrompt = "") {
    if (!ws?.dir) return;
    document.dispatchEvent(
      new CustomEvent("collab:openWorkspace", {
        detail: JSON.stringify({
          dir: ws.dir,
          title: ws.scope === "team" ? `[团队] ${ws.teamName} · ${ws.name}` : ws.name,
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
    refreshCounts("", { force: true });
    if (state.page === "teamDetail") renderPage();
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
          ? `团队 · ${ws.teamName} / ${ws.name}${ws.pinned ? "（已锁定）" : ""}`
          : `个人 · ${ws.name}`
        : "工作区资料";
    }
  }

  // ---- Sidebar Render ----
  function renderNav() {
    const aw = activeWorkspace();
    const allTeams = state.me?.teams || [];
    const activeTeams = allTeams.filter((t) => !t.archived);
    const archivedTeams = allTeams.filter((t) => t.archived);
    const totalPending = state.me?.pendingApprovalsCount || 0;
    const personalWs = state.workspaces.filter((w) => w.scope === "personal" && !w.archived);
    const archivedWs = state.workspaces.filter((w) => w.archived);
    const teamWsList = state.workspaces.filter((w) => w.scope === "team" && !w.archived);
    const activeRows = (state.dshState.rows || []).filter(
      (r) => !r.blank && (!aw || normPath(r.workspacePath) === normPath(aw.dir))
    );
    const schoolLabel = state.me?.user?.school ? `学校公共区 · ${state.me.user.school}` : "全校公共资源区";

    let bodyHtml = "";
    if (state.sidebarMode === "personal") {
      bodyHtml = `
        <div class="sec-head">
          <small>工作区</small>
          <button class="plain sm" data-do="openCreatePersonalWs" title="新建个人工作区">＋</button>
        </div>
        ${personalWs
          .map((w) => {
            const isSel = aw?.id === w.id && !state.page;
            const lc = getWsLocalCounts(w.id).total || 0;
            return `<div class="ws-row">
              <button class="entry ${isSel ? "selected" : ""}" data-do="switchWs" data-wid="${esc(w.id)}" title="${esc(w.dir)}">
                ${icon("folder", 15)}<span class="clip">${esc(w.name)}</span>
                ${lc > 0 ? `<span class="badge ok" style="padding:0 6px;font-size:10.5px" title="本地 ${lc} 项">${lc}</span>` : ""}
              </button>
              <button class="gear" data-do="openWsAssets" data-wid="${esc(w.id)}" title="管理工作区配置">${icon("sliders", 13)}</button>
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
      `;
    } else {
      bodyHtml = `
        <div class="sec-head">
          <small>团队（${activeTeams.length}）</small>
          <div class="row" style="gap:2px">
            <button class="plain sm" data-do="openTeamsJoin" data-jtab="code" title="输入邀请码或搜索加入团队">加入</button>
            <button class="plain sm" data-do="openTeamsJoin" data-jtab="create" title="创建新团队">＋</button>
          </div>
        </div>
        ${
          activeTeams.length === 0
            ? '<small style="padding:4px 8px">暂无团队，点右上角加入或创建。</small>'
            : activeTeams
                .map((t) => {
                  const childWs = teamWsList.filter((w) => w.teamId === t.id);
                  return `<div class="team-block">
                    <div class="team-head">
                      ${icon("cloud", 14)}
                      <button class="team-name" data-do="openTeamDetail" data-tid="${esc(t.id)}" title="打开团队云端资料库（云端 ${t.assetCount ?? 0} 项）">${esc(t.name)}</button>
                      ${t.pendingApprovals ? `<span class="dot-count" title="${t.pendingApprovals} 条待审阅">${t.pendingApprovals}</span>` : ""}
                      <span class="badge ${t.isAdmin ? "" : "muted"}" title="团队云端 ${t.assetCount ?? 0} 项">${t.role === "owner" ? "负责" : t.isAdmin ? "管理" : "成员"}</span>
                    </div>
                    ${childWs
                      .map((w) => {
                        const isSel = aw?.id === w.id && !state.page;
                        const outdated = !w.pinned && (w.syncedRevision || 0) < (t.revision || 1);
                        const lc = getWsLocalCounts(w.id).total || 0;
                        return `<div class="ws-row">
                          <button class="entry ${isSel ? "selected" : ""}" data-do="switchWs" data-wid="${esc(w.id)}" title="${esc(w.dir)}">
                            ${icon("folder", 14)}<span class="clip">${esc(w.name)}</span>
                            ${lc > 0 ? `<span class="badge ok" style="padding:0 6px;font-size:10.5px" title="本机工作区已有 ${lc} 项本地内容">${lc}</span>` : ""}
                            ${w.pinned ? '<span class="s-dot" title="已锁定版本"></span>' : outdated ? '<span class="s-dot warn" title="团队有新更新"></span>' : ""}
                          </button>
                          <button class="gear" data-do="openWsAssets" data-wid="${esc(w.id)}" title="管理工作区配置">${icon("sliders", 13)}</button>
                        </div>`;
                      })
                      .join("")}
                    <button class="plain sm wide" style="text-align:left;margin-top:2px" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" title="在此团队下创建自动同步的本地工作区">＋ 新工作区</button>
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
      `;
    }

    navigation.innerHTML = `
      <div class="seg" role="tablist">
        <button class="${state.sidebarMode === "personal" ? "active" : ""}" data-do="sideMode" data-mode="personal">个人</button>
        <button class="${state.sidebarMode === "team" ? "active" : ""}" data-do="sideMode" data-mode="team">
          团队 ${totalPending ? `<span class="dot-count">${totalPending}</span>` : ""}
        </button>
      </div>
      <button class="entry ${state.page === "hub" ? "selected" : ""}" data-do="openHub" title="浏览与下载全校公开分享的规范、方法与资料">
        ${icon("globe", 16)}<span class="clip">${esc(schoolLabel)}</span>
      </button>
      ${bodyHtml}
      ${
        aw
          ? (() => {
              const lc = getWsLocalCounts(aw.id);
              return `<div class="sec-head">
                <small class="clip" title="本机本地列表（与团队云端分开展示）· 当前工作区：${esc(aw.name)}（${esc(aw.dir)}）">本地 · ${esc(aw.name)}</small>
                <button class="ico-mini" data-do="refreshSideCounts" title="重新扫描本地磁盘">${icon("sync", 12)}</button>
              </div>
              <button class="entry ${state.page === "wsAssets" && state.wsAssetsWsId === aw.id && state.wsAssetsKind === "rule" ? "selected" : ""}" data-do="openWsCategory" data-wid="${esc(aw.id)}" data-kind="rule" title="本机工作区的规范列表（不混入团队云端）">
                ${icon("rule", 15)}<span class="clip">本地规范</span><span class="badge ${lc.rule ? "ok" : "muted"}">${lc.rule ?? 0}</span>
              </button>
              <button class="entry ${state.page === "wsAssets" && state.wsAssetsWsId === aw.id && state.wsAssetsKind === "skill" ? "selected" : ""}" data-do="openWsCategory" data-wid="${esc(aw.id)}" data-kind="skill" title="本机工作区的 Skills 列表（不混入团队云端）">
                ${icon("skill", 15)}<span class="clip">本地 Skills</span><span class="badge ${lc.skill ? "ok" : "muted"}">${lc.skill ?? 0}</span>
              </button>
              <button class="entry ${state.page === "wsAssets" && state.wsAssetsWsId === aw.id && state.wsAssetsKind === "material" ? "selected" : ""}" data-do="openWsCategory" data-wid="${esc(aw.id)}" data-kind="material" title="本机工作区的本地文本资料">
                ${icon("material", 15)}<span class="clip">本地资料</span><span class="badge ${lc.material ? "ok" : "muted"}">${lc.material ?? 0}</span>
              </button>`;
            })()
          : ""
      }
      <div class="sec-head"><small>对话</small></div>
      ${
        activeRows.length
          ? activeRows
              .slice(0, 14)
              .map((r) => `<button class="entry ${state.dshState.activeSessionId === r.id && !state.page ? "selected" : ""}" data-do="openChat" data-sid="${esc(r.id)}"><span class="clip">${esc(r.title)}</span></button>`)
              .join("")
          : '<small style="padding:2px 10px">暂无对话</small>'
      }
      <div style="margin-top:10px;border-top:1px solid #e6edf6;padding-top:6px">
        ${(() => {
          const u = state.me?.user;
          const uName = u?.displayName || "个人资料";
          const uSub = [u?.roleTitle, u?.school, u?.major].filter(Boolean).join(" · ") || "完善学校、专业与简介";
          return `<button class="prof-btn ${state.page === "profile" ? "selected" : ""}" data-do="openProfile" title="查看并编辑账号个人信息与协作统计">
            ${avatarHtml(uName, u?.avatarColor, 28)}
            <div class="prof-meta">
              <strong class="clip">${esc(uName)}</strong>
              <span class="clip">${esc(uSub)}</span>
            </div>
          </button>`;
        })()}
      </div>
    `;
  }

  // ---- Reusable Asset Cards ----
  function renderAssetCards(assets, { editable, allowLocalEdit = false, canShareHub, canSubmitTeam, isTeamAdmin, teamId = "", teamArchived = false, workspaceId = "", workspaceDir = "", fileStatus = null, emptyText = "" }) {
    if (!assets.length) {
      return `<div class="note">${esc(emptyText || "暂无条目")}</div>`;
    }
    const SRC_BADGE = {
      ai_disk: '<span class="badge ok" title="本地文件或 AI 在工作过程中创建">本地</span>',
      personal: '<span class="badge ok" title="当前工作区自建">本地</span>',
      agents_custom: '<span class="badge" title="来自 AGENTS.md 自定义区块">AGENTS.md</span>',
      global_skill: '<span class="badge muted" title="本机全局已安装方法">全局</span>',
      global_rule: '<span class="badge muted" title="本机全局规范">全局</span>',
      team_synced: '<span class="badge muted" title="来自团队资料库同步">团队</span>',
    };
    return assets
      .map((a) => {
        const isFile = a.kind === "file";
        const isLink = a.kind === "link";
        const lm = a.linkMeta || {};
        const fst = isFile && fileStatus ? fileStatus[a.id] : null;
        const activeTeamWs = teamId ? state.workspaces.find((w) => w.scope === "team" && w.teamId === teamId && !w.archived) : null;
        const isLocallyOwned = a.source === "personal" || a.source === "ai_disk";
        const cardEditable = !isFile && !isLink && (allowLocalEdit ? isLocallyOwned : editable && isLocallyOwned);
        const cardUploadable = Boolean(canSubmitTeam && !isFile && !isLink && a.source !== "team_synced");
        const cardShareable = Boolean(canShareHub && !isFile && !isLink && (teamId || isLocallyOwned));
        const needsFormat = Boolean(workspaceId && !isFile && !isLink && a.source !== "team_synced" && a.formatCheck && !a.formatCheck.ok);
        const fmtIssues = (a.formatCheck?.issues || []).join("；");
        const assetRef = a.key || a.id;
        return `<div class="card white compact">
          <div class="row wrap">
            <span class="${KIND_BADGE[a.kind] || "badge"}">${KIND_LABELS[a.kind] || a.kind}</span>
            ${isFile ? '<span class="badge muted">附件</span>' : isLink ? `<span class="badge muted">${esc(lm.provider || "外链")}</span>` : ""}
            ${workspaceId && a.source && SRC_BADGE[a.source] ? SRC_BADGE[a.source] : ""}
            ${needsFormat ? `<span class="badge warn" title="格式待整理：${esc(fmtIssues)}">待规范</span>` : ""}
            ${
              isFile && fst
                ? fst.downloaded
                  ? fst.outdated
                    ? '<span class="badge warn" title="云端已有新版">旧版</span>'
                    : '<span class="badge ok" title="已拉取到本地 .cocollab/files/">已下载</span>'
                  : '<span class="badge muted" title="仅同步了目录索引，按需点击拉取">未下载</span>'
                : ""
            }
            <strong class="grow clip">${esc(a.title)}</strong>
            ${a.version ? `<span class="badge muted">v${a.version}</span>` : ""}
          </div>
          ${a.description ? `<p style="font-size:12.5px;margin:5px 0 2px">${esc(a.description)}</p>` : ""}
          ${a.authorName || a.updatedByName ? renderAttributionHtml(a, isFile) : `<small>${[a.relPath || "", isFile && a.fileMeta ? `${a.fileMeta.fileName} (${fmtSize(a.fileMeta.sizeBytes)})` : "", a.updatedAt ? fmtTime(a.updatedAt) : ""].filter(Boolean).join(" · ")}</small>`}
          ${a.tags?.length ? `<div class="chip-bar" style="margin:5px 0 0">${a.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}
          ${
            isFile
              ? `<div class="row wrap" style="margin-top:8px">
                   ${
                     workspaceId
                       ? fst?.downloaded && !fst?.outdated
                         ? `<button class="sm" data-do="openFolder" data-dir="${esc(workspaceDir)}" title="打开本地工作区目录">目录</button>`
                         : `<button class="sm primary" data-do="pullWsFile" data-wid="${esc(workspaceId)}" data-aid="${esc(a.id)}" title="下载到本地工作区 .cocollab/files/">${fst?.outdated ? "更新" : "拉取"}</button>`
                       : `<button class="sm primary" data-do="downloadTeamFile" data-tid="${esc(teamId)}" data-key="${esc(a.fileMeta?.objectKey || "")}" data-fname="${esc(a.fileMeta?.fileName || a.title)}" title="另存到电脑任意位置">下载</button>
                          ${activeTeamWs ? `<button class="sm" data-do="pullWsFile" data-wid="${esc(activeTeamWs.id)}" data-aid="${esc(a.id)}" title="拉取到工作区「${esc(activeTeamWs.name)}」">拉取到工作区</button>` : ""}`
                   }
                 </div>`
              : isLink
                ? `<div class="row wrap" style="margin-top:6px;padding:7px 10px;border-radius:10px;background:#f7faff;border:1px solid var(--cc-hairline)">
                     <code class="grow clip" style="font-size:12px;color:#2e4f7e">${esc(lm.url || "")}</code>
                     ${lm.extractCode ? `<button class="sm" data-do="copyText" data-text="${esc(lm.extractCode)}" data-label="提取码" title="点击复制提取码">码: ${esc(lm.extractCode)}</button>` : ""}
                     <button class="sm primary" data-do="openExtLink" data-url="${esc(lm.url || "")}" title="在浏览器打开链接">打开</button>
                   </div>
                   ${a.content ? `<details style="margin-top:4px"><summary>说明</summary><div class="code-box">${esc(a.content)}</div></details>` : ""}`
                : `<details><summary>正文</summary><div class="code-box">${esc(a.content)}</div></details>`
          }
          <div class="row wrap" style="margin-top:8px">
            ${needsFormat ? `<button class="sm pill-ai ico-btn" data-do="aiNormalizeAsset" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}" title="让 AI 按提交标准转换格式（${esc(fmtIssues)}）">${icon("sparkle", 13)}AI 规范化</button>` : ""}
            ${cardUploadable ? `<button class="sm primary" data-do="uploadSingleLocalToTeam" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}" title="选择目标团队上传此条目">上传</button>` : ""}
            ${cardEditable && a.kind !== "doc" ? `<button class="sm ico-btn" data-do="refineInChat" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}" title="跳转到工作区对话，由 AI 协助迭代优化">${icon("sparkle", 13)}对话优化</button>` : ""}
            ${cardEditable ? `<button class="sm" data-do="editLocalAsset" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}" title="微调文本内容">编辑</button>` : ""}
            ${cardEditable ? `<button class="sm danger" data-do="delLocalAsset" data-wid="${esc(workspaceId)}" data-aid="${esc(assetRef)}">删除</button>` : ""}
            ${teamId ? `<button class="sm" data-do="openAssetHistory" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}" title="查看与恢复历史版本">历史</button>` : ""}
            ${isTeamAdmin && !teamArchived && !isFile ? `<button class="sm" data-do="editTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}">编辑</button>` : ""}
            ${isTeamAdmin && !teamArchived ? `<button class="sm danger" data-do="archiveTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}" data-arch="1" title="下架并保留历史版本">归档</button>` : ""}
            ${!isTeamAdmin && teamId && !teamArchived && !isFile ? `<button class="sm" data-do="submitUpdateTeamAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}" title="提交修订建议给管理员审阅">提修订</button>` : ""}
            ${!isTeamAdmin && teamId && !teamArchived ? `<button class="sm plain" data-do="submitArchiveAsset" data-tid="${esc(teamId)}" data-aid="${esc(a.id)}" title="建议管理员归档此项">建议归档</button>` : ""}
            ${cardShareable ? `<button class="sm plain" data-do="shareToHub" data-kind="${esc(a.kind)}" data-title="${esc(a.title)}" data-desc="${esc(a.description || "")}" data-tags="${esc((a.tags || []).join(" "))}" data-aid="${esc(assetRef)}" data-src="${teamId ? "team" : "personal"}" data-wid="${esc(workspaceId)}" data-tid="${esc(teamId)}" title="分享到全校公共资源区">分享</button>` : ""}
          </div>
        </div>`;
      })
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

    const topBar = `<div class="row"><button class="plain" data-do="closePage" title="返回工作区对话">← 返回</button><div class="grow"></div>${state.page !== "hub" ? '<button class="sm" data-do="openHub" title="浏览全校公共资源区">公共区</button>' : ""}</div>`;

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
        const fileAssets = syncedAll.filter((a) => a.kind === "file");
        const unpulledCount = fileAssets.filter((a) => !state.wsFileStatus[a.id]?.downloaded || state.wsFileStatus[a.id]?.outdated).length;
        const pu = isTeam && !ws.pinned && !ws.archived ? ws.pendingUpdate : null;
        const ruleCnt = localAll.filter((a) => matchesGroup(a.kind, "rule")).length + syncedAll.filter((a) => matchesGroup(a.kind, "rule")).length;
        const skillCnt = localAll.filter((a) => matchesGroup(a.kind, "skill")).length + syncedAll.filter((a) => matchesGroup(a.kind, "skill")).length;
        const matCnt = localAll.filter((a) => matchesGroup(a.kind, "material")).length + syncedAll.filter((a) => matchesGroup(a.kind, "material")).length;
        const localEmptyHint = {
          rule: "本地暂无规范 · 点右侧「对话创建」由 AI 引导生成",
          skill: "本地暂无 Skills · 点右侧「对话创建」由 AI 引导生成，或去公共区下载",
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
               ${teams.length ? `<button class="sm ico-btn" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="rule" title="从本地规范列表勾选上传到团队">${icon("upload", 13)}上传到团队</button>` : ""}`
            : activeTab === "skill"
              ? `<button class="primary sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="skill" title="跳转到对话，由 AI 按标准流程引导创建 Skill 并可持续优化">${icon("sparkle", 13)}对话创建</button>
                 ${teams.length ? `<button class="sm ico-btn" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="skill" title="从本地 Skills 列表勾选上传到团队">${icon("upload", 13)}上传到团队</button>` : ""}`
              : activeTab === "material"
                ? `<button class="sm primary" data-do="openNewLocalAsset" data-wid="${esc(ws.id)}" data-kind="doc" title="新建本地文本资料">＋ 文本</button>
                   ${teams.length ? `<button class="sm" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="material" title="选择本地文本资料上传到团队">上传文本</button>` : ""}`
                : `<button class="primary sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="skill" title="跳转到对话创建 Skill">${icon("sparkle", 13)}创建 Skill</button>
                   <button class="sm ico-btn" data-do="createInChat" data-wid="${esc(ws.id)}" data-kind="rule" title="跳转到对话创建规范">${icon("rule", 13)}创建规范</button>
                   ${teams.length ? `<button class="sm ico-btn" data-do="openLocalPickerFromWs" data-wid="${esc(ws.id)}" data-group="" title="勾选本地条目批量上传到团队">${icon("upload", 13)}上传</button>` : ""}`;

        const activeWsOptions = state.workspaces.filter((w) => !w.archived);
        area.innerHTML = `
          ${topBar}
          <div class="row wrap" style="margin-top:8px">
            <h1 class="grow" style="margin:0">${esc(ws.name)}</h1>
            ${
              activeWsOptions.length > 1
                ? `<select id="wsSwitchSelect" style="padding:4px 10px;font-size:12.5px;max-width:240px" title="切换查看其他工作区的本地列表">
                     ${activeWsOptions
                       .map((w) => {
                         const lc = getWsLocalCounts(w.id).total || 0;
                         return `<option value="${esc(w.id)}" ${w.id === ws.id ? "selected" : ""}>${w.scope === "team" ? `[团队] ${esc(w.teamName)} · ` : "[个人] "}${esc(w.name)}（本地 ${lc}）</option>`;
                       })
                       .join("")}
                   </select>`
                : ""
            }
            <span class="badge ${isTeam ? "ok" : ""}" title="${isTeam ? `所属团队：${esc(ws.teamName)}` : "独立个人工作区"}">${isTeam ? esc(ws.teamName) : "个人"}</span>
            ${ws.pinned ? '<span class="badge warn" title="已锁定版本，暂停接收团队更新">已锁定</span>' : isTeam ? `<span class="badge muted" title="点击下方切换更新策略">${ws.autoSyncText ? "自动同步" : "更新询问"}</span>` : ""}
            ${ws.archived ? '<span class="badge muted">已归档</span>' : ""}
            <span class="q-hint" title="目录：${esc(ws.dir)}${isTeam ? ` · 已同步 #${ws.syncedRevision || 0}` : ""}">?</span>
          </div>
          ${
            pu?.hasChanges
              ? `<div class="bar-sub" style="border-color:rgba(54,93,147,.28);background:#f4f8ff;margin-top:10px">
                  <span class="s-dot warn"></span>
                  <strong style="color:#1b3a66">#${pu.revision}</strong>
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
              <span class="zone-title">${icon("local", 15)}本地列表</span>
              <span class="badge ok">${localFiltered.length}</span>
              <span class="q-hint" title="仅包含本机工作区磁盘与本机全局条目（.cocollab/rules、.agents/skills 等），与团队云端分开展示">?</span>
              <div class="grow"></div>
              <div class="row wrap">${localActionsHtml}</div>
            </div>
            ${renderAssetCards(localFiltered, {
              editable: true,
              allowLocalEdit: true,
              canShareHub: true,
              canSubmitTeam: teams.length > 0,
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
                    <span class="zone-title">${icon("cloud", 15)}团队云端同步 · ${esc(ws.teamName)}</span>
                    <span class="badge">${syncedFiltered.length}</span>
                    <span class="q-hint" title="由团队云端资料库同步而来的只读镜像（第 ${ws.syncedRevision || 0} 次变更），与上方本地条目完全分开">?</span>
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
                  ? `<button class="primary sm ico-btn" data-do="uploadTeamFile" data-tid="${esc(t.id)}" data-sub="${subFlag}" title="选择本地文件直传团队网盘/对象存储">${icon("upload", 13)}${verb}文件</button>
                     <button class="sm ico-btn" data-do="${t.isAdmin ? "openNewTeamLink" : "openSubmitTeamLink"}" data-tid="${esc(t.id)}" title="添加飞书、腾讯文档或网盘分享外链">${icon("link", 13)}外链</button>
                     <button class="sm plain" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="material" title="从本地文本资料列表选择${verb}">选本地</button>`
                  : `<button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="rule" title="从本地规范列表选择${verb}">${icon("rule", 13)}${verb}规范</button>
                     <button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="skill" title="从本地 Skills 列表选择${verb}">${icon("skill", 13)}${verb} Skill</button>
                     <button class="sm ico-btn" data-do="uploadTeamFile" data-tid="${esc(t.id)}" data-sub="${subFlag}" title="选择本地文件上传到团队存储">${icon("upload", 13)}${verb}文件</button>
                     <button class="sm ico-btn" data-do="${t.isAdmin ? "openNewTeamLink" : "openSubmitTeamLink"}" data-tid="${esc(t.id)}" title="添加网盘或在线文档外链">${icon("link", 13)}外链</button>`
            : "";
          const bestLocalWs = pickBestLocalWorkspaceForTeam(t.id, state.teamAssetKind);
          const bestLc = bestLocalWs ? getWsLocalCounts(bestLocalWs.id) : { rule: 0, skill: 0, material: 0, total: 0 };
          const localSummaryParts = [
            bestLc.rule ? `${bestLc.rule} 条规范` : "",
            bestLc.skill ? `${bestLc.skill} 个 Skills` : "",
            bestLc.material ? `${bestLc.material} 份文本` : "",
          ].filter(Boolean);
          tabBody = `
            <div class="row wrap" style="margin-bottom:8px">
              <span class="badge" title="此处为团队云端共享库，与本机本地列表分开展示">${icon("cloud", 12)}云端</span>
              <div class="chip-bar grow" style="margin:0">
                ${["", "rule", "skill", "material"]
                  .map(
                    (g) =>
                      `<button class="chip ${state.teamAssetKind === g ? "active" : ""}" data-do="teamAssetKind" data-kind="${g}">${g ? GROUP_LABELS[g] : "全部"} (${g ? (t.assets || []).filter((a) => matchesGroup(a.kind, g)).length : (t.assets || []).length})</button>`
                  )
                  .join("")}
              </div>
              <span class="q-hint" title="此处显示团队云端资料库；本机工作区的规范与 Skills 请在左侧「本地」列表查看，或点下方按钮从本地选择上传">?</span>
            </div>
            ${actionBtns ? `<div class="row wrap" style="margin:6px 0 10px">${actionBtns}</div>` : ""}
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
              <span class="q-hint" title="团队工作区会自动同步全组规范、方法与索引，并支持一键锁定防覆盖">?</span>
            </div>
            ${
              myTeamWs.length === 0
                ? '<div class="note">暂无本地工作区</div>'
                : myTeamWs
                    .map(
                      (w) => `<div class="card white compact">
                        <div class="row wrap">
                          <span class="s-dot ${w.pinned ? "" : (w.syncedRevision || 0) >= (t.revision || 1) ? "ok" : "warn"}"></span>
                          <strong class="grow clip">${esc(w.name)}</strong>
                          <span class="badge ${w.pinned ? "muted" : (w.syncedRevision || 0) >= (t.revision || 1) ? "ok" : "warn"}">${w.pinned ? "已锁定" : (w.syncedRevision || 0) >= (t.revision || 1) ? "最新" : "有更新"}</span>
                        </div>
                        <small>${esc(w.dir)}</small>
                        <div class="row wrap" style="margin-top:8px">
                          <button class="primary sm" data-do="switchWs" data-wid="${esc(w.id)}">对话</button>
                          <button class="sm" data-do="forceSyncWs" data-wid="${esc(w.id)}">同步</button>
                          <button class="sm" data-do="openWsAssets" data-wid="${esc(w.id)}">配置</button>
                          <button class="sm" data-do="openFolder" data-dir="${esc(w.dir)}">目录</button>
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
              ${!t.archived ? `<button class="primary sm ico-btn" data-do="openLocalPickerFromTeam" data-tid="${esc(t.id)}" data-group="" title="从本地列表选择投稿">${icon("upload", 13)}选择投稿</button>` : ""}
              <div class="grow"></div>
              <span class="q-hint" title="审阅或跟踪成员投稿、修订建议与归档建议；修改类自动标出红删绿增对比">?</span>
            </div>
            ${
              subs.length === 0
                ? '<div class="note">暂无投稿记录</div>'
                : subs
                    .map((s) => {
                      const actLabel = s.action === "archive" ? "归档建议" : s.action === "update" ? "修订" : "新投稿";
                      const stBadge =
                        s.status === "approved"
                          ? '<span class="badge ok">已采纳</span>'
                          : s.status === "rejected"
                            ? '<span class="badge err">已退回</span>'
                            : '<span class="badge warn">待审阅</span>';
                      const isMine = state.me?.user?.uid && String(s.submitterUid) === String(state.me.user.uid);
                      return `<div class="card white compact">
                        <div class="row wrap">
                          <span class="${KIND_BADGE[s.kind] || "badge"}">${KIND_LABELS[s.kind] || s.kind}</span>
                          <span class="badge muted">${actLabel}</span>
                          <strong class="grow clip">${esc(s.title)}</strong>
                          ${stBadge}
                        </div>
                        <small>${esc(s.submitterName)} · ${fmtTime(s.createdAt)}${s.note ? ` · ${esc(s.note)}` : ""}</small>
                        ${s.hasConflict ? `<div class="note err">版本冲突：当前已更新至 v${s.currentVersion}（本建议基于 v${s.baseVersion}），请核对差异后再采纳。</div>` : ""}
                        ${
                          s.action === "archive"
                            ? `<small>建议归档下架此项（历史版本保留）。</small>`
                            : s.kind === "file" && s.fileMeta
                              ? `<div class="row wrap" style="margin-top:6px"><small class="grow">${esc(s.fileMeta.fileName)} (${fmtSize(s.fileMeta.sizeBytes)})</small><button class="sm" data-do="downloadTeamFile" data-tid="${esc(t.id)}" data-key="${esc(s.fileMeta.objectKey)}" data-fname="${esc(s.fileMeta.fileName)}">下载预览</button></div>`
                              : s.action === "update" && s.currentContent
                                ? `${renderDiffHtml(s.currentContent, s.content)}`
                                : `<details open><summary>正文</summary><div class="code-box">${esc(s.content)}</div></details>`
                        }
                        ${
                          s.comments?.length
                            ? `<div class="cmt-list">${s.comments.map((c) => `<div class="cmt-item"><strong>${esc(c.authorName)}${c.isAdmin ? "（管理）" : ""}：</strong>${esc(c.text)} <span style="color:#8aa0bd;font-size:11px">${fmtTime(c.createdAt)}</span></div>`).join("")}</div>`
                            : ""
                        }
                        <div class="row wrap" style="margin-top:8px">
                          ${
                            t.isAdmin && !t.archived && s.status === "pending"
                              ? `<button class="primary sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="approve" data-conflict="${s.hasConflict ? "1" : "0"}">${s.hasConflict ? "覆盖采纳" : "采纳"}</button>
                                 <button class="danger sm" data-do="reviewSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}" data-dec="reject">退回</button>`
                              : ""
                          }
                          ${!t.archived && isMine && s.status !== "approved" && s.action !== "archive" && s.kind !== "file" ? `<button class="sm" data-do="editResubmit" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}">修改重提</button>` : ""}
                          ${!t.archived ? `<button class="sm plain" data-do="commentSub" data-tid="${esc(t.id)}" data-sid="${esc(s.id)}">留言</button>` : ""}
                        </div>
                      </div>`;
                    })
                    .join("")
            }
          `;
        } else if (state.teamTab === "history") {
          const tl = t.timeline || [];
          const archivedAssets = t.archivedAssets || [];
          tabBody = `
            <div class="row wrap" style="margin-bottom:8px">
              <h3 style="margin:0" class="grow">变更与贡献记录</h3>
              <span class="q-hint" title="记录每一次上传、更新、采纳贡献、成员加入与归档；管理员可一键无损回档到任意历史节点">?</span>
            </div>
            ${
              tl.length === 0
                ? '<div class="note">暂无变更记录。</div>'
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
                        ${t.isAdmin && !t.archived && e.revision !== t.revision ? `<button class="sm" data-do="rollbackTeam" data-tid="${esc(t.id)}" data-rev="${e.revision}" title="无损恢复整组资料至此节点">回档</button>` : e.revision === t.revision ? '<span class="badge ok">当前</span>' : ""}
                      </div>`;
                    })
                    .join("")
            }
            <h3 style="margin-top:22px">已归档资料（${archivedAssets.length}）</h3>
            ${
              archivedAssets.length === 0
                ? '<small>暂无已归档资料。</small>'
                : archivedAssets
                    .map(
                      (a) => `<div class="card white compact row wrap">
                        <span class="${KIND_BADGE[a.kind] || "badge"}">${KIND_LABELS[a.kind] || a.kind}</span>
                        <div class="grow">
                          <strong>${esc(a.title)}</strong>
                          <small>v${a.version || 1}${a.authorName ? ` · 上传：${esc(a.authorName)}` : ""}${a.archivedByName ? ` · 归档：${esc(a.archivedByName)}` : ""} · ${fmtTime(a.archivedAt || a.updatedAt)}</small>
                        </div>
                        <button class="sm" data-do="openAssetHistory" data-tid="${esc(t.id)}" data-aid="${esc(a.id)}">历史</button>
                        ${t.isAdmin && !t.archived ? `<button class="primary sm" data-do="archiveTeamAsset" data-tid="${esc(t.id)}" data-aid="${esc(a.id)}" data-arch="0">恢复</button>` : ""}
                      </div>`
                    )
                    .join("")
            }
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
          tabBody = `
            ${
              t.isAdmin && !t.archived
                ? `<div class="card">
                    <h3 style="margin-top:0">团队 8 位邀请码（成员输入即可直接加入）</h3>
                    <div class="invite-box">
                      <span class="invite-code grow">${esc(t.inviteCode || "")}</span>
                      <button class="sm primary" data-do="copyInvite" data-code="${esc(t.inviteCode || "")}">复制邀请码</button>
                      <button class="sm" data-do="resetInvite" data-tid="${esc(t.id)}">重置邀请码</button>
                    </div>
                  </div>`
                : ""
            }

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
                              <label class="field" style="margin:0">WebDAV 地址（https:// 开头）<input id="stDavEndpoint" value="${esc(st.mode === "webdav" ? st.endpoint || "" : activePreset.endpoint || "")}" placeholder="https://dav.jianguoyun.com/dav"></label>
                              <label class="field" style="margin:0">同步目录名（选填）<input id="stDavBasePath" value="${esc(st.mode === "webdav" ? st.basePath || "Cocollab" : "Cocollab")}" placeholder="Cocollab"></label>
                              <label class="field" style="margin:0">账号（坚果云注册邮箱）<input id="stDavUser" value="${esc(st.mode === "webdav" ? st.username || "" : "")}" placeholder="例如：mentor@edu.cn"></label>
                              <label class="field" style="margin:0">应用密码（非登录密码）<input id="stDavPass" type="password" value="" placeholder="${st.configured && st.mode === "webdav" ? "留空保持原应用密码不变" : "填入坚果云生成的第三方应用密码"}"></label>
                            </div>
                          </div>
                          <div id="stS3Fields" style="display:${isDav ? "none" : "block"}">
                            <div class="grid2" style="margin-top:8px">
                              <label class="field" style="margin:0">存储桶名（Bucket）<input id="stBucket" value="${esc(st.mode !== "webdav" ? st.bucket || "" : "")}" placeholder="例如：lab-docs"></label>
                              <label class="field" style="margin:0">Endpoint（https:// 开头）<input id="stEndpoint" value="${esc(st.mode !== "webdav" ? st.endpoint || "" : activePreset.endpoint || "")}" placeholder="https://s3.bitiful.net"></label>
                              <label class="field" style="margin:0">Region（区域代号）<input id="stRegion" value="${esc(st.mode !== "webdav" ? st.region || "cn-east-1" : activePreset.region || "cn-east-1")}" placeholder="cn-east-1 / auto"></label>
                              <label class="field" style="margin:0">Access Key ID<input id="stAk" value="" placeholder="${st.configured && st.mode !== "webdav" ? `当前：${st.accessKeyMasked}（重填可更换）` : "填入 Access Key"}"></label>
                              <label class="field" style="margin:0">Secret Access Key<input id="stSk" type="password" value="" placeholder="${st.configured && st.mode !== "webdav" ? "留空保持原密钥不变" : "填入 Secret Key（加密保存）"}"></label>
                              <label class="field" style="margin:0">自定义下载域名（选填）<input id="stPublicUrl" value="${esc(st.mode !== "webdav" ? st.publicBaseUrl || "" : "")}" placeholder="留空自动使用 5 分钟临时链接"></label>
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

        const headerMembers = (t.members || []).slice(0, 6);
        area.innerHTML = `
          ${topBar}
          <div class="row wrap" style="margin-top:8px">
            <h1 class="grow" style="margin:0">${esc(t.name)}</h1>
            <span class="badge ${t.isAdmin ? "ok" : "muted"}">${ROLE_LABELS[t.role] || "成员"}</span>
            ${t.archived ? '<span class="badge warn" title="已结题归档，处于只读封存状态">只读归档</span>' : `<span class="badge" title="团队累计变更版本">#${t.revision || 1}</span>`}
            ${!t.archived ? `<button class="primary sm" data-do="openCreateTeamWs" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" title="在此团队下新建自动同步的本地工作区">＋ 新工作区</button>` : ""}
            <button class="sm ico-btn" data-do="refreshTeam" data-tid="${esc(t.id)}" title="刷新团队最新资料">${icon("sync", 13)}刷新</button>
          </div>
          <div class="row wrap" style="margin-top:6px">
            ${t.school || t.description ? `<small class="grow" style="margin:0">${[t.school, t.description].filter(Boolean).join(" · ")}</small>` : '<span class="grow"></span>'}
            <button class="av-stack" data-do="teamTab" data-tab="members" title="查看团队全部 ${(t.members || []).length} 位成员与贡献统计">
              ${headerMembers.map((m) => avatarHtml(m.displayName, m.avatarColor, 22)).join("")}
              <span class="av-stack-lbl">${(t.members || []).length} 位成员</span>
            </button>
          </div>
          ${t.archived ? '<div class="banner-arch">团队已只读封存，历史永久可查，可在「设置」中解档或复用开新届。</div>' : ""}
          <div class="tabs">
            <button class="${state.teamTab === "assets" ? "active" : ""}" data-do="teamTab" data-tab="assets">资料库 (${(t.assets || []).length})</button>
            <button class="${state.teamTab === "members" ? "active" : ""}" data-do="teamTab" data-tab="members">成员 (${(t.members || []).length}) ${pendingJoins.length ? `<span class="dot-count">${pendingJoins.length}</span>` : ""}</button>
            <button class="${state.teamTab === "workspaces" ? "active" : ""}" data-do="teamTab" data-tab="workspaces">工作区 (${myTeamWs.length})</button>
            <button class="${state.teamTab === "submissions" ? "active" : ""}" data-do="teamTab" data-tab="submissions">投稿 ${pendingSubs.length ? `<span class="dot-count">${pendingSubs.length}</span>` : ""}</button>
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
                <label class="field">团队 8 位邀请码<input id="inpInviteCode" maxlength="16" placeholder="例如：QUT2026A" style="text-transform:uppercase;font-family:Consolas,monospace"></label>
                <button class="primary" data-do="doJoinCode">立即加入团队</button>
              </div>`
            : state.joinTab === "search"
              ? `<div class="row">
                  <input class="grow" id="inpDiscoverQ" type="search" value="${esc(state.discoverQ)}" placeholder="搜索团队名称、课题组或学校…">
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
                  <label class="field">团队名称<input id="inpTeamName" maxlength="60" placeholder="例如：智能制造课题组 / 2026国赛建模一队"></label>
                  <label class="field">所属学校（选填）<input id="inpTeamSchool" maxlength="40" value="${esc(state.me?.user?.school || "")}" placeholder="例如：青岛理工大学"></label>
                  <label class="field">团队简介（选填）<textarea id="inpTeamDesc" rows="3" maxlength="300" placeholder="说明研究方向、课程或计划共用的方法与规范…"></textarea></label>
                  <label class="row" style="margin:10px 0"><input type="checkbox" id="chkDiscoverable" checked><span>允许同学搜索团队名提交加入申请（同时支持邀请码直进）</span></label>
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
        area.innerHTML = `
          ${topBar}
          <div class="row wrap" style="margin-top:8px">
            <button class="plain" data-do="hubBack">← 返回公共区列表</button>
            <span class="${KIND_BADGE[a.kind] || "badge"}">${KIND_LABELS[a.kind] || a.kind}</span>
            ${a.school ? `<span class="badge muted">${esc(a.school)}</span>` : ""}
            <span class="badge ok">已下载 ${a.downloadCount || 0} 次</span>
          </div>
          <h1>${esc(a.title)}</h1>
          <small>分享者：${esc(a.authorName)}${a.sourceTeamName ? ` · 来自团队「${esc(a.sourceTeamName)}」` : ""} · ${fmtTime(a.createdAt)}</small>
          ${a.description ? `<p>${esc(a.description)}</p>` : ""}
          ${a.tags?.length ? `<div class="chip-bar">${a.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}
          <div class="dl-box">
            <h3 style="margin-top:0">一键下载并安装到工作区</h3>
            <div class="grid2">
              <div class="card white" style="margin:0">
                <strong style="font-size:13.5px">下载到我的个人工作区</strong>
                <small>自动写入该工作区目录，对话中立即生效</small>
                <select id="selDlPersonal" class="wide">${personalWs.map((w) => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}</select>
                <button class="primary wide" data-do="hubDlPersonal" data-hid="${esc(a.id)}" ${personalWs.length ? "" : "disabled"}>下载到该个人工作区</button>
              </div>
              <div class="card white" style="margin:0">
                <strong style="font-size:13.5px">下载到我管理的团队</strong>
                <small>管理员直接入库并自动同步全组工作区；成员将自动提交引入建议给管理员</small>
                ${
                  myTeams.length
                    ? `<select id="selDlTeam" class="wide">${myTeams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}（${t.isAdmin ? "管理·直装" : "成员·提交建议"}）</option>`).join("")}</select>
                       <button class="primary wide" data-do="hubDlTeam" data-hid="${esc(a.id)}">引入到选定团队</button>`
                    : '<small style="margin-top:10px">你还没有加入活跃团队，可在左侧「团队」中创建或加入。</small>'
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
          <div class="row wrap" style="margin-top:8px">
            <h1 class="grow" style="margin:0">全校公共资源区</h1>
            <button class="sm ico-btn" data-do="refreshHub" ${state.hubLoading ? "disabled" : ""} title="刷新公共区">${icon("sync", 13)}${state.hubLoading ? "…" : "刷新"}</button>
            <button class="primary sm" data-do="openPublishHub" title="公开分享规范、方法或模板">＋ 发布</button>
          </div>
          <div class="row" style="margin-top:10px">
            <input class="grow" id="inpHubQ" type="search" value="${esc(state.hubQ)}" placeholder="搜索规范、方法与流程、模板或标签…">
            <button class="primary sm" data-do="hubSearch">搜索</button>
          </div>
          <div class="chip-bar">
            <button class="chip ${!state.hubSchool ? "active" : ""}" data-do="hubSchool" data-school="">全站</button>
            ${allSchools.map((sc) => { const cnt = schools.find((x) => x.name === sc)?.count; return `<button class="chip ${state.hubSchool === sc ? "active" : ""}" data-do="hubSchool" data-school="${esc(sc)}">${esc(sc)}${cnt != null ? ` (${cnt})` : ""}</button>`; }).join("")}
          </div>
          <div class="chip-bar">
            ${["", "rule", "skill", "material"].map((g) => `<button class="chip ${state.hubKind === g ? "active" : ""}" data-do="hubKind" data-kind="${g}">${g ? GROUP_LABELS[g] : "全部"}</button>`).join("")}
            <span style="width:8px"></span>
            <button class="chip ${state.hubSort === "latest" ? "active" : ""}" data-do="hubSort" data-sort="latest">最新</button>
            <button class="chip ${state.hubSort === "popular" ? "active" : ""}" data-do="hubSort" data-sort="popular">热门</button>
          </div>
          ${state.hubError ? `<div class="note err">${esc(state.hubError)}</div>` : ""}
          ${
            !state.hubLoading && !state.hubError && state.hubItems.length === 0
              ? `<div class="note">${state.hubSchool || state.hubQ || state.hubKind ? "暂无匹配资源" : "公共资源区暂无内容，欢迎分享第一份"}</div>`
              : `<div class="grid2">${state.hubItems
                  .map(
                    (it) => `<div class="card white compact" style="margin:0;display:flex;flex-direction:column;gap:6px">
                      <div class="row wrap"><span class="${KIND_BADGE[it.kind] || "badge"}">${KIND_LABELS[it.kind] || it.kind}</span><strong class="grow clip">${esc(it.title)}</strong>${it.downloadCount ? `<span class="badge ok">↓ ${it.downloadCount}</span>` : ""}</div>
                      <small>${[it.school, it.authorName, it.sourceTeamName || ""].filter(Boolean).join(" · ")}</small>
                      <p style="font-size:12.5px;margin:0;flex:1">${esc(it.description || it.excerpt)}</p>
                      ${it.tags?.length ? `<div class="chip-bar" style="margin:0">${it.tags.map((t) => `<span class="tag"># ${esc(t)}</span>`).join("")}</div>` : ""}
                      <div class="row" style="margin-top:4px"><button class="primary sm grow" data-do="hubOpen" data-hid="${esc(it.id)}">查看与下载</button></div>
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
        <small>${isTeam ? "创建后会自动拉取并同步该团队的全部方法、流程、规范与文档到此目录。" : "每个个人工作区对应一个独立本地文件夹，可自由管理自己的方法与资料。"}</small>
        <div class="card white">
          <label class="field">工作区名称<input id="inpWsName" maxlength="60" placeholder="${isTeam ? "例如：开题实验工作区" : "例如：毕业论文 / 课程实验"}"></label>
          <label class="field">本地目录（留空自动创建独立目录）
            <div class="row" style="margin-top:5px">
              <input class="grow" id="inpWsDir" style="margin-top:0" value="${esc(state.createWsCustomDir)}" placeholder="默认自动创建，或点右侧选择电脑上已有文件夹">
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
          <label class="field">标题<input id="edTitle" maxlength="80" value="${esc(a.title || "")}" placeholder="例如：课题组论文格式规范 / 文献精读三步法 / 国赛数据集网盘"></label>
          ${ed.mode === "hub_publish" ? `<label class="field">所属学校<input id="edSchool" maxlength="40" value="${esc(ed.school || state.me?.user?.school || "")}" placeholder="例如：青岛理工大学"></label>` : ""}
          <div id="edLinkFields" style="display:${a.kind === "link" ? "block" : "none"}">
            <div class="grid2">
              <label class="field" style="margin:0">外链网址（https:// 开头）<input id="edLinkUrl" maxlength="1000" value="${esc(a.linkMeta?.url || "")}" placeholder="粘贴飞书、腾讯文档、夸克/百度/校园网盘分享链接"></label>
              <label class="field" style="margin:0">提取码（选填）<input id="edLinkCode" maxlength="32" value="${esc(a.linkMeta?.extractCode || "")}" placeholder="例如：8888（无提取码可留空）"></label>
            </div>
          </div>
          <label class="field">一句话说明（选填）<input id="edDesc" maxlength="240" value="${esc(a.description || "")}" placeholder="简述适用场景与作用"></label>
          <label class="field">标签（选填，空格分隔）<input id="edTags" maxlength="80" value="${esc(Array.isArray(a.tags) ? a.tags.join(" ") : a.tags || "")}" placeholder="例如：实验报告 论文 规范"></label>
          <label class="field"><span id="edContentLabel">${a.kind === "link" ? "使用说明与备注（选填）" : "正文内容"}</span><textarea id="edContent" rows="${a.kind === "link" ? "5" : "12"}" placeholder="${a.kind === "link" ? "选填：例如解压步骤、目录放置位置或文档阅读提示…" : "编写规范细则、操作步骤方法或参考资料正文…"}">${esc(a.content || "")}</textarea></label>
          ${
            ed.mode === "team_direct" || ed.mode === "team_submit" || ed.mode === "resubmit"
              ? `<label class="field">${ed.mode === "team_direct" ? "本次变更说明（记入历史版本，选填）" : "给导师/管理员的修改说明（选填）"}<input id="edNote" maxlength="240" value="${esc(ed.note || "")}" placeholder="例如：补充了新款仪器的校准要求"></label>`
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
          ta.placeholder = isLk ? "选填：例如解压步骤、目录放置位置或文档阅读提示…" : "编写规范细则、操作步骤方法或参考资料正文…";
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
          <span class="q-hint" title="${esc(pkTip)}">?</span>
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
                    return `<div class="card white compact" style="border-color:${checked ? "var(--cc-accent)" : ""};background:${checked ? "#f8fbff" : "#fff"}">
                      <div class="row wrap">
                        <label class="row" style="cursor:pointer;gap:8px;flex:1;min-width:200px">
                          <input type="checkbox" data-do="pickerToggleItem" data-key="${esc(it.key)}" ${checked ? "checked" : ""}>
                          <span class="s-dot ${badFmt ? "warn" : "ok"}" title="${badFmt ? `格式待整理：${esc(issuesStr)}` : "符合提交标准"}"></span>
                          <strong class="clip">${esc(it.title)}</strong>
                          <span class="badge ${it.source === "ai_disk" || it.source === "personal" ? "ok" : "muted"}">${SRC_LABELS[it.source] || it.source}</span>
                          ${badFmt ? `<span class="badge warn" title="${esc(issuesStr)}">待规范</span>` : ""}
                        </label>
                        ${badFmt ? `<button class="sm pill-ai ico-btn" data-do="pickerAiNormalize" data-key="${esc(it.key)}" title="让 AI 转换为符合提交标准的格式（${esc(issuesStr)}）">${icon("sparkle", 13)}AI 规范化</button>` : ""}
                        <button class="primary sm" data-do="pickerQuickUploadOne" data-key="${esc(it.key)}" ${targetTeam ? "" : "disabled"} title="直接${verb}此项到目标团队">${verb}</button>
                        <button class="sm" data-do="pickerEditSingle" data-key="${esc(it.key)}" title="编辑后再${verb}">编辑</button>
                      </div>
                      <small style="margin-top:4px">${[it.relPath, it.description].filter(Boolean).map(esc).join(" · ")}</small>
                      <details style="margin-top:4px"><summary>预览 (${(it.content || "").length} 字)</summary><div class="code-box">${esc(it.content)}</div></details>
                    </div>`;
                  })
                  .join("")
        }
        <div class="card white compact" style="position:sticky;bottom:10px;border-color:rgba(54,93,147,.25);box-shadow:0 8px 28px rgba(20,38,66,.08)">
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
      const subLine = [u.school, u.college, u.major, u.grade].filter(Boolean).join(" · ") || "完善学校、学院与专业，便于同团队成员识别与协作";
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
              ${u.bio ? `<p style="font-size:12.5px;margin:5px 0 0">${esc(u.bio)}</p>` : ""}
            </div>
          </div>
          <div class="stat-grid">
            <div class="stat-cell"><strong>${st.teamsCount ?? 0}</strong><span>加入团队</span></div>
            <div class="stat-cell"><strong>${st.uploaded ?? 0}</strong><span>团队上传</span></div>
            <div class="stat-cell"><strong>${st.updates ?? 0}</strong><span>参与更新</span></div>
            <div class="stat-cell"><strong>${st.hubPublished ?? 0}</strong><span>公共区分享</span></div>
          </div>
        </div>
        <div class="card white">
          <h3 style="margin-top:0">个人资料编辑</h3>
          <div class="field" style="margin-top:4px">头像主题色
            <div class="color-bar">
              ${AVATAR_COLORS.map((c) => `<button type="button" class="color-dot ${chosenColor === c ? "active" : ""}" style="background:${c}" data-do="pickAvatarColor" data-color="${c}" title="选择头像配色"></button>`).join("")}
            </div>
          </div>
          <div class="grid2">
            <label class="field" style="margin:0">显示昵称 / 姓名<input id="inpProfName" maxlength="40" value="${esc(u.displayName || "")}" placeholder="团队内显示的名字"></label>
            <label class="field" style="margin:0">身份角色
              <input id="inpProfRoleTitle" list="roleTitleList" maxlength="24" value="${esc(u.roleTitle || "")}" placeholder="如：本科生 / 硕士研究生 / 导师">
              <datalist id="roleTitleList">${ROLE_TITLE_PRESETS.map((r) => `<option value="${esc(r)}">`).join("")}</datalist>
            </label>
            <label class="field" style="margin:0">所在学校<input id="inpProfSchool" maxlength="40" value="${esc(u.school || "")}" placeholder="例如：青岛理工大学"></label>
            <label class="field" style="margin:0">学院 / 系别<input id="inpProfCollege" maxlength="40" value="${esc(u.college || "")}" placeholder="例如：建筑与城乡规划学院"></label>
            <label class="field" style="margin:0">专业 / 研究方向<input id="inpProfMajor" maxlength="40" value="${esc(u.major || "")}" placeholder="例如：建筑学 / 城市更新"></label>
            <label class="field" style="margin:0">年级 / 届别<input id="inpProfGrade" maxlength="20" value="${esc(u.grade || "")}" placeholder="例如：2023级 / 研二 / 教研室"></label>
            <label class="field" style="margin:0">学号 / 工号 <span style="font-weight:400;color:var(--cc-ink-3)">(选填·仅同团队可见)</span><input id="inpProfStudentNo" maxlength="30" value="${esc(u.studentNo || "")}" placeholder="仅在团队成员列表展示，公共区隐藏"></label>
            <label class="field" style="margin:0">联系方式 <span style="font-weight:400;color:var(--cc-ink-3)">(选填·仅同团队可见)</span><input id="inpProfContact" maxlength="60" value="${esc(u.contact || "")}" placeholder="邮箱 / 微信 / QQ，便于组内联系"></label>
          </div>
          <label class="field">个人简介 / 擅长领域<textarea id="inpProfBio" rows="3" maxlength="200" placeholder="例如：擅长 CAD 施工图、Rhino/Grasshopper 参数化建模、LaTeX 排版…">${esc(u.bio || "")}</textarea></label>
          <div class="row wrap" style="margin-top:12px">
            <button class="primary" data-do="doSaveProfile">保存个人资料</button>
            <button class="plain" data-do="closePage">取消</button>
          </div>
        </div>
      `;
    }

    area.onclick = handleAction;
  }

  // ---- Action Dispatcher ----
  async function handleAction(e) {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.do;
    try {
      switch (act) {
        case "closePage": closePage(); return;
        case "toggleArchSide": state.showArchivedSidebar = !state.showArchivedSidebar; renderNav(); return;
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
        case "teamTab": state.teamTab = b.dataset.tab; renderPage(); return;
        case "teamAssetKind": state.teamAssetKind = b.dataset.kind || ""; renderPage(); return;
        case "filterTeamByContributor":
          state.teamContributorUid = b.dataset.uid || "";
          state.teamTab = "assets";
          renderPage();
          return;
        case "clearTeamContributor":
          state.teamContributorUid = "";
          renderPage();
          return;
        case "openAssetHistory": {
          const res = await call("collabAssetHistory", { teamId: b.dataset.tid, assetId: b.dataset.aid });
          if (res?.error) return notice(res.error);
          state.assetHistoryData = { teamId: b.dataset.tid, asset: res.data.asset, versions: res.data.versions || [], compareVersion: 0 };
          showPage("assetHistory");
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
          notice(`已无损恢复到第 ${b.dataset.ver} 版（生成第 ${res.data.asset.version} 版）`);
          await loadTeamDetail(b.dataset.tid);
          const hRes = await call("collabAssetHistory", { teamId: b.dataset.tid, assetId: b.dataset.aid });
          if (!hRes?.error) {
            state.assetHistoryData = { teamId: b.dataset.tid, asset: hRes.data.asset, versions: hRes.data.versions || [], compareVersion: 0 };
            renderPage();
          }
          return;
        }
        case "rollbackTeam": {
          if (!confirm(`确认将整组资料恢复到历史记录 #${b.dataset.rev} 时的状态？此操作会生成新的变更记录，旧历史不丢失，全组工作区将自动同步。`)) return;
          const res = await call("collabRollbackTeam", { teamId: b.dataset.tid, targetRevision: Number(b.dataset.rev) });
          if (res?.error) return notice(res.error);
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
          notice(arch ? "已归档下架，成员工作区下次同步将自动清理对应受管文件" : "已恢复启用并同步全组");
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
          const nextName = prompt("请输入新届团队名称：", `${b.dataset.tname}（新届）`);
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
        case "uploadTeamFile": {
          const asSubmission = b.dataset.sub === "1";
          const res = await call("collabPickAndUploadTeamFile", { teamId: b.dataset.tid, asSubmission });
          if (res?.cancelled) return;
          if (res?.error) return notice(res.error);
          notice(asSubmission ? "专业文件已直传团队存储并提交审阅" : "专业文件已直传团队存储并同步全组工作区");
          await loadTeamDetail(b.dataset.tid);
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
          const msg = prompt("填写申请理由（选填）：", "") ?? "";
          const res = await call("collabJoinRequest", { teamId: b.dataset.tid, message: msg });
          if (res?.error) return notice(res.error);
          notice("已提交加入申请，等待导师/管理员审核");
          await loadDiscoverTeams(); return;
        }
        case "doCreateTeam": {
          const area = b.closest(".page");
          const name = area.querySelector("#inpTeamName")?.value.trim() || "";
          const school = area.querySelector("#inpTeamSchool")?.value.trim() || "";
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
          if (b.dataset.dec === "approve" && isConflict && !confirm("该资料在提交后已有更新版本，确认直接用本建议覆盖当前版本？")) return;
          const reviewNote = b.dataset.dec === "reject" ? (prompt("填写退回评语（选填）：", "") ?? "") : "";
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
          notice(b.dataset.dec === "approve" ? "已采纳并全组同步" : "已退回，成员可在原单修改重提");
          await loadTeamDetail(b.dataset.tid); await refreshMe(); return;
        }
        case "commentSub": {
          const text = (prompt("填写留言或评审意见：", "") || "").trim();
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
          const note = prompt("请简要说明为什么建议归档这份资料：", "已过时，建议归档") ?? "";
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
          notice("已删除"); await loadWorkspaceAssets(b.dataset.wid); return;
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
          notice(pk.isAdmin ? `已将「${item.title}」发布到团队「${pk.teamName}」` : `已将「${item.title}」投稿给「${pk.teamName}」管理员审阅`);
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
          const okN = res.data?.succeeded?.length || 0;
          const failN = res.data?.failed?.length || 0;
          notice(
            failN
              ? `已成功上传 ${okN} 项，失败 ${failN} 项：${res.data.failed.join("；")}`
              : pk.isAdmin
                ? `已发布 ${okN} 项内容到团队「${pk.teamName}」`
                : `已提交 ${okN} 项投稿给「${pk.teamName}」管理员审阅`
          );
          state.teamTab = pk.isAdmin ? "assets" : "submissions";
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
            notice("已发布新版并自动同步全组工作区"); showPage("teamDetail"); await loadTeamDetail(ed.teamId);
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
            const school = area.querySelector("#edSchool")?.value.trim() || "";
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
          notice(res.data.mode === "team_installed" ? "已入库到团队并自动同步全组工作区" : "已提交引入建议给团队管理员");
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
          const reason = (prompt("请填写举报原因：", "") || "").trim();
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
          const school = area.querySelector("#inpProfSchool")?.value.trim() || "";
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
        menu.innerHTML = `<small>${esc(p.name)} · 账户余额</small><strong>${esc(p.balance)}</strong><button data-act="btnRefresh">刷新余额</button><button data-act="btnTopup">充值与兑换</button><button data-act="profile">学校与昵称设置</button><hr><button data-act="btnLogout">${esc(p.logout)}</button>`;
      } else {
        await initData();
        const aw = activeWorkspace();
        menu.innerHTML = `<small>${esc(aw ? (aw.scope === "team" ? `团队 · ${aw.teamName} / ${aw.name}` : `个人 · ${aw.name}`) : "工作区")}</small><button data-act="wsRule">规范</button><button data-act="wsSkill">Skills</button><button data-act="wsMaterial">资料</button>${aw?.scope === "team" ? '<button data-act="syncNow">同步团队</button>' : ""}<button data-act="hub">学校公共区</button><button data-act="teams">加入 / 创建团队</button><hr><small>默认生图模型</small><select aria-label="默认生图模型">${p.models.map(([v, l]) => `<option value="${esc(v)}" ${v === p.image ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
        menu.querySelector("select").onchange = (ev) => { if (ev.isTrusted) call("image", { model: ev.target.value }); };
      }
      menu.onclick = async (ev) => {
        const act = ev.target.dataset.act;
        if (!act || !ev.isTrusted) return;
        if (act === "btnRefresh") { await call(act); return popup(b); }
        menu.hidePopover();
        if (act === "profile") return showPage("profile");
        if (act === "hub") { state.hubDetail = null; showPage("hub"); return loadHub(); }
        if (act === "teams") { state.joinTab = "code"; return showPage("teamsJoin"); }
        if (act === "wsRule" || act === "wsSkill" || act === "wsMaterial" || act === "wsAssets") {
          const aw = activeWorkspace();
          if (aw) {
            state.wsAssetsKind = act === "wsSkill" ? "skill" : act === "wsMaterial" ? "material" : "rule";
            state.wsAssetsWsId = aw.id;
            showPage("wsAssets");
            return loadWorkspaceAssets(aw.id);
          }
          return;
        }
        if (act === "syncNow") { const aw = activeWorkspace(); if (aw?.scope === "team") { const r = await call("syncTeamWorkspace", { workspaceId: aw.id, force: true }); notice(r?.error || "团队工作区已同步至最新"); } return; }
        if (side) { if (act !== "btnLogout" || confirm("确认退出当前账号？")) await call(act); }
      };
      showPop(b);
    }

    if (role === "hero") {
      nav.style.cssText = "display:flex;gap:4px;color:#3c5d8c;font-size:12.5px";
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
        if (list) { list.style.gridArea = ""; list.style.display = ""; }
        button("globe", "学校公共区", async () => { await initData(); state.hubDetail = null; showPage("hub"); await loadHub(); }, false);
      }
      const account = button("user", "我的账号", popup);
      const syncProfile = async () => {
        const p = await call("profile");
        account.title = p.name + " · " + p.balance;
        if (wide) account.querySelector("span").textContent = p.logout === "切换账号" ? p.name : p.logout;
      };
      await syncProfile();
      const timer = setInterval(() => { if (!account.isConnected) clearInterval(timer); else syncProfile().catch(() => {}); }, 15000);
    } else if (role === "tools") {
      button("tools", "工作区与团队设置", popup, false);
    }
  }

  document.addEventListener("cocollab:mount", ({ target }) => {
    const role = target.dataset?.cocollabSeat;
    if (role === "sidebar" || role === "tools" || role === "hero") mountControls(target).catch(console.error);
  });
})();
