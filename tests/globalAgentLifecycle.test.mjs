import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import * as pinia from 'pinia'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const require = createRequire(import.meta.url)
const i18n = { __esModule: true, default: { global: { t: key => key } } }

// Execute production TS/SFC modules, replacing only browser integration and external services.
function createLoader(stubs) {
  const cache = new Map()
  const load = filename => {
    if (cache.has(filename)) return cache.get(filename)
    const exports = {}
    cache.set(filename, exports)
    let source = readFileSync(filename, 'utf8')
    if (filename.endsWith('.vue')) {
      source = compileScript(parse(source).descriptor, { id: 'lifecycle', inlineTemplate: true }).content
    }
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText
    new Function('require', 'exports', code)(id => {
      if (Object.hasOwn(stubs, id)) return stubs[id]
      if (id === '@jetlinks-web-core/utils/deployment') return { isPrivateDeployment: () => false }
      if (id.endsWith('.less')) return {}
      if (!id.startsWith('.') && !id.startsWith('@jetlinks-web-core/')) return require(id)
      const base = id.startsWith('.') ? resolve(dirname(filename), id) : resolve(src, id.slice('@jetlinks-web-core/'.length))
      return load(existsSync(base) ? base : existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'))
    }, exports)
    return exports
  }
  return load
}

function renderer() {
  const node = type => ({ type, children: [], style: {} })
  return vue.createRenderer({
    createElement: node, createText: node, createComment: node,
    setText: (el, text) => { el.text = text },
    setElementText: (el, text) => { el.text = text },
    parentNode: el => el.parent,
    nextSibling: el => el.parent?.children[el.parent.children.indexOf(el) + 1],
    patchProp: (el, key, previous, value) => { el[key] = value },
    insert(el, parent, anchor) {
      if (el.parent) el.parent.children.splice(el.parent.children.indexOf(el), 1)
      el.parent = parent
      const index = anchor ? parent.children.indexOf(anchor) : -1
      parent.children.splice(index < 0 ? parent.children.length : index, 0, el)
    },
    remove(el) {
      if (el.parent) el.parent.children.splice(el.parent.children.indexOf(el), 1)
      el.parent = undefined
    },
  })
}

function environment(t) {
  const previousWindow = globalThis.window
  const previousRef = globalThis.ref
  const timers = new Map()
  const cleanups = []
  let timerId = 0
  globalThis.ref = vue.ref
  globalThis.window = Object.assign(new EventTarget(), {
    setTimeout: callback => { timers.set(++timerId, callback); return timerId },
    clearTimeout: id => timers.delete(id),
  })
  pinia.setActivePinia(pinia.createPinia())
  t.after(() => {
    cleanups.reverse().forEach(cleanup => cleanup())
    globalThis.window = previousWindow
    globalThis.ref = previousRef
  })
  const flush = async () => {
    await vue.nextTick()
    const callbacks = [...timers.values()]
    timers.clear()
    callbacks.forEach(callback => callback())
    for (let index = 0; index < 12; index += 1) await Promise.resolve()
    await vue.nextTick()
  }
  flush.onCleanup = cleanup => cleanups.push(cleanup)
  return flush
}

const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

function storeHarness(t, queryAgentList = async () => ({ success: true, result: [{ agentId: 'agent', clientType: 'pagePoint' }] }), existsAiAgentSupport = async () => true) {
  const flush = environment(t)
  let queries = 0
  const load = createLoader({
    pinia,
    '@jetlinks-web-core/api/comm': {
      existsAiAgentSupport,
      queryAgentList: (...args) => { queries += 1; return queryAgentList(...args) },
    },
  })
  return { store: load(resolve(src, 'store/ai.ts')).useAIStore(), flush, queries: () => queries }
}

test('same active deployment refreshes context without closing the drawer or clearing unread state', async t => {
  const h = storeHarness(t)
  await h.store.queryAgent('global', { subjectId: 'project', currentView: 'a' })
  h.store.setDrawer(true)
  h.store.bubbleUnreadCount = 3
  const list = h.store.agentList
  await h.store.queryAgent('global', { subjectId: 'project', currentView: 'b' })
  assert.equal(h.queries(), 1)
  assert.equal(h.store.agentList, list)
  assert.equal(h.store.showAiDrawer, true)
  assert.equal(h.store.bubbleUnreadCount, 3)
  assert.equal(h.store.parameters.currentView, 'b')
  await h.store.queryAgent('global')
  assert.equal(h.store.parameters.currentView, 'b')
})

test('same pending deployment query is single-flight and applies the latest context', async t => {
  const result = deferred()
  const h = storeHarness(t, () => result.promise)
  const first = h.store.queryAgent('global', { currentView: 'a' })
  const second = h.store.queryAgent('global', { currentView: 'b' })
  await h.flush()
  assert.equal(h.queries(), 1)
  result.resolve({ success: true, result: [{ agentId: 'agent' }] })
  await Promise.all([first, second])
  assert.equal(h.store.parameters.currentView, 'b')
})

test('closing the drawer preserves context, releasing its owner removes the revoked catalog', async t => {
  const h = storeHarness(t)
  const controller = new AbortController()
  const tool = { id: 'device_read', _meta: { executionSignal: controller.signal } }
  await h.store.queryAgent('page', { subjectId: 'device', clientTools: [tool] })
  h.store.setDrawer(true)
  const list = h.store.agentList
  const parameters = h.store.parameters

  h.store.setDrawer(false)
  assert.equal(h.store.agentList, list)
  assert.equal(h.store.parameters, parameters)
  assert.equal(h.store.activeClientId, 'page')
  h.store.setDrawer(true)
  h.store.bubbleUnreadCount = 2

  // Page teardown revokes tools before releasing the shared conversation host.
  controller.abort()
  h.store.releaseAgentConversation('page')
  assert.deepEqual(h.store.agentList, [])
  assert.deepEqual(h.store.parameters, {})
  assert.equal(h.store.activeClientId, '')
  assert.equal(h.store.pendingClientId, '')
  assert.equal(h.store.showAiButton, false)
  assert.equal(h.store.showAiDrawer, false)
  assert.equal(h.store.bubbleUnreadCount, 0)

  await h.store.queryAgent('global', { subjectId: 'project', clientTools: [] })
  h.store.releaseAgentConversation('page')
  assert.equal(h.store.activeClientId, 'global', 'late release cannot clear the replacement owner')
  assert.equal(h.store.parameters.subjectId, 'project')
  assert.equal(h.store.agentList.length, 1)
})

test('hiding the launcher preserves its context and fences a pending deployment response', async t => {
  const result = deferred()
  const h = storeHarness(t, () => result.promise)
  const pending = h.store.queryAgent('page', { subjectId: 'device' })
  await h.flush()
  h.store.hideAiButton()
  result.resolve({ success: true, result: [{ agentId: 'late-agent' }] })
  await pending
  assert.deepEqual(h.store.agentList, [])
  assert.deepEqual(h.store.parameters, {})
  assert.equal(h.store.activeClientId, '')
  assert.equal(h.store.pendingClientId, '')
  assert.equal(h.store.showAiButton, false)
})

test('hiding the launcher does not clear an existing deployment or its tool handlers', async t => {
  const h = storeHarness(t)
  const tool = { id: 'read', execute: () => ({ ok: true }) }
  await h.store.queryAgent('page', { clientTools: [tool] })
  const list = h.store.agentList
  const parameters = h.store.parameters
  h.store.hideAiButton()
  assert.equal(h.store.agentList, list)
  assert.equal(h.store.parameters, parameters)
  assert.equal(h.store.parameters.clientTools[0].execute, tool.execute)
})

test('a hidden conversation completes an in-flight tool and accepts subsequent tool calls', async t => {
  const h = storeHarness(t)
  const load = createLoader({
    '../../utils/agentWebSocketUrl': { createAgentWebSocketUrl: () => 'ws://test' },
    '@jetlinks-web-core/layout/components/AiChat/clientTools': { guardAiClientToolResult: result => result },
    './utils': { isSemanticConfirmOptionId: () => false, resolveConfirmOptionApproved: () => true },
  })
  const { AgentConversationSocketAdapter } = load(resolve(src,
    '../../modules/jetlinks-ai-agent-ui/components/AgentConversation/adapter.ts'))
  const adapter = new AgentConversationSocketAdapter()
  const response = deferred()
  const frames = []
  const signals = []
  let disposed = false
  adapter.sendRaw = frame => frames.push(frame)
  adapter.onClientToolCall(call => {
    signals.push(call.signal)
    return signals.length === 1 ? response.promise : { ok: true }
  })
  await h.store.queryAgent('page', { clientTools: [{ id: 'read' }] })
  h.store.setDrawer(true)
  const Conversation = vue.defineComponent({
    setup() {
      vue.onUnmounted(() => { disposed = true; void adapter.dispose() })
      return () => vue.h('div')
    },
  })
  const app = renderer().createApp({ setup: () => () => h.store.agentList.length ? vue.h(Conversation) : null })
  app.mount({ children: [] })
  h.flush.onCleanup(() => app.unmount())
  const active = adapter.handleClientToolCall({ id: 'before-hide', params: { toolName: 'read' } })
  h.store.setDrawer(false)
  await vue.nextTick()
  assert.equal(disposed, false)
  assert.equal(signals[0].aborted, false)
  await adapter.handleClientToolCall({ id: 'while-hidden', params: { toolName: 'read' } })
  response.resolve({ ok: true })
  await active
  assert.equal(signals.length, 2)
  assert.deepEqual(frames.map(frame => frame.id).sort(), ['before-hide', 'while-hidden'])
  h.store.setDrawer(true)
  await vue.nextTick()
  assert.equal(disposed, false)
})

test('page release unmounts the conversation before a revoked catalog refresh can report expiry', async t => {
  const h = storeHarness(t)
  const load = createLoader({})
  const { createClientToolInvalidationRefresh } = load(resolve(src,
    '../../modules/jetlinks-ai-agent-ui/components/AgentConversation/initContractRefreshPolicy.ts'))
  const controller = new AbortController()
  const errors = []
  let pending
  let disposed = false
  const Conversation = vue.defineComponent({
    setup() {
      // Model the UI provider's nextTick refresh and unmount guard using the production policy.
      const refresh = createClientToolInvalidationRefresh({
        blockCalls: () => {}, hasActiveTurn: () => false,
        cancelTurn: async () => { assert.fail('idle conversation must not cancel a turn') },
        refresh: async () => {
          await vue.nextTick()
          if (disposed) return
          if (controller.signal.aborted) throw new DOMException('Client tool catalog expired', 'AbortError')
        },
        disposed: () => disposed,
        failed: error => errors.push(error.message),
      })
      const invalidate = () => { pending = refresh.invalidate() }
      controller.signal.addEventListener('abort', invalidate)
      vue.onUnmounted(() => {
        disposed = true
        controller.signal.removeEventListener('abort', invalidate)
      })
      return () => vue.h('div')
    },
  })
  await h.store.queryAgent('page', { clientTools: [{ id: 'device_read', _meta: { executionSignal: controller.signal } }] })
  const app = renderer().createApp({
    setup: () => () => h.store.agentList.length ? vue.h(Conversation) : null,
  })
  app.mount({ children: [] })
  h.flush.onCleanup(() => app.unmount())
  controller.abort()
  h.store.releaseAgentConversation('page')
  await pending
  assert.equal(disposed, true)
  assert.deepEqual(errors, [])
})

test('late deployment response cannot reclaim a released or replaced page owner', async t => {
  const result = deferred()
  const h = storeHarness(t, (type, client) => client === 'global'
    ? result.promise : Promise.resolve({ success: true, result: [{ agentId: 'page-agent' }] }))
  const first = h.store.queryAgent('global')
  await h.flush()
  h.store.prepareAgentConversation('page', { subjectId: 'device' })
  await h.store.queryAgent('page', { subjectId: 'device' })
  result.resolve({ success: true, result: [{ agentId: 'old-agent' }] })
  await first
  assert.equal(h.store.activeClientId, 'page')
  assert.equal(h.store.agentList[0].agentId, 'page-agent')
  h.store.releaseAgentConversation('page')
  assert.equal(h.store.showAiButton, false)
})

test('failed deployment requests can be retried without a permanent negative cache', async t => {
  let attempts = 0
  const h = storeHarness(t, async () => {
    if (++attempts === 1) throw new Error('temporary')
    return { success: true, result: [{ agentId: 'agent' }] }
  })
  await h.store.queryAgent('global')
  await h.store.queryAgent('global')
  assert.equal(h.queries(), 2)
  assert.equal(h.store.activeClientId, 'global')
})

for (const error of [{ response: { status: 403 } }, { status: 403 }]) {
  test(`deployment 403 blocks only this client until session reset (${error.response ? 'response' : 'direct'})`, async t => {
    const support = t.mock.fn(async () => true)
    let denied = true
    const h = storeHarness(t, async (_, clientId) => {
      if (denied && clientId === 'iotHome') throw error
      return { success: true, result: [{ agentId: 'agent' }] }
    }, support)
    await h.store.queryAgent('iotHome')
    assert.equal(h.store.pendingClientId, '')
    await h.store.queryAgent('page')
    assert.equal(h.store.activeClientId, 'page')
    await h.store.queryAgent('iotHome')
    assert.equal(h.queries(), 2)
    assert.equal(h.store.activeClientId, '')
    assert.equal(h.store.showAiButton, false)
    assert.equal(support.mock.callCount(), 1)

    h.store.init()
    assert.equal(h.store.aiAgentSupported, undefined)
    assert.equal(h.store.activeClientId, '')
    assert.deepEqual(h.store.agentList, [])
    denied = false
    await h.store.queryAgent('iotHome')
    assert.equal(h.queries(), 3)
    assert.equal(support.mock.callCount(), 2)
    assert.equal(h.store.activeClientId, 'iotHome')
  })
}

test('cached 403 clears a prepared client without another request', async t => {
  const support = t.mock.fn(async () => true)
  const h = storeHarness(t, async () => { throw { response: { status: 403 } } }, support)
  await h.store.queryAgent('page')
  h.store.prepareAgentConversation('page')
  assert.equal(h.store.pendingClientId, 'page')
  await h.store.queryAgent('page')
  assert.equal(h.store.pendingClientId, '')
  assert.equal(h.store.activeClientId, '')
  assert.equal(h.store.showAiButton, false)
  assert.equal(support.mock.callCount(), 1)
  assert.equal(h.queries(), 1)
})

test('verification challenges and server failures allow another deployment query', async t => {
  const errors = [
    { response: { status: 403, data: { code: 'verify.required' } } },
    { status: 403, data: { message: 'error.verify.requred' } },
    { response: { status: 503 } },
  ]
  const h = storeHarness(t, async () => {
    if (errors.length) throw errors.shift()
    return { success: true, result: [{ agentId: 'agent' }] }
  })
  for (let i = 0; i < 4; i++) await h.store.queryAgent('iotHome')
  assert.equal(h.queries(), 4)
  assert.equal(h.store.activeClientId, 'iotHome')
})

test('old session support and 403 responses cannot overwrite the next session', async t => {
  const support = deferred()
  const deployment = deferred()
  const probe = t.mock.fn(async () => true)
  probe.mock.mockImplementationOnce(() => support.promise)
  const h = storeHarness(t, async () => {
    if (h.queries() === 1) {
      await deployment.promise
      throw { status: 403 }
    }
    return { success: true, result: [{ agentId: 'agent' }] }
  }, probe)
  const probing = h.store.queryAgent('iotHome')
  h.store.init()
  const querying = h.store.queryAgent('iotHome')
  await h.flush()
  support.resolve(false)
  await probing
  assert.equal(h.store.aiAgentSupported, true)
  assert.equal(h.queries(), 1)
  h.store.init()
  deployment.resolve()
  await querying
  await h.store.queryAgent('iotHome')
  assert.equal(h.store.activeClientId, 'iotHome')
})

function globalHarness(t, {
  project = true, loading = Promise.resolve(), queryAgentList, runtimeParameters = {}, bindings = () => [],
  hasConversationProvider = true,
} = {}) {
  const h = storeHarness(t, queryAgentList)
  const listeners = new Set()
  const modules = new Map()
  const setConversationProvider = installed => {
    if (installed) modules.set('ui', { agentConversationProviders: { chat: { components: { access: {} } } } })
    else modules.delete('ui')
    listeners.forEach(listener => listener())
  }
  setConversationProvider(hasConversationProvider)
  const loadCapabilities = t.mock.fn(() => loading)
  const route = vue.reactive({ path: '/a', fullPath: '/a', name: 'a', meta: {} })
  const menu = vue.reactive({ initialized: true, siderMenus: [{ name: 'a' }] })
  let creations = 0
  let disposals = 0
  let refreshes = 0
  const createRuntime = () => {
    creations += 1
    const runtime = {
      parameters: {}, clientTools: [], clientToolsVersion: 0, skillBindings: [],
      subscribeClientTools: () => () => {},
      refreshContext() {
        refreshes += 1
        this.parameters = { ...runtimeParameters, subjectId: project ? 'project' : 'iotHome', currentView: route.name }
        this.clientTools = [{ name: route.name }]
        this.skillBindings = bindings(route.name)
        this.clientToolsVersion += 1
      },
      dispose() { disposals += 1 },
    }
    runtime.refreshContext()
    return runtime
  }
  const load = createLoader({
    'vue-router': { useRouter: () => ({}) },
    '@jetlinks-web-core/store/ai': { useAIStore: () => h.store },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => menu },
    '@jetlinks-web-core/store/application': {},
    '@jetlinks-web-core/utils/module-registry': { moduleRegistry: {
      getAllModules: () => modules,
      onChange(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    } },
    '@jetlinks-web-core/utils/project-runtime': {
      getProjectRuntimeConfig: () => ({ projectCode: project ? 'project' : '' }),
      getProjectIdFromLocation: () => '', isProjectRuntime: () => project,
      normalizeProjectRuntimePath: value => value,
    },
    './homeAgentCapabilities': {
      collectHomeAgentVisibleMenus: () => menu.siderMenus,
      createHomeAgentRuntime: createRuntime, HOME_AGENT_CLIENT_ID: 'iotHome',
      HOME_AGENT_CAPABILITY_CHANGE_EVENT: 'capability-change',
    },
    './projectGeneralAgentRuntime': {
      createProjectGeneralAgentRuntime: createRuntime,
      createProjectBubbleParameters: runtime => runtime.parameters,
    },
    './generalAgentRuntime': { PROJECT_GENERAL_AGENT_CLIENT_ID: 'projectAiSearchHub', PROJECT_GENERAL_AGENT_SUBJECT_TYPE: 'project' },
    './generalAgentExtensionLoader': { loadGeneralAgentExtensions: loadCapabilities },
    './routeCapabilityLoader': { loadHomeAgentCapabilityProviders: loadCapabilities },
    './homeAgentConversationContext': {},
  })
  const app = renderer().createApp({ setup() {
    load(resolve(src, 'layout/components/AiChat/useGlobalHomeAgent.ts')).useGlobalHomeAgent(route)
    return () => null
  } })
  app.mount({ children: [] })
  let mounted = true
  const unmount = () => { if (mounted) { app.unmount(); mounted = false } }
  h.flush.onCleanup(unmount)
  return {
    ...h, route, menu, unmount, setConversationProvider,
    counts: () => ({ creations, disposals, refreshes, loads: loadCapabilities.mock.callCount(), listeners: listeners.size }),
  }
}

test('iotHome waits for menu initialization before loading capabilities or querying', async t => {
  const h = globalHarness(t, { project: false })
  h.menu.initialized = false
  await h.flush()
  assert.equal(h.counts().loads, 0)
  assert.equal(h.queries(), 0)
  h.menu.initialized = true
  await h.flush()
  assert.equal(h.store.activeClientId, 'iotHome')
  assert.equal(h.queries(), 1)
})

test('home replaces menu bindings synchronously before deferred provider loading', async t => {
  const h = globalHarness(t, { project: false, bindings: () => h.menu.siderMenus.map(m => ({ bindingId: m.name })) })
  await h.flush()
  const previous = h.store.parameters.clientToolsVersion
  assert.deepEqual(h.store.parameters.skillBindings, [{ bindingId: 'a' }])

  h.menu.siderMenus = [{ name: 'b' }]
  assert.ok(h.store.parameters.clientToolsVersion > previous)
  assert.deepEqual(h.store.parameters.skillBindings, [{ bindingId: 'b' }])
  h.menu.siderMenus = []
  assert.deepEqual(h.store.parameters.skillBindings, [])
  await h.flush()
  assert.equal(h.queries(), 1)
  assert.equal(h.counts().creations, 1)
  h.unmount()
  const after = h.counts()
  h.menu.siderMenus = [{ name: 'a' }]
  assert.deepEqual(h.counts(), after)
})

for (const project of [true, false]) {
  test(`${project ? 'project' : 'home'} waits for a provider and releases its client when removed`, async t => {
    const h = globalHarness(t, { project, hasConversationProvider: false })
    await h.flush()
    assert.equal(h.counts().loads, 0)
    assert.equal(h.queries(), 0)
    assert.equal(h.store.aiAgentSupported, undefined)
    h.setConversationProvider(true)
    await h.flush()
    assert.equal(h.queries(), 1)
    assert.equal(h.store.activeClientId, project ? 'projectAiSearchHub' : 'iotHome')
    h.setConversationProvider(false)
    await h.flush()
    assert.equal(h.store.activeClientId, '')
    assert.equal(h.counts().loads, 1)
    h.unmount()
    assert.equal(h.counts().listeners, 0)
  })

  test(`${project ? 'project' : 'home'} releases a prepared route assistant when the provider disappears`, async t => {
    const h = globalHarness(t, { project })
    h.route.meta = { pageAgentClientId: 'page' }
    await h.flush()
    assert.equal(h.store.pendingClientId, 'page')
    h.setConversationProvider(false)
    await h.flush()
    assert.equal(h.store.pendingClientId, '')
    h.setConversationProvider(true)
    await h.flush()
    assert.equal(h.store.pendingClientId, 'page')
    assert.equal(h.queries(), 0)
  })

  test(`${project ? 'project' : 'home'} provider removal during capability loading prevents deployment`, async t => {
    const loading = deferred()
    const h = globalHarness(t, { project, loading: loading.promise })
    await h.flush()
    h.setConversationProvider(false)
    loading.resolve()
    await h.flush()
    assert.equal(h.queries(), 0)
  })

  test(`${project ? 'project' : 'home'} owner reuses one runtime and deployment across routes and menu replacements`, async t => {
    const h = globalHarness(t, { project })
    await h.flush()
    h.store.setDrawer(true)
    for (const page of ['b', 'c', 'd']) {
      Object.assign(h.route, { path: `/${page}`, fullPath: `/${page}`, name: page })
      await h.flush()
      assert.equal(h.store.parameters.currentView, page)
      assert.deepEqual(h.store.parameters.clientTools, [{ name: page }])
      assert.equal(h.store.showAiDrawer, true)
    }
    const before = h.counts().refreshes
    h.menu.siderMenus = [{ name: 'replacement' }]
    await h.flush()
    assert.ok(h.counts().refreshes > before)
    assert.equal(h.counts().creations, 1)
    assert.equal(h.counts().disposals, 0)
    assert.equal(h.queries(), 1)
  })
}

for (const project of [false, true]) {
  test(`${project ? 'project' : 'home'} bubble replaces and clears explicit skill bindings on context change`, async t => {
    const h = globalHarness(t, { project, bindings: page => page === 'b' ? [{ bindingId: 'selected' }] : [] })
    await h.flush()
    assert.equal(Object.hasOwn(h.store.parameters, 'builtinToolGroup.dataset.enabled'), false)
    assert.equal(h.store.parameters['builtinToolGroup.dataset.recordsOnly'], true)
    assert.equal(Object.hasOwn(h.store.parameters, 'builtinToolGroup.skill.enabled'), false)
    assert.deepEqual(h.store.parameters.skillBindings, [])
    for (const page of ['b', 'c']) {
      Object.assign(h.route, { name: page, path: '/' + page, fullPath: '/' + page })
      await h.flush()
      assert.deepEqual(h.store.parameters.skillBindings, page === 'b' ? [{ bindingId: 'selected' }] : [])
    }
    assert.equal(h.counts().creations, 1)
  })
}

test('home limits processing tools while preserving charts, reports, file access and deployment restrictions', async t => {
  const disabled = ['json', 'media', 'validate', 'script', 'memory']
  const inherited = ['dataset', 'fs', 'chart', 'document', 'tools', 'session', 'skill']
  const runtimeParameters = Object.fromEntries([...disabled, ...inherited].map(group => [`builtinToolGroup.${group}.enabled`, true]))
  for (const project of [false, true]) {
    const h = globalHarness(t, { project, runtimeParameters })
    await h.flush()
    for (const group of disabled) assert.equal(h.store.parameters[`builtinToolGroup.${group}.enabled`], project)
    for (const group of inherited) assert.equal(h.store.parameters[`builtinToolGroup.${group}.enabled`], true)
    assert.equal(h.store.parameters['builtinToolGroup.dataset.recordsOnly'], true)
    assert.equal(h.store.parameters.sessionFilesEnabled, undefined)
    h.unmount()

    const restricted = globalHarness(t, { project, runtimeParameters: {
      'builtinToolGroup.dataset.enabled': false,
      'builtinToolGroup.document.enabled': false,
      'builtinToolGroup.skill.enabled': false,
    } })
    await restricted.flush()
    for (const group of ['dataset', 'document', 'skill']) {
      assert.equal(restricted.store.parameters[`builtinToolGroup.${group}.enabled`], false)
    }
    restricted.unmount()
  }
})

test('page-specific ownership and returning to the global assistant reuse the same runtime', async t => {
  const h = globalHarness(t)
  await h.flush()
  h.route.meta = { pageAgentClientId: 'page' }
  h.route.fullPath = '/device'
  await h.flush()
  assert.equal(h.store.pendingClientId, 'page')
  await h.store.queryAgent('page', { subjectId: 'device' })
  assert.equal(h.store.activeClientId, 'page')
  h.route.meta = {}
  h.route.fullPath = '/b'
  await h.flush()
  assert.equal(h.store.activeClientId, 'projectAiSearchHub')
  assert.equal(h.counts().creations, 1)
  assert.equal(h.counts().disposals, 0)
})

for (const project of [true, false]) {
  test(`${project ? 'project' : 'home'} assistant resumes when a page owner releases without navigation`, async t => {
    const h = globalHarness(t, { project })
    await h.flush()
    h.store.prepareAgentConversation('page', { subjectId: 'device' })
    await h.store.queryAgent('page', { subjectId: 'device' })
    await h.flush()
    h.store.releaseAgentConversation('page')
    await h.flush()
    assert.equal(h.store.activeClientId, project ? 'projectAiSearchHub' : 'iotHome')
    assert.equal(h.counts().creations, 1)
  })

  test(`${project ? 'project' : 'home'} deployment responses are discarded after layout unmount`, async t => {
    const result = deferred()
    const h = globalHarness(t, { project, queryAgentList: () => result.promise })
    await h.flush()
    assert.equal(h.queries(), 1)
    h.unmount()
    result.resolve({ success: true, result: [{ agentId: 'late-agent' }] })
    await h.flush()
    assert.equal(h.store.showAiButton, false)
    assert.equal(h.counts().disposals, 1)
  })
}

test('capability loading cannot initialize a global assistant after the page has taken ownership', async t => {
  const loading = deferred()
  const h = globalHarness(t, { loading: loading.promise })
  await h.flush()
  h.route.meta = { pageAgentClientId: 'page' }
  loading.resolve()
  await h.flush()
  assert.equal(h.queries(), 0)
  assert.equal(h.store.pendingClientId, 'page')
})

test('unmount during capability loading cannot create a late runtime or deployment', async t => {
  const loading = deferred()
  const h = globalHarness(t, { loading: loading.promise })
  await h.flush()
  h.unmount()
  loading.resolve()
  await h.flush()
  assert.equal(h.queries(), 0)
  assert.equal(h.counts().creations, 0)
})

function launcherHarness(t, { queryAgentList, pendingHandoff } = {}) {
  const h = storeHarness(t, queryAgentList)
  let bubbleMounts = 0
  let drawerMounts = 0
  let drawerUnmounts = 0
  const load = createLoader({
    pinia,
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'vue-router': { useRoute: () => ({}) },
    '@jetlinks-web-core/store': { useAIStore: () => h.store },
    '@ant-design/icons-vue': { RobotOutlined: () => null },
    './agentHandoff': {
      readAiAgentHandoff: () => pendingHandoff,
      resolveAiAgentHandoffTarget: value => value,
      resolveAiAgentConversationHandoffKey: () => 'stable',
    },
    './useFloatingBubble': { useFloatingBubble() {
      bubbleMounts += 1
      return {
        bubbleRef: vue.ref(), bubbleStyle: vue.ref({}), isBubbleReady: vue.ref(true),
        consumeBubbleDragClick: () => false,
      }
    } },
    './AiChatDrawer.vue': { __esModule: true, default: vue.defineComponent({
      setup() {
        drawerMounts += 1
        vue.onBeforeUnmount(() => { drawerUnmounts += 1 })
        return () => vue.h('div')
      },
    }) },
  })
  const app = renderer().createApp(load(resolve(src, 'layout/components/AiChat/index.vue')).default)
  app.component('a-badge', { setup: (props, { slots }) => () => vue.h('span', slots.default?.()) })
  app.component('AIcon', () => null)
  app.use(pinia.createPinia())
  const localChat = load(resolve(src, 'layout/components/AiChat/useLocalAgentChat.ts')).useLocalAgentChatStore()
  const root = { children: [] }
  app.mount(root)
  h.flush.onCleanup(() => app.unmount())
  const findLauncher = (node = root) => node.class?.includes('ai-float-btn-wrapper')
    ? node : node.children?.map(child => findLauncher(child)).find(Boolean)
  return {
    ...h, findLauncher, localChat,
    counts: () => ({ bubbleMounts, drawerMounts, drawerUnmounts }),
  }
}

test('ordinary close and local views preserve the drawer until the deployment owner releases it', async t => {
  const h = launcherHarness(t)
  assert.equal(h.counts().drawerMounts, 0)
  await h.store.queryAgent('global', { subjectId: 'project' })
  h.store.setDrawer(true)
  await vue.nextTick()
  assert.equal(h.counts().drawerMounts, 1)
  h.store.setDrawer(false)
  await vue.nextTick()
  assert.equal(h.counts().drawerUnmounts, 0, 'ordinary close retains the conversation')
  h.store.setDrawer(true)
  const replacement = vue.defineComponent(() => () => vue.h('div'))
  const firstOwner = Symbol(), secondOwner = Symbol()
  h.localChat.open(firstOwner, replacement, { title: 'First' })
  h.localChat.open(secondOwner, replacement, { title: 'Second' })
  h.localChat.close(firstOwner)
  await vue.nextTick()
  assert.equal(h.localChat.view.props.title, 'Second')
  assert.equal(h.store.showAiDrawer, true)
  h.localChat.close(secondOwner)
  await vue.nextTick()
  assert.equal(h.localChat.view, undefined)
  assert.equal(h.store.showAiDrawer, true)
  assert.deepEqual(h.counts(), { bubbleMounts: 1, drawerMounts: 1, drawerUnmounts: 0 })
  h.store.releaseAgentConversation('global')
  await vue.nextTick()
  assert.equal(h.counts().drawerUnmounts, 1)
  await h.store.queryAgent('page', { subjectId: 'device' })
  h.store.setDrawer(true)
  await vue.nextTick()
  assert.deepEqual(h.counts(), { bubbleMounts: 1, drawerMounts: 2, drawerUnmounts: 1 })
})

test('programmatic opening waits for the authorized deployment, then requires a user click', async t => {
  const deployment = deferred()
  const h = launcherHarness(t, { queryAgentList: () => deployment.promise })
  const loading = h.store.queryAgent('global')
  h.store.setDrawer(true)
  await vue.nextTick()
  assert.equal(Boolean(h.findLauncher()), false)
  assert.equal(h.counts().drawerMounts, 0)
  assert.equal(h.store.showAiDrawer, false)

  deployment.resolve({ success: true, result: [{ agentId: 'global' }] })
  await loading
  await vue.nextTick()
  assert.ok(h.findLauncher(), 'authorized deployment creates the launcher')
  assert.equal(h.counts().drawerMounts, 0, 'authorization alone does not open the drawer')
  h.findLauncher().onClick({})
  await vue.nextTick()
  assert.equal(h.store.showAiDrawer, true)
  assert.equal(h.counts().drawerMounts, 1)
})

test('a rejected deployment cannot reuse the previous drawer and regranting waits for a new click', async t => {
  let granted = true
  const h = launcherHarness(t, {
    queryAgentList: async () => ({ success: granted, result: [{ agentId: 'deployment' }] }),
  })
  await h.store.queryAgent('page', { subjectId: 'device' })
  h.store.setDrawer(true)
  await vue.nextTick()
  assert.equal(h.counts().drawerMounts, 1)

  granted = false
  await h.store.queryAgent('other')
  await vue.nextTick()
  assert.equal(Boolean(h.findLauncher()), false)
  assert.equal(h.counts().drawerUnmounts, 1)
  assert.equal(h.store.showAiDrawer, false)
  h.store.setDrawer(true)
  await vue.nextTick()
  assert.equal(h.store.showAiDrawer, false, 'page code cannot reopen an unauthorized drawer')

  granted = true
  await h.store.queryAgent('other')
  await vue.nextTick()
  assert.ok(h.findLauncher())
  assert.equal(h.counts().drawerMounts, 1)
  assert.equal(h.store.showAiDrawer, false)
  h.findLauncher().onClick({})
  await vue.nextTick()
  assert.equal(h.counts().drawerMounts, 2, 'reopening creates a fresh conversation host')

  h.store.releaseAgentConversation('other')
  await vue.nextTick()
  assert.equal(Boolean(h.findLauncher()), false)
  assert.equal(h.counts().drawerUnmounts, 2)
  assert.equal(h.store.showAiDrawer, false)
})

test('pending page handoff waits for a non-empty deployment and stops on release', async t => {
  let deployments = []
  const h = launcherHarness(t, {
    pendingHandoff: { prompt: 'Open manually or automatically' },
    queryAgentList: async () => ({ success: true, result: deployments }),
  })
  await h.store.queryAgent('page', { subjectId: 'device', handoffKey: 'stable' })
  await vue.nextTick()
  assert.equal(h.store.showAiDrawer, false)
  assert.equal(h.counts().drawerMounts, 0)

  deployments = [{ agentId: 'page' }]
  await h.store.queryAgent('page', { subjectId: 'device', handoffKey: 'stable' })
  await vue.nextTick()
  assert.equal(h.store.showAiDrawer, true, 'an authorized pending handoff may open the drawer')
  assert.equal(h.counts().drawerMounts, 1)
  h.store.releaseAgentConversation('page')
  await vue.nextTick()
  assert.equal(h.store.showAiDrawer, false)
  assert.equal(h.counts().drawerUnmounts, 1)
})

test('an explicit-open handoff stays pending without opening the launcher', async t => {
  const h = launcherHarness(t, {
    pendingHandoff: { prompt: 'Check the alarm', autoOpen: false },
    queryAgentList: async () => ({ success: true, result: [{ agentId: 'page' }] }),
  })
  await h.store.queryAgent('page', { subjectId: 'device', handoffKey: 'stable' })
  await vue.nextTick()
  assert.equal(h.store.showAiDrawer, false)
  assert.equal(h.counts().drawerMounts, 0)
})

for (const projectId of [undefined, 'project']) {
test(`${projectId ? 'project' : 'system'} runtimes refresh route-specific capabilities without freezing live getters`, t => {
  environment(t)
  const route = vue.reactive({ name: 'a', path: '/a', fullPath: '/a' })
  let menus = [{ code: 'a', title: 'A', path: '/a' }, { code: 'b', title: 'B', path: '/b' }]
  let providerEnabled = true
  let toolVersion = 0
  const provider = {
    id: 'page',
    getClientTools: context => [{ id: `query_${context.currentView}`, name: `query_${context.currentView}` }],
    getSkillBindings: context => [{ bindingId: context.currentView }],
    getWorkflowGuides: context => [{ id: context.currentView }],
    getSystemPromptLines: context => [context.currentView],
  }
  const load = createLoader({
    '@jetlinks-web-core/locales': i18n,
    '@jetlinks-web-core/router': { __esModule: true, default: { currentRoute: vue.ref(route) } },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ siderMenus: menus }) },
    '@jetlinks-web-core/utils/project-runtime': { normalizeProjectRuntimePath: value => value },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => ({ name: 'Project' }) },
    '@jetlinks-web-core/api/comm': {},
    './homeAgentRegistry': { homeAgentCapabilityRegistry: { getProviders: () => providerEnabled ? [provider] : [] } },
    './homeAgentBaseTools': { createHomeAgentBaseTools: () => [] },
    './homeAgentHandoff': { createHomeAgentMarkdownLinkHandler: () => () => {} },
    './generalAgentExtensionLoader': { createGeneralAgentExtensionLoaderTool: () => ({ id: 'load' }) },
    './clientCapabilityLoader': { resolveClientCapabilityLoaderToolId: () => '' },
    './clientTools': {
      AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT: 'evidence',
      createAiClientToolRuntime(source, options) {
        let tools = source()
        return {
          get clientTools() { return tools }, get clientToolsVersion() { return toolVersion },
          clientToolsName: options.toolsName, clientToolsDescription: 'standalone\n\nevidence',
          refreshClientTools() {
            const next = source()
            if (JSON.stringify(next) !== JSON.stringify(tools)) toolVersion += 1
            tools = next
          },
          subscribeClientTools: () => () => {}, dispose: () => {},
          handleClientToolCall: async call => tools.some(tool => tool.id === call.toolName),
        }
      },
    },
  })
  const runtime = load(resolve(src, 'layout/components/AiChat/projectGeneralAgentRuntime.ts')).createProjectGeneralAgentRuntime({
    route, projectId, menus: () => menus, router: { push: () => {} },
  })
  const handler = runtime.handleClientToolCall
  assert.equal(runtime.parameters.sessionClientId, projectId ? 'projectAiSearchHub:project' : 'projectAiSearchHub')
  assert.equal(runtime.parameters.subjectType, projectId ? 'project' : 'runtimeHome')
  assert.equal(runtime.parameters.subjectId, projectId || 'projectAiSearchHub')
  assert.equal(runtime.parameters.clientToolsDescription, 'standalone')
  assert.equal(runtime.parameters.systemPrompt.split('\n').filter(line => line === 'evidence').length, 1)
  Object.assign(route, { name: 'b', path: '/b', fullPath: '/b' })
  runtime.refreshContext()
  assert.equal(runtime.handleClientToolCall, handler)
  assert.equal(runtime.clientToolsVersion, 1)
  assert.ok(runtime.clientTools.some(tool => tool.id === 'query_b'))
  assert.ok(!runtime.clientTools.some(tool => tool.id === 'query_a'))
  assert.equal(runtime.parameters.currentView, 'b')
  assert.deepEqual(runtime.parameters.workflowGuides, [{ id: 'b' }])
  assert.deepEqual(runtime.skillBindings, [{ bindingId: 'b' }])
  assert.match(runtime.parameters.systemPrompt, /\nb$/)
  runtime.refreshContext()
  assert.equal(runtime.clientToolsVersion, 1)
  menus = [{ code: 'c', title: 'C', path: '/c' }]
  providerEnabled = false
  runtime.refreshContext()
  assert.ok(!runtime.clientTools.some(tool => tool.id === 'query_b'))
  assert.equal(runtime.getContext().findMenu('b'), undefined)
  assert.ok(runtime.getContext().findMenu('c'))
  assert.deepEqual(runtime.parameters.workflowGuides, [])
  assert.deepEqual(runtime.skillBindings, [])
})
}

