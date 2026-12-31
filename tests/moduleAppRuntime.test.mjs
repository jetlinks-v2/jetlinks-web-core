import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import 'vue-router'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = name => path.join(root, 'src', name).replaceAll('\\', '/')

const memoryStorage = () => {
  const values = new Map()
  return {
    get length() { return values.size },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    clear: () => values.clear(),
  }
}

const browserLocation = url => new Proxy(Object.assign(new URL(url), {
  assign: value => { globalThis.__moduleAppTest.assignedUrl = value },
  reload: () => { globalThis.__moduleAppTest.reloaded = true },
}), {
  get: (target, key) => {
    const value = Reflect.get(target, key, target)
    return typeof value === 'function' ? value.bind(target) : value
  },
  set: (target, key, value) => Reflect.set(target, key, key === 'href' ? new URL(value, target).href : value, target),
})

const createHarness = async ({ environment = 'saas', runtimeScope = 'project', baseUrl = '/', projectWorkbench = false } = {}) => {
  const outputDir = await mkdtemp(path.join(root, 'node_modules', '.cache', 'module-app-runtime-'))
  const fixtures = {
    '@jetlinks-web/core': `
      const state = () => globalThis.__moduleAppTest
      const execute = async (method, url, data, config = {}) => {
        const request = { ...config, method, url, headers: { ...config.headers } }
        state().axios.requestOptions(request)
        state().requests.push({ ...request, headers: { ...request.headers }, data })
        if (url === '/business-application/me') {
          state().businessApplicationCalls += 1
          return { success: true, result: [] }
        }
        if (url === '/authorize/me') return { success: true, result: { dimensions: [] } }
        if (url === '/menu/user-own/tree') {
          return state().menuResponse || { success: true, result: state().menus }
        }
        return { success: true, result: {} }
      }
      export const request = {
        get: (url, data, config) => execute('get', url, data, config),
        post: (url, data, config) => execute('post', url, data, config),
      }
      export class Request {}
      export const crateAxios = settings => { state().axios = settings }
      export const getInstance = () => ({ defaults: {} })
      export const ndJson = { create: settings => { state().ndjson = settings } }
      export const wsClient = { setOptions() {}, initWebSocket() {}, connect() {} }
    `,
    '@jetlinks-web/constants': `export const BASE_API = '/api'; export const TOKEN_KEY = 'X-Access-Token'; export const TOKEN_KEY_URL = 'token';`,
    '@jetlinks-web/utils': `
      export { getToken, setToken, removeToken, LocalStore } from '${source('utils/shared/storage.ts')}'
      export const onlyMessage = (...args) => globalThis.__moduleAppTest.messages.push(args)
    `,
    '@jetlinks-web/hooks': `export const setParamsValue = () => {}`,
    '@micro-zoe/micro-app': `export default { router: { setBaseAppRouter() {} }, setGlobalData() {} }`,
    'ant-design-vue': `export const Modal = { warning() {} }; export const notification = { error() {} }; export const message = { success() {}, error() {}, warning() {}, info() {} }; export default {}`,
    '@jetlinks-web-core/locales': `export default { global: { t: key => key, locale: { value: 'zh' } } }`,
    '@jetlinks-web-core/utils': `
      export * from '${source('utils/project-runtime.ts')}'
      export * from '${source('utils/request-context.ts')}'
      export * from '${source('utils/project-storage.ts')}'
      export * from '${source('utils/application-scope.ts')}'
      export * from '${source('utils/menu.ts')}'
      export const modules = () => globalThis.__moduleAppTest.modulesMap || {}
      export const routerFallback = () => {}
      export const isAiClientToolSilentRequest = () => false
      export const getPackageConfig = () => ({})
    `,
    '@jetlinks-web-core/utils/menuLocale': `
      export const getMenuLocaleText = (item, field) => item[field]
      export const retainMenuSourceLabels = (meta) => meta ?? {}
      export const getMenuSourceTexts = () => new Set()
    `,
    '@jetlinks-web-core/utils/modules': `
      export const modules = () => globalThis.__moduleAppTest.modulesMap || {}
      export const getModulesMenu = () => []
    `,
    '@jetlinks-web-core/utils/module-registry': `export const moduleRegistry = { getPackageConfig: () => ({}) }`,
    '@jetlinks-web-core/store/application': `export const useApplication = () => ({ appList: ['loaded'], findAppById() {}, init() {} })`,
    '@jetlinks-web-core/store/user': `export const useUserStore = () => globalThis.__moduleAppTest.user`,
    '@jetlinks-web-core/store/system': `export const useSystemStore = () => globalThis.__moduleAppTest.system`,
    '@jetlinks-web-core/store': `
      import { createPinia } from 'pinia'
      export default createPinia()
      export const useAIStore = () => ({ init() {} })
      export { useApplication } from '@jetlinks-web-core/store/application'
      export { useUserStore } from '@jetlinks-web-core/store/user'
      export { useSystemStore } from '@jetlinks-web-core/store/system'
      export { useAuthStore } from '${source('store/auth.ts')}'
      export { useBusinessApplicationStore } from '${source('store/businessApplication.ts')}'
      export { useMenuStore } from '${source('store/menu.ts')}'
      export { useOrganizationScopeStore } from '${source('store/organizationScope.ts')}'
    `,
    '@jetlinks-web-core/router/globModules': `
      export const collectCoreRouteOverrides = () => ${environment === "cloud"} ? [{
        path: '/', name: 'saas-tenant-root', component: {}, meta: { security: 'authenticated' },
      }] : ${projectWorkbench} ? [{
        path: '/workbench', name: 'project/Workbench', component: {},
        meta: { hideInMenu: true, security: 'authenticated' },
      }] : []
      export const getGlobModules = () => ({
        controlRoom: async () => ({ default: { name: 'ControlRoom' } }),
        'eldercare/Dashboard': async () => ({ default: { name: 'EldercareDashboard' } }),
      })
    `,
    '@jetlinks-web-core/router/extraMenu': `export const getExtraRouters = () => ({})`,
    'basic-routes': `
      export { USER_CENTER_ROUTE, INIT_HOME, OAuth2, LOGIN_ROUTE } from '${source('router/basic.ts')}'
      export const Forbidden = { path: '/403', name: 'Forbidden', component: {}, meta: { skipMenuFetch: true } }
    `,
    'vue-router': `export * from 'vue-router-real'; import { createMemoryHistory } from 'vue-router-real'; export const createWebHashHistory = createMemoryHistory;`,
  }

  globalThis.localStorage = memoryStorage()
  localStorage.setItem('X-Access-Token', 'token-1')
  globalThis.window = {
    location: browserLocation('http://localhost:9200/xinghe-park/#/?appId=fire-control'),
    sessionStorage: memoryStorage(),
    history: { replaceState: (_s, _t, url) => { globalThis.__moduleAppTest.replacedUrl = url } },
    addEventListener() {},
    removeEventListener() {},
  }
  globalThis.sessionStorage = window.sessionStorage
  globalThis.location = window.location
  globalThis.document = { title: '' }
  globalThis.__moduleAppTest = {
    menus: [],
    requests: [],
    messages: [],
    businessApplicationCalls: 0,
    modulesMap: {},
    user: { userInfo: { id: 'u1' }, isAdmin: true, isSubAccount: false, isCurrentSession: () => true, async resolvePlatformAdmin() { return false }, init() {}, async getUserInfo() {} },
    system: { layout: { title: '星河智联产业园' }, isSessionInitializedFor: () => true, changeTitle(title) { document.title = title }, resetSessionInitialization() {} },
  }

  const built = await build({
    stdin: {
      contents: `
        export { default as router } from '${source('router/index.ts')}'
        export * as scope from '${source('utils/application-scope.ts')}'
        export * as runtime from '${source('utils/project-runtime.ts')}'
        export * as context from '${source('utils/request-context.ts')}'
        export * as menuUtils from '${source('utils/menu.ts')}'
        export * as startup from '${source('router/startup.ts')}'
        export * as loginNavigation from '${source('router/login-navigation.ts')}'
        export * as access from '${source('utils/application-access.ts')}'
        export * as storage from '${source('utils/shared/storage.ts')}'
        export * as subscribed from '${source('layout/runtime/subscribedModules.ts')}'
        export { useMenuStore, buildOwnMenuQueryTerms } from '${source('store/menu.ts')}'
        export { useAuthStore } from '${source('store/auth.ts')}'
        export { useOrganizationScopeStore } from '${source('store/organizationScope.ts')}'
        export { useBasicLayoutVariant } from '${source('layout/hooks/useBasicLayoutVariant.ts')}'
        export { initAxios } from '${source('package.ts')}'
      `,
      resolveDir: root,
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    define: {
      ref: '__autoRef',
      computed: '__autoComputed',
      shallowRef: '__autoShallowRef',
      'import.meta.env': JSON.stringify({
        VITE_APP_ENVIRONMENT: environment,
        VITE_APP_RUNTIME_SCOPE: runtimeScope,
        VITE_APP_NAME: 'iot',
        VITE_TOKEN_KEY: 'X-Access-Token',
        BASE_URL: baseUrl,
      }),
    },
    banner: { js: "import { ref as __autoRef, computed as __autoComputed, shallowRef as __autoShallowRef } from 'vue';" },
    plugins: [{
      name: 'module-app-boundaries',
      setup(builder) {
        builder.onResolve({ filter: /.*/ }, args => {
          const importer = args.importer.replaceAll('\\', '/')
          if (args.path === 'vue-router-real') return { path: 'vue-router', external: true }
          if (args.path.endsWith('.vue')) return { path: args.path, namespace: 'fixture' }
          let key = args.path
          if (key.startsWith('@/')) key = `@jetlinks-web-core/${key.slice(2)}`
          if (args.path === './menuLocale') key = '@jetlinks-web-core/utils/menuLocale'
          if (args.path === '../utils/modules') key = '@jetlinks-web-core/utils/modules'
          if (args.path === './ai' && importer.endsWith('/store/businessApplication.ts')) key = '@jetlinks-web-core/store'
          if (args.path === './application' && importer.includes('/store/')) key = '@jetlinks-web-core/store/application'
          if (args.path === './globModules' && importer.endsWith('/router/index.ts')) key = '@jetlinks-web-core/router/globModules'
          if (args.path === './basic' && importer.endsWith('/router/coreRoutes.ts')) key = 'basic-routes'
          if (fixtures[key]) return { path: key, namespace: 'fixture' }
          if (key === '@jetlinks-web-core/router') return { path: source('router/index.ts') }
          if (key.startsWith('@jetlinks-web-core/')) return { path: source(`${key.slice('@jetlinks-web-core/'.length)}.ts`) }
        })
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path] || 'export default {}', resolveDir: root }))
      },
    }],
  })

  const filePath = path.join(outputDir, 'bundle.mjs')
  await writeFile(filePath, built.outputFiles[0].text)
  const api = await import(pathToFileURL(filePath).href)
  api.initAxios()
  return {
    api,
    reset(url, overrides = {}) {
      window.location = browserLocation(url)
      window.sessionStorage.clear()
      globalThis.sessionStorage = window.sessionStorage
      globalThis.location = window.location
      localStorage.clear()
      api.storage.setToken('token-1')
      globalThis.__moduleAppTest = {
        menus: [],
        requests: [],
        messages: [],
        businessApplicationCalls: 0,
        modulesMap: {},
        user: { userInfo: { id: 'u1' }, isAdmin: true, isSubAccount: false, isCurrentSession: () => true, async resolvePlatformAdmin() { return false }, init() {}, async getUserInfo() {} },
        system: { layout: { title: '星河智联产业园' }, isSessionInitializedFor: () => true, changeTitle(title) { document.title = title }, resetSessionInitialization() {} },
        ...overrides,
      }
      api.initAxios()
      api.startup.resetRouteStartupState()
      api.subscribed.resetSubscribedAppMetaCache()
      setActivePinia(createPinia())
    },
    async cleanup() {
      if (existsSync(outputDir)) await rm(outputDir, { recursive: true, force: true })
    },
  }
}

