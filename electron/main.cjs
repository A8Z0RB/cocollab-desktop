const { app, BrowserWindow, WebContentsView, ipcMain, shell, safeStorage, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const { spawn, execFileSync } = require("node:child_process");

const { agentProfile } = require("./agent-profile.cjs");
const APP_ROOT = path.resolve(__dirname, "..");
const BRAND_CONFIG_PATH = path.join(APP_ROOT, "brand.config.json");
const IMAGE_PLUGIN_ENTRY = path.join(APP_ROOT, "plugins", "brand-image-gen", "index.mjs");
const BRAND_UI_PLUGIN_ENTRY = path.join(APP_ROOT, "plugins", "brand-cocollab-ui", "index.mjs");
const TOPBAR_HEIGHT = 30;

function getCocollabHome() {
  return path.join(app.getPath("userData"), "cocollab-home");
}

function getCocollabAgentsHome() {
  return path.join(getCocollabHome(), "agents");
}

function getDefaultWorkspaceDir() {
  try {
    const docs = app.getPath("documents");
    if (docs) return path.join(docs, "Cocollab", "default-workspace");
  } catch {
    // fallback below
  }
  return path.join(app.getPath("userData"), "workspace", "default-workspace");
}

function ensureIsolatedWorkspaceStorage(targetHome) {
  try {
    const defaultWs = getDefaultWorkspaceDir();
    fs.mkdirSync(defaultWs, { recursive: true });
    const wsJsonPath = path.join(targetHome, "storages", "workspace.json");
    if (!fs.existsSync(wsJsonPath)) return;
    const raw = JSON.parse(fs.readFileSync(wsJsonPath, "utf8"));
    const table = raw?.tables?.workspaces;
    if (!table || typeof table !== "object") return;
    let changed = false;
    for (const ws of Object.values(table)) {
      if (ws && typeof ws.path === "string" && /[\\/]deepseek-harness[\\/]default-workspace$/i.test(ws.path)) {
        ws.path = defaultWs;
        changed = true;
      }
    }
    if (changed) {
      fs.writeFileSync(wsJsonPath, JSON.stringify(raw, null, 2), "utf8");
    }
  } catch (err) {
    console.warn("[cocollab] workspace.json isolation check skipped:", err?.message || err);
  }
}

function getDshHome() {
  return getCocollabHome();
}

function migrateLegacyStorageIfNeeded() {
  const userDataDir = app.getPath("userData");
  const legacyAppDir = path.join(app.getPath("appData"), "cocollab-desktop");
  const targetHome = getCocollabHome();
  const markerPath = path.join(userDataDir, ".migrated-legacy-userData");

  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(targetHome, { recursive: true });
  fs.mkdirSync(getCocollabAgentsHome(), { recursive: true });
  fs.mkdirSync(getDefaultWorkspaceDir(), { recursive: true });

  if (fs.existsSync(markerPath)) {
    ensureIsolatedWorkspaceStorage(targetHome);
    return;
  }

  // One-time non-destructive migration from legacy %APPDATA%/cocollab-desktop & dsh-home.
  // Must run BEFORE app.whenReady() so Chromium safeStorage picks up Local State's os_crypt key.
  try {
    if (fs.existsSync(legacyAppDir)) {
      const legacyLocalState = path.join(legacyAppDir, "Local State");
      const targetLocalState = path.join(userDataDir, "Local State");
      const legacyAccount = path.join(legacyAppDir, "account.json");
      if (fs.existsSync(legacyAccount) && fs.existsSync(legacyLocalState)) {
        fs.copyFileSync(legacyLocalState, targetLocalState);
      }
      for (const file of ["account.json", "bootstrap-cache.json"]) {
        const src = path.join(legacyAppDir, file);
        const dst = path.join(userDataDir, file);
        if (fs.existsSync(src) && !fs.existsSync(dst)) {
          fs.copyFileSync(src, dst);
        }
      }
    }
    const hasNewData =
      fs.existsSync(path.join(targetHome, "sessions")) ||
      fs.existsSync(path.join(targetHome, "storages"));
    if (!hasNewData) {
      const candidates = [
        path.join(userDataDir, "dsh-home"),
        path.join(legacyAppDir, "dsh-home"),
      ];
      for (const oldHome of candidates) {
        if (fs.existsSync(oldHome)) {
          fs.cpSync(oldHome, targetHome, { recursive: true, force: false });
          break;
        }
      }
    }
    fs.writeFileSync(markerPath, String(Date.now()), "utf8");
  } catch (err) {
    console.warn("[cocollab] legacy storage migration skipped:", err?.message || err);
  }
  ensureIsolatedWorkspaceStorage(targetHome);
}

try {
  app.setName("Cocollab");
  if (typeof app.setAppUserModelId === "function") {
    app.setAppUserModelId("top.cocollab.desktop");
  }
  app.setPath("userData", path.join(app.getPath("appData"), "Cocollab"));
  migrateLegacyStorageIfNeeded();
} catch {
  // ignore if unsupported in current test harness
}

let mainWindow = null;
let dshView = null;
let dshProcess = null;
let dshPort = null;
let dshReadyUrl = "";
let dshBootGeneration = 0;
let dshStarting = false;
let dshRevealTimer = null;
let dshModalOpen = false;
let bootstrapCache = null;

function isSafeExternalUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (u.username || u.password) return false;
    return true;
  } catch {
    return false;
  }
}

function readBrandConfig() {
  return JSON.parse(fs.readFileSync(BRAND_CONFIG_PATH, "utf8"));
}

