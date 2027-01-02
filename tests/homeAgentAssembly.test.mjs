import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'

const root = fileURLToPath(new URL('../../', import.meta.url))
const permissions = new Set(['rule-engine/Instance:add'])
const core = resolve(root, 'jetlinks-web-core/src')
const device = resolve(root, 'modules/device-manager-ui')
const rule = resolve(root, 'modules/rule-engine-manager-ui')
const require = createRequire(import.meta.url)
globalThis.window ??= new EventTarget()
window.location ??= { pathname: '/test-project/' }
globalThis.CustomEvent ??= class extends Event {}
const storage = new Map()
globalThis.localStorage ??= {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
}
window.localStorage ??= globalThis.localStorage
let calls = []
let respond = () => { throw new Error('Unexpected business request') }
const request = Object.fromEntries(['get', 'post', 'put', 'remove'].map(method => [method, async (url, data) => {
  calls.push({ method, url, data })
  return { success: true, status: 200, result: respond(url, data) }
}]))
const cache = new Map()
const navigationRoutes = new Map()
const menuStore = { siderMenus: [] }
const router = {
  currentRoute: vue.ref({ name: 'resources/Dashboard', path: '/resources/dashboard' }),
  push: async path => { calls.push({ method: 'navigate', path }) },
  hasRoute: name => navigationRoutes.has(name),
  resolve: location => {
    const params = location.params || {}
    const query = location.query || {}
    const template = location.path || navigationRoutes.get(location.name)
    assert.ok(template, `Unknown navigation route: ${location.name}`)
    const path = template.replace(/:([a-zA-Z]+)/g, (_, key) => encodeURIComponent(params[key]))
    const search = new URLSearchParams(query).toString()
    return { name: location.name, params, query, fullPath: `${path}${search ? `?${search}` : ''}` }
  },
}

// Execute production providers, registration declarations and loader. Only transport and browser integration are replaced.
const load = filename => {
  if (cache.has(filename)) return cache.get(filename)
  if (filename.endsWith('.json')) return { __esModule: true, default: JSON.parse(readFileSync(filename, 'utf8')) }
  const exports = {}
  cache.set(filename, exports)
  const source = readFileSync(filename, 'utf8').replaceAll('import.meta.glob', '__glob').replaceAll('import.meta.env', '{}')
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText
  const glob = () => Object.fromEntries((filename.startsWith(device)
    ? ['device/Domain', 'device/DashBoard', 'device/Instance', 'device/Product']
    : ['DashBoard', 'Instance']).map(path => [`./views/${path}/homeAgentProvider.ts`, async () => load(resolve(dirname(filename), `views/${path}/homeAgentProvider.ts`))]))
  new Function('require', 'exports', '__glob', 'defineAsyncComponent', code)(id => {
    if (/\.(vue|svg)(\?raw)?$/.test(id)) return { __esModule: true, default: {} }
    if (filename.endsWith('/register.ts') && id !== 'vue' && !id.includes('agentCapabilities/')) return {}
    if (id === '@jetlinks-web/core') return { request, ndJson: {}, createNdJson: () => ({}) }
    if (id === '@jetlinks-web/utils') return { getToken: () => undefined }
    if (id === '@jetlinks-web/constants') return {}
    if (id === '@jetlinks-web-core/locales') return { __esModule: true, default: { global: { t: key => key } } }
    if (id === '@jetlinks-web-core/utils' || id === '@jetlinks-web-core/utils/comm') return { getBaseApi: () => '/api', encodeQuery: value => value }
    if (id === '@jetlinks-web-core/utils/ai-client-tool-request') return { withAiClientToolSilentRequest: fn => fn() }
    if (id === '@jetlinks-web-core/router') return { __esModule: true, default: router }
    if (id === '@jetlinks-web-core/store/auth') return { useAuthStore: () => ({ hasPermission: key => permissions.has(key) }) }
    if (id === '@jetlinks-web-core/store/menu') return { useMenuStore: () => menuStore }
    if (id === '@device-manager-ui/api/device') return {
      queryDevicePage_api: async args => (await request.post('/device/instance/_directory', args)).result,
      toDevice: record => record,
    }
    if (filename.endsWith('/views/device/Instance/homeAgentProvider.ts') && id === '../../../api/device') return {
      toDevice: record => record,
    }
    if (id === '@jetlinks-web-core/utils/project-runtime') return { normalizeProjectRuntimePath: value => value }
    if (id === '@jetlinks-web-core/utils/consts') return { isSubApp: false }
    if (id.endsWith('/homeAgentCapabilities')) return { ...ai('homeAgentRegistry'), ...ai('homeAgentHandoff') }
    if (id === './useHomeAgentFeatureEntry') return { openHomeAgentFeatureEntry: () => { throw new Error('Unexpected UI entry') } }
    let base
    if (id.startsWith('.')) base = resolve(dirname(filename), id)
    else if (id.startsWith('@jetlinks-web-core/')) base = resolve(core, id.slice('@jetlinks-web-core/'.length))
    else if (id.startsWith('@device-manager-ui/')) base = resolve(device, id.slice('@device-manager-ui/'.length))
    else if (id.startsWith('@rule-engine-manager-ui/')) base = resolve(rule, id.slice('@rule-engine-manager-ui/'.length))
    else return require(id)
    return load(existsSync(`${base}.ts`) ? `${base}.ts`
      : existsSync(base) && statSync(base).isFile() ? base : resolve(base, 'index.ts'))
  }, exports, glob, vue.defineAsyncComponent)
  return exports
}
const ai = name => load(resolve(core, `layout/components/AiChat/${name}.ts`))
const providers = Object.fromEntries(['Domain', 'DashBoard', 'Instance', 'Product'].map(name => [name, load(resolve(device, `views/device/${name}/homeAgentProvider.ts`)).default]))
const menu = (code, path) => ({ code, routeName: code, name: code, title: code, path, breadcrumb: [], keywords: [] })

test('provider paths resolve only a unique visible menu and never a path-like title', () => {
  const anchor = 'flow-analysis/people/trends'
  const visible = menu('custom-report', '/' + anchor)
  const lookup = (menus, value = anchor) => ai('homeAgentContext').createHomeAgentContext({
    contextAdapter: { getMenus: () => menus },
  }).findMenu(value)?.code
  assert.equal(lookup([visible]), visible.code)
  assert.equal(lookup([visible], '#/' + anchor + '/'), visible.code)
  assert.equal(lookup([visible, menu('second', anchor + '/')]), undefined)
  assert.equal(lookup([visible, menu(anchor, '/other')]), anchor)
  assert.equal(lookup([visible, { ...menu('other', '/other'), routeName: anchor }]), 'other')
  assert.equal(lookup([{ ...menu('other', '/other'), title: anchor }]), undefined)
  assert.equal(lookup([]), undefined)
  assert.equal(lookup([menu('other', '/reports')], 'reports'), undefined)
  assert.equal(lookup([{ ...visible, title: 'Reports' }], 'Reports'), visible.code)
})

