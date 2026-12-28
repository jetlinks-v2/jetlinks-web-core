import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';
import * as vue from 'vue';
import { createPinia, setActivePinia } from 'pinia';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const require = createRequire(import.meta.url);
const item = (id, path = `https://${id}.example.com/`) => ({ id, name: id, path });
const response = result => ({ success: true, result });
const provider = name => ({
  agentConversationProviders: {
    surface: { components: { access: { name: `${name}Access` }, conversation: { name: `${name}Conversation` } } },
  },
});

function deferred() {
  let resolvePromise, reject;
  const promise = new Promise((resolve, rejectPromise) => { resolvePromise = resolve; reject = rejectPromise; });
  return { promise, resolve: resolvePromise, reject };
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

// Store, registry, hook, startup and runtime entry resolution are production code.
function environment(t, {
  env = {}, isSubApp = false, businessRuntime = false,
  applicationScope = businessRuntime ? 'application-42' : undefined,
} = {}) {
  const calls = { lists: [], errors: [], businessInitializations: 0, menuScopes: [], titleChanges: [] };
  const cache = new Map();
  const mounts = [];
  const runtimeEnv = {
    ...(businessRuntime ? { VITE_APP_RUNTIME_SCOPE: 'project', VITE_APP_PROJECT_CODE: 'project-42' } : {}),
    ...env,
  };
  const location = new URL(businessRuntime ? 'https://platform.example.com/project-42/#/overview' : 'https://platform.example.com/');
  if (applicationScope) location.hash += `?applicationScope=${encodeURIComponent(applicationScope)}`;
  const localStorage = memoryStorage();
  const window = {
    __MICRO_APP_ENVIRONMENT__: isSubApp, location, localStorage, sessionStorage: memoryStorage(),
    microApp: { getGlobalData: () => ({}) },
  };
  const state = {
    query: async () => response([item('provider')]),
    initializeBusiness: async () => {
      businessApplication.currentApplication = { id: 'application-42', name: 'Application 42' };
      businessApplication.initialized = true;
      return businessApplication.currentApplication;
    },
    queryMenus: async () => ({ applied: true, firstMenuPath: '/overview' }),
  };
  const businessApplication = {
    initialized: false,
    scopeSupported: true,
    currentApplication: undefined,
    menuApplicationId: undefined,
    async initialize() {
      calls.businessInitializations += 1;
      businessApplication.menuApplicationId = applicationScope;
      try {
        return await state.initializeBusiness();
      } catch (error) {
        if (error instanceof scope.ApplicationEntryUnavailableError) businessApplication.menuApplicationId = undefined;
        throw error;
      }
    },
  };
  const system = {
    layout: { title: 'Project' },
    isSessionInitializedFor: () => true,
    changeTitle: title => { calls.titleChanges.push(title); },
  };
  const menu = {
    initialized: false,
    async queryMenus(scope) {
      calls.menuScopes.push(scope);
      const result = await state.queryMenus(scope);
      menu.initialized = true;
      return result;
    },
  };
  const load = filename => {
    if (cache.has(filename)) return cache.get(filename);
    const exports = {};
    cache.set(filename, exports);
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      transformers: { before: [context => tree => {
        const visit = node => ts.isPropertyAccessExpression(node) && node.name.text === 'env' && ts.isMetaProperty(node.expression)
          ? context.factory.createIdentifier('importMetaEnv')
          : ts.visitEachChild(node, visit, context);
        return ts.visitNode(tree, visit);
      }] },
    }).outputText;
    new Function('require', 'exports', 'window', 'localStorage', 'importMetaEnv', 'console', code)(id => {
      if (id === '@jetlinks-web-core/store') return {
        useApplication: () => application,
        useAuthStore: () => ({ hasOnlyApplicationRoles: async () => false }),
        useUserStore: () => ({ userInfo: { id: 'user-42' } }),
        useSystemStore: () => system,
        useBusinessApplicationStore: () => businessApplication,
        useMenuStore: () => menu,
      };
      if (id === '@jetlinks-web/utils') return { getToken: () => localStorage.getItem(runtimeEnv.VITE_TOKEN_KEY), onlyMessage() {} };
      if (id === '@jetlinks-web-core/locales') return { default: { global: { t: key => key } } };
      if (id === '@jetlinks-web-core/layout/components/noticeListHandler') return { getNoticeDataSource: () => undefined };
      if (id === '@jetlinks-web-core/api/account/center') return { getAllNotice: async () => response([]) };
      if (id === '@jetlinks-web/core') return { request: { get: async url => {
        assert.equal(url, '/system/resources/ui');
        calls.lists.push(url);
        return state.query();
      } } };
      if (!id.startsWith('.') && !id.startsWith('@jetlinks-web-core/')) {
        const entry = require.resolve(id);
        // TypeScript package entry points use the same transpiler, not Node's type stripping.
        return entry.endsWith('.ts') ? load(entry) : require(id);
      }
      const base = id.startsWith('.') ? resolve(dirname(filename), id) : resolve(src, id.slice('@jetlinks-web-core/'.length));
      return load(existsSync(`${base}.ts`) ? `${base}.ts` : existsSync(resolve(base, 'index.ts')) ? resolve(base, 'index.ts') : base);
    }, exports, window, localStorage, runtimeEnv, { ...console, error: (...args) => calls.errors.push(args) });
    return exports;
  };
  const pinia = createPinia();
  setActivePinia(pinia);
  const application = load(resolve(src, 'store/application.ts')).useApplication(pinia);
  const registry = load(resolve(src, 'utils/module-registry.ts')).moduleRegistry;
  const hook = load(resolve(src, 'layout/components/AiChat/useAgentConversationComponent.ts')).useAgentConversationComponent;
  const mount = (kind = 'access') => {
    let host;
    const renderer = vue.createRenderer({
      createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
      setText() {}, setElementText() {}, patchProp() {}, insert() {}, remove() {},
      parentNode: () => null, nextSibling: () => null,
    });
    const app = renderer.createApp({ setup() { host = hook(kind, { autoLoad: false }); return () => null; } });
    app.use(pinia);
    app.mount({});
    mounts.push(app);
    return host;
  };
  t.after(() => mounts.forEach(app => app.unmount()));
  const startup = () => load(resolve(src, 'router/startup.ts'));
  const runtime = () => load(resolve(src, 'utils/project-runtime.ts'));
  const scope = load(resolve(src, 'utils/application-scope.ts'));
  return { state, calls, application, registry, mount, startup, runtime, scope, businessApplication, system };
}