function getAccountFilePath() {
  return path.join(app.getPath("userData"), "account.json");
}

function getBootstrapCachePath() {
  return path.join(app.getPath("userData"), "bootstrap-cache.json");
}

function buildFallbackBootstrap(origin) {
  const brand = readBrandConfig();
  const cleanOrigin = (origin || brand.gatewayOrigin).replace(/\/+$/, "");
  return {
    brandName: brand.brandName,
    apiBaseUrl: `${cleanOrigin}/v1`,
    anthropicBaseUrl: cleanOrigin,
    topupUrl: `${cleanOrigin}/topup`,
    registerUrl: `${cleanOrigin}/register`,
    cnyRate: 7.3,
    models: brand.fallbackModels,
  };
}

function readCachedBootstrap(origin) {
  const brand = readBrandConfig();
  const cleanOrigin = (origin || brand.gatewayOrigin).replace(/\/+$/, "");
  if (bootstrapCache && bootstrapCache.apiBaseUrl?.startsWith(cleanOrigin)) {
    return bootstrapCache;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(getBootstrapCachePath(), "utf8"));
    if (raw && raw.origin === cleanOrigin && raw.data) {
      bootstrapCache = raw.data;
      return raw.data;
    }
  } catch {
    // ignore cache miss
  }
  return buildFallbackBootstrap(cleanOrigin);
}

function writeCachedBootstrap(origin, data) {
  try {
    fs.writeFileSync(
      getBootstrapCachePath(),
      JSON.stringify({ origin, data, updatedAt: Date.now() }),
      "utf8"
    );
  } catch {
    // ignore cache write failure
  }
}

function normalizeGatewayOrigin(raw, fallback) {
  const val = String(raw || fallback || "").trim();
  let parsed;
  try {
    parsed = new URL(val);
  } catch {
    throw new Error("网关地址格式无效，请以 https:// 或 http:// 开头");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("网关地址仅支持 https:// 或 http:// 协议");
  }
  return parsed.origin;
}

const { accountStore } = require("./account-store.cjs");
function readAccount() {
  try {
    return accountStore(getAccountFilePath(), safeStorage).read();
  } catch {
    console.warn("[cocollab] Account storage unavailable");
    return null;
  }
}

function saveAccount(account) {
  accountStore(getAccountFilePath(), safeStorage).save(account);
}

function clearAccount() {
  try {
    fs.unlinkSync(getAccountFilePath());
  } catch {
    // ignore
  }
}

// Storage helpers already initialized at module boot above

function getImageConfigPath() {
  return path.join(getDshHome(), "brand-image-config.json");
}

function writeImageConfig(defaultModel, imageModels) {
  const cfgPath = getImageConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const list = Array.isArray(imageModels) ? imageModels : [];
  fs.writeFileSync(
    cfgPath,
    JSON.stringify(
      {
        defaultModel: defaultModel || list[0]?.id || "gemini-nano-banana-3",
        models: list.map((m) => (typeof m === "string" ? m : m.id)).filter(Boolean),
        updatedAt: Date.now(),
      },
      null,
      2
    ),
    "utf8"
  );
}

function getCuaConfigPath() {
  return path.join(getDshHome(), "brand-cua-config.json");
}

function readCuaState(defaultLlm = "") {
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(getCuaConfigPath(), "utf8")) || {};
  } catch {
    raw = {};
  }
  const enabled = typeof raw.enabled === "boolean" ? raw.enabled : true;
  const activeModel = String(raw.activeModel || defaultLlm || "").trim();
  return {
    enabled,
    activeModel,
    supported: isCuaCapableModelId(activeModel),
  };
}

function writeCuaEnabled(enabled, defaultLlm = "") {
  const cur = readCuaState(defaultLlm);
  const cfgPath = getCuaConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const next = {
    enabled: Boolean(enabled),
    activeModel: cur.activeModel,
    updatedAt: Date.now(),
  };
  fs.writeFileSync(cfgPath, JSON.stringify(next, null, 2), "utf8");
  return {
    enabled: next.enabled,
    activeModel: next.activeModel,
    supported: isCuaCapableModelId(next.activeModel),
  };
}

function resetCuaActiveModelOnBoot(defaultLlm = "") {
  const cur = readCuaState(defaultLlm);
  const cfgPath = getCuaConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const next = {
    enabled: cur.enabled,
    activeModel: String(defaultLlm || "").trim(),
    updatedAt: Date.now(),
  };
  fs.writeFileSync(cfgPath, JSON.stringify(next, null, 2), "utf8");
}

function emitCuaStateToWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const brand = readBrandConfig();
  const account = readAccount();
  const origin = account?.gatewayOrigin || brand.gatewayOrigin;
  const boot = readCachedBootstrap(origin);
  mainWindow.webContents.send("brand:cuaUpdated", readCuaState(boot?.models?.defaultLlm || ""));
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

function yamlStr(val) {
  return JSON.stringify(String(val ?? ""));
}

/**
 * Generates $COCOLLAB_HOME/profiles/web/cordis.patch.yml so Cocollab automatically uses:
 *  - Our gateway as the default OpenAI-compatible LLM provider
 *  - The user's personal sk-... key (via YOURBRAND_API_KEY env var)
 *  - Our bundled brand-image-gen plugin & Cocollab identity/path overrides
 */