test('SaaS root opens fire-control with the root session and no tenant domain', async t => {
  const { api, reset, cleanup } = await createHarness()
  t.after(cleanup)
  reset('http://localhost:9200/#/workbench', {
    menus: [{ id: 'fire-1', code: 'controlRoom', name: '消控室', url: '/controlRoom', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } } }],
  })
  const href = api.runtime.createModuleAppRuntimeHref('fire-control')
  assert.equal(href, '/app/default/fire-control/#/')
  window.location = browserLocation(new URL(href, window.location).href)
  globalThis.location = window.location
  window.sessionStorage.clear()
  assert.equal(api.storage.getToken(), 'token-1')
  assert.equal(api.runtime.getProjectIdFromLocation(), '')
  assert.equal(api.runtime.getProjectCodeFromLocation(), '')
  assert.equal(api.runtime.isModuleApplicationRuntime(), true)
  assert.equal(api.runtime.createCurrentRuntimeHref('/controlRoom'), '/app/default/fire-control/#/controlRoom')

  const stale = JSON.stringify({ domain: 'default', token: 'unrelated', apiUrl: '/other-api' })
  localStorage.setItem('project_default', stale)
  await api.router.push('/')
  assert.equal(api.router.currentRoute.value.path, '/controlRoom')
  const menu = globalThis.__moduleAppTest.requests.find(item => item.url === '/menu/user-own/tree')
  assert.equal(menu.headers['X-Access-Token'], 'token-1')
  assert.equal(menu.headers['X-Tenant-Domain'], undefined)
  assert.equal(menu.headers['X-Asset-Scope'], undefined)
  assert.equal(api.context.getRequestBaseApi(), '/api')
  assert.equal(api.context.getRequestHeaders()['X-Tenant-Domain'], undefined)

  api.storage.setToken('renewed')
  assert.equal(localStorage.getItem('X-Access-Token'), 'renewed')
  api.storage.removeToken()
  assert.equal(localStorage.getItem('X-Access-Token'), null)
  assert.equal(localStorage.getItem('project_default'), stale)
})