test('approved menu navigation rechecks the visible destination and waits for the router receipt', async t => {
  const { createRouter, createMemoryHistory } = require('vue-router')
  const target = menu('reports', '/reports/:id')
  const routes = createRouter({ history: createMemoryHistory(), routes: [
    { name: 'home', path: '/', component: {} },
    { name: target.code, path: target.path, component: {} },
    { name: 'other', path: '/other', component: {} },
  ] })
  await routes.push('/')
  const original = router.currentRoute
  router.currentRoute = routes.currentRoute
  t.mock.method(router, 'push', routes.push)
  let pushes = 0
  menuStore.siderMenus = [target]
  menuStore.routerPush = (name, options) => {
    pushes++
    return routes.push({ name, ...options })
  }
  const arrivals = []
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({
    onMenuOpened: () => arrivals.push(routes.currentRoute.value.fullPath),
  })
  assert.equal(runtime.parameters.openingStatement, '')
  assert.deepEqual(runtime.parameters.promptExamples, [])
  assert.deepEqual(runtime.parameters.suggestedPrompts, runtime.promptExamples)
  t.after(() => {
    runtime.dispose()
    menuStore.siderMenus = []
    delete menuStore.routerPush
    router.currentRoute = original
  })
  const args = { menuCode: target.code, params: { id: 'one' }, query: { view: 'table' } }
  const open = (visible, input = args) => runtime.handleClientToolCall({
    toolName: 'home_agent_open_menu',
    arguments: input,
    requestConfirmation: async () => {
      if (visible) menuStore.siderMenus = visible
      return { approved: true }
    },
  })
  const failed = result => {
    assert.equal(result.ok, false)
    assert.equal(result.menu, undefined)
    assert.notEqual(result.success, true)
    assert.notEqual(result.requestSatisfied, true)
  }
  for (const visible of [[], [{ ...target, routeName: 'other' }], [{ ...target, path: '/other' }]]) {
    menuStore.siderMenus = [target]
    failed(await open(visible))
    assert.equal(pushes, 0)
  }
  menuStore.siderMenus = [target]
  await routes.replace({ path: '/', query: { projectId: 'original' } })
  failed(await runtime.handleClientToolCall({
    toolName: 'home_agent_open_menu',
    arguments: args,
    requestConfirmation: async () => {
      await routes.replace({ path: '/', query: { projectId: 'another' } })
      return { approved: true }
    },
  }))
  assert.equal(routes.currentRoute.value.query.projectId, 'another')
  assert.equal(pushes, 0)
  await routes.replace('/')
  routes.onError(() => {})
  for (const guard of [
    () => false,
    () => '/other',
    () => '/reports/two',
    () => '/reports/two', // The same redirect now ends on the current route and returns a duplicate.
    () => { throw new Error('blocked') },
  ]) {
    const before = pushes
    const stop = routes.beforeEach(to => to.path === '/reports/one' ? guard() : true)
    failed(await open())
    stop()
    assert.equal(pushes, before + 1)
  }
  assert.deepEqual(arrivals, [])
  for (const alreadyThere of [false, true]) {
    assert.equal(routes.currentRoute.value.path === '/reports/one', alreadyThere)
    const result = await open([{ ...target, title: 'Updated label' }])
    assert.equal(routes.currentRoute.value.fullPath, '/reports/one?view=table')
    assert.equal(result.__clientToolOutputs.output0.ok, true)
    assert.equal(result.requestSatisfied, true)
    assert.deepEqual(arrivals, ['/reports/one?view=table'])
  }
  const deepLink = { title: 'Archive', path: '/other' }
  menuStore.siderMenus = [deepLink]
  const arrival = await open([{ ...deepLink }], { menuCode: '/other', query: { tab: 'all' } })
  assert.equal(routes.currentRoute.value.fullPath, '/other?tab=all')
  assert.equal(arrival.requestSatisfied, true)
  assert.deepEqual(arrivals, ['/reports/one?view=table', '/other?tab=all'])
})

test('a menu link resolves one real landing and does not transfer its permission to a different route', async t => {
  const { createRouter, createMemoryHistory } = require('vue-router')
  const routes = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: {} }, { name: 'reports', path: '/reports', component: {} },
    { name: 'other', path: '/other', component: {} },
  ] })
  await routes.push('/')
  const initial = router.currentRoute
  router.currentRoute = routes.currentRoute
  t.mock.method(router, 'resolve', routes.resolve)
  const push = t.mock.method(routes, 'push')
  t.mock.method(router, 'push', push)
  menuStore.routerPush = name => routes.push({ name })
  menuStore.siderMenus = [menu('reports', '/reports'), menu('other', '/other')]
  t.after(() => { router.currentRoute = initial; menuStore.siderMenus = []; delete menuStore.routerPush })
  let collapsed = 0
  const click = ai('homeAgentHandoff').createHomeAgentMarkdownLinkHandler({ onMenuOpened: () => { collapsed++ } })
  const event = { preventDefault() {} }
  click({ href: '#route=other&menu=reports', event })
  click({ href: '#/reports?action=import', event })
  await new Promise(setImmediate)
  click({ href: '#route=reports&query=' + encodeURIComponent(JSON.stringify({ action: 'create' })), event })
  await new Promise(setImmediate)
  assert.equal(push.mock.callCount(), 0)
  const stop = routes.beforeEach(() => false)
  click({ href: '#menu=reports', event })
  await new Promise(setImmediate)
  assert.equal(collapsed, 0)
  stop()
  click({ href: '#menu=reports', event })
  click({ href: '#menu=reports', event })
  await new Promise(setImmediate)
  assert.equal(push.mock.callCount(), 2)
  assert.equal(routes.currentRoute.value.name, 'reports')
  assert.equal(collapsed, 1)
  click({ href: '#menu=reports', event })
  await new Promise(setImmediate)
  assert.equal(collapsed, 1)
})

test('custom hosts keep synchronous menu navigation and recheck visibility only for the approved action', async t => {
  let menus = [menu('reports', '/reports')]
  const navigated = []
  const original = router.currentRoute.value
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({
    contextAdapter: {
      getMenus: () => menus,
      navigateToMenu: code => {
        navigated.push(code)
        router.currentRoute.value = { fullPath: '/' + code + '?visit=' + navigated.length }
        return true
      },
    },
    onMenuOpened: () => assert.fail('a synchronous request is not proof of arrival'),
  })
  t.after(() => { runtime.dispose(); router.currentRoute.value = original })
  assert.equal(runtime.getContext().navigateToMenu('reports'), true)
  const open = visible => runtime.handleClientToolCall({
    toolName: 'home_agent_open_menu', arguments: { menuCode: 'reports' },
    requestConfirmation: async () => { menus = visible; return { approved: true } },
  })
  assert.equal((await open(menus)).requestSatisfied, true)
  assert.equal((await open([])).ok, false)
  assert.deepEqual(navigated, ['reports', 'reports'])
})

test('catalog preserves capability metadata but offers one answer link for each destination', async t => {
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({
    contextAdapter: {
      getMenus: () => [menu('reports', '/reports')],
      navigateToMenu: () => assert.fail('lookup must leave the current page in place'),
    },
    extraCapabilities: [
      { id: 'list', name: 'Reports', menuCode: 'reports', metadata: { objectType: 'report' } },
      { id: 'saved', name: 'Saved reports', menuCode: 'reports', entry: { query: { tab: 'saved' } } },
    ],
  })
  t.after(runtime.dispose)
  const search = await runtime.handleClientToolCall({
    toolName: 'home_agent_search_capabilities', arguments: { keyword: 'reports' },
  })
  const items = search.__clientToolOutputs.output0
  assert.equal(items.filter(item => item.markdownLink?.endsWith('(#menu=reports)')).length, 1)
  assert.equal(items.filter(item => item.link === '#menu=reports').length, 1)
  assert.ok(items.some(item => item.markdownLink?.endsWith('(#feature=saved)')))
  assert.equal(items.find(item => item.id === 'list').discovery.arguments.objectType, 'report')
})