function isCuaCapableModelId(modelId) {
  const id = String(modelId || "").trim();
  if (!id || /(image|nano-banana|dall-e|flux|imagen|mj_)/i.test(id)) return false;
  return /(deepseek[-\s]*(?:v4\.1[-\s]*)?flash|gemini[-\s]*(?:4|3\.5)|claude[-\s]*(?:3\.5|3\.7|4)|gpt[-\s]*(?:4o|4\.1|5|6)|\bo[134]\b)/i.test(id);
}

function buildIsolatedRuntimeEnv(extraEnv) {
  const clean = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    const upper = k.toUpperCase();
    // Prevent standalone system DSH / DeepSeek env vars from leaking into Cocollab
    if (upper.startsWith("DSH_") || upper === "DEEPSEEK_API_KEY" || upper === "DEEPSEEK_BASE_URL") {
      continue;
    }
    clean[k] = v;
  }
  return { ...clean, ...extraEnv };
}

function groupProviderId(groupId) {
  return groupId === "default" ? "yourbrand" : `yourbrand-${String(groupId).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;
}

// One provider ("API source" in DSH's model picker) per server-side group.
function buildProviderPlan(models, account, brandName) {
  const allLlm =
    Array.isArray(models?.llm) && models.llm.length > 0
      ? models.llm
      : [{ id: models?.defaultLlm || "deepseek-chat", label: "Default Model", group: "default", groups: ["default"] }];
  const groups =
    Array.isArray(models?.groups) && models.groups.length > 0
      ? models.groups
      : [{ id: "default", label: brandName }];
  const keys = account?.groupKeys || {};
  const plan = [];
  let idx = 0;
  const autoOnly = groups.some(g => g.id === "free-auto");
  for (const g of groups) {
    // Cached catalogs may predate the automatic-only free tier.
    if (autoOnly && g.id !== "free-auto" && (g.id === "web-proxy" || g.id.startsWith("free-"))) continue;
    const isDefault = g.id === "default";
    const key = isDefault ? account?.apiKey : keys[g.id];
    if (!key) continue;
    const list = allLlm.filter((m) =>
      Array.isArray(m.groups) ? m.groups.includes(g.id) : (m.group || "default") === g.id
    );
    if (list.length === 0) continue;
    plan.push({
      group: g.id,
      providerId: groupProviderId(g.id),
      envName: isDefault ? "YOURBRAND_API_KEY" : `YOURBRAND_API_KEY_G${++idx}`,
      key,
      displayName: isDefault ? brandName : `${brandName} · ${String(g.label || g.id).replace(/（.*?）|\(.*?\)/g, "").trim() || g.id}`,
      models: list,
    });
  }
  if (autoOnly && plan.length && !plan.some(p => p.group === "default")) return plan;
  if (plan.length === 0 || plan[0].group !== "default") {
    // Always keep a default provider so the agent has a valid default model.
    const fallback = allLlm.filter((m) => (m.group || "default") === "default");
    plan.unshift({
      group: "default",
      providerId: "yourbrand",
      envName: "YOURBRAND_API_KEY",
      key: account?.apiKey || "",
      displayName: brandName,
      models: fallback.length > 0 || autoOnly ? fallback : allLlm,
    });
  }
  return plan;
}

function pickerName(m) {
  if(m.id==="free-auto")return "免费自动";
  const label=String(m.label||m.id);
  const official=/^(gpt|claude|gemini|deepseek|kimi|qwen|glm|minimax)(?=[0-9.-])/i;
  if(!official.test(m.id))return label;
  const brand={gpt:"GPT",claude:"Claude",gemini:"Gemini",deepseek:"DeepSeek",kimi:"Kimi",qwen:"Qwen",glm:"GLM",minimax:"MiniMax"};
  const name=m.id.replace(official,s=>brand[s.toLowerCase()])
    .replace(/^(GPT|GLM)-/,"$1_").replaceAll("-"," ").replace("_","-")
    .replace(/\b[a-z]/g,c=>c.toUpperCase());
  return name+(label.includes(" · ")?label.slice(label.indexOf(" · ")):"");
}

function writeDshPatch({ brandName, apiBaseUrl, models, account }) {
  const cocollabHome = getCocollabHome();
  const profileDir = path.join(cocollabHome, "profiles", "web");
  fs.mkdirSync(profileDir, { recursive: true });

  const plan = buildProviderPlan(models, account, brandName);
  const defaultProvider = plan[0];
  const preferredDefault = models?.defaultLlm;
  const defaultLlm =
    (preferredDefault && defaultProvider.models.some((m) => m.id === preferredDefault) && preferredDefault) ||
    defaultProvider.models[0]?.id || "";

  const providerBlocks = plan
    .map((pv) => {
      const modelLines = pv.models
        .map((m) => {
          const base =
            `          - id: ${yamlStr(m.id)}\n` +
            `            name: ${yamlStr(pickerName(m))}` +
            Object.entries(agentProfile(m.id)).map(([key,value]) =>
              `\n            ${key}: ${JSON.stringify(value)}`).join("");
          return isCuaCapableModelId(m.id)
            ? `${base}\n            input: ["text", "image"]`
            : base;
        })
        .join("\n");
      return (
        `      ${pv.providerId}:\n` +
        `        displayName: ${yamlStr(pv.displayName)}\n` +
        `        api: "openai-completions"\n` +
        `        retryPolicy: ${JSON.stringify({ mode:"normal", maxRetries:pv.group==="free-auto" ? 0 : 1, retryableCodes:["SERVER","TRANSPORT"] })}\n` +
        `        baseURL: ${yamlStr(apiBaseUrl)}\n` +
        `        apiKeyEnv: ${yamlStr(pv.envName)}\n` +
        `        models:\n${modelLines}`
      );
    })
    .join("\n");

  const patchYaml = `# Auto-generated by ${brandName} Desktop Client. Do not hardcode secrets here.
- id: llm-pi-ai
  config:
    providers:
${providerBlocks}

- id: agent-default-model
  config:
    provider: ${yamlStr(defaultProvider.providerId)}
    model: ${yamlStr(defaultLlm)}

- id: ui-settings-general
  config:
    welcomeNoticeVersion: "2026-09-28.1"

- id: ui-settings-models
  config:
    credentialOnboarding: false

- id: ui-settings-account
  disabled: true

- id: llm-deepseek-account
  disabled: true

- id: deepseek-chat-import
  disabled: true

- id: preset-chat
  disabled: true

- id: preset-ptc
  disabled: true

- id: preset-minimal
  disabled: true

- id: preset-cordis
  disabled: true

- id: creation-recommendations
  disabled: true

- id: client-ui-creation-recommendations
  disabled: true

- id: plugin-recommendations
  disabled: true

- id: client-ui-plugin-recommendations
  disabled: true

- id: ui-brand-official
  disabled: true

- id: ui-account-notifications
  disabled: true

- id: ui-message-feedback
  disabled: true

- id: command-feedback
  disabled: true

- id: message-feedback
  disabled: true

- id: desktop-product-telemetry
  disabled: true

- id: product-analytics
  disabled: true

- id: session-telemetry-otel
  disabled: true

- id: system-prompt
  config:
    includeHarnessIdentity: false
    personaPrefix: >-
      You are Cocollab, an AI assistant and coding agent running in the Cocollab desktop application, powered by the {{model}} model.

- id: harness-dev-context
  disabled: true

- id: ui-cua
  config:
    enabled: true
    blockSystemInput: true

- insert:
    - id: brand-cocollab-ui
      name: ${yamlStr(BRAND_UI_PLUGIN_ENTRY)}
    - id: brand-image-gen
      name: ${yamlStr(IMAGE_PLUGIN_ENTRY)}
`;

  fs.writeFileSync(path.join(profileDir, "cordis.patch.yml"), patchYaml, "utf8");
}

function emitDshStatus(status) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("dsh:status", status);
  }
}

function getWorkspacesRootDir() {
  try {
    const docs = app.getPath("documents");
    if (docs) return path.join(docs, "Cocollab", "workspaces");
  } catch {}
  return path.join(app.getPath("userData"), "workspaces");
}

require("./study.cjs").registerStudy({
  workspace: getDefaultWorkspaceDir,
  workspacesRoot: getWorkspacesRootDir,
  agentsHome: getCocollabAgentsHome,
  openPath: (dir) => shell.openPath(dir),
  openExternal: (url) => shell.openExternal(url),
  dialog,
  ipcMain,
  directory: path.join(app.getPath("userData"), "collab"),
  readAccount,
  windowOf: () => mainWindow,
  chatOf: () =>
    dshView && dshReadyUrl && dshView.webContents.getURL().startsWith(new URL(dshReadyUrl).origin + "/")
      ? dshView.webContents
      : null,
});
function updateDshViewBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || !dshView) return;
  const [width, height] = mainWindow.getContentSize();
  dshView.setBounds({
    x: 0,
    y: TOPBAR_HEIGHT,
    width,
    height: Math.max(0, height - TOPBAR_HEIGHT),
  });
}

function revealDshView() {
  if (dshRevealTimer) {
    clearTimeout(dshRevealTimer);
    dshRevealTimer = null;
  }
  if (!mainWindow || mainWindow.isDestroyed() || !dshView || !dshReadyUrl) return;
  updateDshViewBounds();
  if (!dshModalOpen) {
    dshView.setVisible(true);
  }
  emitDshStatus({ state: "ready", url: dshReadyUrl });
}

function showDshView(url) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!dshView) {
    dshView = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, "study.js"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    if (typeof dshView.setBackgroundColor === "function") {
      dshView.setBackgroundColor("#121213");
    }
    dshView.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
      if (isSafeExternalUrl(targetUrl)) {
        shell.openExternal(targetUrl);
      }
      return { action: "deny" };
    });
    dshView.webContents.on("will-navigate", (event, targetUrl) => {
      if (targetUrl === "about:blank") return;
      try {
        const expectedOrigin = dshReadyUrl ? new URL(dshReadyUrl).origin : "";
        const nextOrigin = new URL(targetUrl).origin;
        if (expectedOrigin && nextOrigin === expectedOrigin) return;
      } catch {}
      event.preventDefault();
      if (isSafeExternalUrl(targetUrl)) {
        shell.openExternal(targetUrl);
      }
    });
    mainWindow.contentView.addChildView(dshView);
  }
  updateDshViewBounds();
  const isNewLoad = Boolean(url && dshView.webContents.getURL() !== url);
  if (isNewLoad) {
    dshView.setVisible(false);
    if (dshRevealTimer) clearTimeout(dshRevealTimer);
    // Keep single seamless shell loading screen until DSH mounts (study.js signals ready) or fallback timer fires
    dshRevealTimer = setTimeout(revealDshView, 4500);
    dshView.webContents.loadURL(url);
  } else {
    revealDshView();
  }
}

function hideDshView() {
  if (dshRevealTimer) {
    clearTimeout(dshRevealTimer);
    dshRevealTimer = null;
  }
  if (dshView) {
    dshView.setVisible(false);
    try {
      dshView.webContents.loadURL("about:blank");
    } catch {
      // ignore
    }
  }
}

function stopDsh() {
  dshBootGeneration += 1;
  dshStarting = false;
  hideDshView();
  if (dshProcess) {
    const pid = dshProcess.pid;
    try {
      if (process.platform === "win32" && pid) {
        execFileSync("taskkill", ["/F", "/T", "/PID", String(pid)], {
          windowsHide: true,
          stdio: "ignore",
          timeout: 3000,
        });
      } else {
        dshProcess.kill();
      }
    } catch {
      try {
        dshProcess.kill();
      } catch {
        // ignore
      }
    }
    dshProcess = null;
  }
  dshReadyUrl = "";
  dshPort = null;
}

async function waitForHttp(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (resp.status < 500) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

let syncGroupKeysInFlight = null;

// Fetch/refresh per-group API keys (one dedicated token per server group). Returns true if keys changed.
async function syncGroupKeys(account, origin, bootstrap) {
  const groups = bootstrap?.models?.groups;
  if (!account?.webAuth || !Array.isArray(groups)) return false;
  const missing = groups.some((g) => g.id !== "default" && !account.groupKeys?.[g.id]);
  if (!missing) return false;
  if (syncGroupKeysInFlight) {
    // Startup and background refresh may hold separate copies of the same account.
    const changed = await syncGroupKeysInFlight;
    const saved = readAccount();
    if (changed && saved?.apiKey === account.apiKey && saved.gatewayOrigin === account.gatewayOrigin) {
      account.groupKeys = saved.groupKeys;
      account.webAuth = saved.webAuth;
      return true;
    }
    return false;
  }
  syncGroupKeysInFlight = (async () => {
    try {
      const resp = await fetch(`${origin}/client-api/group-keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webAuth: account.webAuth }),
        signal: AbortSignal.timeout(20000),
      });
      const json = await resp.json().catch(() => ({}));
      const saved = readAccount();
      if (!saved || saved.apiKey !== account.apiKey || saved.gatewayOrigin !== account.gatewayOrigin ||
          JSON.stringify(saved.webAuth) !== JSON.stringify(account.webAuth)) return false;
      if (resp.status === 401 || json?.error?.code === "NEED_WEB_AUTH") {
        // Stored web credential was rotated/expired: ask the user to sign in once more.
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("brand:stateUpdated", {
            reauthRequired: true,
            username: account.username || "",
          });
        }
        return false;
      }
      if (!resp.ok || !json?.ok) return false;
      const next = json.data?.groupKeys || {};
      let dirty = false;
      if (json.data?.webAuth) {
        account.webAuth = json.data.webAuth;
        dirty = true;
      }
      const changed = JSON.stringify(next) !== JSON.stringify(account.groupKeys || {});
      if (changed) {
        account.groupKeys = next;
        dirty = true;
      }
      if (dirty) saveAccount(account);
      return changed;
    } catch {
      return false;
    } finally {
      syncGroupKeysInFlight = null;
    }
  })();
  return syncGroupKeysInFlight;
}

