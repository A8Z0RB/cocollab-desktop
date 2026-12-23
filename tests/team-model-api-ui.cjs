/**
 * Real Electron + Real DSH + Real Collab BFF + Isolated Mock OpenAI Upstream
 * End-to-End Acceptance Test for C006 (Team Model API).
 */
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

const tmp = fs.mkdtempSync(path.join(app.getPath("temp"), "team-model-e2e-"));
app.setPath("userData", tmp);
app.disableHardwareAcceleration();

const base = path.resolve(process.argv.find((x) => x.endsWith(".asar")) || ".");
const root = path.join(base, "electron");
const bffRoot = path.resolve(__dirname, "..", "..", "compose", "client-bff");
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const UPSTREAM_SECRET = "sk-e2e-upstream-secret-99887766";
const fixture = {
  username: "Alice",
  displayName: "Alice",
  gatewayOrigin: "http://127.0.0.1:1",
  apiKey: "fixture-paid-key",
  groupKeys: { "free-auto": "" },
};
const models = {
  groups: [{ id: "free-auto", label: "免费" }],
  llm: [{ id: "free-auto", label: "免费自动", group: "free-auto" }],
  defaultLlm: "free-auto",
};

let child, chat, shell, gatewaySrv, upstreamSrv;
let acceptanceStage = "startup";
function quit(code) {
  try { child?.kill(); } catch {}
  try { gatewaySrv?.close(); } catch {}
  try { upstreamSrv?.close(); } catch {}
  app.exit(code);
}
setTimeout(() => {
  console.error("E2E_TIMEOUT", acceptanceStage);
  quit(1);
}, 140000);