test('a same-name page click opens once and cannot approve additional parameters', async t => {
  const entries = ['operations', 'support'].map(name => ({
    ...menu(name, '/' + name), children: [{ ...menu(name + '-report', '/' + name + '/report'), title: 'Report' }],
  }))
  let visible = entries
  const visits = []
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({ contextAdapter: {
    getMenus: () => visible,
    navigateToMenu: code => { visits.push(code); return true },
  } })
  t.after(runtime.dispose)
  const open = (requestInput, requestConfirmation, args = {}) => runtime.handleClientToolCall({
    toolName: 'home_agent_open_menu', arguments: { menuCode: 'operations-report', ...args }, requestInput, requestConfirmation,
  })
  const selectSupport = async ({ editor, question, options }) => {
    assert.equal(editor, 'navigation')
    assert.equal(question, 'components.AiChat.homeAgent.tools.openMenu.chooseAndOpen')
    assert.deepEqual(options.map(item => item.title), ['operations / Report', 'support / Report'])
    assert.ok(options.every(item => !item.description))
    return { optionId: options[1].id }
  }
  const selectForConfirmation = ({ editor, question, options }) => {
    assert.equal(editor, undefined)
    assert.equal(question, 'components.AiChat.homeAgent.tools.openMenu.choose')
    return { optionId: options[1].id }
  }
  const unexpected = () => assert.fail('unexpected extra prompt')
  assert.equal(runtime.getContext().findMenu('Report'), undefined)
  assert.equal((await open(undefined, unexpected)).effectState, 'not-started')
  const cancelled = await open(async () => ({}), unexpected)
  assert.equal(cancelled.cancelledByUser, true)
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(cancelled.code, 'client_tool.input_cancelled')
  assert.equal(cancelled.effectState, 'not-started')
  assert.equal(cancelled.retryable, false)
  assert.equal(cancelled.rejected, undefined)
  assert.equal((await open(async () => ({ optionId: 'unknown' }), unexpected)).success, false)
  assert.equal((await open(async () => ({ optionId: 'support-report', searchText: 'other' }), unexpected)).success, false)
  assert.equal((await open(async request => {
    visible = [entries[0]]
    return selectSupport(request)
  }, unexpected)).success, false)
  assert.equal((await open(unexpected, unexpected, { menuCode: 'support-report' })).success, false)
  assert.deepEqual(visits, [])
  visible = entries
  assert.equal((await open(selectSupport, unexpected, { menuCode: 'Report', query: {} })).requestSatisfied, true)
  assert.deepEqual(visits, ['support-report'])

  const query = { menuCode: 'Report', query: { tab: 'all' } }
  assert.equal((await open(selectForConfirmation, () => ({ approved: false }), query)).rejected, true)
  assert.equal((await open(selectForConfirmation, () => {
    visible = [entries[0]]
    return { approved: true }
  }, query)).ok, false)
  assert.deepEqual(visits, ['support-report'])
  visible = entries
  const result = await open(selectForConfirmation, request => {
    assert.equal(request.allowArgumentEdits, false)
    assert.equal(request.arguments.menuCode, 'support-report')
    request.arguments.menuCode = 'operations-report'
    return { approved: true, arguments: { menuCode: 'operations-report' } }
  }, { params: { id: 'one' } })
  assert.equal(result.requestSatisfied, true)
  assert.deepEqual(visits, ['support-report', 'support-report'])
})

test('same-name menu navigation reuses a verified visible path but never a model guess', async t => {
  const entries = ['Analytics', 'Operations'].map((title, index) => ({
    ...menu('team-' + index, '/team/' + index), title,
    children: [{ ...menu('log-' + index, '/team/' + index + '/log'), title: 'Log' }],
  }))
  let visible = entries
  const visits = []
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({ contextAdapter: {
    getMenus: () => visible,
    navigateToMenu: code => { visits.push(code); return true },
  } })
  t.after(runtime.dispose)
  const search = await runtime.handleClientToolCall({
    toolName: 'home_agent_search_capabilities', arguments: { keyword: 'Log', kind: 'menu' },
  })
  assert.equal(search.summary.scope, 'components.AiChat.homeAgent.tools.search.sameName')
  const links = search.__clientToolOutputs.output0.map(item => item.markdownLink)
  assert.ok(links.includes('[Operations / Log](#menu=log-1)'))
  const limited = await runtime.handleClientToolCall({
    toolName: 'home_agent_search_capabilities', arguments: { keyword: 'Log', kind: 'menu', limit: 1 },
  })
  assert.equal(limited.summary.returnedCount, 1)
  assert.equal(limited.summary.scope, search.summary.scope)
  assert.deepEqual(visits, [])
  const noInput = () => assert.fail('the visible path was already selected')
  const noConfirm = () => assert.fail('a cancelled or invalid choice must not reach confirmation')
  const open = (executionContext, requestConfirmation, menuCode = 'log-1', requestInput = noInput) => (
    runtime.handleClientToolCall({
      toolName: 'home_agent_open_menu', arguments: { menuCode }, executionContext, requestInput, requestConfirmation,
    })
  )
  const choice = {
    version: 'user-input-resolution/v1', interactionId: 'choice', requirementFingerprint: 'bound',
    toolCallId: 'selection', optionId: 'log-1', optionTitle: 'Operations / Log',
  }
  const reject = request => {
    assert.equal(request.arguments.menuCode, 'log-1')
    return { approved: false }
  }
  assert.equal((await open({ userInputResolution: choice }, reject)).rejected, true)
  assert.equal((await open({ userMessage: 'Operations / Log' }, reject, 'Log')).rejected, true)
  assert.equal((await open({ userMessage: 'Operations / Log' }, reject, 'Operations / Log')).rejected, true)
  for (const execution of [
    { userMessage: 'Log' }, { userMessage: 'log-1' }, { userMessage: 'Analytics / Log' },
    { userMessage: 'Do not open Operations / Log' }, { userMessage: 'Operations' },
    { userInputResolution: { ...choice, optionId: 'log-0' } },
    { userInputResolution: { ...choice, executionToolCallId: 'older' }, logicalToolCallId: 'current' },
  ]) assert.equal((await open(execution, noConfirm, 'log-1', () => ({}))).cancelledByUser, true)
  assert.deepEqual(visits, [])
  assert.equal((await open({ userMessage: 'Operations / Log' }, () => {
    visible = entries.slice(0, 1)
    return { approved: true }
  })).ok, false)
  assert.deepEqual(visits, [])
  visible = entries
  assert.equal((await open({ userMessage: 'Operations / Log' }, () => ({ approved: true }))).requestSatisfied, true)
  assert.deepEqual(visits, ['log-1'])
})

const context = menus => ({
  currentRoute: router.currentRoute.value, menus, capabilities: [],
  findMenu: value => menus.find(item => item.code === value || item.path === value),
  navigateToMenu: () => { throw new Error('Unexpected navigation') },
  navigateToRoute: () => { throw new Error('Unexpected navigation') },
})
const toolsFor = ctx => Object.values(providers).flatMap(provider => provider.getClientTools(ctx))
const toolIds = ctx => toolsFor(ctx).map(tool => tool.id).sort()
const invoke = (tool, ctx, args = {}) => tool.execute(args, ctx, { id: `test-${tool.id}`, toolName: tool.id })

