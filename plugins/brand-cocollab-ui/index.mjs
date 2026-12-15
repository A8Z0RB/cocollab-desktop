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
    border-radius: 18px !important;
    padding: 28px 36px !important;
    box-shadow: 0 18px 48px rgba(36, 62, 102, 0.08), 0 1px 3px rgba(36, 62, 102, 0.05) !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    gap: 14px !important;
  }
  [data-dsh-boot] > div > div:first-child {
    font-size: 0 !important;
    line-height: 0 !important;
    color: transparent !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    gap: 10px !important;
  }
  [data-dsh-boot] > div > div:first-child::before {
    content: "";
    width: 42px;
    height: 42px;
    border-radius: 11px;
    background: ${ICON_DATA_URL ? `url("${ICON_DATA_URL}") center/cover no-repeat` : "#4a6fa5"};
    box-shadow: 0 8px 22px rgba(74, 111, 165, 0.22);
    animation: ccBootPulse 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }
  [data-dsh-boot] > div > div:first-child::after {
    content: "Cocollab";
    font-size: 17px;
    line-height: 22px;
    font-weight: 650;
    letter-spacing: -0.02em;
    color: #1a2433;
  }
  [data-dsh-boot-spinner] {
    width: 140px !important;
    height: 3px !important;
    min-height: 3px !important;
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
    width: 55%;
    border-radius: 999px;
    background: linear-gradient(90deg, transparent, #4a6fa5, transparent);
    animation: ccBootShimmer 1.25s ease-in-out infinite;
  }
  [data-dsh-boot] > div > div:last-child {
    font-size: 0 !important;
    line-height: 0 !important;
    color: transparent !important;
  }
  [data-dsh-boot] > div > div:last-child::after {
    content: "正在准备 AI 工作区…";
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    color: #52637a;
  }
  @keyframes ccBootPulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.04); }
  }
  @keyframes ccBootShimmer {
    0% { transform: translateX(-110%); }
    100% { transform: translateX(220%); }
  }
</style>`;

    return out.replace(/<\/head>/i, `${bootStyle}\n</head>`);
  });

  ctx.effect(() => disposeTap, "brand-cocollab-ui: index tap");
}