function workspaceRuntimeHarness(t, {
  privateDeployment = false, projectCode = '', extensions = async () => {},
  query = async () => ({ success: true, result: [{ agentId: 'general-agent', clientType: 'pagePoint' }] }),
} = {}) {
  const flush = environment(t)
  const route = vue.reactive({ name: 'workbench', path: '/workbench', fullPath: '/workbench', params: {}, query: {} })
  const menu = vue.reactive({ initialized: true, siderMenus: [] })
  const queries = []
  const runtimeOptions = []
  let disposals = 0
  // The real context resolver, project wrapper and business hook run together;
  // only module loading, HTTP and the lower-level tool runtime are external fixtures.
  const load = createLoader({
    'vue-router': { useRoute: () => route, useRouter: () => ({ push: () => {} }) },
    '@jetlinks-web-core/locales': i18n,
    '@jetlinks-web-core/store/menu': { useMenuStore: () => menu },
    '@jetlinks-web-core/utils/deployment': { isPrivateDeployment: () => privateDeployment },
    '@jetlinks-web-core/utils/project-runtime': {
      getProjectCodeFromLocation: () => projectCode, normalizeProjectRuntimePath: value => value,
    },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => undefined },
    '@jetlinks-web-core/api/comm': { queryAgentList: (...args) => { queries.push(args); return query(...args) } },
    '@jetlinks-web-core/layout/components/AiChat/generalAgentExtensionLoader': { loadGeneralAgentExtensions: extensions },
    './generalAgentExtensionLoader': { createGeneralAgentExtensionLoaderTool: () => ({ id: 'load' }) },
    '@jetlinks-web-core/layout/components/AiChat/homeAgentCapabilities': { HOME_AGENT_CAPABILITY_CHANGE_EVENT: 'capability-change' },
    './homeAgentCapabilities': {
      createHomeAgentRuntime: options => {
        runtimeOptions.push(options)
        return {
          parameters: { subjectType: options.subjectType, subjectId: options.subjectId, systemPrompt: options.systemPromptLines.join('\n') },
          clientTools: [], subscribeClientTools: () => () => {},
          getContext: () => ({ capabilities: [] }),
          dispose: () => { disposals += 1 },
        }
      },
    },
  })
  let runtime
  const app = renderer().createApp({ setup() {
    runtime = load(resolve(src, '../../modules/jetlinks-ai-ui/views/AiDialogue/composables/useProjectGeneralAgentRuntime.ts'))
      .useProjectGeneralAgentRuntime()
    return () => null
  } })
  app.mount({ children: [] })
  let mounted = true
  const unmount = () => { if (mounted) { app.unmount(); mounted = false } }
  flush.onCleanup(unmount)
  return { runtime, route, queries, runtimeOptions, load, flush, unmount, disposals: () => disposals }
}

