/**
 * Contract & rendering test loading the REAL brand-cocollab-ui/client.js
 * against the REAL @deepseek-ai/dsh-client-ui-model-selection (ModelDirectory /
 * ModelDirectoryResolver) and REAL @deepseek-ai/dsh-client-ui-slots (SlotCore).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(__dirname, "..");

function createSnapshotStore(initial) {
  let snap = initial;
  const listeners = new Set();
  const emit = () => {
    for (const fn of [...listeners]) fn();
  };
  return {
    getSnapshot: () => snap,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    set: (next) => {
      snap = next;
      emit();
    },
    update: (mutator) => {
      const draft = { ...snap };
      mutator(draft);
      snap = draft;
      emit();
    },
  };
}

function createMiniReact() {
  const jsx = (type, props, key) => ({ type, props: props || {}, key });
  const jsxs = jsx;
  const Fragment = Symbol("Fragment");

  function renderTree(Component, props, stateSlots = []) {
    let idx = 0;
    const effects = [];
    const React = {
      useState(init) {
        const i = idx++;
        if (!(i in stateSlots)) stateSlots[i] = typeof init === "function" ? init() : init;
        const set = (v) => {
          stateSlots[i] = typeof v === "function" ? v(stateSlots[i]) : v;
        };
        return [stateSlots[i], set];
      },
      useRef(init) {
        const i = idx++;
        if (!(i in stateSlots)) stateSlots[i] = { current: init };
        return stateSlots[i];
      },
      useEffect(fn) {
        effects.push(fn);
      },
      useLayoutEffect(fn) {
        effects.push(fn);
      },
      useCallback(fn) {
        return fn;
      },
      useMemo(fn) {
        return fn();
      },
      useId() {
        return "r1";
      },
      memo(c) {
        return c;
      },
      useSyncExternalStore(subscribe, getSnapshot) {
        assert.equal(typeof subscribe, "function", "useSyncExternalStore subscribe must be a function");
        assert.equal(typeof getSnapshot, "function", "useSyncExternalStore getSnapshot must be a function");
        const unsub = subscribe(() => {});
        assert.equal(typeof unsub, "function", "subscribe() must return an unsubscribe function");
        unsub();
        return getSnapshot();
      },
    };
    return { React, jsx, jsxs, Fragment, run: (c, p) => { idx = 0; effects.length = 0; const out = c(p); return { out, effects }; } };
  }

  return { jsx, jsxs, Fragment, renderTree };
}

function collectText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join("");
  if (typeof node === "object" && node.props) return collectText(node.props.children);
  return "";
}

function findElement(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const c of node) {
      const hit = findElement(c, predicate);
      if (hit) return hit;
    }
    return null;
  }
  if (predicate(node)) return node;
  return findElement(node.props?.children, predicate);
}

test("brand-cocollab-ui client.js integrates with real DSH ModelDirectory.store & SlotCore for first-use, rename, and unavailable banners", async () => {
  const mini = createMiniReact();
  const stateSlots = [];
  const harness = mini.renderTree(null, null, stateSlots);

  const loadedModules = new Map();
  const storageMap = new Map();
  const docListeners = new Map();
  const fakeDoc = {
    title: "Cocollab",
    documentElement: { dataset: {} },
    body: {
      querySelectorAll: () => [],
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const fn of docListeners.get(ev.type) || []) fn(ev);
      return true;
    },
  };

  let mockTeamStatus = {
    ok: true,
    activeTeamId: "team-1",
    activeTeamName: "数模队",
    activeWorkspacePath: "/ws/team-1",
    providers: [
      {
        providerId: "teamapi-team-1--conn-1",
        teamId: "team-1",
        teamName: "数模队",
        connId: "conn-1",
        displayName: "百炼",
        groupLabel: "数模队 · 百炼",
        configVersion: 1,
        models: [
          {
            id: "mdl_qwen",
            modelId: "qwen-plus",
            displayName: "通义千问 Plus",
            capabilities: { tools: true, thinking: false, image: false },
          },
        ],
      },
    ],
    quota: null,
    lastErrors: {},
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    queueMicrotask,
    URL,
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    NodeFilter: { SHOW_TEXT: 4 },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
    document: fakeDoc,
    fetch: async (url) => {
      if (String(url).includes("/api/cocollab/team-models/status") || String(url).includes("/api/cocollab/team-models/context")) {
        return { ok: true, json: async () => mockTeamStatus };
      }
      return { ok: true, json: async () => ({ ok: true, models: {} }) };
    },
    window: null,
  };
  sandbox.window = {
    cocollabDesktop: true,
    __ModuleLoader__: {
      load(def) {
        loadedModules.set(def.id, def);
      },
    },
  };
  vm.createContext(sandbox);

  // Load real DSH modules + real brand-cocollab-ui/client.js
  for (const rel of [
    "node_modules/@deepseek-ai/dsh-client-ui-slots/lib/client.js",
    "node_modules/@deepseek-ai/dsh-client-ui-model-selection/lib/client.js",
    "plugins/brand-cocollab-ui/client.js",
  ]) {
    const abs = path.join(desktopRoot, rel);
    vm.runInContext(fs.readFileSync(abs, "utf8"), sandbox, { filename: abs });
  }

  const fakeRequire = (id) => {
    if (id === "react") return harness.React;
    if (id === "react/jsx-runtime") return { jsx: harness.jsx, jsxs: harness.jsxs, Fragment: harness.Fragment };
    if (id === "@deepseek-ai/dsh-client-store") return { createSnapshotStore };
    if (id === "@deepseek-ai/cordis") {
      return {
        Service: class Service {
          constructor(ctx, name) {
            this.ctx = ctx;
            ctx[name] = this;
          }
        },
      };
    }
    if (id === "@deepseek-ai/dsh-client-ui-primitives/client") return {};
    throw new Error("Unexpected require: " + id);
  };

  const slotsMod = loadedModules.get("@deepseek-ai/dsh-client-ui-slots").factory(fakeRequire);
  const modelSelMod = loadedModules.get("@deepseek-ai/dsh-client-ui-model-selection").factory(fakeRequire);
  const brandMod = loadedModules.get("brand-cocollab-ui").factory(fakeRequire);

  // Build real SlotCore and declare conversation.input.dock + conversation.input.model.label
  const core = new slotsMod.SlotCore();
  core.register(
    {
      name: "root",
      children: {
        "sidebar.brand.mark": { kind: "single", scope: "root" },
        "sidebar.brand.name": { kind: "single", scope: "root" },
        "conversation.hero.brand.mark": { kind: "single", scope: "root" },
        "conversation.input.right": { kind: "list", scope: "session" },
        "sidebar.footer.action": { kind: "list", scope: "root" },
        "conversation.hero.options": { kind: "list", scope: "session" },
        "conversation.input.left": { kind: "list", scope: "session" },
        "conversation.input.model.label": { kind: "single", scope: "session", inline: true },
        "conversation.input.dock": { kind: "list", scope: "session" },
      },
    },
    () => null
  );

  // Build real ModelDirectoryResolver backed by live mock catalog + session projection
  const sessionId = "sess-team-1";
  const projectedModel = createSnapshotStore({ next: undefined });
  let catalogGroups = [
    { id: "free-auto", name: "免费", models: [{ id: "free-auto", name: "免费自动" }] },
    {
      id: "teamapi-team-1--conn-1",
      name: "数模队 · 百炼",
      models: [{ id: "mdl_qwen", name: "通义千问 Plus" }],
    },
  ];
  const remoteListeners = new Map();
  const fakeBinding = {
    sessionId,
    session: {
      projections: { faceOf: (k) => (k === "modelSelection" ? projectedModel : createSnapshotStore(undefined)) },
      getSnapshot: () => ({ blank: true }),
    },
  };
  const fakeCtx = {
    theme: { register: () => () => {}, overrideTokens: () => () => {}, setTheme: () => {} },
    slots: {
      inject: (_key, cb) => cb(),
      register: (opts, comp) => core.register(opts, comp),
    },
    uiSession: { adapter: { current: createSnapshotStore({ key: sessionId }) } },
    uiWorkspace: { openSession: () => {} },
    sessions: {
      list: createSnapshotStore({ byId: { [sessionId]: { displayTitle: "新对话", blank: true } } }),
      scope: (sid) => (sid === sessionId ? { effect: () => () => {} } : undefined),
      binding: (sid) => (sid === sessionId ? fakeBinding : undefined),
      subagentAddress: () => undefined,
    },
    workspaces: {
      list: createSnapshotStore({ items: [{ workspaceId: "ws-1", path: "/ws/team-1", title: "数模实战空间", sessionIds: [sessionId] }], archivedSessionIds: [] }),
    },
    remote: {
      models: {
        catalog: async () => ({
          ok: true,
          value: {
            default: { provider: "free-auto", model: "free-auto" },
            groups: catalogGroups,
            failures: [],
          },
        }),
      },
      session: {
        selectModel: async ({ provider, model }) => {
          projectedModel.set({ next: { provider, model } });
          return { ok: true, value: {} };
        },
      },
      subagents: {},
      $on: (ev, fn) => {
        if (!remoteListeners.has(ev)) remoteListeners.set(ev, new Set());
        remoteListeners.get(ev).add(fn);
        return () => remoteListeners.get(ev)?.delete(fn);
      },
    },
    on: () => () => {},
    effect: (fn) => fn,
    get(key) {
      return this[key];
    },
  };

  // Instantiate REAL ModelDirectoryResolver (exact shipped DSH class!)
  const modelDirs = new modelSelMod.ModelDirectoryResolver(fakeCtx);
  await modelDirs.catalog.load();

  // Apply REAL brand-cocollab-ui/client.js!
  brandMod.apply(fakeCtx);
  await new Promise((r) => setTimeout(r, 20));

  // Verify conversation.input.dock entry registered and its inject() obeys DSH ModelDirectory.store contract!
  const dockEntry = core.entriesOfSlot("conversation.input.dock").find((e) => e.options.id === "cocollab.team-model-dock");
  assert.ok(dockEntry, "cocollab.team-model-dock must be registered in conversation.input.dock");
  assert.equal(typeof dockEntry.inject, "function", "dock entry must provide inject(sessionId)");

  const injected = dockEntry.inject(sessionId);
  assert.equal(typeof injected.directory?.subscribe, "function", "injected.directory MUST be SnapshotStore (directory.store), not ModelDirectory");
  assert.equal(typeof injected.directory?.getSnapshot, "function", "injected.directory MUST expose getSnapshot()");

  const TeamModelDock = dockEntry.component;

  // 1. Default free-auto model: dock renders nothing
  let rendered = harness.run(TeamModelDock, { sessionId, ...injected }).out;
  assert.equal(rendered, null, "Dock must stay empty for default non-team model");

  // 2. Select team model through REAL ModelDirectory.select() -> first-use banner MUST render!
  const dir = modelDirs.directoryFor(sessionId);
  const selRes = await dir.select({ provider: "teamapi-team-1--conn-1", model: "mdl_qwen" });
  assert.equal(selRes.ok, true);

  rendered = harness.run(TeamModelDock, { sessionId, ...injected }).out;
  const firstUseEl = findElement(rendered, (el) => el.props?.["data-cc-team-dock"] === "first-use");
  assert.ok(firstUseEl, "First-use banner [data-cc-team-dock='first-use'] MUST render after selecting team model");
  const firstUseText = collectText(firstUseEl);
  assert.ok(firstUseText.includes("使用团队额度"), `Expected '使用团队额度', got: ${firstUseText}`);
  assert.ok(firstUseText.includes("数模队 · 百炼"), `Expected team group label, got: ${firstUseText}`);
  assert.ok(firstUseText.includes("模型供应商处理"), `Expected provider disclosure, got: ${firstUseText}`);

  // Also verify trigger label renders "通义千问 Plus" + "团队额度"
  const labelEntry = core.entriesOfSlot("conversation.input.model.label")[0];
  assert.ok(labelEntry, "conversation.input.model.label must be registered");
  const triggerNode = harness.run(labelEntry.component, {
    provider: { id: "teamapi-team-1--conn-1", name: "数模队 · 百炼" },
    model: { id: "mdl_qwen", name: "通义千问 Plus" },
    placement: "trigger",
  }).out;
  const triggerText = collectText(triggerNode);
  assert.ok(triggerText.includes("通义千问 Plus") && triggerText.includes("团队额度"), `Unexpected trigger label: ${triggerText}`);

  // 3. Fallback resilience: even if teamStatus.providers was not yet hydrated, first-use banner still renders from dirState.groups!
  mockTeamStatus = { ...mockTeamStatus, providers: [] };
  // Force clear via context sync event
  fakeDoc.dispatchEvent(new sandbox.CustomEvent("collab:syncTeamModels", { detail: JSON.stringify({ workspacePath: "/ws/team-1", force: true }) }));
  await new Promise((r) => setTimeout(r, 20));
  rendered = harness.run(TeamModelDock, { sessionId, ...injected }).out;
  const fallbackFirstUse = findElement(rendered, (el) => el.props?.["data-cc-team-dock"] === "first-use");
  assert.ok(fallbackFirstUse, "First-use banner must still render from catalog groups even before teamStatus hydrates");
  assert.ok(collectText(fallbackFirstUse).includes("数模队 · 百炼"));

  // 4. Disable team API (provider leaves catalog) -> catalog reloads -> routable becomes false -> unavailable banner MUST render!
  catalogGroups = [{ id: "free-auto", name: "免费", models: [{ id: "free-auto", name: "免费自动" }] }];
  modelDirs.catalog.refresh();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(dir.store.getSnapshot().routable, false, "ModelDirectory must mark disabled team model routable=false");
  assert.equal(dir.store.getSnapshot().status, "ready");

  rendered = harness.run(TeamModelDock, { sessionId, ...injected }).out;
  const unavailEl = findElement(rendered, (el) => el.props?.["data-cc-team-dock"] === "unavailable");
  assert.ok(unavailEl, "Unavailable banner [data-cc-team-dock='unavailable'] MUST render after API is disabled");
  const unavailText = collectText(unavailEl);
  assert.ok(unavailText.includes("团队模型不可用"), `Expected '团队模型不可用', got: ${unavailText}`);
  assert.ok(unavailText.includes("不会自动切换"), `Expected no-fallback promise, got: ${unavailText}`);
});