test('SaaS project modules without a project token cannot use the root session', async t => {
  const { api, reset, cleanup } = await createHarness()
  t.after(cleanup)
  reset('http://localhost:9200/app/p_demo/fire-control/#/')
  api.storage.removeToken()
  localStorage.setItem('X-Access-Token', 'root-only')
  await api.router.push('/')
  assert.equal(api.router.currentRoute.value.name, 'Login')
  assert.equal(globalThis.__moduleAppTest.requests.length, 0)
  assert.equal(localStorage.getItem('X-Access-Token'), 'root-only')
})

test('SaaS module app /app/{projectCode}/{appId} shares project token, resists query overwrite, echoes on F5 refresh, and omits business_application header', async t => {
  const harness = await createHarness({ environment: 'saas', runtimeScope: 'project' })
  t.after(() => harness.cleanup())
  const { api, reset } = harness

  reset('http://localhost:9200/app/xinghe-park/fire-control/#/', {
    menus: [{ id: 'fire-1', code: 'controlRoom', name: '消控室', url: '/controlRoom', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } } }],
  })
  localStorage.setItem('project_xinghe-park', JSON.stringify({ token: 'project-token', domain: 'xinghe-park', projectName: '星河智联产业园' }))

  const entry = api.runtime.getApplicationRuntimeEntry()
  assert.deepEqual(entry, { type: 'application', applicationId: 'fire-control', kind: 'module' })
  assert.equal(api.runtime.isModuleApplicationRuntime(), true)
  assert.equal(api.runtime.getProjectCodeFromLocation(), 'xinghe-park')
  assert.equal(api.runtime.getProjectIdFromLocation(), 'xinghe-park')
  assert.equal(api.runtime.getApplicationIdFromLocation(), '')
  assert.equal(api.useBasicLayoutVariant().value, 'application')
  assert.equal(api.runtime.createModuleAppRuntimeHref('fire-control'), '/app/xinghe-park/fire-control/#/')
  assert.equal(api.runtime.createCurrentRuntimeHref('/controlRoom'), '/app/xinghe-park/fire-control/#/controlRoom')

  // Token sharing: /app/{projectCode}/{appId}/ reads & writes the exact same localStorage['project_{projectCode}'] token as /{projectCode}/#/workbench
  assert.equal(api.storage.getToken(), 'project-token')
  api.storage.setToken('refreshed-shared-token')
  assert.equal(JSON.parse(localStorage.getItem('project_xinghe-park')).token, 'refreshed-shared-token')
  assert.equal(api.storage.getToken(), 'refreshed-shared-token')

  // Tab isolation: project workbench tab stays project while module tab stays module app (no sessionStorage needed)
  assert.deepEqual(
    api.scope.resolveApplicationRuntimeEntry(true, undefined, false, new URL('http://localhost:9200/xinghe-park/#/workbench'), memoryStorage()),
    { type: 'project' },
  )
  assert.deepEqual(
    api.scope.resolveApplicationRuntimeEntry(true, undefined, false, new URL('http://localhost:9200/app/xinghe-park/fire-control/#/controlRoom'), memoryStorage()),
    { type: 'application', applicationId: 'fire-control', kind: 'module' },
  )

  await api.router.push('/')
  assert.equal(api.router.currentRoute.value.path, '/controlRoom')
  assert.equal(api.router.currentRoute.value.name, 'controlRoom')
  assert.equal(api.router.currentRoute.value.meta.isApp, false)
  // URL hash query stays clean (no ?appId= polluting search queries)
  assert.equal(api.router.currentRoute.value.query.appId, undefined)

  // Query overwrite immunity: ConditionFilter / ProSearch replacing route.query NEVER drops module app identity
  await api.router.replace({ path: '/controlRoom', query: { keyword: 'smoke', page: '2' } })
  assert.deepEqual(api.router.currentRoute.value.query, { keyword: 'smoke', page: '2' })
  assert.deepEqual(api.runtime.getApplicationRuntimeEntry(), { type: 'application', applicationId: 'fire-control', kind: 'module' })
  await api.router.replace({ path: '/controlRoom', query: {} })
  assert.deepEqual(api.runtime.getApplicationRuntimeEntry(), { type: 'application', applicationId: 'fire-control', kind: 'module' })

  const matchedLeaf = api.router.resolve('/controlRoom').matched.at(-1)
  const resolvedComponent = typeof matchedLeaf.components.default === 'function'
    ? (await matchedLeaf.components.default()).default
    : matchedLeaf.components.default
  assert.equal(resolvedComponent.name, 'ControlRoom')

  // Legacy third-party iframe menus (owner !== 'app' with appId) preserve /${appId}${url} and isApp=true
  const externalRoute = api.menuUtils.handleRoute({
    code: 'ext-page',
    name: '外部页面',
    url: '/report',
    owner: 'iot',
    appId: 'third-party-1',
  })
  assert.equal(externalRoute.path, '/third-party-1/report')
  assert.equal(externalRoute.meta.isApp, true)

  // Must never call legacy /business-application/me
  assert.equal(globalThis.__moduleAppTest.businessApplicationCalls, 0)

  // Menu query strictly filters owner='iot' and extracts the fire-control subtree without X-Asset-Scope header
  const menuReq = globalThis.__moduleAppTest.requests.find(item => item.url === '/menu/user-own/tree')
  assert.ok(menuReq)
  assert.deepEqual(menuReq.data.terms, [
    { column: 'owner', value: 'iot' },
  ])
  assert.equal(menuReq.headers['X-Asset-Scope'], undefined)
  assert.equal(menuReq.headers['X-Tenant-Domain'], 'xinghe-park')
  assert.equal(menuReq.headers['X-Access-Token'], 'refreshed-shared-token')

  // Business API requests carry tenant domain and optional org scope, never business_application scope
  const bizHeaders = api.context.getRequestHeaders()
  assert.equal(bizHeaders['X-Asset-Scope'], undefined)
  assert.equal(bizHeaders['X-Tenant-Domain'], 'xinghe-park')

  const orgStore = api.useOrganizationScopeStore()
  orgStore.setOrganization('org-east')
  const axiosReq = globalThis.__moduleAppTest.axios.requestOptions({ url: '/fire/alarm/_query' })
  assert.equal(axiosReq.headers['X-Asset-Scope'], 'org:org-east')
  assert.equal(axiosReq.headers['X-Tenant-Domain'], 'xinghe-park')

  // F5 refresh echo on deep route /app/xinghe-park/fire-control/#/controlRoom?q=1 with fresh sessionStorage & Pinia
  reset('http://localhost:9200/app/xinghe-park/fire-control/#/controlRoom?q=1', {
    menus: [{ id: 'fire-1', code: 'controlRoom', name: '消控室', url: '/controlRoom', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } } }],
  })
  localStorage.setItem('project_xinghe-park', JSON.stringify({ token: 'refreshed-shared-token', domain: 'xinghe-park', projectName: '星河智联产业园' }))
  await api.router.push('/controlRoom?q=1')
  assert.equal(api.router.currentRoute.value.path, '/controlRoom')
  assert.equal(api.router.currentRoute.value.query.q, '1')
  assert.deepEqual(api.runtime.getApplicationRuntimeEntry(), { type: 'application', applicationId: 'fire-control', kind: 'module' })
})

