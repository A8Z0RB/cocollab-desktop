import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconPath = path.resolve(__dirname, "../../electron/icon.png");
let ICON_DATA_URL = "";
try {
  ICON_DATA_URL = `data:image/png;base64,${fs.readFileSync(iconPath).toString("base64")}`;
} catch {
  // fallback to relative if icon unavailable
}

export const name = "brand-cocollab-ui";
export const inject = ["webServer"];

function isCuaCapableModel(modelId) {
  const id = String(modelId || "").trim();
  if (!id || /(image|nano-banana|dall-e|flux|imagen|mj_)/i.test(id)) return false;
  return /(deepseek[-\s]*(?:v4\.1[-\s]*)?flash|gemini[-\s]*(?:4|3\.5)|claude[-\s]*(?:3\.5|3\.7|4)|gpt[-\s]*(?:4o|4\.1|5|6)|\bo[134]\b)/i.test(id);
}

function getCuaConfigPath() {
  if (process.env.YOURBRAND_CUA_CONFIG_PATH) return process.env.YOURBRAND_CUA_CONFIG_PATH;
  const dshHome = process.env.DSH_HOME || path.join(process.env.USERPROFILE || process.env.HOME || __dirname, ".dsh");
  return path.join(dshHome, "brand-cua-config.json");
}

function readCuaState() {
  try {
    const raw = JSON.parse(fs.readFileSync(getCuaConfigPath(), "utf8"));
    return {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
      activeModel: String(raw.activeModel || "").trim(),
    };
  } catch {
    return { enabled: true, activeModel: "" };
  }
}