function readJson(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (d) => {
      size += d.length;
      if (size > maxBytes) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(d);
    });
    req.on("end", () => {
      try {
        const s = Buffer.concat(chunks).toString("utf8").trim();
        resolve(s ? JSON.parse(s) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

async function startDsh() {
  const src = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
  const write = new Function(
    "fs",
    "path",
    "getCocollabHome",
    "agentProfile",
    "BRAND_UI_PLUGIN_ENTRY",
    "IMAGE_PLUGIN_ENTRY",
    src.slice(src.indexOf("function yamlStr"), src.indexOf("  fs.writeFileSync(path.join(profileDir")) +
      '  fs.writeFileSync(path.join(profileDir,"cordis.patch.yml"),patchYaml); } return writeDshPatch;'
  )(
    fs,
    path,
    () => tmp,
    require(path.join(root, "agent-profile.cjs")).agentProfile,
    path.join(base, "plugins/brand-cocollab-ui/index.mjs"),
    path.join(base, "plugins/brand-image-gen/index.mjs")
  );
  write({ brandName: "Cocollab", apiBaseUrl: fixture.gatewayOrigin + "/v1", models, account: fixture });

  const listener = require("node:net").createServer();
  await new Promise((r) => listener.listen(0, "127.0.0.1", r));
  const port = listener.address().port;
  await new Promise((r) => listener.close(r));

  child = require("node:child_process").spawn(
    process.execPath,
    [path.join(root, "dsh-runner.mjs"), "--profile", "web", "--port", String(port), "--host", "127.0.0.1", "--no-open"],
    {
      cwd: tmp,
      stdio: ["ignore", "pipe", "pipe", "ipc"],
      windowsHide: true,
      env: {
        ...process.env,
        DSH_HOME: tmp,
        DSH_AGENTS_HOME: path.join(tmp, "agents"),
        COCOLLAB_HOME: tmp,
        COCOLLAB_WORKSPACE_DIR: path.join(tmp, "default-ws"),
        COCOLLAB_GATEWAY_ORIGIN: fixture.gatewayOrigin,
        COCOLLAB_COLLAB_TOKEN: fixture.groupKeys["free-auto"],
        COCOLLAB_USER_NAME: fixture.displayName,
        ELECTRON_RUN_AS_NODE: "1",
        DSH_TELEMETRY_DISABLED: "1",
        YOURBRAND_API_KEY: fixture.apiKey,
        YOURBRAND_API_KEY_G1: fixture.groupKeys["free-auto"],
        YOURBRAND_API_BASE_URL: fixture.gatewayOrigin + "/v1",
      },
    }
  );
  return new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => {
      const m = String(d).match(/http:\/\/127\.0\.0\.1:\d+[^\s]*/);
      if (m) resolve(m[0]);
    });
    child.stderr.on("data", (d) => {
      const s = String(d).trim();
      if (s) console.error("[dsh:err]", s.slice(-300));
    });
    child.on("exit", (c) => reject(Error("DSH stopped: " + c)));
  });
}

app.whenReady().then(async () => {
  const { createCollabService } = await import(pathToFileURL(path.join(bffRoot, "collab-service.mjs")).href);
  const { createPool } = await import(pathToFileURL(path.join(bffRoot, "free-auto.mjs")).href);

  // 1. Isolated Mock OpenAI-compatible Upstream
  let upstreamToolCallSeen = false;
  let upstreamToolResultSeen = false;
  let upstreamToolResultContent = "";
  let upstreamRequests = 0;
  const upstreamUsage = [];

  upstreamSrv = http.createServer(async (req, res) => {
    upstreamRequests++;
    const body = await readJson(req);
    assert.equal(req.headers.authorization, `Bearer ${UPSTREAM_SECRET}`, "upstream must receive decrypted team key");

    if (!body.stream) {
      // Lightweight connection test
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          id: "test-ok",
          object: "chat.completion",
          choices: [{ index: 0, message: { role: "assistant", content: "pong" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 },
        })
      );
    }

    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
    const toolMsg = (body.messages || []).find((m) => m.role === "tool");
    const hasToolResult = Boolean(toolMsg);
    const readTool = (body.tools || []).find((t) => t?.function?.name === "read");

    if (!hasToolResult && readTool) {
      upstreamToolCallSeen = true;
      upstreamUsage.push(140);
      const props = Object.keys(readTool?.function?.parameters?.properties || {});
      const pathKey = props.includes("file_path") ? "file_path" : props.includes("path") ? "path" : props[0] || "path";
      const argsJson = JSON.stringify({ [pathKey]: "AGENTS.md" });
      const mid = Math.floor(argsJson.length / 2);
      res.write(
        `data: ${JSON.stringify({
          id: "cmpl-tc-1",
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              delta: {
                role: "assistant",
                tool_calls: [
                  {
                    index: 0,
                    id: "call_read_1",
                    type: "function",
                    function: { name: "read", arguments: argsJson.slice(0, mid) },
                  },
                ],
              },
            },
          ],
        })}\n\n`
      );
      res.write(
        `data: ${JSON.stringify({
          id: "cmpl-tc-1",
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [{ index: 0, function: { arguments: argsJson.slice(mid) } }],
              },
              finish_reason: "tool_calls",
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 20, total_tokens: 140 },
        })}\n\n`
      );
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    if (hasToolResult) {
      upstreamToolResultSeen = true;
      upstreamToolResultContent = typeof toolMsg.content === "string" ? toolMsg.content : JSON.stringify(toolMsg.content);
    }
    upstreamUsage.push(210);
    const finalMsg = hasToolResult ? "团队流式工具调用验收通过！" : "团队流式回复验收通过！";
    res.write(
      `data: ${JSON.stringify({
        id: "cmpl-final-1",
        object: "chat.completion.chunk",
        choices: [{ index: 0, delta: { role: "assistant", content: finalMsg.slice(0, 5) } }],
      })}\n\n`
    );
    res.write(
      `data: ${JSON.stringify({
        id: "cmpl-final-1",
        object: "chat.completion.chunk",
        choices: [{ index: 0, delta: { content: finalMsg.slice(5) }, finish_reason: "stop" }],
        usage: { prompt_tokens: 180, completion_tokens: 30, total_tokens: 210 },
      })}\n\n`
    );
    res.write("data: [DONE]\n\n");
    return res.end();
  });
  await new Promise((r) => upstreamSrv.listen(0, "127.0.0.1", r));
  const mockUpstreamBase = `http://127.0.0.1:${upstreamSrv.address().port}/v1`;

  // 2. Real Collab BFF + Team Model API Service
  const bffDir = path.join(tmp, "bff-data");
  fs.mkdirSync(bffDir, { recursive: true });
  const pool = createPool(bffDir, {
    limits: { daily: 20, hourly: 20, rpm: 20 },
    accounts: { "free-test": { parallel: 2 } },
  });
  const aliceToken = pool.issue(101, { "free-test": "k1" });
  fixture.groupKeys["free-auto"] = aliceToken;

  let platformGatewayHits = 0;
  const collabSvc = createCollabService({
    dataDir: bffDir,
    getPool: () => pool,
    resolveWebActor: () => null,
    getClientIp: () => "127.0.0.1",
    readJsonBody: readJson,
    teamModelApiOptions: { allowTestLoopback: true },
  });

  gatewaySrv = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const pathname = u.pathname.replace(/\/+$/, "") || "/";
    if (await collabSvc.handleRequest(req, res, pathname)) return;
    if (pathname === "/v1/chat/completions") {
      platformGatewayHits++;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      return res.end('data: {"choices":[{"index":0,"delta":{"role":"assistant","content":"platform-fallback-should-not-happen"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    }
    if (pathname === "/client-api/model-health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, data: { models: {} } }));
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => gatewaySrv.listen(0, "127.0.0.1", r));
  fixture.gatewayOrigin = `http://127.0.0.1:${gatewaySrv.address().port}`;

  // Seed a team owned by Alice via real API
  const createTeamResp = await fetch(`${fixture.gatewayOrigin}/client-api/collab/teams`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${aliceToken}`,
      "Content-Type": "application/json",
      "X-Cocollab-User": encodeURIComponent("Alice"),
    },
    body: JSON.stringify({ name: "数模队", school: "青岛理工大学", description: "竞赛建模团队" }),
  });
  const teamId = (await createTeamResp.json()).data.team.id;

  // 3. Boot real DSH + Electron BrowserWindow with study.js preload
  const url = await startDsh();
  ipcMain.handle("brand:getState", () => ({ brandName: "Cocollab", account: { username: "Alice" }, dshUrl: url }));
  ipcMain.handle("brand:getCuaState", () => null);
  shell = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, "preload.cjs") } });
  await shell.loadFile(path.join(root, "shell.html"));
  chat = new BrowserWindow({
    show: false,
    width: 1280,
    height: 840,
    webPreferences: { preload: path.join(root, "study.js"), backgroundThrottling: false },
  });
  const wc = chat.webContents;
  const rendererErrors = [];
  wc.on("console-message", (_ev, level, message) => {
    if (level >= 2 || /slot entry crashed/i.test(message)) {
      rendererErrors.push(message);
      console.error("[renderer:err]", message.slice(0, 400));
    }
  });
  const defaultWs = path.join(tmp, "default-ws");
  const wsRoot = path.join(tmp, "workspaces");
  fs.mkdirSync(defaultWs, { recursive: true });

  require(path.join(root, "study.cjs")).registerStudy({
    ipcMain,
    directory: path.join(tmp, "collab"),
    readAccount: () => fixture,
    windowOf: () => shell,
    chatOf: () => wc,
    workspace: () => defaultWs,
    workspacesRoot: () => wsRoot,
    openPath: async () => "",
    dialog: null,
  });

  await chat.loadURL(url);
  const run = (s) => wc.executeJavaScript(s);
  for (let i = 0; i < 90; i++) {
    if (await run('!!document.querySelector("[data-course-library]")')) break;
    await delay(250);
  }
  await delay(1200);

  wc.debugger.attach();
  const send = (m, p) => wc.debugger.sendCommand(m, p);

  async function findNode(predicate) {
    const { root: doc } = await send("DOM.getDocument", { depth: -1, pierce: true });
    function walk(n) {
      if (predicate(n)) return n;
      for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) {
        const hit = walk(c);
        if (hit) return hit;
      }
      return null;
    }
    return walk(doc);
  }

  function hasAttr(n, attr, val) {
    if (!n.attributes) return false;
    for (let i = 0; i < n.attributes.length; i += 2) {
      if (n.attributes[i] === attr && (val === undefined || n.attributes[i + 1] === val)) return true;
    }
    return false;
  }

  async function clickAttr(attr, value) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const target = await findNode((n) => hasAttr(n, attr, value));
      if (target) {
        const { object } = await send("DOM.resolveNode", { nodeId: target.nodeId });
        await send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: "function(){this.click()}" });
        await delay(650);
        return;
      }
      await delay(350);
    }
    throw new Error(`Missing clickable element ${attr}=${value}`);
  }

  async function setInputVal(predicate, value) {
    const node = await findNode(predicate);
    assert.ok(node, `Missing input for value=${value}`);
    const { object } = await send("DOM.resolveNode", { nodeId: node.nodeId });
    await send("Runtime.callFunctionOn", {
      objectId: object.objectId,
      functionDeclaration: `function(){this.value=${JSON.stringify(value)};this.dispatchEvent(new Event('input',{bubbles:true}));}`,
    });
  }

  async function getShadowText(attr) {
    const node = await findNode((n) => hasAttr(n, attr));
    if (!node) return "";
    const { object } = await send("DOM.resolveNode", { nodeId: node.nodeId });
    const res = await send("Runtime.callFunctionOn", {
      objectId: object.objectId,
      functionDeclaration: "function(){return this.innerText || this.textContent || ''}",
      returnByValue: true,
    });
    return res.result?.value || "";
  }

  // ---- STEP 1: Owner opens Team Settings -> Model API, tests connection & saves ----
  await clickAttr("data-mode", "team");
  await clickAttr("data-do", "openTeamDetail");
  await clickAttr("data-tab", "settings");
  await clickAttr("data-do", "openAddModelApi");

  await setInputVal((n) => hasAttr(n, "id", "mapiDisplayName"), "百炼");
  await setInputVal((n) => hasAttr(n, "id", "mapiBaseUrl"), mockUpstreamBase);
  await setInputVal((n) => hasAttr(n, "id", "mapiApiKey"), UPSTREAM_SECRET);
  await setInputVal((n) => hasAttr(n, "data-mapi-mid"), "qwen-plus");
  await setInputVal((n) => hasAttr(n, "data-mapi-mname"), "通义千问 Plus");

  await clickAttr("data-do", "testModelApiForm");
  await delay(500);
  const testResultText = await getShadowText("data-mapi-test-result");
  assert.ok(testResultText.includes("连接成功"), `expected connection test success, got: ${testResultText}`);

  await clickAttr("data-do", "saveModelApi");
  await delay(600);
  const settingsText = await getShadowText("data-team-model-apis");
  assert.ok(settingsText.includes("数模队 · 百炼"), "saved API card should appear");
  assert.ok(!settingsText.includes(UPSTREAM_SECRET), "plaintext API key must NEVER appear in UI");

  // ---- STEP 2: Create & enter Team Workspace -> Verify Model Picker Group & First-Use Notice ----
  await clickAttr("data-do", "openCreateTeamWs");
  await setInputVal((n) => hasAttr(n, "id", "inpWsName"), "数模实战空间");
  await clickAttr("data-do", "doCreateWs");
  await delay(2000);

  async function waitForText(expr, predicate, timeoutMs = 8000, stepMs = 200) {
    const deadline = Date.now() + timeoutMs;
    let last = "";
    while (Date.now() < deadline) {
      last = await run(expr);
      if (predicate(last)) return last;
      await delay(stepMs);
    }
    return last;
  }

  async function closeModelPicker() {
    for (let i = 0; i < 4; i++) {
      const stillOpen = await run(`!!document.querySelector('[data-model-menu]')`);
      if (!stillOpen) return;
      await wc.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
      await wc.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
      await delay(200);
    }
    const stillOpen = await run(`!!document.querySelector('[data-model-menu]')`);
    if (stillOpen) {
      await run(`document.querySelector('[data-composer-card] button[aria-haspopup="menu"]')?.click()`);
      await delay(250);
    }
  }

  async function submitComposerPrompt(text) {
    const focused = await run(`(() => {
      const input = document.querySelector('[data-composer-card] [data-composer-input], [data-composer-card] textarea, [data-composer-card] [contenteditable="true"]');
      if (!input) return false;
      input.focus();
      return true;
    })()`);
    assert.ok(focused, "Composer input must exist");
    await wc.insertText(text);
    await delay(250);
    const hasText = await run(`(() => {
      const input = document.querySelector('[data-composer-card] [data-composer-input], [data-composer-card] textarea, [data-composer-card] [contenteditable="true"]');
      if (!input) return false;
      const cur = (input.value !== undefined ? input.value : input.innerText || input.textContent || '').trim();
      if (cur.length > 0) return true;
      input.focus();
      document.execCommand('insertText', false, ${JSON.stringify(text)});
      return ((input.value !== undefined ? input.value : input.innerText || input.textContent || '').trim()).length > 0;
    })()`);
    assert.ok(hasText, "Composer input must accept prompt text");
    await delay(250);
    const clickedSubmit = await run(`(() => {
      const btns = [...document.querySelectorAll('[data-composer-card] button:not([aria-haspopup="menu"])')];
      const submitBtn = btns.find((b) => !b.disabled && (/发送|Send|队列|Queue/i.test(b.getAttribute('aria-label') || '') || /primary/i.test(b.className || '')));
      if (!submitBtn) return false;
      submitBtn.click();
      return true;
    })()`);
    if (!clickedSubmit) {
      await wc.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
      await wc.sendInputEvent({ type: "keyUp", keyCode: "Enter" });
    }
  }

  // Open DSH Model Picker (root menu -> drill into model list)
  async function openModelPickerList() {
    await closeModelPicker();
    const opened = await run(`(() => {
      const btn = document.querySelector('[data-composer-card] button[aria-haspopup="menu"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    assert.ok(opened, "Model picker trigger button must exist");
    await delay(450);
    // If root settings menu opened, click first menuitem ("模型") to drill into model list
    await run(`(() => {
      const cell = document.querySelector('[data-model-menu] button[role="menuitem"]');
      if (cell) cell.click();
    })()`);
    await delay(450);
  }

  await openModelPickerList();
  const pickerHtml = await waitForText(
    `document.querySelector('[data-model-menu]')?.innerText || ''`,
    (txt) => txt.includes("数模队 · 百炼") && txt.includes("通义千问 Plus"),
    6000
  );
  assert.ok(pickerHtml.includes("数模队 · 百炼"), `Model picker must show team group '数模队 · 百炼', got:\n${pickerHtml}`);
  assert.ok(pickerHtml.includes("通义千问 Plus"), `Model picker must show model '通义千问 Plus', got:\n${pickerHtml}`);

  // Select the team model in DSH model picker!
  const selectedOk = await run(`(() => {
    const items = [...document.querySelectorAll('[data-model-menu] [role="menuitemradio"]')];
    const hit = items.find(el => (el.textContent || '').includes('通义千问 Plus'));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);
  assert.ok(selectedOk, "Failed to click team model in picker");

  // Verify model trigger reflects selected team model & "团队额度" badge
  const triggerText = await waitForText(
    `document.querySelector('[data-composer-card] button[aria-haspopup="menu"]')?.innerText || ''`,
    (txt) => txt.includes("通义千问 Plus") && txt.includes("团队额度"),
    6000
  );
  assert.ok(triggerText.includes("通义千问 Plus"), `Trigger must show '通义千问 Plus' after selection, got: ${triggerText}`);
  assert.ok(triggerText.includes("团队额度"), `Trigger must show '团队额度' badge, got: ${triggerText}`);

  // Verify first-use disclosure ("使用团队额度" + provider data handling)
  const dockText = await waitForText(
    `document.querySelector('[data-cc-team-dock="first-use"]')?.innerText || ''`,
    (txt) => txt.includes("使用团队额度") && txt.includes("模型供应商处理"),
    6000
  );
  assert.ok(dockText.includes("使用团队额度"), `First-use banner must show '使用团队额度', got: ${dockText}`);
  assert.ok(dockText.includes("模型供应商处理"), `First-use banner must disclose provider handling, got: ${dockText}`);
  assert.equal(
    rendererErrors.filter((m) => /slot entry crashed/i.test(m)).length,
    0,
    `No DSH slot may crash: ${rendererErrors.join(" | ")}`
  );

  // ---- STEP 3: Send a real message through DSH -> Streaming + Tool Call + Tool Result Return ----
  await submitComposerPrompt("请使用工具列出本工作区资料，并告诉我结果");

  let replyRendered = false;
  for (let i = 0; i < 75; i++) {
    const txt = await run(`document.body.innerText || ''`);
    if (txt.includes("团队流式工具调用验收通过")) {
      replyRendered = true;
      break;
    }
    await delay(400);
  }
  assert.ok(replyRendered, "Expected streamed tool-call final reply to render in DSH chat");
  assert.equal(upstreamToolCallSeen, true, "Mock upstream must have emitted tool call");
  assert.equal(upstreamToolResultSeen, true, "Mock upstream must have received real DSH tool result");
  assert.ok(
    upstreamToolResultContent.includes("数模队") || upstreamToolResultContent.includes("cocollab"),
    `Mock upstream must receive real AGENTS.md tool result content, got: ${upstreamToolResultContent.slice(0, 200)}`
  );
  assert.equal(platformGatewayHits, 0, "Platform /v1/chat/completions must NEVER be hit when using team model");

  // ---- STEP 4: Switch to Personal Workspace -> Team Model Group MUST NOT appear ----
  await clickAttr("data-mode", "personal");
  await clickAttr("data-do", "switchWs");
  await delay(1500);

  await openModelPickerList();
  const personalPickerText = await waitForText(
    `document.querySelector('[data-model-menu]')?.innerText || ''`,
    (txt) => txt.includes("免费自动") && !txt.includes("数模队 · 百炼"),
    6000
  );
  assert.ok(!personalPickerText.includes("数模队 · 百炼"), `Personal workspace must NOT expose team model group, got:\n${personalPickerText}`);
  await closeModelPicker();

  acceptanceStage = "rename and usage report";
  // ---- STEP 5: Rename Team -> Return to Team Workspace -> Selection Preserved! ----
  await clickAttr("data-mode", "team");
  await clickAttr("data-do", "openTeamDetail");
  await clickAttr("data-tab", "settings");
  await setInputVal((n) => hasAttr(n, "id", "inpRenameTeam"), "国赛数模一队");
  await clickAttr("data-do", "renameTeam");
  await delay(700);

  // DSH may make an extra completion. Compare recorded usage to every
  // completion the fake upstream actually billed, excluding connection tests.
  assert.ok(upstreamUsage.includes(140) && upstreamUsage.includes(210));
  const totalTokens = upstreamUsage.reduce((sum, tokens) => sum + tokens, 0);
  const usageTotal = new RegExp("\\b" + totalTokens + "\\s*上游返回总 Token");
  let usageSectionText = await getShadowText("data-team-model-apis");
  if (!usageTotal.test(usageSectionText)) {
    try { await clickAttr("data-do", "loadModelApiUsage"); } catch {}
    await delay(700);
    usageSectionText = await getShadowText("data-team-model-apis");
  }
  assert.match(usageSectionText, usageTotal, `Usage panel must match all upstream tokens, got:\n${usageSectionText}`);

  // Return to Team Workspace
  await clickAttr("data-mode", "team");
  await clickAttr("data-do", "switchWs");
  await delay(1500);

  const triggerAfterRename = await waitForText(
    `document.querySelector('[data-composer-card] button[aria-haspopup="menu"]')?.innerText || ''`,
    (txt) => txt.includes("通义千问 Plus"),
    6000
  );
  assert.ok(triggerAfterRename.includes("通义千问 Plus"), `Selection must be preserved after rename, trigger: ${triggerAfterRename}`);

  await openModelPickerList();
  const renamedPickerText = await waitForText(
    `document.querySelector('[data-model-menu]')?.innerText || ''`,
    (txt) => txt.includes("国赛数模一队 · 百炼"),
    6000
  );
  assert.ok(renamedPickerText.includes("国赛数模一队 · 百炼"), `Group label must update after rename, got:\n${renamedPickerText}`);
  await closeModelPicker();

  acceptanceStage = "disable and no fallback";
  // ---- STEP 6: Disable Model API -> Unavailable Banner Appears & Sending Never Falls Back to Paid/Free ----
  await clickAttr("data-mode", "team");
  await clickAttr("data-do", "openTeamDetail");
  await clickAttr("data-tab", "settings");
  await clickAttr("data-do", "toggleModelApi");
  await delay(800);

  // Return to Team Workspace chat
  await clickAttr("data-mode", "team");
  await clickAttr("data-do", "switchWs");
  await delay(1500);

  const unavailBanner = await waitForText(
    `document.querySelector('[data-cc-team-dock="unavailable"]')?.innerText || ''`,
    (txt) => txt.includes("团队模型不可用") && txt.includes("不会自动切换"),
    6000
  );
  assert.ok(unavailBanner.includes("团队模型不可用"), `Unavailable banner must appear after disabling API, got: ${unavailBanner}`);
  assert.ok(unavailBanner.includes("不会自动切换"), "Unavailable banner must explicitly promise no automatic fallback");

  // Attempt sending a prompt after disabling: must NEVER hit upstream or fall back to platform gateway!
  const upstreamBeforeDisabled = upstreamRequests;
  await submitComposerPrompt("停用后尝试发送，不得自动回退付费");
  await delay(2500);
  assert.equal(upstreamRequests, upstreamBeforeDisabled, "Disabled team model must NOT send requests to upstream");
  assert.equal(platformGatewayHits, 0, "Platform paid/free-auto gateway must remain completely untouched (zero fallback)");

  wc.debugger.detach();
  console.log("TEAM_MODEL_API_E2E_PASSED", JSON.stringify({ upstreamRequests, upstreamToolCallSeen, upstreamToolResultSeen, platformGatewayHits }));
  quit(0);
}).catch((err) => {
  console.error("TEAM_MODEL_API_E2E_FAILED:", err);
  quit(1);
});