test('cloud tenant workspace fallback applies to tenant owners and admins, excluding sub-accounts', async t => {
  const harness = await createHarness({ environment: 'cloud', runtimeScope: 'tenant' })
  t.after(() => harness.cleanup())
  const { api, reset } = harness
  reset('http://localhost:9200/#/', {
    modulesMap: {
      'tenant-ui': { default: { getCoreRouteOverrides: () => [{
        path: '/console', name: 'saas-console', meta: { title: '租户工作台' },
        children: [{ path: '/console/index', name: 'saas-console/index', meta: { title: '首页' } }],
      }] } },
    },
  })
  const user = reactive(globalThis.__moduleAppTest.user)
  globalThis.__moduleAppTest.user = user
  const menu = api.useMenuStore()

  // 云运营端新注册/普通租户主账号（非 admin、非子账号）空菜单时必须保留默认租户工作台。
  user.isAdmin = false
  user.isSubAccount = false
  await menu.queryMenus(false)
  assert.deepEqual(menu.siderMenus.map(item => item.name), ['saas-console/index'])
  assert.equal(menu.defaultEntryPath, '/console/index')
  assert.equal(menu.isTenantWorkspace, true)
  assert.deepEqual(api.useAuthStore().permissions, {})

  // 普通子账号即使绕过路由守卫直接查询空菜单，也不能通过静态导航获得租户工作台入口。
  menu.init()
  user.isSubAccount = true
  await menu.queryMenus(false)
  assert.deepEqual(menu.siderMenus, [])
  assert.equal(menu.defaultEntryPath, undefined)
  assert.equal(menu.isTenantWorkspace, false)

  // 管理员同样回退到租户默认工作台且不注入额外按钮权限。
  menu.init()
  user.isSubAccount = false
  user.isAdmin = true
  await menu.queryMenus(false)
  assert.deepEqual(menu.siderMenus.map(item => item.name), ['saas-console/index'])
  assert.equal(menu.defaultEntryPath, '/console/index')
  assert.equal(menu.isTenantWorkspace, true)
  assert.deepEqual(api.useAuthStore().permissions, {})
})

