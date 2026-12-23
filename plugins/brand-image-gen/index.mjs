// DSH Cordis plugin: unified image generation & editing routed through our New-API gateway.
// Reuses the exact same YOURBRAND_API_BASE_URL and YOURBRAND_API_KEY as LLM chat.
// Supports both OpenAI (/images/generations, /images/edits) and Chat-Completions multimodal image models (e.g. Nano Banana).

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
  const envDefault = process.env.YOURBRAND_DEFAULT_IMAGE_MODEL || envModels[0] || "gemini-nano-banana-3";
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

function resolveImageOutDir(ctx, exec) {
  let baseDir = "";
  try {
    const wd = ctx.get("workingDirectory");
    if (wd && exec?.agent?.session && typeof wd.get === "function") {
      baseDir = wd.get(exec.agent.session) || "";
    }
  } catch {}
  if (!baseDir) {
    baseDir = process.env.COCOLLAB_WORKSPACE_DIR || process.cwd();
  }
  return path.join(baseDir, ".cocollab", "generated-images");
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

function extFromMime(mime) {
  const m = String(mime || "").toLowerCase();
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  return "png";
}

function detectMimeFromBuffer(filePath, buf) {
  if (buf && buf.length >= 4) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
    if (buf.subarray(0, 4).toString("ascii") === "RIFF") return "image/webp";
  }
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "image/png";
}

function isUnsupportedEndpointError(status, message) {
  if (status === 404 || status === 405) return true;
  const msg = String(message || "").toLowerCase();
  return msg.includes("unsupported") || msg.includes("not supported for this api key") || msg.includes("不支持该接口");
}

function shouldPreferChatEndpoint(model) {
  return /(nano-banana|gemini-.*image)/i.test(String(model || ""));
}

function extractImageFromText(text) {
  const s = String(text || "");
  if (!s) return null;

  const dataUriMatch = s.match(/data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)/);
  if (dataUriMatch) {
    return {
      mimeType: dataUriMatch[1],
      b64_json: dataUriMatch[2].replace(/\s+/g, ""),
      url: "",
    };
  }

  const mdUrlMatch = s.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i);
  if (mdUrlMatch) {
    return { mimeType: "", b64_json: "", url: mdUrlMatch[1] };
  }

  const bareUrlMatch = s.match(/https?:\/\/\S+\.(?:png|jpe?g|webp|gif)(?:\?\S+)?/i);
  if (bareUrlMatch) {
    return { mimeType: "", b64_json: "", url: bareUrlMatch[0] };
  }

  return null;
}

function extractImageFromChatResponse(data) {
  const msg = data?.choices?.[0]?.message;
  if (!msg) return null;

  if (Array.isArray(msg.images)) {
    for (const img of msg.images) {
      const urlStr = img?.image_url?.url || img?.url || "";
      if (urlStr) {
        const parsed = extractImageFromText(urlStr);
        if (parsed) return parsed;
      }
      if (img?.b64_json) {
        return { mimeType: "image/png", b64_json: img.b64_json, url: "" };
      }
    }
  }

  if (typeof msg.content === "string") {
    return extractImageFromText(msg.content);
  }

  if (Array.isArray(msg.content)) {
    for (const part of msg.content) {
      if (part?.type === "image_url" && part?.image_url?.url) {
        const parsed = extractImageFromText(part.image_url.url);
        if (parsed) return parsed;
      }
      if (typeof part?.text === "string") {
        const parsed = extractImageFromText(part.text);
        if (parsed) return parsed;
      }
    }
  }

  return null;
}

async function saveGeneratedImage(item, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const ext = extFromMime(item.mimeType);
  const filename = `img-${Date.now()}-${crypto.randomBytes(3).toString("hex")}.${ext}`;
  const filePath = path.join(outDir, filename);

  if (item.b64_json) {
    await fs.writeFile(filePath, Buffer.from(item.b64_json, "base64"));
    return { filePath, url: item.url || "" };
  }
  if (item.url && /^https?:\/\//i.test(item.url)) {
    const resp = await fetch(item.url, { signal: AbortSignal.timeout(60000) });
    if (resp.ok) {
      const ct = resp.headers.get("content-type") || "";
      const realExt = extFromMime(ct || ext);
      const realPath = path.join(outDir, `img-${Date.now()}-${crypto.randomBytes(3).toString("hex")}.${realExt}`);
      const buf = Buffer.from(await resp.arrayBuffer());
      await fs.writeFile(realPath, buf);
      return { filePath: realPath, url: item.url };
    }
    return { filePath: "", url: item.url };
  }
  throw new Error("生图接口未返回图片数据");
}