async function startDshForAccount(account, bootstrap) {
  if (dshStarting && (dshProcess || dshReadyUrl)) return;
  stopDsh();
  const myGen = dshBootGeneration;
  dshStarting = true;
  emitDshStatus({ state: "starting", message: "正在启动内置 AI 工作区..." });

  const brand = readBrandConfig();
  const gatewayOrigin = (account.gatewayOrigin || brand.gatewayOrigin).replace(/\/+$/, "");
  const apiBaseUrl = bootstrap?.apiBaseUrl || `${gatewayOrigin}/v1`;
  const models = bootstrap?.models || brand.fallbackModels;
  await syncGroupKeys(account, gatewayOrigin, bootstrap);

  writeDshPatch({
    brandName: bootstrap?.brandName || brand.brandName,
    apiBaseUrl,
    models,
    account,
  });

  const allocatedPort = await findFreePort();
  if (myGen !== dshBootGeneration) return;
  dshPort = allocatedPort;
  const runnerPath = path.join(__dirname, "dsh-runner.mjs");
  const cocollabHome = getCocollabHome();
  const cocollabAgentsHome = getCocollabAgentsHome();
  const defaultWorkspaceDir = getDefaultWorkspaceDir();
  fs.mkdirSync(cocollabHome, { recursive: true });
  fs.mkdirSync(cocollabAgentsHome, { recursive: true });
  fs.mkdirSync(defaultWorkspaceDir, { recursive: true });

  const imgList = Array.isArray(models?.image) ? models.image : [];
  const validPreferredImage =
    account.preferredImageModel &&
    imgList.some((m) => (typeof m === "string" ? m : m?.id) === account.preferredImageModel)
      ? account.preferredImageModel
      : "";
  const activeImageModel =
    validPreferredImage || models?.defaultImage || imgList[0]?.id || "gemini-nano-banana-3";
  writeImageConfig(activeImageModel, models?.image);
  resetCuaActiveModelOnBoot(models?.defaultLlm || "deepseek-flash");

  // Launch isolated Cocollab runtime using Electron's embedded Node.js runtime
  dshProcess = spawn(
    process.execPath,
    [runnerPath, "--profile", "web", "--port", String(dshPort), "--host", "127.0.0.1", "--no-open"],
    {
      cwd: defaultWorkspaceDir,
      env: buildIsolatedRuntimeEnv({
        ELECTRON_RUN_AS_NODE: "1",
        DSH_HOME: cocollabHome,
        DSH_AGENTS_HOME: cocollabAgentsHome,
        DSH_TELEMETRY_DISABLED: "1",
        COCOLLAB_HOME: cocollabHome,
        COCOLLAB_AGENTS_HOME: cocollabAgentsHome,
        COCOLLAB_WORKSPACE_DIR: defaultWorkspaceDir,
        COCOLLAB_GATEWAY_ORIGIN: (account.gatewayOrigin || brand.gatewayOrigin || "").replace(/\/+$/, ""),
        COCOLLAB_COLLAB_TOKEN: account?.groupKeys?.["free-auto"] || "",
        COCOLLAB_USER_NAME: account?.displayName || account?.username || "",
        YOURBRAND_CUA_CONFIG_PATH: getCuaConfigPath(),
        YOURBRAND_API_KEY: account.apiKey,
        ...Object.fromEntries(buildProviderPlan(models, account, bootstrap?.brandName || brand.brandName).map((pv) => [pv.envName, pv.key])),
        YOURBRAND_API_BASE_URL: apiBaseUrl,
        YOURBRAND_DEFAULT_IMAGE_MODEL: activeImageModel,
        YOURBRAND_IMAGE_MODELS: (models?.image || []).map((m) => m.id).join(","),
        YOURBRAND_IMAGE_CONFIG_PATH: getImageConfigPath(),
      }),
      stdio: ["ignore", "pipe", "pipe","ipc"],
    }
  );

  let detectedUrl = "";
  const urlReadyPromise = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(""), 45000);
    dshProcess.stdout.on("data", (d) => {
      const text = d.toString();
      console.log("[dsh]", text.trim());
      const m = text.match(/https?:\/\/127\.0\.0\.1:\d+[^\s]*/);
      if (m && !detectedUrl) {
        detectedUrl = m[0];
        clearTimeout(timer);
        resolve(detectedUrl);
      }
    });
    dshProcess.on("exit", () => {
      clearTimeout(timer);
      resolve("");
    });
  });

  dshProcess.stderr.on("data", (d) => console.error("[dsh:err]", d.toString().trim()));
  dshProcess.on("exit", (code) => {
    console.log("[dsh] exited with code", code);
    if (myGen === dshBootGeneration && dshProcess) {
      dshProcess = null;
      emitDshStatus({ state: "stopped", message: `内核已退出 (code=${code})` });
    }
  });

  const targetUrl = (await urlReadyPromise) || `http://127.0.0.1:${dshPort}`;
  if (myGen !== dshBootGeneration || !dshProcess) {
    dshStarting = false;
    return "";
  }
  const ready = detectedUrl ? true : await waitForHttp(targetUrl, 15000);
  dshStarting = false;
  if (myGen !== dshBootGeneration || !dshProcess) {
    return "";
  }
  if (!ready) {
    emitDshStatus({ state: "error", message: "内置工作区启动超时，请检查端口或日志" });
    return "";
  }
  dshReadyUrl = targetUrl;
  showDshView(dshReadyUrl);
  return dshReadyUrl;
}