test('an empty SaaS project menu opens the existing account center without granting menu permissions', async t => {
  const harness = await createHarness({ projectWorkbench: true })
  t.after(() => harness.cleanup())
  const { api, reset } = harness
  reset('http://localhost:9200/p_demo/#/')
  globalThis.__moduleAppTest.user.isAdmin = false
  assert.equal(api.runtime.isSaaSProjectRuntime(), true)

  await api.router.push('/?businessParam=old')
  assert.equal(api.router.currentRoute.value.name, 'account/center')
  assert.deepEqual(api.router.currentRoute.value.query, { tab: 'BasicInfo' })
  const menu = api.useMenuStore()
  assert.equal(menu.isProjectAccountHome, true)
  assert.equal(menu.firstMenuPath, undefined)
  assert.equal(menu.defaultEntryPath, undefined)
  assert.deepEqual(menu.siderMenus, [])
  assert.deepEqual(api.useAuthStore().permissions, {})

  for (const path of ['/workbench', '/ungranted-business-page']) {
    await api.router.push(path)
    assert.equal(api.router.currentRoute.value.path, '/403')
    assert.equal(api.router.currentRoute.value.query.reason, 'no-menu')
    await api.router.push('/account/center')
    assert.equal(api.router.currentRoute.value.name, 'account/center')
  }

  const menuRequests = globalThis.__moduleAppTest.requests.filter(req => req.url === '/menu/user-own/tree')
  assert.equal(menuRequests.length, 1)
})

test('the SaaS project account center rechecks menus on direct entry and still requires a login', async t => {
  const harness = await createHarness()
  t.after(() => harness.cleanup())
  const { api, reset } = harness
  reset('http://localhost:9200/p_demo/#/account/center?tab=BasicInfo')

  await api.router.push('/account/center?tab=BasicInfo')
  assert.equal(api.router.currentRoute.value.name, 'account/center')
  assert.equal(api.useMenuStore().isProjectAccountHome, true)
  assert.equal(globalThis.__moduleAppTest.requests.filter(req => req.url === '/menu/user-own/tree').length, 1)

  api.storage.removeToken()
  await api.router.push('/account/center')
  assert.equal(api.router.currentRoute.value.name, 'Login')
  assert.equal(globalThis.__moduleAppTest.requests.filter(req => req.url === '/menu/user-own/tree').length, 1)
})

test('the SaaS project uses account center when its authorized menu tree has no visible home', async t => {
  const harness = await createHarness()
  t.after(() => harness.cleanup())
  const { api, reset } = harness
  reset('http://localhost:9200/p_demo/#/', {
    menus: [{ id: 'hidden', code: 'controlRoom', name: '控制室', url: '/controlRoom', owner: 'iot', options: { show: false } }],
  })

  await api.router.push('/')
  assert.equal(api.useMenuStore().hasResponeMenu, true)
  assert.equal(api.useMenuStore().isProjectAccountHome, true)
  assert.equal(api.router.currentRoute.value.name, 'account/center')
})

test('SaaS project home prefers an authorized business page and does not treat failed menu requests as empty', async t => {
  const harness = await createHarness({ projectWorkbench: true })
  t.after(() => harness.cleanup())
  const { api, reset } = harness
  reset('http://localhost:9200/p_demo/#/', { menuResponse: { success: false, message: 'menu service unavailable' } })

  await api.router.push('/')
  assert.notEqual(api.router.currentRoute.value.name, 'account/center')
  assert.equal(api.useMenuStore().initialized, false)
  assert.equal(api.useMenuStore().isProjectAccountHome, false)

  reset('http://localhost:9200/p_demo/#/', {
    menus: [{ id: 'project-menu', code: 'controlRoom', name: '控制室', url: '/controlRoom', owner: 'iot' }],
  })
  await api.router.push('/account/center')
  await api.router.push('/')
  assert.equal(api.router.currentRoute.value.name, 'project/Workbench')
  assert.equal(api.useMenuStore().firstMenuPath, '/controlRoom')
  assert.equal(api.useMenuStore().isProjectAccountHome, false)
})