test('bootstrap degrades HTTP discovery failure while preserving business scope and generic rejection', async t => {
  const e = environment(t, { env: { VITE_MICRO_APP: 'true' }, businessRuntime: true });
  const pending = deferred();
  const started = deferred();
  const failure = new Error('HTTP unavailable');
  e.state.query = () => { started.resolve(); return pending.promise; };
  const startup = e.startup();
  const bootstrap = startup.bootstrapSession();
  await started.promise;
  const genericRejection = assert.rejects(e.application.queryApplication(), error => error === failure);
  const host = e.mount();
  const discovery = host.loadAgentConversationComponent();
  await Promise.resolve();
  pending.reject(failure);
  await Promise.all([bootstrap, genericRejection, discovery]);
  assert.equal(e.calls.lists.length, 1);
  assert.equal(e.calls.businessInitializations, 1);
  assert.equal(host.conversationComponentError.value, failure);
  assert.equal(e.calls.errors.length, 1, 'store reports discovery failure once');
  assert.deepEqual(e.application.appList, []);
  assert.equal(e.application.findAppById('provider')?.path, undefined);
  assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => true }, false), true);
  assert.deepEqual(e.calls.menuScopes, ['application-42']);

  e.state.query = async () => response([item('provider')]);
  e.registry.register('provider-ui', provider('Recovered'));
  await e.application.queryApplication();
  assert.equal(e.calls.lists.length, 2);
  assert.equal((await host.loadAgentConversationComponent()).name, 'RecoveredAccess');
  assert.equal(host.conversationComponentError.value, undefined);
});

test('successful bootstrap completes business initialization and application discovery before scoped menus', async t => {
  const e = environment(t, { env: { VITE_MICRO_APP: 'true' }, businessRuntime: true });
  const startup = e.startup();
  await startup.bootstrapSession();
  assert.deepEqual(e.application.appList.map(app => app.id), ['provider']);
  assert.deepEqual(e.runtime().getApplicationRuntimeEntry(), { type: 'application', applicationId: 'application-42', kind: 'business' });
  assert.equal(e.businessApplication.initialized, true);
  assert.equal(e.system.layout.title, 'Application 42');
  assert.deepEqual(e.calls.titleChanges, ['Application 42']);
  assert.equal(e.calls.businessInitializations, 1);
  assert.equal(e.calls.errors.length, 0);
  assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => true }, false), true);
  assert.deepEqual(e.calls.menuScopes, ['application-42']);
  await e.application.queryApplication();
  assert.equal(e.calls.lists.length, 1);
});