async function fetchBootstrap(gatewayOrigin) {
  const brand = readBrandConfig();
  const origin = (gatewayOrigin || brand.gatewayOrigin).replace(/\/+$/, "");
  try {
    const resp = await fetch(`${origin}/client-api/bootstrap`, {
      signal: AbortSignal.timeout(8000),
    });
    const json = await resp.json();
    if (resp.ok && json?.ok && json.data) {
      bootstrapCache = json.data;
      writeCachedBootstrap(origin, json.data);
      return json.data;
    }
  } catch (err) {
    console.warn("[bootstrap] fallback to cache/brand.config.json:", err.message);
  }
  bootstrapCache = readCachedBootstrap(origin);
  return bootstrapCache;
}

async function fetchBalance(gatewayOrigin, apiKey) {
  const origin = gatewayOrigin.replace(/\/+$/, "");
  const resp = await fetch(`${origin}/client-api/balance`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(10000),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.ok) {
    throw new Error(json?.error?.message || `余额查询失败 (HTTP ${resp.status})`);
  }
  return json.data;
}

function emitWindowState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("window:state", {
      maximized: mainWindow.isMaximized() || mainWindow.isFullScreen(),
      focused: mainWindow.isFocused(),
    });
  }
}

function createWindow() {
  const brand = readBrandConfig();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: "#121213",
    title: brand.brandName,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.on("resize", updateDshViewBounds);
  mainWindow.on("maximize", () => {
    updateDshViewBounds();
    emitWindowState();
  });
  mainWindow.on("unmaximize", () => {
    updateDshViewBounds();
    emitWindowState();
  });
  mainWindow.on("enter-full-screen", () => {
    updateDshViewBounds();
    emitWindowState();
  });
  mainWindow.on("leave-full-screen", () => {
    updateDshViewBounds();
    emitWindowState();
  });
  mainWindow.on("focus", emitWindowState);
  mainWindow.on("blur", emitWindowState);
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (isSafeExternalUrl(targetUrl)) {
      shell.openExternal(targetUrl);
    }
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    const allowedShellUrl = `file:///${path.join(__dirname, "shell.html").replace(/\\/g, "/").toLowerCase()}`;
    if (targetUrl.toLowerCase() !== allowedShellUrl) {
      event.preventDefault();
    }
  });
  mainWindow.loadFile(path.join(__dirname, "shell.html"));
}