test('SaaS project empty-menu fallback supports cold-load 403 recovery, workbench relogin redirect, and delayed app entry check', async t => {
  // 1. 刷新或直接打开旧的 /403?reason=no-menu 时恢复到个人中心基本信息页。
  const coldLoad = await createHarness({ projectWorkbench: true })
  t.after(() => coldLoad.cleanup())
  coldLoad.reset('http://localhost:9200/p_demo/#/403?reason=no-menu')
  await coldLoad.api.router.push('/403?reason=no-menu')
  assert.equal(coldLoad.api.router.currentRoute.value.name, 'account/center')
  assert.deepEqual(coldLoad.api.router.currentRoute.value.query, { tab: 'BasicInfo' })

  // 2. 在 /workbench 会话过期后重登（loginRedirect=1）且无菜单时，平滑回落个人中心而非落入 403。
  const relogin = await createHarness({ projectWorkbench: true })
  t.after(() => relogin.cleanup())
  relogin.reset('http://localhost:9200/p_demo/#/workbench?loginRedirect=1')
  await relogin.api.router.push('/workbench?loginRedirect=1')
  assert.equal(relogin.api.router.currentRoute.value.name, 'account/center')
  assert.deepEqual(relogin.api.router.currentRoute.value.query, { tab: 'BasicInfo' })

  // 3. 迟到的业务应用名单在自动落点 #/account/center?tab=BasicInfo 时允许继续接管，但用户切页签后不再打断。
  const source = new URL('http://localhost:9200/p_demo/#/')
  window.location = browserLocation('http://localhost:9200/p_demo/#/account/center?tab=BasicInfo')
  assert.equal(relogin.api.runtime.isCurrentProjectEntry(source), false)
  assert.equal(relogin.api.runtime.isCurrentProjectEntry(source, { allowAccountHome: true }), true)
  window.location = browserLocation('http://localhost:9200/p_demo/#/account/center?tab=StationMessage')
  assert.equal(relogin.api.runtime.isCurrentProjectEntry(source, { allowAccountHome: true }), false)
})

test('a SaaS module application with an empty menu keeps its existing 403 and cannot use the project fallback', async t => {
  const harness = await createHarness()
  t.after(() => harness.cleanup())
  const { api, reset } = harness
  reset('http://localhost:9200/app/p_demo/fire-control/#/')

  await api.router.push('/')
  assert.equal(api.router.currentRoute.value.path, '/403')
  assert.equal(api.router.currentRoute.value.query.reason, 'no-menu')
  assert.equal(api.useMenuStore().isProjectAccountHome, false)
  await api.router.push('/account/center')
  assert.equal(api.router.currentRoute.value.path, '/403')
  assert.equal(api.router.currentRoute.value.query.reason, 'no-menu')
})

test('private deployment uses /app/default/{appId}/#/ (with optional basePath) and rejects unauthorized appId with 403', async t => {
  const harness = await createHarness({ environment: '', runtimeScope: 'auto', baseUrl: '/iot/' })
  t.after(() => harness.cleanup())
  const { api, reset } = harness

  reset('http://localhost:9200/iot/app/default/unknown-module/#/', { menus: [] })
  assert.equal(api.runtime.isProjectRuntime(), true)
  assert.equal(api.runtime.getLegacyApplicationPathCode(), '')
  assert.deepEqual(api.runtime.getApplicationRuntimeEntry(), {
    type: 'application',
    applicationId: 'unknown-module',
    kind: 'module',
  })
  assert.equal(api.runtime.createModuleAppRuntimeHref('eldercare'), '/iot/app/default/eldercare/#/')

  await api.router.push('/')
  assert.equal(api.router.currentRoute.value.path, '/403')
  assert.equal(api.router.currentRoute.value.query.reason, 'no-menu')
  assert.equal(api.useMenuStore().hasNoAccessibleMenu, true)
  assert.equal(globalThis.__moduleAppTest.businessApplicationCalls, 0)

  const menuReq = globalThis.__moduleAppTest.requests.find(item => item.url === '/menu/user-own/tree')
  assert.deepEqual(menuReq.data.terms, [
    { column: 'owner', value: 'iot' },
  ])
  assert.equal(menuReq.headers['X-Asset-Scope'], undefined)
})