test('a failed application list does not interrupt discovery or scoped menus', async t => {
  const e = environment(t, { env: { VITE_MICRO_APP: 'true' }, businessRuntime: true });
  const businessFailure = new Error('business scope initialization failed');
  e.state.initializeBusiness = async () => { throw businessFailure; };
  await e.startup().bootstrapSession();
  assert.equal(e.calls.businessInitializations, 1);
  assert.equal(e.calls.lists.length, 1);
  assert.equal(e.calls.errors.length, 0);
  assert.equal(await e.startup().ensureMenuRoutes({ hasRoute: () => true }, false), true);
  assert.deepEqual(e.calls.menuScopes, ['application-42']);
});

test('confirmed application denial still prevents loading its menus', async t => {
  const e = environment(t, { env: { VITE_MICRO_APP: 'true' }, businessRuntime: true });
  const entryFailure = new e.scope.ApplicationEntryUnavailableError();
  e.state.initializeBusiness = async () => { throw entryFailure; };
  const startup = e.startup();
  await startup.bootstrapSession();
  assert.deepEqual(e.runtime().getApplicationRuntimeEntry(), { type: 'application', applicationId: 'application-42', kind: 'business' });
  assert.equal(e.businessApplication.initialized, false);
  assert.equal(e.businessApplication.currentApplication, undefined);
  assert.equal(e.calls.businessInitializations, 1);
  assert.equal(e.calls.lists.length, 1);
  assert.equal(e.calls.errors.length, 0);
  assert.equal(e.system.layout.title, 'Project');
  assert.deepEqual(e.calls.titleChanges, []);
  await assert.rejects(startup.ensureMenuRoutes({ hasRoute: () => true }, false), e.scope.ApplicationEntryUnavailableError);
  assert.deepEqual(e.calls.menuScopes, []);
});

test('a pending application list cannot delay the first scoped menu or its matching title update', async t => {
  const e = environment(t, { businessRuntime: true });
  const pending = deferred();
  e.state.initializeBusiness = () => pending.promise;
  const startup = e.startup();
  await startup.bootstrapSession();
  assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => true }, false), true);
  assert.deepEqual(e.calls.menuScopes, ['application-42']);
  assert.deepEqual(e.calls.titleChanges, []);
  pending.resolve({ id: 'application-42', name: 'Application 42' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(e.calls.titleChanges, ['Application 42']);
});

for (const menuId of [undefined, 'other-application']) {
  test(`application menu rejects target ${menuId} until the requested scope is bound`, async t => {
    const e = environment(t, { businessRuntime: true });
    const startup = e.startup();
    await startup.bootstrapSession();
    e.businessApplication.menuApplicationId = menuId;
    await assert.rejects(startup.ensureMenuRoutes({ hasRoute: () => true }, false), e.scope.ApplicationEntryUnavailableError);
    assert.deepEqual(e.calls.menuScopes, []);
    e.businessApplication.menuApplicationId = 'application-42';
    assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => true }, false), true);
    assert.deepEqual(e.calls.menuScopes, ['application-42']);
  });
}

test('an applied empty menu still rematches routes after application admission', async t => {
  const e = environment(t, { businessRuntime: true });
  const startup = e.startup();
  await startup.bootstrapSession();
  e.state.queryMenus = async () => ({ applied: true });
  const routes = [];
  assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => false, addRoute: route => routes.push(route) }, false), true);
  assert.deepEqual(e.calls.menuScopes, ['application-42']);
  assert.deepEqual(routes.map(route => route.name), ['error']);
});

test('project entry disables application menu scope even when a selected application is retained', async t => {
  const e = environment(t, { businessRuntime: true, applicationScope: null });
  const startup = e.startup();
  await startup.bootstrapSession();
  assert.deepEqual(e.runtime().getApplicationRuntimeEntry(), { type: 'project' });
  assert.equal(e.businessApplication.currentApplication.id, 'application-42');
  assert.equal(e.calls.businessInitializations, 1);
  assert.equal(e.system.layout.title, 'Project');
  assert.deepEqual(e.calls.titleChanges, []);
  assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => true }, false), true);
  assert.deepEqual(e.calls.menuScopes, [false]);
});