function getModelsSignature(boot) {
  const g = (boot?.models?.groups || []).map((x) => `${x.id}:${x.label}`).join(",");
  const l = (boot?.models?.llm || []).map((x) => `${x.id}:${x.group || ""}:${x.label || ""}`).join(",");
  const i = (boot?.models?.image || []).map((x) => `${x.id}:${x.label || ""}`).join(",");
  return `${g}|${l}|${i}`;
}

function refreshRuntimeStateInBackground(origin, account) {
  const prevSig = getModelsSignature(bootstrapCache || readCachedBootstrap(origin));
  Promise.allSettled([
    fetchBootstrap(origin),
    account?.apiKey ? fetchBalance(origin, account.apiKey) : Promise.resolve(null),
  ]).then(([bootRes, balRes]) => {
    const latestBootstrap = bootRes.status === "fulfilled" ? bootRes.value : null;
    const latestBalance = balRes.status === "fulfilled" ? balRes.value : null;
    const nextSig = latestBootstrap ? getModelsSignature(latestBootstrap) : prevSig;
    const modelsUpdated = Boolean(latestBootstrap && nextSig !== prevSig);

    if (account?.apiKey && latestBootstrap?.models && account?.webAuth) {
      syncGroupKeys(account, origin, latestBootstrap).then((changed) => {
        if (changed && !dshStarting) startDshForAccount(account, latestBootstrap);
      });
    }

    if (account?.apiKey && latestBootstrap?.models) {
      const imgList = Array.isArray(latestBootstrap.models.image) ? latestBootstrap.models.image : [];
      const validPref =
        account.preferredImageModel &&
        imgList.some((m) => (typeof m === "string" ? m : m?.id) === account.preferredImageModel)
          ? account.preferredImageModel
          : "";
      const activeImg = validPref || latestBootstrap.models.defaultImage || imgList[0]?.id || "gemini-nano-banana-3";
      writeImageConfig(activeImg, imgList);
      writeDshPatch({
        brandName: latestBootstrap.brandName || readBrandConfig().brandName,
        apiBaseUrl: latestBootstrap.apiBaseUrl || `${origin}/v1`,
        models: latestBootstrap.models,
        account,
      });
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("brand:stateUpdated", {
        bootstrap: latestBootstrap,
        balance: latestBalance,
        modelsUpdated,
      });
    }
  }).catch(() => {});
}