async function generateViaOpenAiImages({ baseUrl, apiKey, model, prompt, size, signal }) {
  const resp = await fetch(`${baseUrl}/images/generations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      prompt,
      size: size || "1024x1024",
      n: 1,
    }),
    signal,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data?.error?.message || `生图失败 (HTTP ${resp.status})`);
    err.status = resp.status;
    throw err;
  }
  const first = data?.data?.[0];
  if (!first) {
    throw new Error("生图响应为空");
  }
  return { item: first, revisedPrompt: first.revised_prompt || prompt };
}

async function generateViaChatCompletions({ baseUrl, apiKey, model, prompt, size, imageDataUri, signal }) {
  const sizeHint = size ? ` (preferred aspect/size: ${size})` : "";
  const content = imageDataUri
    ? [
        { type: "text", text: `${prompt}${sizeHint}` },
        { type: "image_url", image_url: { url: imageDataUri } },
      ]
    : `${prompt}${sizeHint}`;

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content }],
      stream: false,
    }),
    signal,
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data?.error?.message || `生图失败 (HTTP ${resp.status})`);
    err.status = resp.status;
    throw err;
  }

  const extracted = extractImageFromChatResponse(data);
  if (!extracted) {
    const textPreview =
      typeof data?.choices?.[0]?.message?.content === "string"
        ? data.choices[0].message.content.slice(0, 180)
        : "";
    throw new Error(textPreview ? `模型未返回图片，返回文本：${textPreview}` : "模型响应中未包含图片数据");
  }
  return { item: extracted, revisedPrompt: prompt };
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
          `- Omit the \`model\` parameter to automatically use the user's selected default (\`${live.defaultModel}\`), OR pass an exact ID from the available list if the user specifies one (for example \`gemini-nano-banana-3\`).`,
          "- Whenever `generate_image` or `image_edit` returns a local `filePath`, ALWAYS embed it inline in your reply using a concise Chinese caption and forward-slash absolute path wrapped in angle brackets: `![图：简洁中文图题](<filePath>)` (never relative paths, backslashes, or `file://`), followed by a brief 1–2 sentence explanation.",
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
              ? `图片已生成（模型：${value.model}）\n本地路径：${toDisplayPath(value.filePath)}\n内联展示写法：![图：请替换为简洁中文图题](<${toDisplayPath(value.filePath)}>)${value.url ? `\n远程链接：${value.url}` : ""}`
              : `图片已生成（模型：${value.model}），内联展示写法：![图：请替换为简洁中文图题](${value.url})`,
          },
        ],
      },
      async execute(args, exec) {
        const { baseUrl, apiKey, defaultModel } = getGatewayConfig();
        const model = args.model || defaultModel;

        let result;
        if (shouldPreferChatEndpoint(model)) {
          result = await generateViaChatCompletions({
            baseUrl,
            apiKey,
            model,
            prompt: args.prompt,
            size: args.size,
            signal: exec.signal,
          });
        } else {
          try {
            result = await generateViaOpenAiImages({
              baseUrl,
              apiKey,
              model,
              prompt: args.prompt,
              size: args.size,
              signal: exec.signal,
            });
          } catch (err) {
            if (!isUnsupportedEndpointError(err.status, err.message)) {
              throw err;
            }
            result = await generateViaChatCompletions({
              baseUrl,
              apiKey,
              model,
              prompt: args.prompt,
              size: args.size,
              signal: exec.signal,
            });
          }
        }

        const outDir = resolveImageOutDir(ctx, exec);
        const saved = await saveGeneratedImage(result.item, outDir);
        return {
          model,
          filePath: toDisplayPath(saved.filePath),
          url: saved.url,
          revisedPrompt: result.revisedPrompt,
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
              ? `改图已完成（模型：${value.model}）\n本地路径：${toDisplayPath(value.filePath)}\n内联展示写法：![图：请替换为简洁中文图题](<${toDisplayPath(value.filePath)}>)`
              : `改图已完成（模型：${value.model}），内联展示写法：![图：请替换为简洁中文图题](${value.url})`,
          },
        ],
      },
      async execute(args, exec) {
        const { baseUrl, apiKey, defaultModel } = getGatewayConfig();
        const model = args.model || defaultModel;
        const imgBuf = await fs.readFile(args.imagePath);
        const mime = detectMimeFromBuffer(args.imagePath, imgBuf);
        const imageDataUri = `data:${mime};base64,${imgBuf.toString("base64")}`;

        let resultItem;
        if (shouldPreferChatEndpoint(model)) {
          const res = await generateViaChatCompletions({
            baseUrl,
            apiKey,
            model,
            prompt: args.prompt,
            imageDataUri,
            signal: exec.signal,
          });
          resultItem = res.item;
        } else {
          const form = new FormData();
          form.append("model", model);
          form.append("prompt", args.prompt);
          form.append(
            "image",
            new Blob([imgBuf], { type: mime }),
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
            const msg = data?.error?.message || `改图失败 (HTTP ${resp.status})`;
            if (!isUnsupportedEndpointError(resp.status, msg)) {
              throw new Error(msg);
            }
            const res = await generateViaChatCompletions({
              baseUrl,
              apiKey,
              model,
              prompt: args.prompt,
              imageDataUri,
              signal: exec.signal,
            });
            resultItem = res.item;
          } else {
            resultItem = data?.data?.[0];
            if (!resultItem) {
              throw new Error("改图响应为空");
            }
          }
        }

        const outDir = resolveImageOutDir(ctx, exec);
        const saved = await saveGeneratedImage(resultItem, outDir);
        return {
          model,
          filePath: toDisplayPath(saved.filePath),
          url: saved.url,
        };
      },
    })
  );
}