for (const discoveryFails of [false, true]) {
  test(`non-business bootstrap skips business initialization when discovery ${discoveryFails ? 'fails' : 'succeeds'}`, async t => {
    const e = environment(t, { env: { VITE_MICRO_APP: 'true' } });
    if (discoveryFails) e.state.query = async () => { throw new Error('HTTP unavailable'); };
    const startup = e.startup();
    await startup.bootstrapSession();
    assert.equal(e.calls.businessInitializations, 0);
    assert.equal(e.calls.errors.length, discoveryFails ? 1 : 0);
    assert.equal(await startup.ensureMenuRoutes({ hasRoute: () => true }, false), true);
    assert.deepEqual(e.calls.menuScopes, [false]);
  });
}

test('HTTP and unsuccessful application responses remain observable and retryable', async t => {
  const e = environment(t);
  const failure = new Error('HTTP unavailable');
  e.state.query = async () => { throw failure; };
  await assert.rejects(e.application.queryApplication(), error => error === failure);
  e.state.query = async () => ({ success: false, message: 'applications unavailable' });
  await assert.rejects(e.application.queryApplication(), /applications unavailable/);
  e.state.query = async () => response([]);
  await e.application.queryApplication();
  await e.application.queryApplication();
  assert.equal(e.calls.lists.length, 3);
  assert.equal(e.calls.errors.length, 2);
});

test('concurrent discovery before the HTTP response issues one application request and caches completion', async t => {
  const e = environment(t);
  const request = deferred();
  e.state.query = () => request.promise;
  const queries = [e.application.queryApplication(), e.application.queryApplication(), e.application.queryApplication()];
  assert.equal(e.calls.lists.length, 1);
  request.resolve(response([item('provider')]));
  await Promise.all(queries);
  await e.application.queryApplication();
  assert.equal(e.calls.lists.length, 1);
});

test('installed modules, self-module filtering and fallback URLs retain existing discovery behavior', async t => {
  const e = environment(t, { env: { VITE_MODULE_NAME: 'self-ui' } });
  const installed = { utils: { value: 42 } };
  e.registry.register('installed-ui', installed);
  e.state.query = async () => response([item('self'), item('installed'), item('provider', '  ')]);
  await e.application.queryApplication();
  assert.deepEqual(e.application.appList.map(app => app.id), ['installed', 'provider']);
  assert.equal(e.application.findAppById('provider').path, 'https://platform.example.com/provider');
  assert.equal(e.registry.getModule('installed-ui').utils, installed.utils);
});

test('sub-app discovery retains its own application instead of applying standalone self filtering', async t => {
  const e = environment(t, { env: { VITE_MODULE_NAME: 'self-ui' }, isSubApp: true });
  e.state.query = async () => response([item('self')]);
  await e.application.queryApplication();
  assert.deepEqual(e.application.appList.map(app => app.id), ['self']);
});

test('reset ignores a late old application list and preserves the new in-flight promise', async t => {
  const e = environment(t);
  const oldRequest = deferred();
  const newRequest = deferred();
  e.state.query = () => e.calls.lists.length === 1 ? oldRequest.promise : newRequest.promise;
  const oldLoad = e.application.queryApplication();
  e.application.init();
  const newLoad = e.application.queryApplication();
  oldRequest.resolve(response([item('stale')]));
  await oldLoad;
  const joinedLoad = e.application.queryApplication();
  assert.equal(e.calls.lists.length, 2);
  newRequest.resolve(response([item('provider')]));
  await Promise.all([newLoad, joinedLoad]);
  assert.deepEqual(e.application.appList.map(app => app.id), ['provider']);
  await e.application.queryApplication();
  assert.equal(e.calls.lists.length, 2);
});

test('reset suppresses an old HTTP failure without hiding failures in the new context', async t => {
  const e = environment(t);
  const oldRequest = deferred();
  const newRequest = deferred();
  e.state.query = () => e.calls.lists.length === 1 ? oldRequest.promise : newRequest.promise;
  const oldLoad = e.application.queryApplication();
  e.application.init();
  const newLoad = e.application.queryApplication();
  oldRequest.reject(new Error('obsolete request failed'));
  await oldLoad;
  assert.equal(e.calls.errors.length, 0);
  const joinedLoad = e.application.queryApplication();
  const failures = [assert.rejects(newLoad, /current request failed/), assert.rejects(joinedLoad, /current request failed/)];
  newRequest.reject(new Error('current request failed'));
  await Promise.all(failures);
  assert.equal(e.calls.errors.length, 1);
  e.state.query = async () => response([]);
  await e.application.queryApplication();
  assert.equal(e.calls.lists.length, 3);
});