ipcMain.handle("brand:getState", async () => {
  const brand = readBrandConfig();
  const account = readAccount();
  const origin = account?.gatewayOrigin || brand.gatewayOrigin;
  const bootstrap = readCachedBootstrap(origin);
  if (account?.apiKey && !dshReadyUrl && !dshProcess && !dshStarting) {
    startDshForAccount(account, bootstrap);
  }
  refreshRuntimeStateInBackground(origin, account);
  return {
    brandName: bootstrap.brandName || brand.brandName,
    gatewayOrigin: origin,
    bootstrap,
    account: account
      ? {
          username: account.username,
          displayName: account.displayName,
          preferredImageModel: account.preferredImageModel || "",
        }
      : null,
    balance: null,
    dshUrl: dshReadyUrl,
  };
});

ipcMain.handle("brand:login", async (_event, { gatewayOrigin, username, password }) => {
  const brand = readBrandConfig();
  let origin;
  try {
    origin = normalizeGatewayOrigin(gatewayOrigin, brand.gatewayOrigin);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  const resp = await fetch(`${origin}/client-api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
    signal: AbortSignal.timeout(15000),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.ok) {
    return { ok: false, error: json?.error?.message || `登录失败 (HTTP ${resp.status})` };
  }

  const data = json.data;
  const account = {
    gatewayOrigin: origin,
    username: data.user?.username || username,
    displayName: data.user?.displayName || username,
    apiKey: data.apiKey,
    webAuth: data.webAuth || null,
    groupKeys: data.groupKeys || {},
  };
  try { saveAccount(account); }
  catch { return { ok:false, error:"无法安全保存登录信息，请检查系统安全存储及目录权限" }; }

  const bootstrap = await fetchBootstrap(origin);
  startDshForAccount(account, bootstrap);
  return {
    ok: true,
    account: { username: account.username, displayName: account.displayName },
    balance: data.balance,
    bootstrap,
  };
});

ipcMain.handle("brand:sendCode", async (_event, { gatewayOrigin, email }) => {
  const brand = readBrandConfig();
  let origin;
  try {
    origin = normalizeGatewayOrigin(gatewayOrigin, brand.gatewayOrigin);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  try {
    const resp = await fetch(`${origin}/client-api/auth/send-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(30000),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json?.ok) {
      return { ok: false, error: json?.error?.message || `验证码发送失败 (HTTP ${resp.status})` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `网络异常：${err.message}` };
  }
});

ipcMain.handle("brand:register", async (_event, { gatewayOrigin, username, password, email, code }) => {
  const brand = readBrandConfig();
  let origin;
  try {
    origin = normalizeGatewayOrigin(gatewayOrigin, brand.gatewayOrigin);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  try {
    const resp = await fetch(`${origin}/client-api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, email, code }),
      signal: AbortSignal.timeout(20000),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json?.ok) {
      return { ok: false, error: json?.error?.message || `注册失败 (HTTP ${resp.status})` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `网络异常：${err.message}` };
  }
});

ipcMain.handle("brand:loginWithKey", async (_event, { gatewayOrigin, apiKey }) => {
  const brand = readBrandConfig();
  let origin;
  try {
    origin = normalizeGatewayOrigin(gatewayOrigin, brand.gatewayOrigin);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey.startsWith("sk-")) {
    return { ok: false, error: "令牌格式应以 sk- 开头" };
  }

  let balance;
  try {
    balance = await fetchBalance(origin, cleanKey);
  } catch (err) {
    return { ok: false, error: err.message };
  }

  const account = {
    gatewayOrigin: origin,
    username: "API 用户",
    displayName: `Key (${cleanKey.slice(0, 7)}...)`,
    apiKey: cleanKey,
  };
  try { saveAccount(account); }
  catch { return { ok:false, error:"无法安全保存登录信息，请检查系统安全存储及目录权限" }; }

  const bootstrap = await fetchBootstrap(origin);
  startDshForAccount(account, bootstrap);
  return {
    ok: true,
    account: { username: account.username, displayName: account.displayName },
    balance,
    bootstrap,
  };
});

ipcMain.handle("brand:refreshBalance", async () => {
  const account = readAccount();
  if (!account?.apiKey) return { ok: false, error: "未登录" };
  try {
    const balance = await fetchBalance(account.gatewayOrigin, account.apiKey);
    return { ok: true, balance };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("brand:setModalOpen", async (_event, open) => {
  dshModalOpen = Boolean(open);
  if (dshModalOpen) {
    if (dshView) dshView.setVisible(false);
  } else if (dshView && dshReadyUrl) {
    updateDshViewBounds();
    dshView.setVisible(true);
  }
  return { ok: true };
});

ipcMain.on("brand:dshMounted", (event) => {
  if (dshView && event.sender === dshView.webContents) {
    revealDshView();
  }
});

ipcMain.handle("brand:redeemCode", async (_event, { code, username, password } = {}) => {
  const brand = readBrandConfig();
  const account = readAccount();
  if (!account?.apiKey) return { ok: false, error: "请先登录账号" };
  const origin = (account.gatewayOrigin || brand.gatewayOrigin).replace(/\/+$/, "");
  const cleanCode = String(code || "").trim();
  if (!cleanCode) return { ok: false, error: "请输入兑换码" };

  try {
    const resp = await fetch(`${origin}/client-api/topup/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: cleanCode,
        webAuth: account.webAuth || null,
        username: username ? String(username).trim() : undefined,
        password: password ? String(password) : undefined,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json?.ok) {
      return {
        ok: false,
        needAuth: resp.status === 401 || json?.error?.code === "NEED_WEB_AUTH",
        error: json?.error?.message || `兑换失败 (HTTP ${resp.status})`,
      };
    }
    if (json.data?.webAuth) {
      account.webAuth = json.data.webAuth;
      saveAccount(account);
    }
    let balance = json.data?.balance || null;
    if (!balance) {
      try {
        balance = await fetchBalance(origin, account.apiKey);
      } catch {
        // ignore
      }
    }
    if (balance && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("brand:stateUpdated", { balance });
    }
    return {
      ok: true,
      addedCny: json.data?.addedCny ?? 0,
      addedUsd: json.data?.addedUsd ?? 0,
      balance,
    };
  } catch (err) {
    return { ok: false, error: `网络异常：${err.message}` };
  }
});

ipcMain.handle("brand:setImageModel", async (_event, modelId) => {
  const cleanId = String(modelId || "").trim();
  if (!cleanId) return { ok: false, error: "生图模型不能为空" };
  const account = readAccount();
  if (account) {
    account.preferredImageModel = cleanId;
    saveAccount(account);
  }
  const brand = readBrandConfig();
  const imgList = bootstrapCache?.models?.image || brand.fallbackModels?.image || [];
  writeImageConfig(cleanId, imgList);
  return { ok: true, model: cleanId };
});

ipcMain.handle("brand:checkUpdates", async () => {
  const brand = readBrandConfig();
  const account = readAccount();
  const origin = account?.gatewayOrigin || brand.gatewayOrigin;
  refreshRuntimeStateInBackground(origin, account);
  return { ok: true };
});

ipcMain.handle("brand:getCuaState", async () => {
  const brand = readBrandConfig();
  const account = readAccount();
  const origin = account?.gatewayOrigin || brand.gatewayOrigin;
  const boot = readCachedBootstrap(origin);
  return readCuaState(boot?.models?.defaultLlm || "");
});

ipcMain.handle("brand:setCuaEnabled", async (_event, enabled) => {
  const brand = readBrandConfig();
  const account = readAccount();
  const origin = account?.gatewayOrigin || brand.gatewayOrigin;
  const boot = readCachedBootstrap(origin);
  const next = writeCuaEnabled(Boolean(enabled), boot?.models?.defaultLlm || "");
  return { ok: true, ...next };
});

ipcMain.handle("brand:logout", async () => {
  stopDsh();
  clearAccount();
  return { ok: true };
});

ipcMain.handle("brand:openExternal", async (_event, url) => {
  if (isSafeExternalUrl(url)) {
    await shell.openExternal(url);
  }
});

ipcMain.handle("window:minimize", () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
});

ipcMain.handle("window:toggleMaximize", () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  } else if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

ipcMain.handle("window:close", () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
});

app.whenReady().then(() => {
  migrateLegacyStorageIfNeeded();
  createWindow();
  try {
    fs.watchFile(getCuaConfigPath(), { interval: 250 }, () => {
      emitCuaStateToWindow();
    });
  } catch {}
  const saved = readAccount();
  if (saved?.apiKey) {
    const brand = readBrandConfig();
    const origin = saved.gatewayOrigin || brand.gatewayOrigin;
    startDshForAccount(saved, readCachedBootstrap(origin));
  }
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  try { fs.unwatchFile(getCuaConfigPath()); } catch {}
  stopDsh();
});
app.on("will-quit", () => {
  stopDsh();
});
app.on("window-all-closed", () => {
  stopDsh();
  if (process.platform !== "darwin") app.quit();
});