test('page help resolves only a named visible field and expires on permission, route or component changes', async t => {
  const { useAgentPageFields } = ai('useAgentPageFields')
  const tool = ai('homeAgentBaseTools').createHomeAgentBaseTools().find(item => item.id === 'home_agent_get_context')
  const route = vue.reactive({ path: '/settings', fullPath: '/settings?token=private#details' })
  const ctx = { ...context([menu('settings', route.path)]), currentRoute: route }
  const field = { section: 'General', name: 'Mode', description: 'Choose the update mode', options: ['Live'], value: 'private' }
  let fields = [field, { ...field, section: 'Preview' }]
  const renderer = vue.createRenderer({ createComment: () => ({}), insert() {}, remove() {} })
  const app = renderer.createApp({ setup() {
    useAgentPageFields('settings', () => fields)
    return () => null
  } })
  app.provide(require('vue-router').routeLocationKey, route)
  app.mount({})
  const read = async args => {
    const receipt = await invoke(tool, ctx, args)
    const page = receipt.__clientToolOutputs.output0
    assert.equal(receipt.requestSatisfied, true)
    assert.equal(receipt.exhaustive, false)
    assert.equal(receipt.evidence.supportsAbsenceClaim, false)
    assert.equal(receipt.summary.scope, page.pageFields.length
      ? 'components.AiChat.homeAgent.tools.context.helpScope'
      : 'components.AiChat.homeAgent.tools.context.noHelp')
    return page
  }
  permissions.add('settings:view')
  t.after(() => permissions.delete('settings:view'))
  const labels = fields.map(({ name, section }) => ({ name, section }))
  assert.deepEqual((await read()).pageFields, labels)
  assert.deepEqual((await read({ field: 'Mode' })).pageFields, labels)
  assert.deepEqual((await read({ field: 'Unknown' })).pageFields, [])
  assert.deepEqual((await read({ field: 'Mode', section: 'Other' })).pageFields, [])
  assert.deepEqual((await read({ section: 'Preview' })).pageFields, [labels[1]])
  const result = await read({ field: 'Mode', section: 'General' })
  assert.equal(result.pageFields[0].description, field.description)
  assert.doesNotMatch(JSON.stringify(result), /private/)
  fields = fields.slice(1)
  assert.equal((await read({ field: 'Mode' })).pageFields[0].section, 'Preview')
  permissions.delete('settings:view')
  assert.deepEqual((await read({ field: 'Mode' })).pageFields, [])
  permissions.add('settings:view')
  route.path = '/other'
  assert.deepEqual((await read()).pageFields, [])
  route.path = '/settings'
  ctx.menus = []
  assert.deepEqual((await read()).pageFields, [])
  ctx.menus = [menu('settings', route.path)]
  app.unmount()
  assert.deepEqual((await read()).pageFields, [])
})

test('the conversation receives the page path without private route parameters', t => {
  const original = router.currentRoute
  const fullPath = '/preferences?token=private#details'
  router.currentRoute = vue.ref({ name: 'preferences', path: '/preferences', fullPath })
  t.after(() => { router.currentRoute = original })
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime()
  t.after(runtime.dispose)
  assert.equal(runtime.parameters.currentRoute.fullPath, '/preferences')
  assert.equal(runtime.getContext().currentRoute.fullPath, fullPath)
  assert.equal(router.currentRoute.value.fullPath, fullPath)
})


test('saved page facts are opt-in, unique and discarded if the page changes during readback', async t => {
  const registry = ai('homeAgentRegistry').homeAgentCapabilityRegistry
  const tool = ai('homeAgentBaseTools').createHomeAgentBaseTools().find(item => item.id === 'home_agent_get_context')
  const read = async args => (await invoke(tool, context([]), args)).__clientToolOutputs.output0
  let calls = 0
  const release = registry.register({ id: 'record', getPageFacts: async () => {
    calls++
    return { enabled: false, count: 0, delivered: null }
  } }, 'page')
  t.after(release)
  assert.equal((await read()).pageFacts, undefined)
  assert.equal(calls, 0)
  const facts = { includeFacts: true }
  assert.deepEqual((await read(facts)).pageFacts, { enabled: false, count: 0, delivered: null })
  const remove = registry.register({ id: 'other', getPageFacts: async () => ({ enabled: true }) }, 'page')
  t.after(remove)
  assert.equal((await read(facts)).pageFacts, null)
  assert.equal(calls, 1)
  remove()
  const pending = read(facts)
  release()
  assert.equal((await pending).pageFacts, null)
  assert.equal((await read(facts)).pageFacts, null)
})

test('capability lookup distinguishes displayed candidates from all matches without changing the lookup output', async () => {
  const tool = ai('homeAgentBaseTools').createHomeAgentBaseTools().find(tool => tool.id === 'home_agent_search_capabilities')
  const ctx = context([])
  ctx.capabilities = ['north', 'south'].map(id => ({ id, name: id, kind: 'menu', menuCode: id }))
  for (const [args, matches, returned] of [[{ limit: 1 }, 2, 1], [{ limit: 2 }, 2, 2], [{ keyword: 'absent' }, 0, 0]]) {
    const result = await invoke(tool, ctx, args)
    assert.equal(result.__clientToolOutputs.output0.length, returned)
    assert.equal(result.summary.matchedCount, matches)
    assert.equal(result.summary.returnedCount, returned)
    assert.equal(result.requestSatisfied, true)
    assert.equal(result.exhaustive, returned === matches)
    assert.equal(result.displayTruncated, returned < matches)
    assert.equal(result.evidence.supportsAbsenceClaim, false)
  }
})

test('catalog category filters entries independently of object discovery and executable tools', async () => {
  const tool = ai('homeAgentBaseTools').createHomeAgentBaseTools().find(item => item.id === 'home_agent_search_capabilities')
  const ctx = context([])
  ctx.capabilities = [
    { id: 'assets:records', name: 'Assets', kind: 'feature', metadata: { objectType: 'asset' } },
    { id: 'assets:summary', name: 'Assets', kind: 'feature' },
    { id: 'other:read', name: 'Other', kind: 'tool' },
  ]
  const exact = await invoke(tool, ctx, { keyword: 'Assets', kind: 'tool' })
  assert.deepEqual(exact.__clientToolOutputs.output0, [])
  const all = await invoke(tool, ctx, { keyword: 'Assets' })
  const items = Object.fromEntries(all.__clientToolOutputs.output0.map(item => [item.id, item]))
  assert.deepEqual(Object.keys(items).sort(), ['assets:records', 'assets:summary'])
  assert.deepEqual(items['assets:records'].discovery, {
    tool: 'object_describe', arguments: { section: 'members', objectType: 'asset' },
  })
  assert.equal(items['assets:summary'].discovery, undefined)
})

test('authorized direct and lazy tools retain their identity, labels and explicit skill bindings', t => {
  const registry = ai('homeAgentRegistry').homeAgentCapabilityRegistry
  const { createHomeAgentRuntime } = ai('homeAgentRuntime')
  const { defineAiClientToolFactory } = ai('clientTools')
  const { createAiClientToolCatalogSnapshot } = ai('clientToolCatalog')
  let reads = 0
  let builds = 0
  const schema = { type: 'object', required: ['key'] }
  const direct = Object.freeze({
    id: 'read_direct', displayName: '读取物品', inputs: [{ id: 'key', valueType: 'string' }], parameterSchema: schema,
    expands: Object.freeze({ cacheableWithinTurn: true }), execute: () => ({}),
  })
  const lazy = Object.freeze({ id: 'read_lazy', execute: () => ({}) })
  const factory = Object.freeze(defineAiClientToolFactory(lazy.id, () => { builds += 1; return lazy }))
  const unregister = registry.register({
    id: 'first',
    getCapabilities() {
      reads += 1
      return [{ id: 'one', name: 'One', menuCode: 'allowed' }]
    },
    getClientTools: ctx => ctx.findMenu('allowed') ? [direct, factory] : [],
    getWorkflowGuides: () => [{ id: 'guide', instructions: 'existing workflow' }],
    getSkillBindings: () => [{ bindingId: 'selected' }],
  })
  const unregisterOther = registry.register({
    id: 'second',
    getClientTools: () => [{ id: 'other_read', displayName: 'invalid\nlabel', execute: () => ({}) }],
    getSkillBindings: () => [{ bindingId: 'selected' }, { bindingId: 'second-binding' }],
  })
  const home = createHomeAgentRuntime({
    contextAdapter: { getMenus: () => [menu('allowed', '/allowed')] },
    extraTools: [{ id: 'extra_read', execute: () => ({}) }],
  })
  t.after(() => { home.dispose(); unregisterOther(); unregister() })
  assert.equal(reads, 1)
  assert.equal(builds, 1)
  const wire = createAiClientToolCatalogSnapshot(home.clientTools).wireDefinitions
  const tool = id => wire.find(entry => entry.id === id)
  assert.ok(wire.every(entry => !entry.expands?.['x-ai-skill']))
  assert.equal(tool('other_read').name, 'other_read')
  assert.ok(tool('home_agent_open_menu') && tool('extra_read'))
  assert.equal(tool('read_direct').name, '读取物品')
  assert.equal(tool('read_lazy').name, 'read_lazy')
  assert.equal(tool('read_direct').expands.cacheableWithinTurn, true)
  assert.deepEqual(tool('read_direct').expands._schema, schema)
  assert.deepEqual(tool('read_direct').inputs.map(input => input.id), ['key'])
  assert.deepEqual(home.skillBindings, [{ bindingId: 'selected' }, { bindingId: 'second-binding' }])
  assert.deepEqual(home.parameters.workflowGuides, [{ id: 'guide', instructions: 'existing workflow' }])
  assert.deepEqual(direct.expands, { cacheableWithinTurn: true })
  assert.equal(lazy.expands, undefined)
})

