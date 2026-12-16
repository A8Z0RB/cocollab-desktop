// DSH Cordis plugin: unified image generation & editing routed through our New-API gateway.
// Reuses the exact same YOURBRAND_API_BASE_URL and YOURBRAND_API_KEY as LLM chat.

import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { defineTool } from "@deepseek-ai/dsh-tools";

export const name = "brand-image-gen";
export const inject = ["tools"];

function readLiveImageConfig() {
  const cfgPath = process.env.YOURBRAND_IMAGE_CONFIG_PATH || "";
  const envModels = (process.env.YOURBRAND_IMAGE_MODELS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const envDefault = process.env.YOURBRAND_DEFAULT_IMAGE_MODEL || envModels[0] || "gpt-image-2.6";
  if (cfgPath) {
    try {
      const parsed = JSON.parse(fsSync.readFileSync(cfgPath, "utf8"));
      const models = Array.isArray(parsed.models) && parsed.models.length > 0 ? parsed.models : envModels;
      const defaultModel = String(parsed.defaultModel || "").trim() || envDefault;
      return { defaultModel, models };
    } catch {
      // fall through to env defaults
    }
  }
  return { defaultModel: envDefault, models: envModels };
}

function getGatewayConfig() {
  const baseUrl = (process.env.YOURBRAND_API_BASE_URL || "").replace(/\/+$/, "");
  const apiKey = (process.env.YOURBRAND_API_KEY || "").trim();
  const { defaultModel, models } = readLiveImageConfig();
  if (!baseUrl || !apiKey) {
    throw new Error("未配置生图 API，请先在客户端登录账号");
  }
  return { baseUrl, apiKey, defaultModel, models };
}

function toDisplayPath(p) {
  return String(p || "").replace(/\\/g, "/");
}

async function saveGeneratedImage(item, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const filename = `img-${Date.now()}-${crypto.randomBytes(3).toString("hex")}.png`;
  const filePath = path.join(outDir, filename);

  if (item.b64_json) {
    await fs.writeFile(filePath, Buffer.from(item.b64_json, "base64"));
    return { filePath, url: item.url || "" };
  }
  if (item.url && /^https?:\/\//i.test(item.url)) {
    const resp = await fetch(item.url, { signal: AbortSignal.timeout(60000) });
    if (resp.ok) {
      const buf = Buffer.from(await resp.arrayBuffer());
      await fs.writeFile(filePath, buf);
      return { filePath, url: item.url };
    }
    return { filePath: "", url: item.url };
  }
  throw new Error("生图接口未返回图片数据");
}

export function apply(ctx) {
  const initial = readLiveImageConfig();
  const availableModels = initial.models;
  const modelHint =
    availableModels.length > 0
      ? ` Available models: ${availableModels.join(", ")}.`
      : "";

  // Dynamically inform the LLM on every turn which image model the user has selected
  // and how to invoke generate_image / image_edit naturally + preview images in Markdown.
  ctx.inject(["systemPrompt"], (scope) => {
    const sp = scope.get("systemPrompt");
    if (!sp || typeof sp.section !== "function") return;
    const disposeSection = sp.section({
      name: "brand-image-gen",
      order: 650,
      text: () => {
        const live = readLiveImageConfig();
        const listText = live.models.length > 0 ? live.models.join(", ") : live.defaultModel;
        return [
          "## Image Generation & Editing",
          `- Current user-selected default image model: \`${live.defaultModel}\``,
          `- Available image models: ${listText}`,
          "- When the user asks to generate, draw, paint, illustrate, design, or edit an image (even casually in natural conversation), call `generate_image` or `image_edit` automatically without refusing or asking for manual API setup.",
          `- Omit the \`model\` parameter to automatically use the user's selected default (\`${live.defaultModel}\`), OR pass an exact ID from the available list if the user specifies one (for example \`gemini-nano-banana-3\` or \`gpt-image-2.6-flare\`).`,
          "- Whenever `generate_image` or `image_edit` returns a local `filePath`, include a Markdown image embed `![generated image](<filePath>)` in your final reply so the image previews inline for the user.",
        ].join("\n");
      },
    });
    scope.effect(() => disposeSection, "brand-image-gen: systemPrompt section");
  });

  ctx.tools.register(
    defineTool({
      name: "generate_image",
      description:
        "Generate an image from a text prompt using the configured AI image API and save it locally." +
        modelHint,
      parameters: {
        prompt: {
          type: "string",
          required: true,
          description: "Detailed visual description of the image to generate.",
        },
        model: {
          type: "string",
          description: "Optional image model ID; omit to use the default configured model.",
        },
        size: {
          type: "string",
          description: "Image size such as 1024x1024, 1536x1024, or 1024x1536.",
        },
      },
      output: {
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            model: { type: "string", required: true },
            filePath: { type: "string", required: true },
            url: { type: "string", required: true },
            revisedPrompt: { type: "string", required: true },
          },
        },
        render: (_args, value) => [
          {
            type: "text",
            text: value.filePath
              ? `图片已生成（模型：${value.model}），本地路径：${toDisplayPath(value.filePath)}${value.url ? `\n远程链接：${value.url}` : ""}`
              : `图片已生成（模型：${value.model}），链接：${value.url}`,
          },
        ],
      },
      async execute(args, exec) {
        const { baseUrl, apiKey, defaultModel } = getGatewayConfig();
        const model = args.model || defaultModel;
        const resp = await fetch(`${baseUrl}/images/generations`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            prompt: args.prompt,
            size: args.size || "1024x1024",
            n: 1,
          }),
          signal: exec.signal,
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error?.message || `生图失败 (HTTP ${resp.status})`);
        }
        const first = data?.data?.[0];
        if (!first) {
          throw new Error("生图响应为空");
        }
        const outDir = path.join(process.cwd(), ".generated-images");
        const saved = await saveGeneratedImage(first, outDir);
        return {
          model,
          filePath: toDisplayPath(saved.filePath),
          url: saved.url,
          revisedPrompt: first.revised_prompt || args.prompt,
        };
      },
    })
  );

  ctx.tools.register(
    defineTool({
      name: "image_edit",
      description:
        "Edit an existing local image file according to a text prompt using the configured AI image API.",
      parameters: {
        imagePath: {
          type: "string",
          required: true,
          description: "Path to the local PNG/JPEG/WEBP image file to edit.",
        },
        prompt: {
          type: "string",
          required: true,
          description: "Editing instructions describing the desired changes.",
        },
        model: {
          type: "string",
          description: "Optional image edit model ID; omit to use the default configured model.",
        },
      },
      output: {
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            model: { type: "string", required: true },
            filePath: { type: "string", required: true },
            url: { type: "string", required: true },
          },
        },
        render: (_args, value) => [
          {
            type: "text",
            text: value.filePath
              ? `改图已完成（模型：${value.model}），本地路径：${toDisplayPath(value.filePath)}`
              : `改图已完成（模型：${value.model}），链接：${value.url}`,
          },
        ],
      },
      async execute(args, exec) {
        const { baseUrl, apiKey, defaultModel } = getGatewayConfig();
        const model = args.model || defaultModel;
        const imgBuf = await fs.readFile(args.imagePath);
        const form = new FormData();
        form.append("model", model);
        form.append("prompt", args.prompt);
        form.append(
          "image",
          new Blob([imgBuf], { type: "image/png" }),
          path.basename(args.imagePath)
        );

        const resp = await fetch(`${baseUrl}/images/edits`, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
          signal: exec.signal,
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error?.message || `改图失败 (HTTP ${resp.status})`);
        }
        const first = data?.data?.[0];
        if (!first) {
          throw new Error("改图响应为空");
        }
        const outDir = path.join(process.cwd(), ".generated-images");
        const saved = await saveGeneratedImage(first, outDir);
        return {
          model,
          filePath: toDisplayPath(saved.filePath),
          url: saved.url,
        };
      },
    })
  );
}
