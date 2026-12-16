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
  return /^(gemini-(?:4|3\.5)|claude-(?:3\.5|3\.7|4)|gpt-(?:4o|4\.1|5|6)|o[134])/i.test(id);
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

  // Gate Computer Use tools and system instructions strictly to CUA-capable models
  ctx.inject(["tools"], (scope) => {
    const disposeGuard = scope.tools.guard((execution) => {
      if (execution.name !== "cua_run_code" && execution.name !== "cua") return undefined;
      const modelId = execution.agent?.model?.current()?.model || "";
      if (!isCuaCapableModel(modelId)) {
        return `当前模型（${modelId || "默认文本模型"}）未开启 Computer Use 能力，请切换至支持 Computer Use 的模型（如 Gemini 4 系列）后再试。`;
      }
      return undefined;
    });
    scope.effect(() => disposeGuard, "brand-cocollab-ui: cua model guard");
  });

  ctx.inject(["systemPrompt"], (scope) => {
    const disposePrompt = scope.on("system-prompt/assemble", async (assembly, context, next) => {
      const result = await next();
      const modelId = context?.modelSelection?.model || context?.agent?.model?.current()?.model || "";
      if (!isCuaCapableModel(modelId)) {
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
}