test('label changes preserve execution identity and menu revocation retires the authorized tool', async t => {
  let label = '查看报告'
  let menus = [menu('first', '/first'), menu('second', '/second')]
  let reads = 0
  const unregister = ai('homeAgentRegistry').homeAgentCapabilityRegistry.register({
    id: 'reports',
    getCapabilities() {
      reads += 1
      return ['first', 'second'].map(id => ({ id, name: id, menuCode: id, metadata: { objectType: id } }))
    },
    getClientTools: ctx => ctx.menus.length ? [{ id: 'read_report', displayName: label, execute: () => ({}) }] : [],
  })
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({
    contextAdapter: { getMenus: () => menus },
  })
  t.after(() => { runtime.dispose(); unregister() })
  const report = () => runtime.clientTools.find(entry => entry.id === 'read_report')
  const signal = report()._meta.executionSignal
  const version = runtime.clientToolsVersion
  assert.equal(report().displayName, '查看报告')
  assert.deepEqual(runtime.skillBindings, [])
  runtime.refreshContext()
  assert.equal(reads, 2)
  assert.equal(runtime.clientToolsVersion, version)
  assert.equal(report()._meta.executionSignal, signal)
  label = 'Read report'
  runtime.refreshContext()
  assert.equal(runtime.clientToolsVersion, version + 1)
  assert.equal(report()._meta.executionSignal, signal)
  assert.equal(signal.aborted, false)
  menus = menus.slice(1)
  runtime.refreshContext()
  assert.equal(reads, 4)
  assert.equal(report()._meta.executionSignal, signal)
  assert.equal(report().displayName, 'Read report')
  menus = []
  runtime.refreshContext()
  assert.equal(report(), undefined)
  assert.equal(signal.aborted, true)
  await assert.rejects(runtime.handleClientToolCall({ toolName: 'read_report' }), /Unsupported client tool/)
  menus = [menu('first', '/first')]
  runtime.refreshContext()
  assert.notEqual(report()._meta.executionSignal, signal)
  unregister()
  assert.equal(report(), undefined)
  assert.deepEqual(runtime.skillBindings, [])
})

const entries = [
  menu('iot-user-device-list', '/resources/devices/list'),
  menu('iot-user/device/list', '/iot-user/device/list'),
  menu('device/Instance', '/iot/device/Instance'),
]
const product = menu('device/Product', '/resources/devices/products')
for (const entry of entries) navigationRoutes.set(`${entry.code}/Detail`, `${entry.path}/${entry.code === 'device/Instance' ? 'detail' : 'Detail'}/:id`)

test('home exposes only authorized device, product and alarm member discovery and tools', t => {
  const registry = ai('homeAgentRegistry').homeAgentCapabilityRegistry
  const { compactHomeAgentCapability } = ai('homeAgentCatalog')
  const { createAiClientToolCatalogSnapshot } = ai('clientToolCatalog')
  const alarm = load(resolve(rule, 'views/DashBoard/homeAgentProvider.ts')).default
  const guidance = load(resolve(device, 'agentCapabilities/deviceGuidance/homeAgentProvider.ts')).default
  const unregister = [...Object.values(providers), alarm, guidance].map(provider => registry.register(provider))
  let menus = [entries[0], product, menu('rule-engine/DashBoard', '/alarms/dashboard')]
  const runtime = ai('homeAgentRuntime').createHomeAgentRuntime({
    contextAdapter: { getMenus: () => menus },
  })
  t.after(() => { runtime.dispose(); unregister.forEach(release => release()) })
  const discovered = () => Object.fromEntries(runtime.getContext().capabilities
    .map(compactHomeAgentCapability)
    .filter(item => item.discovery)
    .map(item => [item.id, item.discovery.arguments.objectType]))
  const toolIds = () => new Set(createAiClientToolCatalogSnapshot(runtime.clientTools).wireDefinitions.map(tool => tool.id))
  const deviceTypes = {
    'device-instance:search': 'device', 'device-domain:device-model': 'device', 'device-domain:device-history': 'device',
  }
  const productTypes = { 'device-product:search': 'product', 'device-domain:product-model': 'product' }
  assert.deepEqual(discovered(), { ...deviceTypes, ...productTypes, 'alarm-dashboard:records': 'alarmRecord' })
  const all = toolIds()
  for (const id of ['device_instance_search', 'device_product_search', 'device_model_get', 'device_dashboard_get_device_stats', 'alarm_dashboard_query_records']) {
    assert.ok(all.has(id), id)
  }
  assert.deepEqual(runtime.skillBindings, [])

  for (const [entry, expected, absentTool] of [
    [product, productTypes, 'device_instance_search'],
    [entries[0], deviceTypes, 'device_product_search'],
  ]) {
    menus = [entry]
    runtime.refreshContext()
    assert.deepEqual(discovered(), expected)
    const current = toolIds()
    assert.ok(current.has('device_model_get'))
    assert.equal(current.has(absentTool), false)
    assert.equal(current.has('alarm_dashboard_query_records'), false)
  }
  menus = []
  runtime.refreshContext()
  assert.deepEqual(discovered(), {})
  assert.equal(toolIds().has('device_model_get'), false)
})

for (const entry of entries) {
  test(`${entry.code}: query, history and statistics are available and links use the authorized entry`, async () => {
    const ctx = context([entry, product])
    const ids = toolIds(ctx)
    for (const id of ['device_instance_search', 'device_model_get', 'device_property_raw_records', 'device_dashboard_get_overview', 'device_dashboard_analyze_message_aggregation']) assert.ok(ids.includes(id), id)
    for (const name of ['Domain', 'Instance', 'DashBoard']) {
      const capabilities = providers[name].getCapabilities(ctx).filter(item => item.id !== 'device-domain:product-model')
      assert.ok(capabilities.length)
      assert.ok(capabilities.every(item => item.menuCode === entry.code && item.path === entry.path))
    }
    calls = []
    respond = () => ({ total: 1, data: [{ id: 'device-1', name: 'Device' }] })
    const result = await invoke(toolsFor(ctx).find(tool => tool.id === 'device_instance_search'), ctx)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/device/instance/_directory')
    assert.equal(calls[0].data.context, undefined)
    assert.equal(result.summary.menu.path, entry.path)
    assert.equal(result.summary.menu.code, entry.code)
    const item = result.__clientToolOutputs.output1[0]
    const { detailLink, detailRoute, ...facts } = item
    assert.deepEqual(result.summary.items, [facts])
    assert.ok(facts.markdownLink.endsWith(`](${detailLink})`))
    assert.ok(detailRoute)
    const link = new URLSearchParams(item.detailLink.slice(1))
    assert.equal(link.get('menu'), entry.code)
    assert.equal(link.get('route'), `${entry.code}/Detail`)
    assert.equal(item.detailRoute.routeName, `${entry.code}/Detail`)
  })
}

