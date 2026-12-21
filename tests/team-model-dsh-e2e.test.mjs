/**
 * Real DSH Process + Real brand-cocollab-ui Plugin + Real Collab BFF/Team Model Gateway
 * + Isolated Mock OpenAI Upstream End-to-End Test (runs in pure Node.js).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import net from "node:net";
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createCollabService } from "../../compose/client-bff/collab-service.mjs";
import { createPool } from "../../compose/client-bff/free-auto.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const desktopRoot = path.resolve(__dirname, "..");
const electronDir = path.join(desktopRoot, "electron");
const { agentProfile } = require(path.join(electronDir, "agent-profile.cjs"));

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

async function freePort() {
  const srv = net.createServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();
  await new Promise((r) => srv.close(r));
  return port;
}

test("Real DSH E2E: team model picker group, workspace scope, streaming + tool call + tool result return, rename preservation & disable guard", { timeout: 90000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-team-e2e-"));

  const UPSTREAM_SECRET = "sk-dsh-e2e-secret-55667788";
  let upstreamToolCallSent = false;
  let upstreamToolResultReceived = false;
  let receivedToolResultContent = "";
  let upstreamCalls = 0;

  const seenToolsLog = [];
  // 1. Isolated Mock OpenAI-compatible Upstream
  const upstreamSrv = http.createServer(async (req, res) => {
    upstreamCalls++;
    const body = await readJson(req);
    assert.equal(req.headers.authorization, `Bearer ${UPSTREAM_SECRET}`, "upstream must receive decrypted team API key");
    assert.equal(body.model, "qwen-plus", "gateway must map immutable entry ID to upstream modelId");
    seenToolsLog.push((body.tools || []).map((tool) => tool?.function?.name || tool?.name));

    if (!body.stream) {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          id: "test-1",
          object: "chat.completion",
          choices: [{ index: 0, message: { role: "assistant", content: "pong" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
        })
      );
    }

    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
    const toolMsg = (body.messages || []).find((m) => m.role === "tool");
    const readTool = (body.tools || []).find((tool) => tool?.function?.name === "read");

    if (!toolMsg && readTool) {
      upstreamToolCallSent = true;
      const props = Object.keys(readTool?.function?.parameters?.properties || {});
      const pathKey = props.includes("file_path") ? "file_path" : props.includes("path") ? "path" : props[0] || "path";
      const argsJson = JSON.stringify({ [pathKey]: ".cocollab/rules/demo-norm.md" });
      const mid = Math.floor(argsJson.length / 2);
      res.write(
        `data: ${JSON.stringify({
          id: "chat-tc-1",
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              delta: {
                role: "assistant",
                tool_calls: [
                  {
                    index: 0,
                    id: "call_dsh_read_1",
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
          id: "chat-tc-1",
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              delta: { tool_calls: [{ index: 0, function: { arguments: argsJson.slice(mid) } }] },
              finish_reason: "tool_calls",
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 18, total_tokens: 138 },
        })}\n\n`
      );
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    if (toolMsg) {
      upstreamToolResultReceived = true;
      receivedToolResultContent = typeof toolMsg.content === "string" ? toolMsg.content : JSON.stringify(toolMsg.content);
    }
    const answer = toolMsg ? "已通过团队模型完成流式工具调用与结果回传！" : "团队模型普通流式回复正常！";
    res.write(
      `data: ${JSON.stringify({
        id: "chat-final-1",
        object: "chat.completion.chunk",
        choices: [{ index: 0, delta: { role: "assistant", content: answer.slice(0, 6) } }],
      })}\n\n`
    );
    res.write(
      `data: ${JSON.stringify({
        id: "chat-final-1",
        object: "chat.completion.chunk",
        choices: [{ index: 0, delta: { content: answer.slice(6) }, finish_reason: "stop" }],
        usage: { prompt_tokens: 200, completion_tokens: 32, total_tokens: 232 },
      })}\n\n`
    );
    res.write("data: [DONE]\n\n");
    return res.end();
  });
  await new Promise((r) => upstreamSrv.listen(0, "127.0.0.1", r));
  t.after(() => {
    upstreamSrv.closeAllConnections?.();
    upstreamSrv.close();
  });
  const mockUpstreamBase = `http://127.0.0.1:${upstreamSrv.address().port}/v1`;

  // 2. Real Collab BFF + Team Model API Service
  const bffDir = path.join(tmp, "bff");
  fs.mkdirSync(bffDir, { recursive: true });
  const pool = createPool(bffDir, {
    limits: { daily: 20, hourly: 20, rpm: 20 },
    accounts: { "free-test": { parallel: 2 } },
  });
  const aliceToken = pool.issue(101, { "free-test": "k1" });
  const bobToken = pool.issue(202, { "free-test": "k2" });

  let platformGatewayHits = 0;
  const collabSvc = createCollabService({
    dataDir: bffDir,
    getPool: () => pool,
    resolveWebActor: () => null,
    getClientIp: () => "127.0.0.1",
    readJsonBody: readJson,
    teamModelApiOptions: { allowTestLoopback: true },
  });

  const bffSrv = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname.replace(/\/+$/, "") || "/";
    if (await collabSvc.handleRequest(req, res, pathname)) return;
    if (pathname === "/v1/chat/completions") {
      platformGatewayHits++;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      return res.end('data: {"choices":[{"index":0,"delta":{"role":"assistant","content":"PLATFORM_FALLBACK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    }
    if (pathname === "/client-api/model-health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, data: { models: {} } }));
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => bffSrv.listen(0, "127.0.0.1", r));
  t.after(() => {
    bffSrv.closeAllConnections?.();
    bffSrv.close();
  });
  const gatewayOrigin = `http://127.0.0.1:${bffSrv.address().port}`;

  async function bffCall(p, { method = "GET", body, token = aliceToken, user = "Alice" } = {}) {
    const r = await fetch(gatewayOrigin + p, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Cocollab-User": encodeURIComponent(user),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  }

  // Owner Alice creates team "数模队" & adds Model API "百炼"; Member Bob joins
  const team = (await bffCall("/client-api/collab/teams", { method: "POST", body: { name: "数模队" } })).json.data.team;
  await bffCall("/client-api/collab/teams/join-by-code", {
    method: "POST",
    token: bobToken,
    user: "Bob",
    body: { inviteCode: team.inviteCode },
  });
  const createdApi = (
    await bffCall(`/client-api/collab/teams/${team.id}/model-apis`, {
      method: "POST",
      body: {
        displayName: "百炼",
        baseUrl: mockUpstreamBase,
        apiKey: UPSTREAM_SECRET,
        models: [
          { modelId: "qwen-plus", displayName: "通义千问 Plus", capabilities: { tools: true, thinking: false, image: false } },
        ],
      },
    })
  ).json.data.modelApi;
  const modelEntryId = createdApi.models[0].id;
  const expectedProviderId = `teamapi-${team.id}--${createdApi.id}`;

  // Prepare local Personal and Team workspaces on disk (with a real local asset in team workspace for tool read!)
  const personalWsDir = path.join(tmp, "ws-personal");
  const teamWsDir = path.join(tmp, "ws-team");
  fs.mkdirSync(personalWsDir, { recursive: true });
  fs.mkdirSync(path.join(teamWsDir, ".cocollab", "rules"), { recursive: true });
  fs.writeFileSync(
    path.join(teamWsDir, ".cocollab", "manifest.json"),
    JSON.stringify({ scope: "team", teamId: team.id, teamName: "数模队", revision: 1, files: [], assets: [] })
  );
  fs.writeFileSync(
    path.join(teamWsDir, ".cocollab", "rules", "demo-norm.md"),
    "# 论文写作规范\n\n公式居中编号。\n"
  );

  // 3. Boot REAL DSH process as Member Bob (Bob has NO upstream key!)
  const dshHome = path.join(tmp, "dsh-home");
  fs.mkdirSync(dshHome, { recursive: true });
  const mainSrc = fs.readFileSync(path.join(electronDir, "main.cjs"), "utf8");
  const writeDshPatch = new Function(
    "fs",
    "path",
    "getCocollabHome",
    "agentProfile",
    "BRAND_UI_PLUGIN_ENTRY",
    "IMAGE_PLUGIN_ENTRY",
    mainSrc.slice(mainSrc.indexOf("function yamlStr"), mainSrc.indexOf("  fs.writeFileSync(path.join(profileDir")) +
      '  fs.writeFileSync(path.join(profileDir,"cordis.patch.yml"),patchYaml); } return writeDshPatch;'
  )(
    fs,
    path,
    () => dshHome,
    agentProfile,
    path.join(desktopRoot, "plugins", "brand-cocollab-ui", "index.mjs"),
    path.join(desktopRoot, "plugins", "brand-image-gen", "index.mjs")
  );
  writeDshPatch({
    brandName: "Cocollab",
    apiBaseUrl: `${gatewayOrigin}/v1`,
    models: {
      groups: [{ id: "free-auto", label: "免费" }],
      llm: [{ id: "free-auto", label: "免费自动", group: "free-auto" }],
      defaultLlm: "free-auto",
    },
    account: { apiKey: "fixture-paid", groupKeys: { "free-auto": bobToken } },
  });

  const dshPort = await freePort();
  const electronExe = path.join(desktopRoot, "node_modules", "electron", "dist", "electron.exe");
  const dshBin = fs.existsSync(electronExe) ? electronExe : process.execPath;
  const dshProc = spawn(
    dshBin,
    [path.join(electronDir, "dsh-runner.mjs"), "--profile", "web", "--port", String(dshPort), "--host", "127.0.0.1", "--no-open"],
    {
      cwd: personalWsDir,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        DSH_HOME: dshHome,
        DSH_AGENTS_HOME: path.join(dshHome, "agents"),
        COCOLLAB_HOME: dshHome,
        COCOLLAB_AGENTS_HOME: path.join(dshHome, "agents"),
        COCOLLAB_WORKSPACE_DIR: personalWsDir,
        COCOLLAB_GATEWAY_ORIGIN: gatewayOrigin,
        COCOLLAB_COLLAB_TOKEN: bobToken,
        COCOLLAB_USER_NAME: "Bob",
        DSH_TELEMETRY_DISABLED: "1",
        YOURBRAND_API_KEY: "fixture-paid",
        YOURBRAND_API_KEY_G1: bobToken,
        YOURBRAND_API_BASE_URL: `${gatewayOrigin}/v1`,
      },
    }
  );
  t.after(async () => {
    try { dshProc.kill(); } catch {}
    try { dshProc.stdout?.destroy(); } catch {}
    try { dshProc.stderr?.destroy(); } catch {}
    await new Promise((resolve) => {
      if (dshProc.exitCode !== null) return resolve();
      const timer = setTimeout(resolve, 2500);
      dshProc.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    try { dshProc.unref(); } catch {}
    try {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {}
  });

  let dshStdOut = "";
  let dshStdErr = "";
  const dshUrlStr = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("DSH startup timeout")), 35000);
    dshProc.stdout.on("data", (d) => {
      const s = String(d);
      dshStdOut += s;
      const m = s.match(/http:\/\/127\.0\.0\.1:\d+[^\s]*/);
      if (m) {
        clearTimeout(timer);
        resolve(m[0]);
      }
    });
    dshProc.stderr.on("data", (d) => { dshStdErr += String(d); });
    dshProc.on("exit", (c) => {
      clearTimeout(timer);
      reject(new Error(`DSH exited early (${c}): ${dshStdErr.slice(-400)}`));
    });
  });

  const dshUrl = new URL(dshUrlStr);
  const dshOrigin = dshUrl.origin;
  const hostToken = dshUrl.searchParams.get("token") || "";
  let cookieHeader = "";
  if (hostToken) {
    const bootResp = await fetch(dshUrlStr, { redirect: "manual" });
    const sc = bootResp.headers.getSetCookie?.() || [];
    cookieHeader = sc.map((c) => c.split(";")[0]).join("; ");
  }

  async function dshRpc(endpoint, args = {}) {
    const resp = await fetch(`${dshOrigin}/api/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        ...(hostToken ? { Authorization: `Bearer ${hostToken}` } : {}),
      },
      body: JSON.stringify({
        type: "client-request",
        rpcId: crypto.randomUUID(),
        method: endpoint,
        payload: { args },
      }),
    });
    const text = await resp.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: resp.status, json: json?.result || json, text };
  }

  async function dshPost(pathname, body = {}) {
    const resp = await fetch(`${dshOrigin}${pathname}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        ...(hostToken ? { Authorization: `Bearer ${hostToken}` } : {}),
      },
      body: JSON.stringify(body),
    });
    return resp.json();
  }

  // Wait until DSH RPC is ready
  let readyCat = null;
  for (let i = 0; i < 15; i++) {
    readyCat = await dshRpc("models/catalog", {});
    if (readyCat.status === 200 && readyCat.json?.ok) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  assert.equal(readyCat?.json?.ok, true, `DSH models/catalog failed (HTTP ${readyCat?.status}): ${readyCat?.text}`);

  // ---- A. Personal Workspace: team model group MUST NOT appear in DSH model catalog ----
  await dshPost("/api/cocollab/team-models/context", { workspacePath: personalWsDir, force: true });
  const catPersonalResp = await dshRpc("models/catalog", {});
  assert.equal(catPersonalResp.json?.ok, true, `catPersonal failed: ${catPersonalResp.text}`);
  const catPersonal = catPersonalResp.json.value;
  assert.equal(
    catPersonal.groups.some((g) => g.id === expectedProviderId),
    false,
    "Personal workspace must NOT show team model API group"
  );

  // ---- B. Switch to Team Workspace: DSH model catalog shows '数模队 · 百炼' -> '通义千问 Plus' ----
  const syncResp = await dshPost("/api/cocollab/team-models/context", { workspacePath: teamWsDir, force: true });
  assert.equal(syncResp.ok, true);
  assert.ok(!JSON.stringify(syncResp).includes(UPSTREAM_SECRET), "upstream secret must never reach DSH status");
  assert.ok(!JSON.stringify(syncResp).includes("sk-tapi1-"), "scoped gateway token must never be exposed by public status");

  const catTeam = (await dshRpc("models/catalog", {})).json.value;
  const teamGroup = catTeam.groups.find((g) => g.id === expectedProviderId);
  assert.ok(teamGroup, `Expected team provider group ${expectedProviderId} in catalog`);
  assert.equal(teamGroup.name, "数模队 · 百炼");
  assert.equal(teamGroup.models[0].id, modelEntryId);
  assert.equal(teamGroup.models[0].name, "通义千问 Plus");

  // Verify cordis.patch.yml on disk contains NO secrets or team tokens
  const patchText = fs.readFileSync(path.join(dshHome, "profiles", "web", "cordis.patch.yml"), "utf8");
  assert.ok(!patchText.includes(UPSTREAM_SECRET));
  assert.ok(!patchText.includes("sk-tapi1-"));

  // ---- C. Create real DSH workspace & session, select Team Model, run streaming chat + real tool call + tool result return ----
  const wsRes = await dshRpc("workspace/create", { request: { path: teamWsDir } });
  const workspaceId = wsRes.json?.value?.workspace?.workspaceId || wsRes.json?.value?.workspaceId;
  assert.ok(workspaceId, `workspace/create failed: ${wsRes.text}`);
  const sessRes = await dshRpc("session/create", { request: { workspaceId } });
  const sessionId = sessRes.json?.value?.sessionId;
  assert.ok(sessionId, `session/create failed: ${sessRes.text}`);

  const selResp = await dshRpc("session/selectModel", {
    request: { sessionId, provider: expectedProviderId, model: modelEntryId },
  });
  assert.equal(selResp.json?.ok, true, `selectModel failed: ${selResp.text}`);

  // Confirm selecting a team model did NOT overwrite global agentDefaultModel
  const catCheckDefault = (await dshRpc("models/catalog", {})).json.value;
  assert.ok(!catCheckDefault.default.provider.startsWith("teamapi-"), "team model must never overwrite global default model");

  // Send a real prompt through DSH session!
  const promptResp = await dshRpc("session/prompt", {
    request: {
      sessionId,
      requestId: crypto.randomUUID(),
      content: [{ type: "text", text: "请列出本工作区规范资料并汇报结果" }],
      mode: "queue",
    },
  });
  assert.equal(promptResp.json?.ok, true, `session/prompt failed: ${promptResp.text}`);

  // Wait for DSH agent loop to finish streaming tool call -> execute collab_list_assets -> send tool result -> stream final answer
  let turnDone = false;
  for (let i = 0; i < 60; i++) {
    if (upstreamToolCallSent && upstreamToolResultReceived && upstreamCalls >= 2) {
      // Wait briefly for DSH to finish recording final assistant message
      await new Promise((r) => setTimeout(r, 600));
      turnDone = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(
    turnDone,
    true,
    `DSH agent loop incomplete: calls=${upstreamCalls}, tcSent=${upstreamToolCallSent}, trRecv=${upstreamToolResultReceived}, tools=${JSON.stringify(seenToolsLog)}, stderr=${dshStdErr.slice(-300)}`
  );
  assert.equal(upstreamToolCallSent, true);
  assert.equal(upstreamToolResultReceived, true);
  assert.ok(receivedToolResultContent.includes("论文写作规范"), `Real DSH tool result must include local workspace rule, got: ${receivedToolResultContent}`);
  assert.equal(platformGatewayHits, 0, "Platform paid/free-auto gateway must NOT be called");

  // Check server usage ledger recorded Member Bob's calls & tokens (including streaming tool call + result turn)
  const usage = (await bffCall(`/client-api/collab/teams/${team.id}/model-apis/usage?days=7`)).json.data;
  assert.ok(usage.todaySummary.teamDailyUsed >= 2, `expected >=2 requests, got ${usage.todaySummary.teamDailyUsed}`);
  assert.ok(usage.total.totalTokens >= 370, `expected >=370 tokens, got ${usage.total.totalTokens}`);
  assert.ok(usage.byMember.some((m) => m.uid === "202" && m.requests >= 2 && m.totalTokens >= 370));

  // ---- D. Rename team & API & model -> DSH catalog updates display names while preserving immutable providerId & modelEntryId ----
  await bffCall(`/client-api/collab/teams/${team.id}/update`, { method: "POST", body: { name: "国赛数模一队" } });
  await bffCall(`/client-api/collab/teams/${team.id}/model-apis/${createdApi.id}`, {
    method: "PUT",
    body: {
      displayName: "阿里云百炼",
      models: [{ id: modelEntryId, modelId: "qwen-plus", displayName: "国赛主力模型", capabilities: { tools: true, thinking: false, image: false } }],
    },
  });
  await dshPost("/api/cocollab/team-models/context", { workspacePath: teamWsDir, force: true });
  const catRenamed = (await dshRpc("models/catalog", {})).json.value;
  const renamedGroup = catRenamed.groups.find((g) => g.id === expectedProviderId);
  assert.ok(renamedGroup, "providerId must stay identical after rename");
  assert.equal(renamedGroup.name, "国赛数模一队 · 阿里云百炼");
  assert.equal(renamedGroup.models[0].id, modelEntryId);
  assert.equal(renamedGroup.models[0].name, "国赛主力模型");

  // ---- E. Disable API -> disappears from DSH catalog immediately & never falls back to platform ----
  await bffCall(`/client-api/collab/teams/${team.id}/model-apis/${createdApi.id}/toggle`, {
    method: "POST",
    body: { enabled: false },
  });
  await dshPost("/api/cocollab/team-models/context", { workspacePath: teamWsDir, force: true });
  const catDisabled = (await dshRpc("models/catalog", {})).json.value;
  assert.equal(catDisabled.groups.some((g) => g.id === expectedProviderId), false, "disabled API must disappear from DSH catalog");

  // Prompting the session whose model was just disabled MUST NOT hit platform gateway!
  const callsBeforeDisabledPrompt = upstreamCalls;
  await dshRpc("session/prompt", {
    request: { sessionId, requestId: crypto.randomUUID(), content: [{ type: "text", text: "停用后再发一条" }], mode: "queue" },
  });
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(upstreamCalls, callsBeforeDisabledPrompt, "disabled team model must not call upstream");
  assert.equal(platformGatewayHits, 0, "disabled team model must NEVER silently fall back to platform paid/free-auto");
});