for (const privateDeployment of [false, true]) {
  test(`${privateDeployment ? 'private' : 'SaaS root'} workspace initializes without a project using the general deployment and capabilities`, async t => {
    const h = workspaceRuntimeHarness(t, { privateDeployment })
    assert.equal(await h.runtime.initialize(), true)
    assert.equal(h.runtime.error.value, '')
    assert.equal(h.runtime.agentId.value, 'general-agent')
    assert.equal(h.runtime.clientId.value, 'projectAiSearchHub')
    assert.equal(h.runtime.parameters.value.subjectType, 'runtimeHome')
    assert.equal(h.runtime.parameters.value.subjectId, 'projectAiSearchHub')
    assert.deepEqual(h.queries, [['pagePoint', 'projectAiSearchHub']])
    assert.deepEqual(h.runtimeOptions[0].providerScopes, ['general'])
    assert.match(h.runtime.parameters.value.systemPrompt, /ProjectGeneralAgent.system.scopePrompt/)
    assert.doesNotMatch(h.runtime.parameters.value.systemPrompt, /ProjectGeneralAgent.scopePrompt/)
  })

  test(`${privateDeployment ? 'private' : 'SaaS'} workspace honors resolved project identity and route parameter precedence`, async t => {
    const h = workspaceRuntimeHarness(t, { privateDeployment, projectCode: 'configured-project' })
    assert.equal(await h.runtime.initialize(), true)
    assert.equal(h.runtime.clientId.value, 'projectAiSearchHub:configured-project')
    h.route.params.projectId = ' project-b '
    await h.flush()
    assert.equal(h.runtime.clientId.value, 'projectAiSearchHub:project-b')
    assert.equal(h.runtime.parameters.value.subjectType, 'project')
    assert.equal(h.runtime.parameters.value.subjectId, 'project-b')
  })
}