test('product-only and shared-home-only accounts do not gain device queries', () => {
  assert.deepEqual(toolIds(context([product])), ['device_metadata_search', 'device_model_get', 'device_product_search'])
  assert.deepEqual(toolIds(context([menu('resources/Dashboard', '/resources/dashboard')])), [])
})

test('device-only accounts keep device statistics without product queries or overview', async () => {
  const ctx = context([entries[0]])
  const tools = toolsFor(ctx)
  assert.equal(tools.some(tool => ['device_product_search', 'device_dashboard_get_product_stats', 'device_dashboard_get_overview'].includes(tool.id)), false)
  assert.equal(providers.DashBoard.getCapabilities(ctx).some(item => ['device-dashboard:overview', 'device-dashboard:product-stats'].includes(item.id)), false)
  calls = []
  respond = () => [{ state: 'offline', total: 2 }, { state: 'online', total: 1 }]
  const result = await invoke(tools.find(tool => tool.id === 'device_dashboard_get_device_stats'), ctx)
  assert.deepEqual(result.summary.device, { total: 3, online: 1, nonOnline: 2, offline: 2, disabled: 0, onlineRate: 33.33 })
  assert.deepEqual(calls.map(call => [call.method, call.url]), [['post', '/device/instance/_aggregation']])
  assert.deepEqual(calls[0].data.groupBy, [{ column: 'state' }])
  assert.deepEqual(calls[0].data.columns, [{ column: 'id', alias: 'total', aggregation: 'COUNT' }])
})

test('retained statistics and search definitions reject revoked menu permissions before HTTP', async () => {
  const tools = toolsFor(context([entries[0], product]))
  calls = []
  for (const tool of tools.filter(tool => tool.id.startsWith('device_dashboard_'))) await assert.rejects(async () => invoke(tool, context([])))
  const search = tools.find(tool => tool.id === 'device_instance_search')
  assert.equal((await invoke(search, context([]))).success, false)
  assert.equal(calls.length, 0)
})

test('legacy dashboard permission continues to provide its five statistics tools', () => {
  assert.equal(providers.DashBoard.getClientTools(context([menu('device/DashBoard', '/iot/device/DashBoard')])).length, 5)
})

test('dashboard trends distinguish bucket count from message quantity and publish reusable records', async () => {
  const ctx = context([entries[0]])
  for (const id of ['device_dashboard_analyze_message_aggregation', 'device_dashboard_get_online_trend']) {
    const tool = toolsFor(ctx).find(candidate => candidate.id === id)
    respond = (url, data) => data.slice(0, 1).flatMap(query => [
      { group: query.group, data: { timeString: '2026-11-02 10:00:00', value: 1000 } },
      { group: query.group, data: { timeString: '2026-11-02 09:00:00', value: 7 } },
    ])
    const result = await invoke(tool, ctx, { timeRange: 'custom', startTime: '2026-11-02 09:00:00', endTime: '2026-11-02 11:00:00' })
    assert.equal(result.success, true)
    assert.equal(result.complete, true)
    assert.equal(result.evidence.cardinality.kind, 'aggregate-series')
    assert.equal(result.evidence.cardinality.bucketCount, 2)
    assert.equal(result.evidence.cardinality.measurementCount, 2)
    const binding = result.outputBindings[0]
    assert.equal(binding.recordPath, '$')
    assert.equal(binding.recordCount, 2)
    assert.ok(binding.fields.some(field => field.name === 'value' && field.role === 'measure'))
    assert.equal(binding.ordering.keys[0].field, 'timestamp')
    assert.deepEqual(binding.requestedRange, {
      start: new Date('2026-11-02 09:00:00').getTime(), end: new Date('2026-11-02 11:00:00').getTime(),
    })
    assert.ok(binding.fields.some(field => field.name === 'timestamp' && field.role === 'temporal_dimension' && field.encoding === 'epoch-millis'))
    const rows = result.__clientToolOutputs.output0
    assert.deepEqual(Object.keys(rows[0]).sort(), ['timestamp', 'value'])
    assert.deepEqual(rows.map(row => row.value), [7, 1000])
    assert.equal(result.summary.series, undefined)
    if (id.includes('message')) assert.equal(result.summary.total, 1007)
    respond = () => []
    const empty = await invoke(tool, ctx, { timeRange: 'today' })
    assert.equal(empty.success, true)
    assert.equal(empty.evidence.cardinality.bucketCount, 0)
    assert.deepEqual(empty.__clientToolOutputs.output0, [])
  }
})

test('dashboard declares the shared time alternatives and rejects invalid ranges before HTTP', async () => {
  const ctx = context([entries[0]])
  for (const tool of toolsFor(ctx).filter(tool => ['device_dashboard_get_online_trend', 'device_dashboard_analyze_message_aggregation'].includes(tool.id))) {
    const wire = ai('clientToolRouting').toAiClientToolSessionDefinition(tool)
    assert.deepEqual(wire.inputs.map(input => input.id), ['timeRange', 'startTime', 'endTime'])
    assert.equal(wire.expands._schema.oneOf.length, 2)
    for (const args of [
      { from: '2026-10-01 00:00:00' }, { to: '2026-10-01 00:00:00' },
      { shortcut: 'yesterday' }, { timeRange: 'yesterday' },
      { timeRange: 'custom', startTime: '2026-11-01 00:00:00' },
      { timeRange: 'today', startTime: '2026-11-01 00:00:00', endTime: '2026-11-02 00:00:00' },
      { timeRange: 'custom', startTime: 'bad', endTime: '2026-11-02 00:00:00' },
      { timeRange: 'custom', startTime: '2026-11-02 00:00:00', endTime: '2026-11-01 00:00:00' },
      { timeRange: 'custom', startTime: '2026-01-01 00:00:00', endTime: '2026-11-01 00:00:00' },
    ]) {
      calls = []
      await assert.rejects(async () => invoke(tool, ctx, args), error => error.code?.startsWith('TIME_RANGE_'))
      assert.equal(calls.length, 0)
    }
  }
})

test('home catalog has no legacy tools and trend measures distinguish online counts from message quantities', async () => {
  const ctx = context([entries[0], product])
  const tools = toolsFor(ctx)
  const report = ai('clientToolCatalog').createAiClientToolCatalogReport(tools, { requireRouting: true, requireResultBindings: true })
  assert.deepEqual(report.issues, [])
  assert.ok(report.tools.every(tool => tool.authoringStatus === 'facade'))
  respond = (url, data) => [{ group: data[0].group, data: { timeString: '2026-11-02 09:00:00', value: 7 } }]
  for (const [id, measure, aggregation] of [
    ['device_dashboard_get_online_trend', 'online_devices', 'avg'],
    ['device_dashboard_analyze_message_aggregation', 'uplink_messages', 'sum'],
  ]) {
    const result = await invoke(tools.find(tool => tool.id === id), ctx, { timeRange: 'today' })
    const field = result.outputBindings[0].fields.find(field => field.role === 'measure')
    assert.deepEqual(result.outputBindings[0].fields.map(field => field.name), ['timestamp', 'value'])
    assert.equal(field.measure, measure)
    assert.equal(field.aggregation, aggregation)
    assert.equal(field.unit, 'count')
    assert.ok(field.label && field.unitLabel)
  }
})

test('all canonical presets and valid legacy parameters retain bounded query and evidence ranges', async () => {
  const ctx = context([entries[0]])
  const tool = toolsFor(ctx).find(tool => tool.id === 'device_dashboard_analyze_message_aggregation')
  respond = () => []
  for (const args of [
    {}, ...['today', '24h', '7d', '30d'].map(timeRange => ({ timeRange })),
    ...['day', 'week', 'month'].map(shortcut => ({ shortcut })),
    { from: '2026-11-01 00:00:00', to: '2026-11-02 00:00:00' },
    { timeRange: { from: '2026-11-01 00:00:00', to: '2026-11-02 00:00:00' } },
  ]) {
    calls = []
    const result = await invoke(tool, ctx, args)
    const range = result.outputBindings[0].requestedRange
    assert.equal(result.complete, true)
    assert.equal(typeof range.start, 'number')
    assert.ok(range.end > range.start)
    assert.equal(calls[0].data[0].params.from, range.start)
    assert.equal(calls[0].data[0].params.to, range.end)
  }
})