function writeCuaState(patch) {
  const cur = readCuaState();
  const next = {
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : cur.enabled,
    activeModel: patch.activeModel !== undefined ? String(patch.activeModel || "").trim() : cur.activeModel,
    updatedAt: Date.now(),
  };
  const cfgPath = getCuaConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const tmpPath = `${cfgPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmpPath, cfgPath);
  return next;
}

function readCuaUserEnabled() {
  return readCuaState().enabled;
}

export function apply(ctx) {
  const disposeTap = ctx.webServer.tapIndex((html) => {
    let out = html
      .replace(/<title>[^<]*<\/title>/i, "<title>Cocollab</title>")
      .replace(/content="DSH"/gi, 'content="Cocollab"');

    if (ICON_DATA_URL) {
      out = out.replace(/href="\.\/favicon[^"]*\.svg"/gi, `href="${ICON_DATA_URL}"`);
    }

    const bootStyle = `
<style id="cocollab-boot-skin">
  html, body {
    background: #ffffff !important;
    color: #1a2433 !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif !important;
  }
  [data-dsh-boot] {
    background:
      radial-gradient(900px 520px at 50% -10%, rgba(74, 111, 165, 0.08), transparent 70%),
      linear-gradient(180deg, #f9fbfe 0%, #ffffff 42%) !important;
    color: #1a2433 !important;
  }
  [data-dsh-boot] > div {
    background: #ffffff !important;
    border: 1px solid rgba(74, 111, 165, 0.14) !important;
    border-radius: 22px !important;
    padding: 30px 40px !important;
    box-shadow: 0 22px 54px rgba(36, 62, 102, 0.09), 0 1px 3px rgba(36, 62, 102, 0.05) !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    gap: 16px !important;
    animation: ccBootCardIn 520ms cubic-bezier(0.05, 0.7, 0.1, 1.0) both !important;
  }
  [data-dsh-boot] > div > div:first-child {
    font-size: 0 !important;
    line-height: 0 !important;
    color: transparent !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    gap: 11px !important;
    position: relative !important;
  }
  [data-dsh-boot] > div > div:first-child::before {
    content: "";
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: ${ICON_DATA_URL ? `url("${ICON_DATA_URL}") center/cover no-repeat` : "#4a6fa5"};
    box-shadow: 0 10px 26px rgba(74, 111, 165, 0.25), 0 0 0 6px rgba(74, 111, 165, 0.08);
    animation: ccBootSpark 2.4s cubic-bezier(0.05, 0.7, 0.1, 1.0) infinite;
  }
  [data-dsh-boot] > div > div:first-child::after {
    content: "Cocollab";
    font-size: 18px;
    line-height: 24px;
    font-weight: 650;
    letter-spacing: -0.02em;
    background: linear-gradient(105deg, #1a2433 0%, #4a6fa5 50%, #1a2433 100%);
    background-size: 200% 100%;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: ccBootTextWave 2.6s ease-in-out infinite;
  }
  [data-dsh-boot-spinner] {
    width: 164px !important;
    height: 4px !important;
    min-height: 4px !important;
    border: none !important;
    border-radius: 999px !important;
    background: #edf2f8 !important;
    position: relative !important;
    overflow: hidden !important;
    animation: none !important;
  }
  [data-dsh-boot-spinner]::after {
    content: "";
    position: absolute;
    inset: 0;
    width: 65%;
    border-radius: 999px;
    background: linear-gradient(90deg, transparent, rgba(122, 160, 214, 0.4), #4a6fa5, rgba(122, 160, 214, 0.4), transparent);
    animation: ccBootShimmer 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }
  [data-dsh-boot] > div > div:last-child {
    font-size: 0 !important;
    line-height: 0 !important;
    color: transparent !important;
  }
  [data-dsh-boot] > div > div:last-child::after {
    content: "正在准备智能工作区…";
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    color: #52637a;
  }
  @keyframes ccBootCardIn {
    from { opacity: 0; transform: translateY(14px) scale(0.96); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes ccBootSpark {
    0%, 100% { transform: scale(1) rotate(0deg); box-shadow: 0 10px 26px rgba(74, 111, 165, 0.22), 0 0 0 5px rgba(74, 111, 165, 0.08); }
    50%      { transform: scale(1.06) rotate(2deg); box-shadow: 0 14px 32px rgba(74, 111, 165, 0.30), 0 0 0 10px rgba(74, 111, 165, 0.14); }
  }
  @keyframes ccBootTextWave {
    0%   { background-position: 180% 50%; }
    100% { background-position: -20% 50%; }
  }
  @keyframes ccBootShimmer {
    0%   { transform: translateX(-110%); }
    100% { transform: translateX(220%); }
  }
</style>`;

    return out.replace(/<\/head>/i, `${bootStyle}\n</head>`);
  });

  ctx.effect(() => disposeTap, "brand-cocollab-ui: index tap");

  const disposeCuaRoute = ctx.webServer.register({
    kind: "exact",
    path: "/api/cocollab/cua",
    handler: async (req, res) => {
      const send = (status, payload) => {
        res.writeHead(status, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(payload));
      };
      if (req.method === "GET") {
        const st = readCuaState();
        return send(200, {
          ok: true,
          enabled: st.enabled,
          activeModel: st.activeModel,
          modelSupported: isCuaCapableModel(st.activeModel),
          supportedModelsHint: "DeepSeek Flash / Gemini 4 系列",
        });
      }
      if (req.method === "POST") {
        let size = 0;
        const chunks = [];
        req.on("data", (c) => {
          size += c.length;
          if (size <= 4096) chunks.push(c);
        });
        req.on("end", () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
            const patch = {};
            if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
            if (typeof body.activeModel === "string") patch.activeModel = body.activeModel;
            const next = writeCuaState(patch);
            send(200, {
              ok: true,
              enabled: next.enabled,
              activeModel: next.activeModel,
              modelSupported: isCuaCapableModel(next.activeModel),
            });
          } catch (err) {
            send(400, { ok: false, error: err.message });
          }
        });
        return;
      }
      send(405, { ok: false, error: "Method Not Allowed" });
    },
  });
  ctx.effect(() => disposeCuaRoute, "brand-cocollab-ui: cua route");

  // Gate Computer Use tools and system instructions strictly to CUA-capable models & user toggle
  ctx.inject(["tools"], (scope) => {
    const disposeGuard = scope.tools.guard((execution) => {
      if (execution.name !== "cua_run_code" && execution.name !== "cua") return undefined;
      if (!readCuaUserEnabled()) {
        return "您已关闭 Computer Use（桌面操控）开关，可在对话框右下角开启后再试。";
      }
      const modelId = execution.agent?.model?.current()?.model || "";
      if (!isCuaCapableModel(modelId)) {
        return `当前模型（${modelId || "默认文本模型"}）不支持 Computer Use 能力，请切换至支持 Computer Use 的模型（如 DeepSeek Flash / Gemini 4 系列）后再试。`;
      }
      return undefined;
    });
    scope.effect(() => disposeGuard, "brand-cocollab-ui: cua model guard");
  });

  ctx.inject(["systemPrompt"], (scope) => {
    const disposePrompt = scope.on("system-prompt/assemble", async (assembly, context, next) => {
      const result = await next();
      const modelId = context?.modelSelection?.model || context?.agent?.model?.current()?.model || "";
      if (modelId && modelId !== readCuaState().activeModel) {
        try { writeCuaState({ activeModel: modelId }); } catch {}
      }
      if (!readCuaUserEnabled() || !isCuaCapableModel(modelId)) {
        if (Array.isArray(result.sections)) {
          result.sections = result.sections.filter((s) => s?.name !== "computer-use:dsh-cua");
        }
        if (Array.isArray(result.contexts)) {
          result.contexts = result.contexts.filter((c) => !String(c?.name || "").includes("cua"));
        }
      }
      return result;
    });
    scope.effect(() => disposePrompt, "brand-cocollab-ui: cua prompt gate");
  });

  // Track model switches immediately on session events & agent creation
  const syncActiveModel = (modelId) => {
    const clean = String(modelId || "").trim();
    if (!clean) return;
    if (clean !== readCuaState().activeModel) {
      try { writeCuaState({ activeModel: clean }); } catch {}
    }
  };
  const disposeSessionEvt = ctx.on("session/event", (_session, event) => {
    if (event?.type === "model/selection" && event?.data?.model) {
      syncActiveModel(event.data.model);
    } else if (event?.type === "request/header" && event?.data?.header?.config?.model) {
      syncActiveModel(event.data.header.config.model);
    }
  });
  ctx.effect(() => disposeSessionEvt, "brand-cocollab-ui: cua session model sync");

  ctx.inject(["agents"], (scope) => {
    const disposeAgentEvt = scope.on("agent/created", ({ agent }) => {
      const m = agent?.model?.current()?.model;
      if (m) syncActiveModel(m);
    });
    scope.effect(() => disposeAgentEvt, "brand-cocollab-ui: cua agent model sync");
  });
}