test('system and project transitions clear previous user context and preserve session identity', async t => {
  const h = workspaceRuntimeHarness(t)
  assert.equal(await h.runtime.initialize(), true)
  h.runtime.recordConversationMessage({ type: 'user', content: 'query system' })
  assert.ok(h.runtimeOptions.at(-1).getLatestUserMessage())
  h.route.query.projectId = 'project-a'
  await h.flush()
  assert.equal(h.runtime.error.value, '')
  assert.equal(h.runtime.clientId.value, 'projectAiSearchHub:project-a')
  assert.equal(h.runtime.parameters.value.subjectType, 'project')
  assert.equal(h.runtime.parameters.value.subjectId, 'project-a')
  assert.equal(h.runtimeOptions.at(-1).getLatestUserMessage(), undefined)
  h.runtime.recordConversationMessage({ type: 'user', content: 'query project' })
  assert.ok(h.runtimeOptions.at(-1).getLatestUserMessage())
  h.route.query.projectId = '   '
  await h.flush()
  assert.equal(h.runtime.error.value, '')
  assert.equal(h.runtime.clientId.value, 'projectAiSearchHub')
  assert.equal(h.runtime.parameters.value.subjectType, 'runtimeHome')
  assert.equal(h.runtime.parameters.value.subjectId, 'projectAiSearchHub')
  assert.equal(h.runtimeOptions.at(-1).getLatestUserMessage(), undefined)
  assert.equal(h.disposals(), 2)
})

