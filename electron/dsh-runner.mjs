// Boots the bundled @deepseek-ai/dsh web profile inside Electron's embedded Node runtime
// (ELECTRON_RUN_AS_NODE=1), so end users do NOT need Node.js installed.

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dshBinPath = path.resolve(__dirname, "../node_modules/@deepseek-ai/dsh/lib/bin.js");

const { runCli } = await import(pathToFileURL(dshBinPath).href);
await runCli();