test('subscribedModules collects static metadata, filters authorized appIds by accessible leaf menus, extracts fallback names, and formats document title', async t => {
  const harness = await createHarness({ environment: 'saas', runtimeScope: 'project' })
  t.after(() => harness.cleanup())
  const { api, reset } = harness

  reset('http://localhost:9200/xinghe-park/#/workbench', {
    modulesMap: {
      'm-park': {
        name: 'jetlinks-smart-park-ui',
        default: {
          priority: -100,
          getSubscribedAppMeta: () => ({
            appId: 'smart-park',
            nameKey: 'smartPark.app.name',
            descKey: 'smartPark.app.desc',
            fallbackName: '智慧园区',
            accent: 'info',
            sortIndex: 20,
          }),
        },
      },
      'm-fire': {
        name: 'fire-control-saas-ui',
        default: {
          priority: 10,
          getSubscribedAppMeta: () => ({
            appId: 'fire-control',
            nameKey: 'fireControl.app.name',
            fallbackName: '智慧消防',
            accent: 'danger',
            sortIndex: 10,
          }),
        },
      },
      'm-fire-low': {
        name: 'fire-low-duplicate',
        default: {
          priority: -50,
          getSubscribedAppMeta: () => ({
            appId: 'fire-control',
            nameKey: 'duplicate.should.lose',
            sortIndex: 1,
          }),
        },
      },
    },
  })

  const metas = api.subscribed.listSubscribedAppMetas()
  assert.deepEqual(metas.map(item => item.meta.appId), ['fire-control', 'smart-park'])
  assert.equal(metas[0].moduleName, 'fire-control-saas-ui')
  assert.equal(api.subscribed.getSubscribedAppMeta('smart-park')?.meta.accent, 'info')

  const menuTree = [
    { code: 'fire-root', name: '消防总览', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } }, children: [{ code: 'controlRoom', url: '/controlRoom', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } } }] },
    { code: 'empty-group', name: '空分组', owner: 'iot', options: { meta: { businessAppCode: 'smart-park' } }, children: [{ code: 'hidden-leaf', url: '/hidden', owner: 'iot', options: { show: false, meta: { businessAppCode: 'smart-park' } } }] },
    { code: 'eldercare-iot', name: '算法映射', url: '/resources/eldercare', owner: 'iot' },
    { code: 'eldercare-leaf', name: '养老看板', url: '/eldercare/dashboard', owner: 'app', appId: 'eldercare' },
    { code: 'missing-appid', name: '孤立应用', url: '/orphan', owner: 'app' },
  ]
  const authorized = api.subscribed.collectAuthorizedModuleAppIds(menuTree)
  assert.deepEqual([...authorized].sort(), ['eldercare', 'fire-control'])
  const fallbackNames = api.subscribed.collectModuleFallbackNames(menuTree)
  assert.equal(fallbackNames.get('eldercare'), '养老看板')
  assert.equal(fallbackNames.get('fire-control'), '消防总览')
  assert.equal(api.subscribed.formatModuleDocumentTitle('智慧消防', '星河智联产业园'), '智慧消防 - 星河智联产业园')
  assert.equal(api.subscribed.formatModuleDocumentTitle('智慧消防', ''), '智慧消防')
})

test('real hasProjectMenuAccess, cold-start SSO entry on /app/{projectCode}/{appId}, and active logout to project login work cleanly', async t => {
  const harness = await createHarness({ environment: 'saas', runtimeScope: 'project' })
  t.after(() => harness.cleanup())
  const { api, reset } = harness

  // 1) Module app mode: real hasProjectMenuAccess probes owner='iot' without X-Asset-Scope
  reset('http://localhost:9200/app/xinghe-park/fire-control/#/403', {
    menus: [
      {
        id: 'sys',
        code: 'system',
        owner: 'iot',
        children: [{ id: 'role', code: 'system/Role', owner: 'iot', url: '/system/Role' }],
      },
    ],
  })
  localStorage.setItem('project_xinghe-park', JSON.stringify({ token: 'project-token', domain: 'xinghe-park', projectName: '星河智联产业园' }))
  assert.deepEqual(api.runtime.getApplicationRuntimeEntry(), { type: 'application', applicationId: 'fire-control', kind: 'module' })

  const menuStore = api.useMenuStore()
  const allowed = await menuStore.hasProjectMenuAccess('system/Role')
  assert.equal(allowed, true)
  const denied = await menuStore.hasProjectMenuAccess('system/NonExistent')
  assert.equal(denied, false)

  const iotProbe = globalThis.__moduleAppTest.requests.find(
    req => req.url === '/menu/user-own/tree' && req.data?.terms?.some(term => term.column === 'owner' && term.value === 'iot'),
  )
  assert.ok(iotProbe)
  assert.equal(iotProbe.headers['X-Asset-Scope'], undefined)

  // 2) menu.requestMenus with moduleAppId sends owner='iot' and omits X-Asset-Scope
  globalThis.__moduleAppTest.requests = []
  await menuStore.requestMenus(true, false, undefined, 'fire-control')
  const notifMenuReq = globalThis.__moduleAppTest.requests.find(req => req.url === '/menu/user-own/tree')
  assert.ok(notifMenuReq)
  assert.deepEqual(notifMenuReq.data.terms, [
    { column: 'owner', value: 'iot' },
  ])
  assert.equal(notifMenuReq.headers['X-Asset-Scope'], undefined)

  // 3) Cold-start SSO entry on /app/{projectCode}/{appId}/#/?token=...&pCode=... writes shared project token and strips token from URL
  let ssoReplaced = ''
  localStorage.clear()
  const consumedSso = api.access.consumeProjectApplicationEntry(
    { href: 'http://localhost:9200/app/xinghe-park/fire-control/#/?token=sso-tok&pCode=xinghe-park&pName=%E6%98%9F%E6%B2%B3' },
    { state: null, replaceState(_s, _t, url) { ssoReplaced = String(url) } },
  )
  assert.equal(consumedSso?.token, 'sso-tok')
  assert.equal(JSON.parse(localStorage.getItem('project_xinghe-park')).token, 'sso-tok')
  assert.equal(ssoReplaced.includes('token='), false)
  assert.equal(ssoReplaced.startsWith('/app/xinghe-park/fire-control/#/'), true)

  // 4) Active logout from /app/xinghe-park/fire-control/ redirects to /xinghe-park/#/login?reason=logout (exiting module app shell)
  const logoutHref = api.loginNavigation.createLoginNavigationHref({
    currentPath: '/controlRoom',
    isProjectRuntime: true,
    location: { origin: 'http://localhost:9200', pathname: '/app/xinghe-park/fire-control/', hash: '#/controlRoom' },
    loginPath: '/login',
    reason: 'logout',
    runtimeConfig: { scope: 'auto', projectCode: 'xinghe-park', basePath: '/', fixedProject: false, projectStorageEnabled: true },
    origin: null,
  })
  assert.equal(logoutHref, 'http://localhost:9200/xinghe-park/#/login?reason=logout')

  // 5) Session-expired (401) keeps /app/xinghe-park/fire-control/#/login?redirect=... so re-login returns to the module page
  const expiredHref = api.loginNavigation.createLoginNavigationHref({
    currentPath: '/controlRoom',
    isProjectRuntime: true,
    location: { origin: 'http://localhost:9200', pathname: '/app/xinghe-park/fire-control/', hash: '#/controlRoom' },
    loginPath: '/login',
    reason: 'session-expired',
    runtimeConfig: { scope: 'auto', projectCode: 'xinghe-park', basePath: '/', fixedProject: false, projectStorageEnabled: true },
    origin: null,
  })
  assert.equal(expiredHref, 'http://localhost:9200/app/xinghe-park/fire-control/#/login?redirect=%2FcontrolRoom')
})