test('SaaS root workspace without a project reports actual deployment request failures', async t => {
  const h = workspaceRuntimeHarness(t, { query: async () => { throw new Error('unreachable backend') } })
  assert.equal(await h.runtime.initialize(), false)
  assert.equal(h.runtime.error.value, 'loadFailed')
  assert.deepEqual(h.queries, [['pagePoint', 'projectAiSearchHub']])
})

test('project switches clear previous user context', async t => {
  const h = workspaceRuntimeHarness(t, { projectCode: 'configured-project' })
  assert.equal(await h.runtime.initialize(), true)
  assert.equal(h.runtime.clientId.value, 'projectAiSearchHub:configured-project')
  h.runtime.recordConversationMessage({ type: 'user', content: 'query previous project' })
  assert.ok(h.runtimeOptions.at(-1).getLatestUserMessage())
  h.route.params.projectId = 'project-b'
  await h.flush()
  assert.equal(h.runtime.clientId.value, 'projectAiSearchHub:project-b')
  assert.equal(h.runtime.parameters.value.subjectId, 'project-b')
  assert.equal(h.runtimeOptions.at(-1).getLatestUserMessage(), undefined)
  assert.equal(h.disposals(), 1)
})

test('deployment failures remain retryable and absent deployments stay distinct from request failures', async t => {
  let attempts = 0
  const h = workspaceRuntimeHarness(t, { query: async () => {
    if (++attempts === 1) throw new Error('temporary HTTP failure')
    return { success: true, result: [] }
  } })
  assert.equal(await h.runtime.initialize(), false)
  assert.equal(h.runtime.error.value, 'loadFailed')
  assert.equal(h.runtime.loading.value, false)
  assert.equal(await h.runtime.initialize(), false)
  assert.equal(h.runtime.error.value, 'unavailable')
  assert.equal(h.queries.length, 2)
})