test('device and product searches publish records, IDs and truthful pagination for first, last and empty pages', async () => {
  const ctx = context([entries[0], product])
  for (const [id, recordName] of [['device_instance_search', 'device-records'], ['device_product_search', 'product-records']]) {
    const tool = toolsFor(ctx).find(tool => tool.id === id)
    for (const page of [
      { total: 3, pageIndex: 0, data: [{ id: 'one' }, { id: 'two' }], complete: true, exhaustive: false },
      { total: 3, pageIndex: 1, data: [{ id: 'three' }], complete: true, exhaustive: false },
      { total: 0, pageIndex: 0, data: [], complete: true, exhaustive: true },
    ]) {
      respond = () => page
      const result = await invoke(tool, ctx, { limit: 2, pageIndex: page.pageIndex })
      assert.equal(result.complete, page.complete)
      assert.equal(result.exhaustive, page.exhaustive)
      assert.equal(result.evidence.cardinality.totalCount, page.total)
      assert.equal(result.evidence.cardinality.returnedCount, page.data.length)
      const records = result.outputBindings.find(binding => binding.name === recordName)
      assert.equal(records.recordCount, page.data.length)
      assert.equal(records.totalCount, page.total)
      assert.equal(records.requestSatisfied, true)
      assert.equal(records.exhaustive, page.exhaustive)
      assert.equal(result.outputBindings.find(binding => binding.name !== recordName).totalCount, undefined)
      assert.deepEqual(result.__clientToolOutputs.output0, page.data.map(item => item.id))
      const more = (page.pageIndex + 1) * 2 < page.total
      assert.equal(result.evidence.facts.hasMore, more)
      assert.equal(result.summary.nextPage, more ? 1 : undefined)
      const rows = result.__clientToolOutputs.output1
      const type = id === 'device_instance_search' ? 'device' : 'product'
      assert.deepEqual(rows.map(row => row.reference), page.data.map(({ id }) => ({ type, id })))
      assert.ok(rows.every(row => row.markdownLink && row.detailRoute))
      assert.ok(result.summary.items.every(row => !row.detailRoute && !row.detailLink))
    }
  }
})

test('organization ambiguity cannot become a proven empty device population', async () => {
  const orgMenu = menu('system/Department', '/system/Department')
  const ctx = context([entries[0], orgMenu])
  const tool = toolsFor(ctx).find(tool => tool.id === 'device_instance_search')
  respond = () => ({ total: 2, data: [{ id: 'org-a', name: 'Factory A' }, { id: 'org-b', name: 'Factory B' }] })
  const result = await invoke(tool, ctx, { organizationKeyword: 'Factory' })
  assert.equal(result.complete, false)
  assert.equal(result.exhaustive, false)
  assert.equal(result.summary.needsOrganizationSelection, true)
  assert.equal(result.summary.organizationCandidates.length, 2)
  assert.equal(result.evidence.supportsAbsenceClaim, false)
  respond = () => ({ total: 0, data: [] })
  const unresolved = await invoke(tool, ctx, { organizationKeyword: 'Unknown' })
  assert.equal(unresolved.requestSatisfied, false)
  assert.equal(unresolved.summary.needsOrganizationSelection, true)
  assert.equal(unresolved.evidence.totalCount, undefined)
  assert.equal(unresolved.evidence.supportsAbsenceClaim, false)
})

test('general query and detail navigation follow all authorized menu aliases and reject revoked access', async () => {
  const query = load(resolve(device, 'agentCapabilities/deviceAnalysis/deviceQuery.service.ts')).deviceQueryService
  const navigation = load(resolve(device, 'agentCapabilities/deviceAnalysis/deviceNavigation.service.ts')).deviceNavigationService
  for (const entry of entries) {
    const ctx = context([entry])
    respond = () => ({ total: 1, data: [{ id: 'device/a', name: 'Device' }] })
    const result = await query.search({}, ctx)
    const path = `${entry.path}/${entry.code === 'device/Instance' ? 'detail' : 'Detail'}/device%2Fa`
    assert.equal(result.navigation[0].menuCode, entry.code)
    assert.equal(result.navigation[0].path, path)
    const opened = await navigation.openDetail({ deviceId: 'device/a', tab: 'data' }, ctx)
    assert.deepEqual(calls.at(-2).data.terms, [{ column: 'id', termType: 'eq', value: 'device/a' }])
    assert.equal(opened.navigation[0].menuCode, entry.code)
    assert.equal(opened.navigation[0].path, `${path}?tab=data`)
    assert.equal(calls.at(-1).path, `${path}?tab=data`)
  }
  calls = []
  assert.equal((await query.search({}, context([]))).failureDisposition, 'permission/user')
  assert.equal((await navigation.openDetail({ deviceId: 'device' }, context([]))).failureDisposition, 'permission/user')
  assert.equal(calls.length, 0)
})

test('menu selection preserves known path aliases and prefers the active nested entry', () => {
  const resolver = load(resolve(device, 'agentCapabilities/deviceMenus.ts'))
  const pathEntry = menu('runtime-device-list', '/resources/devices/list')
  assert.equal(resolver.findDeviceAgentMenu(context([pathEntry]), 'instance'), pathEntry)
  const nested = menu('iot-user/device/list', '/resources/devices/list/device')
  const ctx = context([entries[0], nested])
  ctx.currentRoute = { path: '/resources/devices/list/device/Detail/one' }
  assert.equal(resolver.findDeviceAgentMenu(ctx, 'instance'), nested)
})

test('home and general navigation reuse registered device types, route parameters and real paths', async () => {
  const registry = load(resolve(core, 'utils/module-registry.ts')).moduleRegistry
  const query = load(resolve(device, 'agentCapabilities/deviceAnalysis/deviceQuery.service.ts')).deviceQueryService
  const navigation = load(resolve(device, 'agentCapabilities/deviceAnalysis/deviceNavigation.service.ts')).deviceNavigationService
  const routeName = 'type-test/NodeDetail'
  const ctx = context([entries[0]])
  const record = { id: 'node/a', name: 'Node', accessProvider: 'registered-node' }
  navigationRoutes.set(routeName, '/registered/nodes/:nodeId')
  registry.register('navigation-type-test', { deviceListProviders: { node: {
    id: 'node', menuCode: entries[0].code,
    matches: value => value.accessProvider === 'registered-node',
    detailRoute: routeName, detailParam: 'nodeId',
  } } })
  try {
    respond = () => ({ total: 1, data: [record] })
    const home = await invoke(toolsFor(ctx).find(tool => tool.id === 'device_instance_search'), ctx)
    const item = home.__clientToolOutputs.output1[0]
    assert.equal(item.detailRoute.routeName, routeName)
    assert.deepEqual(item.detailRoute.params, { nodeId: record.id })
    assert.deepEqual(item.detailRoute.query, { type: 'node' })
    assert.equal(home.summary.items[0].markdownLink, item.markdownLink)
    const link = new URLSearchParams(item.detailLink.slice(1))
    assert.deepEqual(JSON.parse(link.get('params')), { nodeId: record.id })
    const result = await query.search({}, ctx)
    assert.equal(result.navigation[0].path, '/registered/nodes/node%2Fa?type=node')
    const opened = await navigation.openDetail({ deviceId: record.id, tab: 'data' }, ctx)
    assert.equal(opened.data.path, '/registered/nodes/node%2Fa?type=node&tab=data')
    assert.equal(calls.at(-1).path, opened.data.path)
    registry.register('navigation-type-test', { deviceListProviders: { node: {
      id: 'node', menuCode: 'revoked-owner', matches: () => true, detailRoute: routeName,
    } } }, { override: true })
    respond = () => ({ total: 1, data: [record] })
    const revoked = await invoke(toolsFor(ctx).find(tool => tool.id === 'device_instance_search'), ctx)
    assert.equal(revoked.__clientToolOutputs.output1[0].detailLink, undefined)
    assert.equal((await query.search({}, ctx)).navigation, undefined)
    calls = []
    assert.equal((await navigation.openDetail({ deviceId: record.id }, ctx)).failureDisposition, 'permission/user')
    assert.equal(calls.some(call => call.method === 'navigate'), false)
  } finally {
    registry.unregister('navigation-type-test')
    navigationRoutes.delete(routeName)
  }
})