test('project runtime isolates fire-control menus into standaloneBusinessAppMenus without route or button collisions and supports fire-only accounts', async t => {
  const harness = await createHarness({ environment: 'saas', runtimeScope: 'project', projectWorkbench: true })
  t.after(() => harness.cleanup())
  const { api, reset } = harness

  // 1) Mixed project menus: IoT + smart-park (inline) + fire-control (standalone new-tab with colliding system/Role code)
  reset('http://localhost:9200/xinghe-park/#/', {
    menus: [
      {
        id: 'iot-sys',
        code: 'system',
        name: '系统设置',
        url: '/system',
        owner: 'iot',
        sortIndex: 80,
        children: [
          { id: 'iot-role', code: 'system/Role', name: '角色管理', url: '/system/Role', owner: 'iot', buttons: [{ id: 'view' }, { id: 'update' }] },
        ],
      },
      {
        id: 'park-cockpit',
        code: 'cockpit',
        name: '综合驾驶舱',
        url: '/cockpit',
        owner: 'iot',
        sortIndex: 10,
        options: { meta: { businessAppCode: 'smart-park' } },
      },
      {
        id: 'fire-room',
        code: 'controlRoom',
        name: '消控室',
        url: '/controlRoom',
        owner: 'iot',
        sortIndex: 10,
        options: { meta: { businessAppCode: 'fire-control' } },
      },
      {
        id: 'fire-sys',
        code: 'system',
        name: '消防系统管理',
        url: '/system',
        owner: 'iot',
        sortIndex: 240,
        options: { meta: { businessAppCode: 'fire-control' } },
        children: [
          { id: 'fire-role', code: 'system/Role', name: '消防角色', url: '/system/ou/role', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } }, buttons: [{ id: 'fire-only' }] },
        ],
      },
    ],
  })

  await api.router.push('/')
  const menu = api.useMenuStore()
  const auth = api.useAuthStore()
  assert.deepEqual(menu.siderMenus.map(item => item.name), ['system', 'cockpit'])
  assert.equal(menu.siderMenus.find(item => item.name === 'cockpit')?.meta?.businessAppCode, 'smart-park')
  assert.deepEqual(
    (menu.standaloneBusinessAppMenus['fire-control'] || []).map(item => item.code),
    ['controlRoom', 'system'],
  )
  assert.deepEqual(auth.permissions['system/Role'], ['view', 'update'])
  assert.equal(menu.hasNoAccessibleMenu, false)
  assert.equal(menu.isProjectAccountHome, false)

  // 2) Fire-control-only account lands on /workbench instead of empty account home or 403
  reset('http://localhost:9200/xinghe-park/#/', {
    menus: [
      {
        id: 'fire-room',
        code: 'controlRoom',
        name: '消控室',
        url: '/controlRoom',
        owner: 'iot',
        sortIndex: 10,
        options: { meta: { businessAppCode: 'fire-control' } },
      },
    ],
  })

  await api.router.push('/account/center')
  await api.router.push('/')
  const fireOnlyMenu = api.useMenuStore()
  assert.equal(api.router.currentRoute.value.name, 'project/Workbench')
  assert.equal(fireOnlyMenu.hasNoAccessibleMenu, false)
  assert.equal(fireOnlyMenu.isProjectAccountHome, false)
  assert.equal(fireOnlyMenu.firstMenuPath, '/workbench')
  assert.deepEqual(
    (fireOnlyMenu.standaloneBusinessAppMenus['fire-control'] || []).map(item => item.code),
    ['controlRoom'],
  )

  // 3) hasProjectMenuAccess ignores fire-control's colliding system/Role menu when checking project platform access
  reset('http://localhost:9200/app/xinghe-park/fire-control/#/403', {
    menus: [
      {
        id: 'fire-sys',
        code: 'system',
        name: '消防系统管理',
        url: '/system',
        owner: 'iot',
        options: { meta: { businessAppCode: 'fire-control' } },
        children: [
          { id: 'fire-role', code: 'system/Role', name: '消防角色', url: '/system/ou/role', owner: 'iot', options: { meta: { businessAppCode: 'fire-control' } } },
        ],
      },
    ],
  })
  const isolatedMenu = api.useMenuStore()
  assert.equal(await isolatedMenu.hasProjectMenuAccess('system/Role'), false)
})