test('unmount while loading workspace extensions cannot create a late runtime or deployment', async t => {
  const extensions = deferred()
  const h = workspaceRuntimeHarness(t, { extensions: () => extensions.promise })
  const pending = h.runtime.initialize()
  h.unmount()
  extensions.resolve()
  assert.equal(await pending, false)
  assert.equal(h.runtimeOptions.length, 0)
  assert.equal(h.queries.length, 0)
})

for (const privateDeployment of [false, true]) {
  test(`${privateDeployment ? 'private' : 'SaaS'} shared deployment hook handles an empty project identity`, async t => {
    const h = workspaceRuntimeHarness(t, { privateDeployment })
    const scope = vue.effectScope()
    const projectId = vue.ref('')
    const deployment = scope.run(() => h.load(resolve(src, 'layout/components/AiChat/useProjectGeneralAgentDeployment.ts'))
      .useProjectGeneralAgentDeployment(projectId))
    t.after(() => scope.stop())
    await h.flush()
    assert.equal(deployment.agentId.value, 'general-agent')
    assert.equal(deployment.clientId.value, 'projectAiSearchHub')
    assert.equal(h.queries.length, 1)
    projectId.value = 'project-a'
    await h.flush()
    assert.equal(deployment.clientId.value, 'projectAiSearchHub:project-a')
    assert.equal(deployment.agentId.value, 'general-agent')
    projectId.value = ''
    await h.flush()
    assert.equal(deployment.clientId.value, 'projectAiSearchHub')
    assert.equal(deployment.agentId.value, 'general-agent')
  })
}