test('device lists publish the same scalar columns without losing dictionaries and navigation', async () => {
  const ctx = context([entries[0]])
  const general = load(resolve(device, 'agentCapabilities/deviceAnalysis/tools.ts')).createDeviceAnalysisTools()
    .find(tool => tool.id === 'device_search').build()
  const record = { id: '1000000000000000001', name: 'Node', state: { value: 'offline', text: 'Offline' },
    status: 'offline', connectionStatus: 'offline', productName: 'Sensor' }
  respond = () => ({ total: 1, data: [record] })
  for (const tool of [toolsFor(ctx).find(item => item.id === 'device_instance_search'), general]) {
    const result = await invoke(tool, ctx)
    const binding = result.outputBindings.find(item => item.name === 'device-records')
    assert.equal(binding.recordPath, '$')
    assert.deepEqual(binding.fields.map(item => item.name), ['name', 'id', 'stateText', 'productName', 'deviceTypeText'])
    const [row] = result.__clientToolOutputs.output1
    assert.equal(row.id, record.id)
    assert.equal(row.state.value, 'offline')
    assert.equal(row.stateText, 'IotDeviceDetail.connection.status.offline')
    assert.ok(row.detailLink || row.navigation)
  }
})

test('general trend definitions publish only time and measurement while retaining rate and count semantics', async t => {
  const definitions = load(resolve(device, 'agentCapabilities/deviceAnalysis/tools.ts')).createDeviceAnalysisTools()
  const metrics = load(resolve(device, 'agentCapabilities/deviceAnalysis/deviceMetrics.service.ts')).deviceMetricsService
  const domain = ai('domainAgentTools')
  for (const [id, method, measure, unit] of [
    ['device_query_online_rate_trend', 'onlineRateTrend', 'online_rate', 'percent'],
    ['device_query_message_trend', 'messageTrend', 'uplink_messages', 'count'],
  ]) {
    const original = metrics[method]
    t.after(() => { metrics[method] = original })
    metrics[method] = async () => domain.createDomainAgentToolResult({
      domain: 'device', timeRange: { start: 1793462400000, end: 1793469600000 },
      data: { points: [{ timestamp: 1793462400000, label: '2026-11-01 00:00:00', value: 7 }] },
      cardinality: { kind: 'aggregate-series', bucketCount: 1, populatedBucketCount: 1, measurementCount: 1 },
      requestSatisfied: true, exhaustive: true,
    })
    const definition = definitions.find(tool => tool.id === id).build()
    const result = await invoke(definition, context([entries[0]]), { timeRange: 'today' })
    assert.deepEqual(result.__clientToolOutputs.output0, [{ timestamp: 1793462400000, value: 7 }])
    const fields = result.outputBindings[0].fields
    assert.deepEqual(fields.map(field => field.name), ['timestamp', 'value'])
    assert.equal(fields[1].measure, measure)
    assert.equal(fields[1].unit, unit)
  }
})

test('product, alarm and rule capabilities use current menu paths', () => {
  assert.equal(providers.Product.getCapabilities(context([product]))[0].path, product.path)
  for (const [page, code, path] of [['DashBoard', 'rule-engine/DashBoard', '/alarms/dashboard'], ['Instance', 'rule-engine/Instance', '/rule-engine/Instance']]) {
    const provider = load(resolve(rule, `views/${page}/homeAgentProvider.ts`)).default
    assert.ok(provider.getCapabilities(context([menu(code, path)])).every(item => item.path === path))
    assert.deepEqual(provider.getClientTools(context([])), [])
  }
})

test('a visible rule menu alone does not grant draft creation', t => {
  const provider = load(resolve(rule, 'views/Instance/homeAgentProvider.ts')).default
  const ctx = context([menu('rule-engine/Instance', '/rule-engine/Instance')])
  const canCreate = () => provider.getClientTools(ctx).some(tool => tool.id === 'rule_engine_create_rule_draft')
  assert.equal(canCreate(), true)
  permissions.delete('rule-engine/Instance:add')
  t.after(() => permissions.add('rule-engine/Instance:add'))
  assert.equal(canCreate(), false)
})

test('rule draft creation still requires confirmation and cancellation performs no write', async () => {
  const provider = load(resolve(rule, 'views/Instance/homeAgentProvider.ts')).default
  const ctx = context([menu('rule-engine/Instance', '/rule-engine/Instance')])
  const runtime = ai('clientTools').createAiClientToolRuntime(provider.getClientTools(ctx), {
    includeHelpTool: false, getContext: () => ctx,
  })
  calls = []
  let confirmations = 0
  try {
    await runtime.handleClientToolCall({
      id: 'cancel-rule-draft', toolName: 'rule_engine_create_rule_draft', arguments: { name: 'Test draft' },
      requestConfirmation: async () => { confirmations += 1; return { approved: false } },
    })
    assert.equal(confirmations, 1)
    assert.equal(calls.length, 0)
  } finally {
    runtime.dispose()
  }
})

test('all seven home registrations have valid activation and load by menu, route and path', async t => {
  const registry = load(resolve(core, 'utils/module-registry.ts')).moduleRegistry
  const loader = ai('routeCapabilityLoader')
  const homes = ai('homeAgentRegistry').homeAgentCapabilityRegistry
  const registrations = [load(resolve(device, 'register.ts')).default, load(resolve(rule, 'register.ts')).default]
  t.after(() => {
    loader.unloadHomeAgentCapabilityProviders()
    for (const registration of registrations) registry.unregister(registration.moduleId)
  })
  for (const registration of registrations) registry.register(registration.moduleId, registration)
  assert.equal(registrations.reduce((sum, registration) => sum + Object.keys(registration.homeAgentProviders).length, 0), 7)
  for (const registration of registrations) for (const resource of Object.values(registration.homeAgentProviders)) {
    assert.equal(typeof resource.loader, 'function')
    assert.equal(resource.activation.version, 'general-agent-provider-activation/v1')
    assert.ok(resource.activation.scopes.every(scope => scope.values.length))
  }
  for (const options of [{ menuCode: entries[0].code }, { routeName: entries[1].code }, { path: entries[2].path }]) {
    loader.unloadHomeAgentCapabilityProviders()
    const result = await loader.loadHomeAgentCapabilityProviders(options)
    assert.ok(result.matched >= 3)
    assert.deepEqual(result.rejected, [])
    assert.ok(homes.getProviders().some(provider => provider.id === 'device-dashboard'))
  }
  loader.unloadHomeAgentCapabilityProviders()
  const result = await loader.loadHomeAgentCapabilityProviders({ loadAll: true })
  assert.equal(result.matched, 7)
  assert.deepEqual(result.rejected, [])
  assert.equal(homes.getProviders().length, 7)
  const again = await loader.loadHomeAgentCapabilityProviders({ loadAll: true })
  assert.equal(again.loaded.length, 0)
  assert.equal(again.skipped.length, 7)
  assert.equal(homes.getProviders().length, 7)
})