test('drawer identity changes only for agent, client, subject or explicit conversation identity', () => {
  const source = readFileSync(resolve(src, 'layout/components/AiChat/AiChatDrawer.vue'), 'utf8')
  const match = source.match(/const conversationKey = (computed\([\s\S]*?\)\));/)
  assert.ok(match)
  const fields = {
    activeAgent: vue.ref({ agentId: 'agent', clientType: 'pagePoint' }),
    conversationClientId: vue.ref('global'), conversationSubject: vue.ref({ type: 'project', id: 'p1' }),
    conversationIdentityKey: vue.ref('identity'),
    conversationClientToolsName: vue.ref('tools-a'), conversationWorkflowGuides: vue.ref([]),
    conversationSystemPrompt: vue.ref('prompt-a'),
  }
  const key = new Function('computed', ...Object.keys(fields), `return ${match[1]}`)(vue.computed, ...Object.values(fields))
  const initial = key.value
  fields.conversationClientToolsName.value = 'tools-b'
  fields.conversationWorkflowGuides.value = [{ id: 'new' }]
  fields.conversationSystemPrompt.value = 'prompt-b'
  assert.equal(key.value, initial)
  fields.conversationSubject.value = { type: 'project', id: 'p2' }
  assert.notEqual(key.value, initial)
})
