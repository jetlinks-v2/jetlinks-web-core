import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { AxiosHeaders } from 'axios'
import { createRenderer } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
// Load memory routing before installing the location fixture, so Vue Router stays in SSR mode.
import 'vue-router'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const cacheRoot = path.join(root, 'node_modules', '.cache')
await mkdir(cacheRoot, { recursive: true })
const outputRoot = await mkdtemp(path.join(cacheRoot, 'application-runtime-'))
let bundleIndex = 0
const source = name => path.join(root, 'src', name).replaceAll('\\', '/')
const saasEntry = path.resolve(root, '../modules/saas-manager-ui/index.ts')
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

// Browser Location accepts relative href assignments, unlike the native URL setter.
const browserLocation = url => new Proxy(Object.assign(new URL(url), {
  assign: value => { globalThis.__applicationRuntimeTest.assignedUrl = value },
}), {
  get: (target, key) => {
    const value = Reflect.get(target, key, target)
    return typeof value === 'function' ? value.bind(target) : value
  },
  set: (target, key, value) => Reflect.set(target, key, key === 'href' ? new URL(value, target).href : value, target),
})

const applicationId = '2108487683332870144'
const applicationUrl = `http://localhost:9100/${applicationId}/#/overview?applicationScope=${applicationId}`
const apps = [
  { id: applicationId, name: '应用 A', projectId: 'project', templateId: 'template' },
  { id: 'application-b', name: '应用 B', projectId: 'project', templateId: 'template' },
]
const menu = { id: 'menu', code: 'overview', name: '概览', url: '/overview', owner: 'app' }
const personalCenterMenu = {
  id: '19a1f2c763e1231f1e1', code: 'account-center', name: '个人中心',
  url: '/account/center', owner: 'iot', sortIndex: 9999, granted: true,
  options: { show: true }, buttons: [{ id: 'view', enabled: true, granted: true }],
}
let scenarios = 0

// Keep production entry, store, router, menu generation and interceptors intact. Only HTTP,
// module discovery and UI integrations are fixtures; memory history avoids needing a DOM.
const fixtures = {
  '@jetlinks-web/core': `
    const state = () => globalThis.__applicationRuntimeTest
    const execute = async (method, url, data, config = {}) => {
      const request = { ...config, method, url, headers: { ...config.headers } }
      state().axios.requestOptions(request)
      state().requests.push({ ...request, headers: { ...request.headers }, data })
      if (url === '/business-application/me') {
        if (state().applicationWait) return state().applicationWait
        if (state().applicationError) throw state().applicationError
        return state().applicationResponse ?? { success: true, result: state().applications }
      }
      if (url === '/authorize/me') {
        if (state().authorizationError) throw state().authorizationError
        if (state().authorizationWait) await state().authorizationWait
        return state().authorizationResponse || { success: true, result: { dimensions: state().dimensions } }
      }
      if (url === '/user/detail' && state().identity) return { success: true, result: state().identity }
      if (url === '/user/settings/init' && state().initSettings) return { success: true, result: state().initSettings }
      if (url === '/authorize/login' && state().loginResponse) return state().loginResponse
      if (url === '/menu/user-own/tree') {
        if (state().menuError) throw state().menuError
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
    export const getToken = () => localStorage.getItem('X-Access-Token')
    export const setToken = token => localStorage.setItem('X-Access-Token', token)
    export const removeToken = () => {}
    export const encrypt = value => value
    export const getImage = value => value
    export const getModuleRoutesMap = () => ({})
    export const onlyMessage = (...args) => globalThis.__applicationRuntimeTest.messages.push(args)
    export const LocalStore = {
      get: key => localStorage.getItem(key),
      set: (key, value) => localStorage.setItem(key, value),
      remove: key => localStorage.removeItem(key),
    }
  `,
  '@jetlinks-web/hooks': `
    import { ref } from 'vue'
    export const setParamsValue = () => {}
    export const useRequest = (request, { onSuccess } = {}) => ({
      data: ref(), loading: ref(false),
      run: data => { globalThis.__applicationRuntimeTest.pendingRelogin = request(data).then(onSuccess) },
    })
  `,
  '@micro-zoe/micro-app': `export default { router: { setBaseAppRouter() {} }, setGlobalData() {} }`,
  'ant-design-vue': `export const Modal = { warning() {} }; export const notification = { error() {} }; export const message = { success() {}, error() {}, warning() {}, info() {} }; export default {}`,
  '@jetlinks-web-core/locales': `export default { global: { t: key => key, locale: { value: 'zh' } } }`,
  '@jetlinks-web-core/utils': `
    export * from '${source('utils/project-runtime.ts')}'
    export * from '${source('utils/request-context.ts')}'
    export * from '${source('utils/project-storage.ts')}'
    export * from '${source('utils/application-scope.ts')}'
    export * from '${source('utils/menu.ts')}'
    export const modules = () => ({})
    export const routerFallback = () => {}
    export const isAiClientToolSilentRequest = () => false
    export const getPackageConfig = () => ({})
  `,
  '@jetlinks-web-core/utils/menuLocale': `
    export const getMenuLocaleText = (item, field) => item[field]
    export const retainMenuSourceLabels = (meta) => meta ?? {}
    export const getMenuSourceTexts = () => new Set()
  `,
  '@jetlinks-web-core/utils/modules': `export const modules = () => ({}); export const getModulesMenu = () => [];`,
  '@jetlinks-web-core/utils/module-registry': `export const moduleRegistry = { getPackageConfig: () => ({}) }`,
  '@jetlinks-web-core/store/verify': `export const useVerifyStore = () => ({})`,
  '@jetlinks-web-core/store/application': `
    export const useApplication = () => globalThis.__applicationRuntimeTest.microApplication
  `,
  '@jetlinks-web-core/views/account/center/data': `export const tabList = []`,
  '@jetlinks-web-core/store/user': `export const useUserStore = () => globalThis.__applicationRuntimeTest.user`,
  '@jetlinks-web-core/store/system': `export const useSystemStore = () => globalThis.__applicationRuntimeTest.system`,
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
    export { handleSiderBreadcrumb } from '${source('store/menu.ts')}'
  `,
  '@jetlinks-web-core/router/globModules': `export const collectCoreRouteOverrides = () => globalThis.__applicationRuntimeTest.coreRouteOverrides; export const getGlobModules = () => ({ overview: async () => ({}), ...globalThis.__applicationRuntimeTest.asyncRoutes })`,
  '@jetlinks-web-core/router/extraMenu': `export const getExtraRouters = () => ({})`,
  'basic-routes': `
    export { USER_CENTER_ROUTE, INIT_HOME, OAuth2 } from '${source('router/basic.ts')}'
    export { LOGIN_ROUTE } from '${source('router/basic.ts')}'
    export const Forbidden = { path: '/403', name: 'Forbidden', component: {}, meta: { skipMenuFetch: true } }
  `,
  'vue-router': `export * from 'vue-router-real'; import { createMemoryHistory } from 'vue-router-real'; export const createWebHashHistory = createMemoryHistory; export const useRoute = () => globalThis.__applicationRuntimeTest.route;`,
}

const createState = () => ({
  applications: apps,
  menus: [menu],
  dimensions: [],
  route: { query: {}, params: {} },
  requests: [],
  messages: [],
  user: { userInfo: { id: 'user' }, isAdmin: true, isSubAccount: false, isCurrentSession: () => true, async resolvePlatformAdmin() { return false }, init() {}, async getUserInfo() {} },
  microApplication: { appList: ['loaded'], findAppById() {}, init() {} },
  system: {
    layout: { title: '项目' }, isSessionInitializedFor: () => true,
    changeTitle(title) { document.title = title }, resetSessionInitialization() {},
  },
})

const bundle = async (environment, runtimeScope = 'project', subApp = false, options = {}) => {
  globalThis.localStorage = memoryStorage()
  localStorage.setItem('X-Access-Token', 'test-token')
  globalThis.window = {
    location: new URL(options.url || applicationUrl), sessionStorage: memoryStorage(),
    addEventListener() {}, removeEventListener() {},
    __MICRO_APP_ENVIRONMENT__: subApp,
    microApp: { getGlobalData: () => ({ api: {} }) },
  }
  globalThis.sessionStorage = window.sessionStorage
  globalThis.location = window.location
  globalThis.document = { title: '' }
  // 默认模拟业务模块提供的工作台，传空数组覆盖时验证精简构建。
  globalThis.__applicationRuntimeTest = { ...createState(), coreRouteOverrides: options.coreRouteOverrides ?? [{
    name: 'project/Workbench-parent', path: '/workbench', component: {}, redirect: { name: 'project/Workbench' },
    children: [{ name: 'project/Workbench', path: '', component: {}, meta: { security: 'authenticated', hideInMenu: true } }],
  }] }
  const boundaries = { ...fixtures }
  boundaries['vue-router'] += 'export const useRouter = () => globalThis.__applicationRuntimeTest.router;'
  if (options.saas) {
    const moduleDiscovery = `
      import saas from '${saasEntry}'
      export const modules = () => ({ saas: { name: 'saas-manager-ui', default: saas } })
    `
    boundaries['@jetlinks-web-core/utils'] = fixtures['@jetlinks-web-core/utils']
      .replace('export const modules = () => ({})', moduleDiscovery)
    boundaries['@jetlinks-web-core/utils/modules'] = moduleDiscovery + '\nexport const getModulesMenu = () => [];'
    boundaries['@jetlinks-web-core/router/globModules'] = `
      import saas from '${saasEntry}'
      export const collectCoreRouteOverrides = () => saas.getCoreRouteOverrides()
      export const getGlobModules = () => ({ overview: async () => ({}), ...globalThis.__applicationRuntimeTest.asyncRoutes })
    `
  }
  const built = await build({
    stdin: {
      contents: `
        export { default as router } from '${source('router/index.ts')}'
        export * as scope from '${source('utils/application-scope.ts')}'
        export * as runtime from '${source('utils/project-runtime.ts')}'
        export * as context from '${source('utils/request-context.ts')}'
        export * as startup from '${source('router/startup.ts')}'
        export { useBusinessApplicationStore } from '${source('store/businessApplication.ts')}'
        export { useMenuStore } from '${source('store/menu.ts')}'
        export { useAuthStore } from '${source('store/auth.ts')}'
        export { useProjectRouter } from '${source('hooks/useProjectRouter.ts')}'
        export { useLoginSuccess } from '${source('views/login/hooks/useLoginSuccess.ts')}'
        ${options.saas ? `export { useLoginSuccess as useSaasLoginSuccess } from '${path.dirname(saasEntry)}/views/login/hooks/useLoginSuccess.ts'` : ''}
        export { useReloginForm } from '${source('views/relogin/components/useReloginForm.ts')}'
        export { useUserStore as useSessionUserStore } from '${source('store/user.ts')}'
        export { useOrganizationScopeStore } from '${source('store/organizationScope.ts')}'
        export { DefaultApplicationEntryError } from '${source('router/default-entry.ts')}'
        export { useBasicLayoutVariant } from '${source('layout/hooks/useBasicLayoutVariant.ts')}'
        export { initAxios } from '${source('package.ts')}'
        export { prepareApplicationAccess } from '${source('utils/application-access.ts')}'
        export { resolveCoreRoutes } from '${source('router/coreRoutes.ts')}'
      `,
      resolveDir: root,
    },
    bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external',
    define: {
      ref: '__autoRef', computed: '__autoComputed', shallowRef: '__autoShallowRef',
      'import.meta.env': JSON.stringify({
        VITE_APP_ENVIRONMENT: environment, VITE_APP_RUNTIME_SCOPE: runtimeScope,
        VITE_APP_NAME: 'iot', VITE_TOKEN_KEY: 'X-Access-Token', BASE_URL: '/',
      }),
    },
    banner: { js: "import { ref as __autoRef, computed as __autoComputed, shallowRef as __autoShallowRef } from 'vue';" },
    plugins: [{
      name: 'external-boundaries',
      setup(builder) {
        // 生产 SaaS 路由和菜单保持真实，仅隔离样式、页面组件及 Vite 文件扫描。
        builder.onLoad({ filter: /[/\\]saas-manager-ui[/\\]index\.ts$/ }, async args => ({
          contents: (await readFile(args.path, 'utf8')).replace(/import\.meta\.glob\([^\n]+\)/g, '{}'),
          loader: 'ts', resolveDir: path.dirname(args.path),
        }))
        // Vite 的菜单资源发现属于模块扫描边界；保留生产语言解析及菜单生成逻辑。
        builder.onLoad({ filter: /[/\\](menuLocale|modules)\.ts$/ }, async args => ({
          contents: (await readFile(args.path, 'utf8')).replace(/import\.meta\.glob\([^\n]+\)/g, '{}'),
          loader: 'ts', resolveDir: path.dirname(args.path),
        }))
        builder.onResolve({ filter: /.*/ }, args => {
          const importer = args.importer.replaceAll('\\', '/')
          if (args.path === 'vue-router-real') return { path: 'vue-router', external: true }
          if (args.path.endsWith('.vue')) return { path: args.path, namespace: 'fixture' }
          if (importer === saasEntry && (args.path === './register' || args.path.endsWith('.less'))) {
            return { path: 'saas-ui-boundary', namespace: 'fixture' }
          }
          let key = args.path
          if (key.startsWith('@/')) key = `@jetlinks-web-core/${key.slice(2)}`
          if (args.path === './menuLocale') key = '@jetlinks-web-core/utils/menuLocale'
          if (args.path === '../utils/modules') key = '@jetlinks-web-core/utils/modules'
          if (args.path === './application' && importer.includes('/store/')) key = '@jetlinks-web-core/store/application'
          if (args.path === './globModules' && importer.endsWith('/router/index.ts')) key = '@jetlinks-web-core/router/globModules'
          if (args.path === './basic' && importer.endsWith('/router/coreRoutes.ts')) key = 'basic-routes'
          if (boundaries[key]) return { path: key, namespace: 'fixture' }
          if (key === '@jetlinks-web-core/router') return { path: source('router/index.ts') }
          if (key.startsWith('@jetlinks-web-core/')) return { path: source(`${key.slice('@jetlinks-web-core/'.length)}.ts`) }
        })
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: boundaries[args.path] || 'export default {}', resolveDir: root }))
      },
    }],
  })
  const modulePath = path.join(outputRoot, `${bundleIndex++}.mjs`)
  await writeFile(modulePath, built.outputFiles[0].text)
  const exports = await import(pathToFileURL(modulePath).href)
  exports.initAxios()
  return exports
}

const reset = (api, url = applicationUrl) => {
  window.location = browserLocation(url)
  window.sessionStorage.clear()
  globalThis.sessionStorage = window.sessionStorage
  globalThis.location = window.location
  localStorage.clear()
  localStorage.setItem('X-Access-Token', 'test-token')
  globalThis.__applicationRuntimeTest = { ...createState(), router: api.router }
  api.initAxios()
  api.startup.resetRouteStartupState()
  setActivePinia(createPinia())
}

// 旧子账号守卫发起整页跳转后不会完成当前导航；回归必须显式失败，不能悬挂。
const withNavigationDeadline = async promise => {
  let timer
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('navigation did not finish')), 1000) }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

try {
  // 仅 SaaS 云运营端主入口按 /menu/user-own/tree 是否为空选择租户默认导航，且不能向私有化或运行端传播默认入口。
  const cloudRoot = 'http://localhost:9200/#/'
  const cloudScenarios = [
    { name: 'new account root', target: '/' },
    { name: 'platform admin with empty menus enters tenant console', target: '/', admin: true },
    { name: 'login', login: true, target: '/' },
    { name: 'workbench direct', target: '/console/index' },
    { name: 'organization settings with empty menus', target: '/console/organization/settings', expected: '/console/organization/settings' },
    { name: 'application center', target: '/application', expected: '/application/module' },
    { name: 'application home refresh', target: '/application/module', expected: '/application/module' },
    { name: 'module category', target: '/application/module/agent', expected: '/application/module/agent' },
    { name: 'module detail', target: '/application/module/detail/agent-a', expected: '/application/module/detail/agent-a' },
    { name: 'ability detail', target: '/application/ability/scene-pack/scene-a', expected: '/application/ability/scene-pack/scene-a' },
    { name: 'old no-menu URL', target: '/403?reason=no-menu', query: {} },
    { name: 'old no-menu URL with business menus', target: '/403?reason=no-menu', menus: [menu], expected: '/overview', defaultEntry: '/overview', query: {} },
    { name: 'old no-menu URL preserves remaining query', target: '/403?reason=no-menu&tab=gateways', query: { tab: 'gateways' } },
    { name: 'old no-menu URL with menu request failure', target: '/403?reason=no-menu', menuResponse: { success: false, result: [] }, expected: '/403', initialized: false, query: {} },
    { name: 'generic forbidden', target: '/403', expected: '/403', initialized: false },
    { name: 'sub-account denied', target: '/console/index', subAccount: true, expected: '/403', initialized: false },
    { name: 'signed out', target: '/console/index', signedOut: true, expected: '/login', initialized: false },
    { name: 'business navigation', target: '/overview', menus: [menu], expected: '/overview', defaultEntry: '/overview' },
    { name: 'business menus open first server page from root', target: '/', menus: [menu], expected: '/overview', defaultEntry: '/overview' },
    { name: 'duplicate workbench menu', target: '/', menus: [{ code: 'saas-console', url: '/console', name: '工作台' }], defaultEntry: '/console' },
  ]
  // 共享 core 在纯运行端工作区也可独立运行；SaaS 装配回归仅在宿主模块存在时执行。
  for (const scenario of existsSync(saasEntry) ? cloudScenarios : []) {
    const api = await bundle('cloud', 'auto', false, { saas: true, url: cloudRoot })
    reset(api, cloudRoot)
    const state = globalThis.__applicationRuntimeTest
    state.user.isAdmin = Boolean(scenario.admin)
    state.user.isSubAccount = Boolean(scenario.subAccount)
    state.menus = scenario.menus || []
    state.menuResponse = scenario.menuResponse
    if (scenario.signedOut) localStorage.removeItem('X-Access-Token')
    if (scenario.login) await api.useLoginSuccess().handleLoginSuccess('new-token')
    await withNavigationDeadline(api.router.push(scenario.target))
    const route = api.router.currentRoute.value
    assert.equal(route.path, scenario.expected || '/console/index', scenario.name)
    if (scenario.query) assert.deepEqual(route.query, scenario.query, scenario.name)
    const store = api.useMenuStore()
    if (scenario.initialized !== false) {
      assert.equal(store.initialized, true, scenario.name)
      assert.equal(store.defaultEntryPath, scenario.defaultEntry || '/console/index', scenario.name)
      assert.equal(store.hasNoAccessibleMenu, false, scenario.name)
      assert.equal(api.runtime.isCloudTenantRuntime(), true, scenario.name)
      assert.equal(api.router.resolve('/console/index').meta.security, 'authenticated', scenario.name)
      assert.equal(api.router.resolve('/application/module/detail/agent-a').meta.security, 'authenticated', scenario.name)
      assert.notEqual(api.router.resolve('/console/Detail/project-a').meta.security, 'authenticated', scenario.name)
      assert.ok(state.requests.some(request => request.url === '/menu/user-own/tree'), scenario.name)
      if (!scenario.menus?.length) {
        assert.deepEqual(store.siderMenus.map(item => item.name), ['saas-console/index', 'workbench/gateways', 'saas-console/organizations'], scenario.name)
        assert.equal(store.firstMenuPath, undefined, scenario.name)
        assert.equal(store.hasResponeMenu, false, scenario.name)
        assert.deepEqual(api.useAuthStore().permissions, {}, scenario.name)
      } else {
        assert.equal(store.hasResponeMenu, true, scenario.name)
        assert.deepEqual(store.siderMenus.map(item => item.name), scenario.menus.map(item => item.code), scenario.name)
      }
      store.init()
      api.startup.resetRouteStartupState()
      await withNavigationDeadline(api.router.replace(scenario.target))
      assert.equal(api.router.currentRoute.value.path, scenario.expected || '/console/index', `${scenario.name}: reload`)
    }
    scenarios++
  }

  {
    const api = await bundle('cloud', 'auto', false, { url: cloudRoot })
    reset(api, cloudRoot)
    globalThis.__applicationRuntimeTest.menus = []
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.useMenuStore().defaultEntryPath, undefined, 'a cloud build without the SaaS route has no default entry')
    assert.equal(api.router.currentRoute.value.path, '/403')
    assert.equal(api.router.currentRoute.value.query.reason, 'no-menu')
    const resolved = api.resolveCoreRoutes([
      { path: '/redirect-only', name: 'redirect-only', redirect: '/account/center' },
      { name: 'Account' },
    ])
    assert.equal(resolved.routes.find(route => route.name === 'redirect-only')?.redirect, '/account/center')
    assert.equal(resolved.routes.some(route => route.name === 'Account'), false, 'name-only route removals retain their meaning')
    scenarios++
  }

  const isolatedRuntimeEntries = [
    ['cloud', 'auto', false, 'http://localhost:9200/project/#/'],
    ['cloud', 'auto', false, applicationUrl],
    ['cloud', 'auto', false, `http://localhost:9200/app/${applicationId}/#/`],
    ['saas', 'project', false, 'http://localhost:9200/project/#/'],
    ['saas', 'auto', false, 'http://localhost:9200/#/'],
    ['', 'project', false, 'http://localhost:9200/#/'],
    ['', 'auto', false, 'http://localhost:9200/#/'],
    ['', 'tenant', false, 'http://localhost:9200/#/'],
    ['cloud', 'tenant', true, cloudRoot],
  ]
  for (const [environment, runtimeScope, subApp, url] of existsSync(saasEntry) ? isolatedRuntimeEntries : []) {
    const api = await bundle(environment, runtimeScope, subApp, { saas: true, url })
    reset(api, url)
    const state = globalThis.__applicationRuntimeTest
    state.menus = []
    await withNavigationDeadline(api.router.push('/'))
    const label = `${environment}/${runtimeScope}/${subApp}/${url}`
    assert.equal(api.runtime.isCloudTenantRuntime(), false, label)
    assert.equal(api.router.hasRoute('saas-admin'), false, label)
    assert.equal(api.router.hasRoute('saas-console'), false, label)
    assert.equal(api.router.hasRoute('ApplicationCenter'), false, label)
    assert.equal(api.router.hasRoute('saas-tenant-root'), false, label)
    assert.equal(api.useMenuStore().defaultEntryPath, undefined, label)
    assert.equal(api.useMenuStore().hasNoAccessibleMenu, true, label)
    assert.equal(api.router.currentRoute.value.path, '/403', label)
    assert.equal(api.router.currentRoute.value.query.reason, 'no-menu', label)
    if (environment === '' && runtimeScope !== 'project') {
      api.useMenuStore().init()
      api.startup.resetRouteStartupState()
      state.menus = [menu]
      await withNavigationDeadline(api.router.push('/'))
      assert.equal(api.router.currentRoute.value.path, '/overview', `${label}: server menu`)
      assert.deepEqual(api.useMenuStore().siderMenus.map(item => item.name), ['overview'], `${label}: server menu`)
    }
    scenarios++
  }

  for (const [environment, runtimeScope] of [['', 'project'], ['saas', 'project'], ['saas', 'auto']]) {
    const api = await bundle(environment, runtimeScope)
    const { scope, runtime, context, startup } = api

    // 固定项目构建可以在没有项目业务上下文的根后台渲染项目壳层。
    for (const entry of ['/', '/index.html']) {
      reset(api, `http://localhost:9200${entry}#/account/center?tab=Subscribe`)
      assert.equal(api.useBasicLayoutVariant().value, runtimeScope === 'project' ? 'project' : 'tenant')
      assert.equal(runtime.isProjectRuntime(), !environment)
      assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], undefined)
      scenarios++
    }

    // 发布菜单身份唯一，但复用一个播放器；项目规范化和应用一级布局不能丢失组件定位。
    for (const owner of ['iot', 'app']) {
      reset(api, owner === 'app' ? applicationUrl : 'http://localhost:9200/project/#/')
      const state = globalThis.__applicationRuntimeTest
      state.asyncRoutes = { 'visualization/rele': async () => ({ default: { name: 'PublishedCanvas' } }) }
      const publications = ['101', '102'].map(id => ({
        id, code: `published-${id}`, name: `Published ${id}`, owner,
        url: `/visualization/release-page/${id}`,
        options: { meta: { componentCode: 'visualization/rele', authCode: 'retired', authCodes: ['retired'] } },
      }))
      state.menus = owner === 'app' ? publications : [{
        id: 'resources', code: 'resources', name: 'Resources', url: '/resources', owner,
        children: [{id: 'visualization', code: 'visualization', name: 'Visualization', url: '/resources/visualization', owner, children: publications}]
      }]
      await api.useMenuStore().queryMenus(owner === 'app' ? applicationId : false)
      for (const publication of publications) {
        const matched = api.router.resolve(publication.url).matched
        const leaf = matched.at(-1)
        assert.equal(leaf.name, publication.code)
        assert.equal(leaf.meta.componentCode, 'visualization/rele')
        assert.equal(typeof leaf.components?.default, 'function')
        assert.equal((await leaf.components.default()).default.name, 'PublishedCanvas')
        assert.ok(matched.length >= 2, 'published pages retain the surrounding layout')
        if (runtime.isProjectRuntime()) {
          assert.equal(leaf.meta.authCode, undefined)
          assert.equal(leaf.meta.authCodes, undefined)
        }
      }
      scenarios++
    }

    // 应用授权结果只注册获准的配置叶子，并保留根菜单的侧栏声明。
    reset(api)
    {
      const state = globalThis.__applicationRuntimeTest
      const sections = ['points', 'routes', 'items', 'personnel']
      const configuration = sections.map(section => ({
        id: `config-${section}`, code: `patrol/config/${section}`, name: section,
        owner: 'app', url: `/patrol/config/${section}`,
      }))
      state.asyncRoutes = Object.fromEntries(configuration.map(item => [item.code, async () => ({ default: { name: 'PatrolConfig' } })]))
      const group = { id: 'config', code: 'patrol/config', name: '基础配置', owner: 'app', url: '/patrol/config' }
      const patrol = {
        id: 'patrol-application', code: 'patrol-application', name: '巡检', owner: 'app', url: '/patrol',
        options: { meta: { applicationSidebar: true } },
      }
      const menuStore = api.useMenuStore()
      for (const allowed of [configuration, [configuration[1]]]) {
        state.menus = [{ ...patrol, children: [{ ...group, children: allowed }] }]
        await menuStore.queryMenus(applicationId)
        const root = menuStore.siderMenus.find(item => item.path === patrol.url)
        assert.equal(root.meta.applicationSidebar, true)
        assert.deepEqual(root.children[0].children.map(item => item.path).sort(), allowed.map(item => item.url).sort())
        for (const item of configuration) {
          assert.equal(menuStore.hasMenu(item.code), allowed.includes(item))
          if (allowed.includes(item)) {
            const leaf = api.router.resolve(item.url).matched.at(-1)
            assert.equal(leaf.name, item.code)
            assert.equal((await leaf.components.default()).default.name, 'PatrolConfig')
          } else {
            assert.equal(api.router.hasRoute(item.code), false)
          }
        }
        scenarios++
      }
    }

    // 裸应用入口并行读取账号和名单，不能在首个请求中把应用 ID 当作租户域名。
    for (const domain of [undefined, applicationId, 'project']) {
      reset(api, `http://localhost:9200/${applicationId}/#/`)
      if (environment && domain !== undefined) {
        localStorage.setItem(`project_${applicationId}`, JSON.stringify({ token: 'saas-token', domain }))
      }
      const state = globalThis.__applicationRuntimeTest
      state.user = api.useSessionUserStore()
      state.identity = { id: 'user', username: 'member', type: { id: 'user' } }
      await startup.bootstrapSession()
      assert.equal(state.requests[0].url, '/business-application/me')
      assert.equal(state.requests[0].headers['X-Tenant-Domain'], undefined)
      assert.equal(runtime.getApplicationRuntimeEntry().applicationId, applicationId)
      assert.equal(api.useBusinessApplicationStore().currentApplication.id, applicationId)
      const expectedDomain = environment && domain === 'project' ? 'project' : undefined
      if (environment && !expectedDomain) {
        assert.equal(api.useBusinessApplicationStore().applications.some(item => item.runtimeType === 'project'), false)
      }
      assert.equal(state.requests[1].url, '/user/detail')
      assert.equal(state.requests[1].headers['X-Tenant-Domain'], expectedDomain)
      await startup.ensureMenuRoutes(api.router, false)
      assert.equal(state.requests.at(-1).headers['X-Asset-Scope'], `business_application:${applicationId}`)
      for (const headers of [
        state.axios.requestOptions({ url: '/device/_query' }).headers,
        state.ndjson.handleRequest({ url: '/device/_query' }).headers,
        context.getUploadHeaders(),
      ]) {
        assert.equal(headers['X-Asset-Scope'], `business_application:${applicationId}`)
        assert.equal(headers['X-Tenant-Domain'], expectedDomain)
      }
      scenarios++
    }

    // 从“访问应用”进入时复制项目域名和应用 Scope，跳过本地凭证的接口仍保留项目路由。
    for (const storedDomain of ['project', undefined]) {
      reset(api, 'http://localhost:9200/project/#/application-center/ProjectApplication')
      if (environment) {
        localStorage.setItem('project_project', JSON.stringify({ token: 'saas-token', domain: storedDomain }))
      }
      const access = api.prepareApplicationAccess({
        applicationId, applicationName: '应用 A', accessContext: context.getApplicationAccessContext(),
      })
      assert.equal(access.success, true)
      if (environment) {
        const applicationStorage = JSON.parse(localStorage.getItem(`project_${applicationId}`))
        assert.equal(applicationStorage.domain, 'project')
        assert.equal(applicationStorage.scope, applicationId)
        assert.equal(applicationStorage.token, 'saas-token')
      }
      window.location = new URL(access.url)
      window.sessionStorage.clear()
      await startup.bootstrapSession()
      for (const headers of [
        globalThis.__applicationRuntimeTest.axios.requestOptions({ url: '/device/_query' }).headers,
        globalThis.__applicationRuntimeTest.ndjson.handleRequest({ url: '/device/_query' }).headers,
        context.getUploadHeaders(),
      ]) {
        assert.equal(headers['X-Asset-Scope'], `business_application:${applicationId}`)
        assert.equal(headers['X-Tenant-Domain'], environment ? 'project' : undefined)
      }
      const loginRequest = globalThis.__applicationRuntimeTest.axios.requestOptions({ url: '/authorize/captcha/config', projectContext: false })
      assert.equal(loginRequest.headers['X-Tenant-Domain'], environment ? 'project' : undefined)
      assert.equal(loginRequest.headers['X-Asset-Scope'], undefined)
      scenarios++
    }

    reset(api)
    assert.equal(runtime.isApplicationRuntime(), true)
    assert.equal(api.useBasicLayoutVariant().value, 'application')
    await startup.bootstrapSession()
    assert.equal(api.useBusinessApplicationStore().currentApplication.id, applicationId)
    assert.equal(document.title, '应用 A')
    assert.equal(globalThis.__applicationRuntimeTest.requests[0].headers[scope.APPLICATION_SCOPE_HEADER], undefined)
    await startup.ensureMenuRoutes(api.router, false)
    const menuRequest = globalThis.__applicationRuntimeTest.requests.at(-1)
    assert.deepEqual(menuRequest.data.terms, [{ column: 'owner', value: 'app' }])
    assert.equal(menuRequest.headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
    assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
    const axiosConfig = globalThis.__applicationRuntimeTest.axios.requestOptions({ url: '/device/_query' })
    const ndjsonConfig = globalThis.__applicationRuntimeTest.ndjson.handleRequest({ url: '/device/_query' })
    assert.equal(axiosConfig.headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
    assert.deepEqual(ndjsonConfig.headers, axiosConfig.headers)
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    assert.equal(axiosConfig.headers['Time-Zone'], timeZone)
    assert.equal(context.getUploadHeaders()['Time-Zone'], timeZone)
    assert.equal(axiosConfig.headers['X-Time-Zone'], undefined)
    const formatter = Intl.DateTimeFormat
    try {
      Intl.DateTimeFormat = () => { throw new Error('no time zone data') }
      const headers = context.getUploadHeaders()
      assert.equal(headers['Time-Zone'], undefined)
      assert.equal(headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
      scenarios++
    } finally {
      Intl.DateTimeFormat = formatter
    }
    for (const send of [
      config => globalThis.__applicationRuntimeTest.axios.requestOptions(config),
      config => globalThis.__applicationRuntimeTest.ndjson.handleRequest(config),
    ]) {
      const explicit = send({ url: '/device/_query', headers: AxiosHeaders.from({ 'time-zone': 'Asia/Tokyo' }) })
      assert.equal(explicit.headers['time-zone'], 'Asia/Tokyo')
      assert.equal(explicit.headers['Time-Zone'], undefined)
      assert.equal(send({ url: 'https://external.invalid/report' }).headers['Time-Zone'], undefined)
      assert.equal(send({ baseURL: '//external.invalid', url: '/report' }).headers['Time-Zone'], undefined)
    }
    assert.deepEqual(context.getUploadHeaders(), context.getRequestHeaders())
    assert.equal(context.getRequestHeaders({ applicationScope: false })[scope.APPLICATION_SCOPE_HEADER], undefined)
    assert.equal(globalThis.__applicationRuntimeTest.axios.requestOptions({ url: '/edge/device/_query' }).headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
    scenarios++

    const organization = api.useOrganizationScopeStore()
    organization.setOrganization('team')
    const { axios, ndjson } = globalThis.__applicationRuntimeTest
    const edge = { url: '/edge/device/gateway/_/status' }
    for (const headers of [axios.requestOptions({ ...edge }).headers, ndjson.handleRequest({ ...edge }).headers, context.getUploadHeaders(edge)]) {
      assert.equal(headers[scope.APPLICATION_SCOPE_HEADER], undefined)
    }
    for (const options of [{}, { orgScope: false }, { orgScope: 'other' }, { projectContext: false }]) {
      const expected = options.projectContext === false ? undefined : options.orgScope === false
        ? `business_application:${applicationId}`
        : JSON.stringify([`business_application:${applicationId}`, `org:${options.orgScope ?? 'team'}`])
      for (const headers of [
        axios.requestOptions({ url: '/device/_query', ...options }).headers,
        ndjson.handleRequest({ url: '/device/_query', ...options }).headers,
        context.getUploadHeaders(options),
      ]) assert.equal(headers[scope.APPLICATION_SCOPE_HEADER], expected)
    }
    await api.useMenuStore().queryMenus(applicationId)
    assert.equal(globalThis.__applicationRuntimeTest.requests.at(-1).headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
    window.location = browserLocation(applicationUrl.split('?')[0])
    scope.setApplicationScope()
    api.useSessionUserStore().init()
    window.location = browserLocation(applicationUrl)
    assert.equal(organization.currentOrgId, undefined)
    assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
    scenarios++

    const tabA = memoryStorage()
    const tabB = memoryStorage()
    scope.setApplicationScope(applicationId, tabA, new URL(applicationUrl))
    scope.setApplicationScope('application-b', tabB, new URL(applicationUrl))
    const withoutQuery = new URL(applicationUrl.split('?')[0])
    assert.equal(scope.resolveApplicationRuntimeEntry(true, undefined, false, withoutQuery, tabA).applicationId, applicationId)
    assert.equal(scope.resolveApplicationRuntimeEntry(true, undefined, false, withoutQuery, tabB).applicationId, 'application-b')
    const conflictingQuery = new URL(applicationUrl)
    conflictingQuery.search = '?applicationScope=legacy'
    assert.equal(scope.resolveApplicationRuntimeEntry(true, undefined, false, conflictingQuery, tabA).applicationId, applicationId)
    assert.equal(scope.resolveMenuApplicationScope('business_application:application-b'), 'application-b')
    scenarios++

    await api.useMenuStore().queryMenus('application-b')
    assert.equal(globalThis.__applicationRuntimeTest.requests.at(-1).headers[scope.APPLICATION_SCOPE_HEADER], 'business_application:application-b')
    await api.useMenuStore().queryMenus(scope.PROJECT_APPLICATION_SCOPE)
    const projectRequest = globalThis.__applicationRuntimeTest.requests.at(-1)
    assert.deepEqual(projectRequest.data.terms, [{ column: 'owner', value: 'iot' }])
    assert.equal(projectRequest.headers[scope.APPLICATION_SCOPE_HEADER], undefined)
    for (const config of [
      { applicationScope: false }, { projectContext: false },
      { applicationScope: scope.PROJECT_APPLICATION_SCOPE },
    ]) {
      const request = { url: '/device/_query', headers: { 'x-asset-scope': 'business_application:old' }, ...config }
      globalThis.__applicationRuntimeTest.axios.requestOptions(request)
      globalThis.__applicationRuntimeTest.axios.requestOptions(request)
      assert.equal(request.headers[scope.APPLICATION_SCOPE_HEADER], undefined)
      assert.equal(request.headers['x-asset-scope'], undefined)
    }
    const explicit = globalThis.__applicationRuntimeTest.axios.requestOptions({
      url: '/device/_query', headers: { 'x-asset-scope': 'business_application:business_application:application-b' },
    })
    assert.equal(explicit.headers[scope.APPLICATION_SCOPE_HEADER], 'business_application:application-b')
    scenarios++

    // Edge transports must discard cloud context, including explicit headers and retry residue.
    reset(api)
    if (environment) {
      localStorage.setItem(`project_${applicationId}`, JSON.stringify({ token: 'saas-token', domain: 'project', scope: applicationId }))
    }
    localStorage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'verify-key', token: 'verify-token' }))
    const assertEdgeHeaders = (headers, name) => {
      assert.equal(Object.keys(headers).some(key => ['x-tenant-domain', 'x-asset-scope'].includes(key.toLowerCase())), false, name)
      // /api 是保留入口，不能读取残留的 project_api。
      assert.equal(headers['X-Access-Token'], environment && !window.location.pathname.startsWith('/api/') ? 'saas-token' : 'test-token', name)
      assert.equal(headers['x-verify-key'], 'verify-key', name)
      assert.equal(headers['x-verify-token'], 'verify-token', name)
    }
    const edgeTargets = [
      { url: '/edge/device/gateway-1/_/device-instance/_query' },
      { url: '/api/edge/device/gateway-1/_' },
      { url: 'edge/device/gateway-1/_/file/upload', baseURL: '/api' },
      { url: '/edge/product/product-1/_/system/config/front' },
      { url: 'https://proxy.example/api/edge/device/gateway-1/_/device-instance/_query' },
      { url: '//proxy.example/api/edge/device/gateway-1/_/device-instance/_query' },
      { url: '/device-instance/_query', baseURL: '/api/edge/device/gateway-1/_' },
      { url: 'device-instance/_query', baseURL: 'https://proxy.example/api/edge/device/gateway-1/_/' },
    ]
    for (const target of edgeTargets) {
      for (const [name, send] of [
        ['axios', config => globalThis.__applicationRuntimeTest.axios.requestOptions(config)],
        ['ndjson', config => globalThis.__applicationRuntimeTest.ndjson.handleRequest(config)],
      ]) {
        for (const makeHeaders of [value => ({ ...value }), value => AxiosHeaders.from(value)]) {
          const request = {
            ...target, applicationScope: 'explicit-application',
            headers: makeHeaders({
              'X-Tenant-Domain': 'old-project', 'x-tenant-domain': 'stale-project',
              'X-Asset-Scope': 'business_application:old', 'x-AsSeT-sCoPe': 'device:old',
              'X-Custom': 'retained',
            }),
          }
          assertEdgeHeaders(send(request).headers, name)
          assert.equal(request.headers['X-Custom'], 'retained', name)
          request.headers['x-tenant-domain'] = 'retry-project'
          request.headers['x-asset-scope'] = 'business_application:retry'
          assertEdgeHeaders(send(request).headers, `${name} retry`)
        }
      }
      assertEdgeHeaders(context.getRequestHeaders({ ...target, applicationScope: 'explicit-application' }), 'fetch')
      assertEdgeHeaders(context.getUploadHeaders(target), 'upload')
      scenarios++
    }

    // Cloud management URLs and proxy strings in query/hash must retain their normal scope.
    for (const target of [
      { url: '/edge/device/_query' },
      { url: '/edge/device/gateway-1' },
      { url: '/edge/device/gateway-1/_query' },
      { url: '/device/_query?next=/edge/device/gateway-1/_/device-instance' },
      { url: '/device/_query#example=/edge/device/gateway-1/_/device-instance' },
      { url: 'https://cloud.example/api/device/_query', baseURL: '/edge/device/gateway-1/_' },
    ]) {
      for (const headers of [
        globalThis.__applicationRuntimeTest.axios.requestOptions({ ...target }).headers,
        globalThis.__applicationRuntimeTest.ndjson.handleRequest({ ...target }).headers,
        context.getUploadHeaders(target),
      ]) {
        assert.equal(headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
        assert.equal(headers['X-Tenant-Domain'], environment ? 'project' : undefined)
      }
      scenarios++
    }

    // Upload/fetch helpers can receive the edge base from the saved API without an explicit URL.
    if (environment) {
      localStorage.setItem(`project_${applicationId}`, JSON.stringify({
        token: 'saas-token', domain: 'project', scope: applicationId,
        apiUrl: 'https://proxy.example/api/edge/device/gateway-1/_',
      }))
      assertEdgeHeaders(context.getUploadHeaders(), 'stored edge API')
      assert.equal(new URL(context.getRequestBaseApi()).origin, 'https://proxy.example')
      for (const headers of [
        globalThis.__applicationRuntimeTest.axios.requestOptions({ url: '/device/_query' }).headers,
        globalThis.__applicationRuntimeTest.ndjson.handleRequest({ url: '/device/_query' }).headers,
        context.getUploadHeaders(),
      ]) {
        assert.equal(headers['Time-Zone'], undefined, 'legacy cross-origin API must not require another CORS header')
      }
      const explicit = globalThis.__applicationRuntimeTest.axios.requestOptions({
        url: '/device/_query', headers: { 'Time-Zone': 'UTC' },
      })
      assert.equal(explicit.headers['Time-Zone'], 'UTC')
      scenarios++
    }

    // Remote edge pages rewrite relative URLs only after normal header injection.
    for (const terminal of ['cloud', 'cloud-pc']) {
      reset(api, 'http://localhost:9200/api/ui/edge/cloud/default/#/overview')
      if (environment) assert.equal(api.useBasicLayoutVariant().value, 'tenant')
      localStorage.setItem('terminal', terminal)
      localStorage.setItem('thingType', 'device')
      localStorage.setItem('thingId', 'gateway-1')
      localStorage.setItem('proxy', '/api')
      localStorage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'verify-key', token: 'verify-token' }))
      if (environment) {
        localStorage.setItem('project_api', JSON.stringify({ token: 'saas-token', domain: 'project', scope: applicationId }))
      }
      for (const send of [
        config => globalThis.__applicationRuntimeTest.axios.requestOptions(config),
        config => globalThis.__applicationRuntimeTest.ndjson.handleRequest(config),
      ]) {
        const request = send({
          url: '/device-instance/_query', applicationScope: 'explicit-application',
          headers: { 'x-tenant-domain': 'stale-project', 'x-asset-scope': 'device:old' },
        })
        assert.equal(request.baseURL, context.getFromCloudPathName())
        assert.equal(request.url, 'device-instance/_query')
        assertEdgeHeaders(request.headers, terminal)
        assertEdgeHeaders(send(request).headers, `${terminal} retry`)
      }
      assertEdgeHeaders(context.getUploadHeaders({ applicationScope: 'explicit-application' }), `${terminal} upload`)
      scenarios++
    }

    // Exercise the actual switcher and access utility, including SaaS parent-project restoration.
    reset(api)
    if (environment) {
      const storage = { token: 'saas-token', apiUrl: '/api', domain: 'project', name: '项目', id: 'project-id', scope: applicationId }
      localStorage.setItem(`project_${applicationId}`, JSON.stringify(storage))
      localStorage.setItem('project_project', JSON.stringify({ ...storage, scope: undefined }))
    }
    await startup.bootstrapSession()
    globalThis.__applicationRuntimeTest.menus = []
    assert.equal(await api.useBusinessApplicationStore().switchApplication('application-b'), true)
    const target = new URL(globalThis.__applicationRuntimeTest.assignedUrl)
    assert.equal(target.pathname, environment ? '/app/application-b/' : '/')
    assert.equal(target.hash, environment ? '#/' : '#/?applicationScope=application-b')
    assert.equal(globalThis.__applicationRuntimeTest.requests.at(-1).headers[scope.APPLICATION_SCOPE_HEADER], 'business_application:application-b')
    window.location = Object.assign(target, { assign: url => { globalThis.__applicationRuntimeTest.assignedUrl = url } })
    setActivePinia(createPinia())
    startup.resetRouteStartupState()
    await startup.bootstrapSession()
    assert.equal(api.useBusinessApplicationStore().currentApplication.id, 'application-b')
    // 应用直登后即使父项目没有缓存，明确切回时仍使用当前已准入会话。
    localStorage.removeItem('project_project')
    assert.equal(await api.useBusinessApplicationStore().switchApplication(scope.PROJECT_APPLICATION_SCOPE), true)
    if (environment) {
      const restored = JSON.parse(localStorage.getItem('project_project'))
      assert.equal(restored.token, 'saas-token')
      assert.equal(restored.domain, 'project')
      assert.equal(restored.scope, undefined)
    }
    const projectTarget = new URL(globalThis.__applicationRuntimeTest.assignedUrl, window.location.origin)
    assert.equal(projectTarget.pathname, environment ? '/project/' : '/')
    assert.equal(projectTarget.hash, '#/403?reason=no-menu')
    window.location = projectTarget
    assert.equal(runtime.isApplicationRuntime(), false)
    assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], undefined)
    scenarios++

    // Cached entry A must not affect another pathname, a fresh tab, or explicit project intent.
    assert.equal(scope.resolveApplicationRuntimeEntry(true, undefined, false, new URL('http://localhost:9100/project/#/overview'), window.sessionStorage).type, 'project')
    assert.equal(scope.resolveApplicationRuntimeEntry(true, undefined, false, new URL(`http://localhost:9100/${applicationId}/#/overview`), memoryStorage()).type, 'project')
    for (const value of ['', scope.PROJECT_APPLICATION_SCOPE]) {
      window.location = new URL(`${applicationUrl.split('?')[0]}?applicationScope=${value}`)
      assert.equal(runtime.isApplicationRuntime(), false)
      assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], undefined)
    }
    scenarios++

    reset(api, 'http://localhost:9100/project/#/overview')
    await startup.bootstrapSession()
    assert.equal(api.useBusinessApplicationStore().currentApplication.runtimeType, 'project')
    await api.useMenuStore().queryMenus()
    assert.equal(globalThis.__applicationRuntimeTest.requests.at(-1).headers[scope.APPLICATION_SCOPE_HEADER], undefined)
    assert.equal(api.useBasicLayoutVariant().value, 'project')
    scenarios++

    const applicationRole = { type: 'role', options: { applicationId } }
    const projectRole = { type: 'role', options: {} }
    const projectUrl = 'http://localhost:9100/p_vdhvrs/#/'
    const prepareProject = (dimensions, applications = apps) => {
      reset(api, projectUrl)
      const state = globalThis.__applicationRuntimeTest
      state.user.isAdmin = false
      state.dimensions = dimensions
      state.applications = applications
      if (environment) {
        localStorage.setItem('project_p_vdhvrs', JSON.stringify({ token: 'project-token', domain: 'p_vdhvrs' }))
      }
      return state
    }

    for (const [name, dimensions, onlyApplications] of [
      ['project', [projectRole], false],
      ['mixed', [applicationRole, projectRole], false],
      ['application', [applicationRole], true],
      ['object-type', [{ ...applicationRole, type: { id: 'role' } }], true],
      ['ignored-project', [applicationRole, { ...projectRole, options: { ignore: true } }], true],
      ['ignored-application', [{ type: 'role', options: { applicationId, ignore: true } }], false],
      ['empty', [], false],
      ['tenant', [{ type: 'tenant' }, { type: 'business_application' }], false],
      ['blank-application', [{ type: 'role', options: { applicationId: '  ' } }], false],
    ]) {
      const state = prepareProject(dimensions)
      state.menus = [{ ...menu, owner: onlyApplications ? 'app' : 'iot' }]
      assert.equal(await startup.bootstrapSession(), onlyApplications, name)
      if (onlyApplications) {
        assert.equal(new URL(state.assignedUrl).pathname, environment ? `/app/${applicationId}/` : '/', name)
        // Continue at the real application URL, preserving requests to verify every menu stayed in scope.
        window.location = new URL(state.assignedUrl)
        setActivePinia(createPinia())
        await startup.bootstrapSession()
      }
      await startup.ensureMenuRoutes(api.router, false)
      const authorizationIndex = state.requests.findIndex(request => request.url === '/authorize/me')
      const menuRequests = state.requests.filter(request => request.url === '/menu/user-own/tree')
      assert.ok(authorizationIndex >= 0 && authorizationIndex < state.requests.findIndex(request => request.url === '/menu/user-own/tree'), name)
      assert.equal(state.requests[authorizationIndex].headers[scope.APPLICATION_SCOPE_HEADER], undefined, name)
      assert.equal(state.requests[authorizationIndex].headers['X-Tenant-Domain'], environment ? 'p_vdhvrs' : undefined, name)
      assert.ok(menuRequests.every(request => request.data.terms[0].value === (onlyApplications ? 'app' : 'iot')), name)
      assert.ok(menuRequests.every(request => request.headers[scope.APPLICATION_SCOPE_HEADER] === (onlyApplications ? `business_application:${applicationId}` : undefined)), name)
      scenarios++
    }

    // API ordering wins over role ordering, including a first application other than the role's application.
    {
      const state = prepareProject([applicationRole], [...apps].reverse())
      assert.equal(await startup.bootstrapSession(), true)
      assert.equal(new URL(state.assignedUrl).pathname, environment ? '/app/application-b/' : '/')
      assert.equal(state.requests.at(-1).headers[scope.APPLICATION_SCOPE_HEADER], 'business_application:application-b')
      scenarios++
    }

    for (const mode of ['administrator', 'explicit-project', 'authenticated-page']) {
      const state = prepareProject([applicationRole])
      if (mode === 'administrator') state.user.isAdmin = true
      if (mode === 'explicit-project') window.location.hash = `#/?applicationScope=${scope.PROJECT_APPLICATION_SCOPE}`
      assert.equal(await startup.bootstrapSession(mode !== 'authenticated-page'), false)
      assert.equal(state.requests.some(request => request.url === '/authorize/me'), false)
      assert.equal(state.assignedUrl, undefined)
      scenarios++
    }

    // 名单不可用时没有默认应用可选，登录和已有会话都应继续按项目菜单判断权限。
    for (const failure of [
      { applicationError: new Error('application network failed') },
      { applicationError: { response: { status: 500 } } },
      { applicationResponse: { success: false, result: apps } },
      { applicationResponse: { success: true, result: null } },
    ]) {
      const state = prepareProject([applicationRole])
      Object.assign(state, failure)
      state.menus = [{ ...menu, owner: 'iot' }]
      await api.useLoginSuccess().handleLoginSuccess('new-token')
      assert.equal(window.location.hash, '#/')
      assert.equal(state.assignedUrl, undefined)
      assert.equal(await startup.bootstrapSession(), false)
      assert.equal(await startup.ensureMenuRoutes(api.router, false), true)
      assert.equal(state.requests.filter(request => request.url === '/business-application/me').length, 1)
      const menuRequest = state.requests.find(request => request.url === '/menu/user-own/tree')
      assert.equal(menuRequest.data.terms[0].value, 'iot')
      assert.equal(menuRequest.headers[scope.APPLICATION_SCOPE_HEADER], undefined)
      assert.deepEqual(state.messages, [])
      scenarios++
    }

    for (const failure of ['authorization-network', 'authorization-result', 'empty-applications', 'menu-response', 'menu-network']) {
      const state = prepareProject([applicationRole])
      if (failure === 'authorization-network') state.authorizationError = new Error('authorization network failed')
      if (failure === 'authorization-result') state.authorizationResponse = { success: false }
      if (failure === 'empty-applications') state.applications = []
      if (failure === 'menu-response') state.menuResponse = { success: false, result: [] }
      if (failure === 'menu-network') state.menuError = new Error('menu request failed')
      const originalError = console.error
      try {
        console.error = () => {}
        await api.router.push('/')
      } finally {
        console.error = originalError
      }
      assert.equal(api.router.currentRoute.value.path, '/403', failure)
      assert.equal(state.assignedUrl, undefined, failure)
      assert.ok(state.messages.length > 0, failure)
      assert.equal(state.requests.some(request => request.url === '/menu/user-own/tree' && request.data.terms[0]?.value !== 'app'), false, failure)
      assert.equal(state.requests.some(request => request.url === '/menu/user-own/tree'), failure.startsWith('menu-'), failure)
      scenarios++
    }

    for (const onlyApplications of [false, true]) {
      const state = prepareProject(onlyApplications ? [applicationRole] : [applicationRole, projectRole])
      state.menus = []
      await api.useLoginSuccess().handleLoginSuccess('new-token')
      const menuRequests = state.requests.filter(request => request.url === '/menu/user-own/tree')
      if (onlyApplications) {
        assert.equal(new URL(state.assignedUrl).pathname, environment ? `/app/${applicationId}/` : '/')
        assert.ok(menuRequests.every(request => request.headers[scope.APPLICATION_SCOPE_HEADER] === `business_application:${applicationId}`))
      } else {
        assert.equal(new URL(window.location.href, projectUrl).pathname, environment ? '/p_vdhvrs/' : '/')
        assert.equal(menuRequests.length, 0)
      }
      assert.equal(state.requests.filter(request => request.url === '/authorize/me').length, 1)
      assert.equal(state.requests.find(request => request.url === '/authorize/me').headers['X-Access-Token'], 'new-token')
      scenarios++
    }

    // 直接打开应用不需要 query 或缓存，账号后缀只提供租户域，不能改变入口。
    if (environment) {
      for (const [username, domain, denied, owner] of [
        ['yy@p_l9696y', 'p_l9696y'],
        ['a@b@p_l9696y', 'p_l9696y'],
        ['user@example.com', undefined],
        ['yy@p_l9696y', 'p_l9696y', true],
        ['yy@p_l9696y', 'p_l9696y', false, 'member'],
        ['yy@p_l9696y', 'p_l9696y', false, 'other'],
      ]) {
        reset(api, `http://localhost:9100/app/${applicationId}/#/login`)
        const state = globalThis.__applicationRuntimeTest
        assert.equal(runtime.getProjectCodeFromLocation(), '')
        assert.equal(runtime.getProjectIdFromLocation(), applicationId)
        const { createProjectHref } = api.useProjectRouter()
        assert.equal(createProjectHref('/overview'), `/app/${applicationId}/#/overview`)
        assert.equal(createProjectHref('/overview', applicationId), `/app/${applicationId}/#/overview`)
        assert.equal(createProjectHref('/overview', 'other-project'), '/other-project/#/overview')
        assert.equal(scope.getApplicationScopeFromLocation(), applicationId)
        assert.equal(runtime.isProjectRuntime(), true)
        state.user.userInfo = { id: 'member' }
        if (denied) {
          state.applications = [{ id: 'other-app', name: '其他应用', projectId: 'project', templateId: 'template' }]
        }
        if (owner || denied) {
          sessionStorage.setItem('saas-manager-ui:login-redirect-owner', owner || 'member')
          state.route.query.redirect = '/overview?tab=1'
        }
        await api.useLoginSuccess().handleLoginSuccess('application-token', { username })
        const storage = JSON.parse(localStorage.getItem(`project_${applicationId}`))
        assert.equal(storage.domain, domain)
        assert.equal(storage.scope, applicationId)
        assert.equal(storage.token, 'application-token')
        assert.equal(localStorage.getItem('project_p_l9696y'), null)
        assert.equal(localStorage.getItem('project_example.com'), null)
        assert.equal(state.requests[0].url, '/business-application/me')
        assert.equal(state.requests[0].headers['X-Tenant-Domain'], domain)
        assert.equal(state.requests[0].headers['X-Asset-Scope'], undefined)
        assert.equal(state.requests.some(request => request.url === '/authorize/me'), false)
        assert.equal(window.location.pathname, `/app/${applicationId}/`)
        assert.equal(window.location.hash, denied ? '#/403' : owner === 'member' ? '#/overview?tab=1' : '#/')
        assert.equal(sessionStorage.getItem('saas-manager-ui:login-redirect-owner'), null)
        scenarios++
      }

      // 通过 /app/{id} 直接登录时，/business-application/me 返回空数组或系统辅助配置失败不拦截，继续请求目标应用菜单。
      for (const [hasMenu, systemFailure] of [[true, false], [true, true], [false, false]]) {
        const directUrl = `http://localhost:9100/app/${applicationId}/#/login`
        const directApi = await bundle(environment, 'project', false, { url: directUrl })
        reset(directApi, directUrl)
        const state = globalThis.__applicationRuntimeTest
        state.user.userInfo = { id: 'member' }
        state.applications = []
        state.menus = hasMenu ? [{ ...menu, owner: 'app' }] : []
        if (systemFailure) {
          state.system = {
            ...state.system,
            isSessionInitializedFor: () => false,
            async queryVersion() { throw new Error('version unavailable') },
          }
        }
        await directApi.useLoginSuccess().handleLoginSuccess('application-token', { username: 'yy@p_l9696y' })
        assert.equal(window.location.pathname, `/app/${applicationId}/`)
        assert.equal(window.location.hash, '#/')
        const originalError = console.error
        const loggedErrors = []
        try {
          if (systemFailure) console.error = (...args) => loggedErrors.push(args)
          await withNavigationDeadline(directApi.router.push('/'))
        } finally {
          console.error = originalError
        }
        if (systemFailure) assert.ok(loggedErrors.length >= 1)
        const menuRequests = state.requests.filter(request => request.url === '/menu/user-own/tree')
        assert.equal(menuRequests.length, 1)
        assert.equal(menuRequests[0].headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
        assert.equal(menuRequests[0].data.terms[0]?.value, 'app')
        assert.equal(directApi.router.currentRoute.value.path, hasMenu ? '/overview' : '/403')
        assert.equal(directApi.router.currentRoute.value.query.reason, hasMenu ? undefined : 'no-menu')
        scenarios++
      }
    }

    // Explicit application links stay on that application after login, including username@project accounts.
    {
      reset(api, 'http://localhost:9100/application-b/#/login?applicationScope=application-b')
      const state = globalThis.__applicationRuntimeTest
      state.user.isAdmin = false
      state.dimensions = [applicationRole]
      if (environment) {
        localStorage.setItem('project_application-b', JSON.stringify({ token: 'previous-token', domain: 'p_vdhvrs', scope: 'application-b' }))
      }
      await api.useLoginSuccess().handleLoginSuccess('application-token', { username: 'testyy@p_vdhvrs' })
      assert.equal(new URL(window.location.href).pathname, environment ? '/app/application-b/' : '/')
      assert.equal(scope.getRouteQueryParam(window.location, 'applicationScope'), environment ? null : 'application-b')
      assert.equal(state.requests.some(request => request.url === '/authorize/me' || request.url === '/menu/user-own/tree'), false)
      assert.equal(state.requests[0].headers['X-Access-Token'], 'application-token')
      scenarios++
    }

    {
      const state = prepareProject([applicationRole])
      state.authorizationError = new Error('authorization unavailable')
      await api.useLoginSuccess().handleLoginSuccess('new-token')
      assert.equal(new URL(window.location.href).hash, '#/403')
      assert.equal(state.requests.some(request => request.url === '/menu/user-own/tree'), false)
      scenarios++
    }

    // Concurrent reads merge; logout and a late old response cannot restore the previous account's decision.
    {
      const state = prepareProject([applicationRole])
      const auth = api.useAuthStore()
      let release
      state.authorizationWait = new Promise(resolve => { release = resolve })
      const old = auth.hasOnlyApplicationRoles()
      const oldRejected = assert.rejects(old, /session changed/)
      const duplicateRejected = assert.rejects(auth.hasOnlyApplicationRoles(), /session changed/)
      assert.equal(state.requests.filter(request => request.url === '/authorize/me').length, 1)
      auth.init()
      state.authorizationWait = undefined
      state.dimensions = [projectRole]
      assert.equal(await auth.hasOnlyApplicationRoles(), false)
      release()
      await Promise.all([oldRejected, duplicateRejected])
      assert.equal(await auth.hasOnlyApplicationRoles(), false)
      assert.equal(state.requests.filter(request => request.url === '/authorize/me').length, 2)
      scenarios++
    }

    // 名单查询失败只能使用原入口的 Scope 请求菜单，不能伪造应用信息或改用项目菜单。
    for (const failure of [
      { applicationError: { status: 404 } },
      { applicationError: new Error('network unavailable') },
      { applicationResponse: { success: false, status: 500, result: [] } },
      { applicationResponse: '<html>Bad Gateway</html>' },
    ]) {
      reset(api)
      const state = globalThis.__applicationRuntimeTest
      Object.assign(state, failure)
      const store = api.useBusinessApplicationStore()
      await startup.bootstrapSession()
      assert.equal(store.loading, false)
      assert.equal(store.scopeSupported, false)
      assert.equal(store.currentApplication, undefined)
      assert.equal(await startup.ensureMenuRoutes(api.router, false), true)
      const menuRequests = state.requests.filter(request => request.url === '/menu/user-own/tree')
      assert.equal(menuRequests.length, 1)
      assert.equal(menuRequests[0].data.terms[0].value, 'app')
      assert.equal(menuRequests[0].headers[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
      assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
      state.applicationError = undefined
      state.applicationResponse = undefined
      await store.refreshApplications()
      assert.equal(store.scopeSupported, true)
      assert.equal(store.currentApplication.id, applicationId)
      state.applicationError = new Error('refresh failed')
      await assert.rejects(store.refreshApplications(), /refresh failed/)
      assert.equal(store.currentApplication.id, applicationId)
      assert.equal(store.loading, false)
      scenarios++
    }

    // 超时后仅保留原应用的菜单查询。切换目标或重试确认不是成员时不能复用。
    {
      reset(api)
      const state = globalThis.__applicationRuntimeTest
      state.applicationError = Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
      await startup.bootstrapSession()
      assert.equal(state.requests[0].timeout, undefined)
      window.location.hash = '#/overview?applicationScope=application-b'
      await assert.rejects(startup.ensureMenuRoutes(api.router, false), scope.ApplicationEntryUnavailableError)
      window.location.hash = `#/overview?applicationScope=${applicationId}`
      state.applicationError = undefined
      state.applications = [apps[1]]
      await assert.rejects(api.useBusinessApplicationStore().refreshApplications(), scope.ApplicationEntryUnavailableError)
      await assert.rejects(startup.ensureMenuRoutes(api.router, false), scope.ApplicationEntryUnavailableError)
      assert.equal(state.requests.some(request => request.url === '/menu/user-own/tree'), false)
      scenarios++
    }

    for (const failure of ['missing', 'invalid-menu-response', 'unauthorized']) {
      reset(api)
      const state = globalThis.__applicationRuntimeTest
      if (failure === 'missing') state.applications = []
      if (failure === 'invalid-menu-response') state.menus = null
      if (failure === 'unauthorized') state.applicationError = { response: { status: 401 } }
      if (failure === 'invalid-menu-response') {
        await startup.bootstrapSession()
        await assert.rejects(startup.ensureMenuRoutes(api.router, false), /Failed to load menus/)
        assert.equal(api.useMenuStore().initialized, false)
      } else {
        await startup.bootstrapSession()
        await assert.rejects(startup.ensureMenuRoutes(api.router, false), scope.ApplicationEntryUnavailableError)
        assert.equal(state.requests.some(request => request.url === '/menu/user-own/tree'), false)
      }
      scenarios++
    }

    reset(api, 'http://localhost:9100/project/#/overview')
    globalThis.__applicationRuntimeTest.applicationError = { status: 404 }
    await startup.bootstrapSession()
    assert.equal(api.useBusinessApplicationStore().scopeSupported, false)
    await startup.ensureMenuRoutes(api.router, false)
    assert.equal(globalThis.__applicationRuntimeTest.requests.at(-1).headers[scope.APPLICATION_SCOPE_HEADER], undefined)
    scenarios++

    reset(api)
    await api.router.push(`/overview?applicationScope=${applicationId}`)
    await api.router.push('/overview?filter=online')
    assert.equal(api.router.currentRoute.value.query.applicationScope, applicationId)
    assert.equal(api.router.currentRoute.value.query.filter, 'online')
    window.location = new URL(`http://localhost:9100/${applicationId}/#${api.router.currentRoute.value.fullPath}`)
    window.sessionStorage.clear()
    assert.equal(runtime.isApplicationRuntime(), true)
    scenarios++

    for (const failure of ['missing', 'empty-menu', 'menu-request']) {
      reset(api)
      const state = globalThis.__applicationRuntimeTest
      if (failure === 'missing') state.applications = []
      if (failure === 'empty-menu') state.menus = []
      if (failure === 'menu-request') state.menuResponse = { success: false, result: [], message: 'menu unavailable' }
      const errors = []
      const originalError = console.error
      try {
        console.error = (...args) => errors.push(args)
        const path = failure === 'menu-request' ? '/' : failure === 'missing' ? '/account/center' : '/invalid'
        await api.router.push(`${path}?applicationScope=${applicationId}`)
      } finally {
        console.error = originalError
      }
      if (failure === 'empty-menu') {
        // The missing deep link is forbidden, but application admission and the menu request succeeded.
        assert.equal(errors.length, 0)
        const removeRoute = api.router.addRoute({ name: 'module-business-page', path: '/module-business-page', component: {} })
        try {
          await withNavigationDeadline(api.router.push('/module-business-page'))
          assert.equal(api.router.currentRoute.value.path, '/403', 'pre-registered business routes still require menu access')
        } finally {
          removeRoute()
        }
      } else {
        assert.equal(errors.length, 1)
        if (failure === 'menu-request') assert.equal(errors[0][1].message, 'menu unavailable')
        else assert.ok(errors[0][1] instanceof scope.ApplicationEntryUnavailableError)
      }
      assert.equal(api.router.currentRoute.value.path, '/403')
      assert.equal(state.requests.some(request => request.url === '/menu/user-own/tree' && request.data.terms[0].value === 'iot'), false)
      assert.equal(api.router.currentRoute.value.query.reason, failure === 'empty-menu' ? 'no-menu' : undefined)
      if (failure === 'menu-request') assert.equal(state.messages.at(-1)[0], 'components.BusinessApplicationSwitcher.loadFailed')
      scenarios++
    }

    if (environment) {
      reset(api, `http://localhost:9100/${applicationId}/#/overview`)
      localStorage.setItem(`project_${applicationId}`, JSON.stringify({ token: 'saas-token', scope: applicationId, domain: 'project' }))
      assert.equal(runtime.isApplicationRuntime(), true)
      assert.equal(context.getRequestHeaders()[scope.APPLICATION_SCOPE_HEADER], `business_application:${applicationId}`)
      window.location.hash = '#/overview?applicationScope='
      assert.equal(runtime.isApplicationRuntime(), false)
      setActivePinia(createPinia())
      startup.resetRouteStartupState()
      await api.router.push('/overview?applicationScope=')
      await api.router.push('/overview?filter=online')
      assert.equal(api.router.currentRoute.value.query.applicationScope, '')
      window.location.hash = `#${api.router.currentRoute.value.fullPath}`
      assert.equal(runtime.isApplicationRuntime(), false)
      scenarios++
    }
  }

  const redirectKey = 'saas-manager-ui:login-redirect'
  const ownerKey = redirectKey + '-owner'
  // 运营端实际 Login 覆盖与菜单注册一起验证，冷启动扫码不能被其他标签页的账号误认领。
  if (existsSync(saasEntry)) {
    const api = await bundle('cloud', 'auto', false, { saas: true, url: cloudRoot })
    reset(api, cloudRoot)
    const state = globalThis.__applicationRuntimeTest
    state.router = api.router
    state.user = api.useSessionUserStore()
    state.identity = { id: 'member', username: 'member' }
    localStorage.removeItem('X-Access-Token')
    localStorage.setItem('userId', 'another-tab')
    const scan = '/device-asset/scan?t=scan-123'
    await withNavigationDeadline(api.router.push(scan))
    state.route = api.router.currentRoute.value
    assert.equal(state.route.name, 'Login')
    assert.equal(state.route.query.redirect, scan)
    assert.equal(sessionStorage.getItem(ownerKey), null)
    await api.useSaasLoginSuccess().handleLoginSuccess('new-token')
    assert.equal(window.location.hash, '#' + scan)
    scenarios++
  }

  const projectRoot = 'http://localhost:9200/project/#/'
  const loginFixture = async (target, onlyApplications = false) => {
    const api = await bundle('saas', 'auto')
    reset(api, projectRoot + target)
    const state = globalThis.__applicationRuntimeTest
    state.user = api.useSessionUserStore()
    state.identity = { id: 'member', username: 'member', type: { id: 'subAccount' } }
    state.dimensions = [{ type: 'role', options: onlyApplications ? { applicationId } : {} }]
    state.menus = [{ ...menu, owner: onlyApplications ? 'app' : 'iot' }]
    localStorage.setItem('project_project', JSON.stringify({ token: 'project-token', domain: 'project' }))
    return { api, state }
  }

  for (const scenario of [
    { reason: 'logout', owner: 'member' },
    { owner: 'previous' },
    { owner: 'member', restore: true },
    { owner: 'member', restore: true, target: '/missing', fallback: true },
    { owner: 'previous', onlyApplications: true },
    { reason: 'logout', onlyApplications: true },
    { owner: 'previous', options: { username: 'member@other' }, expected: '/other/' },
    { owner: 'member', options: { username: 'member@project' }, restore: true },
    { owner: 'member', options: { redirectTo: '/#/callback' }, expected: '/' },
    { owner: 'member', callback: '/callback?', expected: '/callback' },
  ]) {
    const { api, state } = await loginFixture('login', scenario.onlyApplications)
    const redirect = scenario.target || '/account/center?tab=all'
    state.route.query = { redirect, reason: scenario.reason }
    if (scenario.callback) state.route.params.query = scenario.callback
    sessionStorage.setItem(redirectKey, redirect)
    sessionStorage.setItem(ownerKey, scenario.owner)
    if (scenario.reason) {
      localStorage.removeItem('X-Access-Token')
      api.scope.setApplicationScope('old-app')
      await api.router.push({ path: '/login', query: state.route.query })
      assert.equal(api.router.currentRoute.value.query.applicationScope, undefined)
      assert.equal(api.scope.getApplicationScopeFromLocation(), undefined)
    }
    await api.useLoginSuccess().handleLoginSuccess('new-token', scenario.options)
    assert.equal(sessionStorage.getItem(redirectKey), null)
    assert.equal(sessionStorage.getItem(ownerKey), null)
    if (scenario.onlyApplications) {
      assert.equal(new URL(state.assignedUrl).pathname, `/app/${applicationId}/`)
    } else {
      assert.equal(window.location.pathname, scenario.expected || '/project/')
      if (!scenario.expected) {
        assert.equal(window.location.hash, scenario.restore ? '#' + redirect : '#/')
        await withNavigationDeadline(api.router.push(window.location.hash.slice(1)))
        assert.equal(api.router.currentRoute.value.path, scenario.restore && !scenario.fallback ? '/account/center' : '/workbench')
        await api.router.push('/missing?manual=1')
        assert.equal(api.router.currentRoute.value.name, 'error')
      }
    }
    scenarios++
  }

  for (const scenario of [
    { owner: 'previous', target: 'account/center', expected: '/workbench' },
    { owner: 'previous', target: 'old', onlyApplications: true },
    { owner: 'previous', target: 'old', onlyApplications: true, staleScope: true },
    { target: '', onlyApplications: true, staleScope: true, rootHandoff: true },
    { owner: 'member', target: 'account/center', expected: '/account/center' },
    { owner: 'member', target: 'overview', expected: '/overview' },
    { owner: 'member', target: 'init-home', expected: '/workbench', denied: true },
    { target: 'invalid', expected: '/workbench' },
    { target: 'invalid', noMenu: true, expected: '/account/center' },
    { target: 'invalid', direct: true, expected: '/invalid' },
  ]) {
    const target = scenario.target + (scenario.direct ? '' : scenario.rootHandoff ? '?pCode=project&token=new' : '?tab=1&loginRedirect=1&pCode=project&token=new')
    const { api, state } = await loginFixture(target, scenario.onlyApplications)
    if (scenario.staleScope) api.scope.setApplicationScope('old-app')
    if (scenario.owner) sessionStorage.setItem(ownerKey, scenario.owner)
    if (scenario.noMenu) state.menus = []
    await withNavigationDeadline(api.router.push('/' + target))
    assert.equal(sessionStorage.getItem(ownerKey), null)
    if (scenario.onlyApplications) {
      assert.equal(new URL(state.assignedUrl).pathname, `/app/${applicationId}/`)
    } else {
      const route = api.router.currentRoute.value
      assert.equal(route.path, scenario.expected)
      assert.equal(route.query.loginRedirect, undefined)
      if (scenario.noMenu) assert.equal(route.query.tab, 'BasicInfo')
      if (scenario.direct) assert.equal(route.name, 'error')
      if (scenario.owner === 'member' && !scenario.denied) assert.equal(route.query.tab, '1')
    }
    scenarios++
  }

  // Real user store, route guard, and login/relogin flows; only the HTTP and UI boundaries are fixtures.
  {
    const api = await bundle('', 'tenant')
    const initRequests = state => state.requests.filter(({ url }) => url === '/user/settings/init').length
    const renderer = createRenderer({ createComment: () => ({}), insert() {}, remove() {} })
    const identities = [
      ['admin', 'user', true, true],
      ['manager', 'projectManager', false, true],
      ['owner', 'projectOwner', false, true],
      ['member', 'user', false, false],
    ]
    for (const [username, type, superAdmin, administrator] of identities) {
      reset(api, 'http://localhost:9200/#/')
      const state = globalThis.__applicationRuntimeTest
      state.user = api.useSessionUserStore()
      state.identity = { id: username, username, type: { id: type } }
      state.initSettings = []
      await withNavigationDeadline(api.router.push(`/init-home?identity=${username}`))
      assert.equal(api.router.currentRoute.value.path, superAdmin ? '/init-home' : '/404', username)
      assert.equal(state.user.isSuperAdmin, superAdmin, username)
      assert.equal(state.user.isAdmin, administrator, username)
      scenarios++

      await api.useLoginSuccess().handleLoginSuccess('login-token')
      assert.equal(window.location.hash === '#/init-home', superAdmin, username)
      assert.equal(initRequests(state), Number(superAdmin), username)
      scenarios++

      // Simulate a different account using the relogin modal, including a stale admin session for denied users.
      state.user.setUserInfo({ id: 'previous', username: 'admin' })
      localStorage.setItem('userId', 'previous')
      state.loginResponse = { success: true, result: { token: 'relogin-token', userId: username } }
      window.location = browserLocation('http://localhost:9200/#/')
      document.location = window.location
      let relogin
      const app = renderer.createApp({ setup() {
        relogin = api.useReloginForm({ type: 'relogin' }, () => {})
        return () => null
      } })
      app.mount({})
      try {
        relogin.submit({ password: 'fixture' })
        await state.pendingRelogin
        assert.equal(window.location.hash === '#/init-home', superAdmin, username)
        assert.equal(initRequests(state), 2 * Number(superAdmin), username)
        assert.equal(state.user.isSuperAdmin, superAdmin, username)
      } finally {
        app.unmount()
      }
      api.startup.resetSessionStores()
      assert.equal(state.user.isSuperAdmin, false, username)
      scenarios++
    }
    reset(api, 'http://localhost:9200/#/')
    const state = globalThis.__applicationRuntimeTest
    state.user = api.useSessionUserStore()
    state.identity = { id: 'admin', username: 'admin', type: { id: 'user' } }
    state.initSettings = [{ name: 'init' }]
    await api.useLoginSuccess().handleLoginSuccess('login-token')
    assert.equal(initRequests(state), 1)
    assert.notEqual(window.location.hash, '#/init-home', 'initialized admin does not automatically reopen setup')
    scenarios++

    reset(api, 'http://localhost:9200/#/')
    localStorage.removeItem('X-Access-Token')
    await withNavigationDeadline(api.router.push('/init-home'))
    assert.equal(api.router.currentRoute.value.path, '/login')
    scenarios++
  }

  // 名单一直未返回时，登录、菜单加载和动态路由重匹配都应完成。
  for (const [environment, url, application, onlyApplicationRole] of [
    ['saas', `http://localhost:9100/app/${applicationId}/#/login`, true, false],
    ['', `http://localhost:9100/#/login?applicationScope=${applicationId}`, true, false],
    ['saas', applicationUrl, true, false],
    ['saas', 'http://localhost:9100/p_vdhvrs/#/', false, false],
    ['saas', 'http://localhost:9100/p_vdhvrs/#/login', false, true],
  ]) {
    const api = await bundle(environment, 'project')
    reset(api, url)
    const state = globalThis.__applicationRuntimeTest
    state.user.isAdmin = false
    if (onlyApplicationRole) state.dimensions = [{ type: 'role', options: { applicationId } }]
    state.menus = [{ ...menu, owner: application ? 'app' : 'iot' }]
    const pending = Promise.withResolvers()
    state.applicationWait = pending.promise
    if (url.includes('#/login')) {
      await withNavigationDeadline(api.useLoginSuccess().handleLoginSuccess('new-token'))
      assert.ok(!window.location.hash.includes('/login'))
    }
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.router.currentRoute.value.path, application ? '/overview' : '/workbench')
    const store = api.useBusinessApplicationStore()
    assert.equal(store.loading, true)
    assert.equal(store.switching, false)
    assert.equal(state.requests.filter(request => request.url === '/business-application/me').length, 1)
    const menus = state.requests.filter(request => request.url === '/menu/user-own/tree')
    assert.equal(menus.length, 1)
    assert.equal(menus[0].headers['X-Asset-Scope'], application ? `business_application:${applicationId}` : undefined)
    pending.resolve({ success: true, result: apps })
    await store.initialize()
    await new Promise(resolve => setImmediate(resolve))
    if (application) {
      assert.equal(store.currentApplication.id, applicationId)
      assert.equal(document.title, apps[0].name)
    }
    if (onlyApplicationRole) {
      assert.equal(new URL(state.assignedUrl).pathname, `/app/${applicationId}/`)
      assert.equal(state.requests.filter(request => request.url === '/menu/user-own/tree').length, 2)
    } else {
      assert.equal(state.assignedUrl, undefined)
    }
    scenarios++
  }

  // 旧链接在项目菜单后才匹配应用时走规范入口，不能就地把项目菜单改成应用请求上下文。
  for (const mode of ['legacy', 'navigated', 'denied', 'failed']) {
    const direct = mode === 'denied' || mode === 'failed'
    const api = await bundle('saas', 'auto')
    reset(api, `http://localhost:9100/${direct ? 'app/' : ''}${applicationId}/#/overview?tab=1`)
    const state = globalThis.__applicationRuntimeTest
    const pending = Promise.withResolvers()
    state.applicationWait = pending.promise
    state.menus = [{ ...menu, owner: direct ? 'app' : 'iot' }]
    state.user.isAdmin = false
    if (mode === 'navigated') state.dimensions = [{ type: 'role', options: { applicationId } }]
    await withNavigationDeadline(api.router.push('/overview?tab=1'))
    assert.equal(api.router.currentRoute.value.path, '/overview')
    if (mode === 'navigated') window.location.hash = '#/account/center'
    if (mode === 'failed') pending.reject(new Error('network unavailable'))
    else pending.resolve({ success: true, result: mode === 'denied' ? [apps[1]] : apps })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(api.useMenuStore().initialized, mode !== 'denied')
    assert.equal(state.assignedUrl, mode === 'legacy' ? `/app/${applicationId}/#/overview?tab=1` : undefined)
    assert.equal(api.runtime.getApplicationRuntimeEntry().type, direct ? 'application' : 'project')
    if (mode === 'denied') {
      assert.equal(window.location.hash, '#/403')
      assert.equal(api.router.hasRoute('overview'), false)
    }
    if (mode === 'failed') assert.equal(window.location.hash, '#/overview?tab=1')
    if (mode === 'navigated') assert.equal(window.location.hash, '#/account/center')
    assert.equal(state.requests.filter(request => request.url === '/menu/user-own/tree').length, 1)
    scenarios++
  }

  // 入口已明确为项目时，切换器的名单请求仍在等待也能完成首屏。换号后旧结果不得回写。
  for (const [environment, url] of [
    ['', 'http://localhost:9100/#/'],
    ['saas', 'http://localhost:9100/p_vdhvrs/#/?applicationScope='],
    ['saas', 'http://localhost:9100/p_vdhvrs/#/'],
  ]) {
    const api = await bundle(environment, 'project')
    reset(api, url)
    if (environment && !url.includes('applicationScope')) {
      localStorage.setItem('project_p_vdhvrs', JSON.stringify({ domain: 'p_vdhvrs', id: 'project-id', token: 'project-token' }))
    }
    const state = globalThis.__applicationRuntimeTest
    state.user.isAdmin = false
    state.menus = [{ ...menu, owner: 'iot' }]
    const store = api.useBusinessApplicationStore()
    const pending = Promise.withResolvers()
    state.applicationWait = pending.promise
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.router.currentRoute.value.path, '/workbench')
    assert.equal(store.loading, true)
    assert.equal(state.requests.filter(request => request.url === '/business-application/me').length, 1)
    const old = store.initialize()
    store.init()
    assert.equal(state.requests.find(request => request.url === '/business-application/me').signal.aborted, true)
    state.applicationWait = undefined
    state.applications = [apps[1]]
    await store.initialize()
    pending.resolve({ success: true, result: [apps[0]] })
    await old
    assert.deepEqual(store.applications.filter(item => item.runtimeType === 'application').map(item => item.id), ['application-b'])
    scenarios++
  }

  // 菜单同步前后复用模块路由，刷新授权时不应把登录后可直达的工作台一起卸载。
  {
    const api = await bundle('', 'project')
    reset(api, 'http://localhost:9100/#/')
    const state = globalThis.__applicationRuntimeTest
    const workbench = { id: 'project-workbench', code: 'project/Workbench', name: '工作台', url: '/workbench', owner: 'iot' }
    state.asyncRoutes = { [workbench.code]: async () => ({}) }
    state.menus = [workbench, { ...menu, owner: 'iot' }]
    const store = api.useMenuStore()
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.router.currentRoute.value.name, workbench.code)
    assert.deepEqual(store.siderMenus.map(item => item.path), ['/workbench', '/overview'])
    assert.equal(api.router.getRoutes().filter(route => route.name === workbench.code).length, 1)
    store.init()
    assert.equal(api.router.resolve('/workbench').name, workbench.code)
    scenarios++
  }

  // 未安装认证模块的项目仍能打开首个已授权页面，不能落到不存在的工作台。
  {
    const api = await bundle('', 'project', false, { coreRouteOverrides: [] })
    reset(api, 'http://localhost:9100/#/')
    globalThis.__applicationRuntimeTest.menus = [{ ...menu, owner: 'iot' }]
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.router.currentRoute.value.path, '/overview')
    scenarios++
  }

  // 路由冷启动时仅由实际菜单决定首页和无菜单 403，重匹配不能反复查询失败的名单。
  for (const application of [false, true]) {
    for (const hasMenu of [false, true]) {
      const api = await bundle('saas', 'auto')
      reset(api, application ? `http://localhost:9100/app/${applicationId}/#/` : 'http://localhost:9100/p_vdhvrs/#/')
      const state = globalThis.__applicationRuntimeTest
      state.user.isAdmin = false
      state.applicationError = new Error('application discovery unavailable')
      state.menus = hasMenu ? [{ ...menu, owner: application ? 'app' : 'iot' }] : []
      if (application && hasMenu) {
        window.location.hash = '#/login'
        await api.useLoginSuccess().handleLoginSuccess('application-token', { username: 'member@p_vdhvrs' })
        assert.equal(window.location.hash, '#/')
      }
      await withNavigationDeadline(api.router.push('/'))
      assert.equal(api.router.currentRoute.value.path, hasMenu ? (application ? '/overview' : '/workbench') : application ? '/403' : '/account/center')
      assert.equal(api.router.currentRoute.value.query.reason, hasMenu || !application ? undefined : 'no-menu')
      if (!hasMenu && !application) assert.equal(api.router.currentRoute.value.query.tab, 'BasicInfo')
      const menuRequests = state.requests.filter(request => request.url === '/menu/user-own/tree')
      assert.equal(menuRequests.length, 1)
      assert.equal(menuRequests[0].headers['X-Asset-Scope'], application ? `business_application:${applicationId}` : undefined)
      assert.equal(state.requests.filter(request => request.url === '/business-application/me').length, 1)
      assert.deepEqual(state.messages, [])
      scenarios++
    }
  }

  // Successful full-page navigation cancels the pending project navigation before its menus load.
  {
    const api = await bundle('saas', 'auto')
    reset(api, 'http://localhost:9100/p_vdhvrs/#/')
    const state = globalThis.__applicationRuntimeTest
    state.user.isAdmin = false
    state.dimensions = [{ type: 'role', options: { applicationId } }]
    localStorage.setItem('project_p_vdhvrs', JSON.stringify({ token: 'project-token', domain: 'p_vdhvrs' }))
    await api.router.push('/overview')
    assert.equal(new URL(state.assignedUrl).pathname, `/app/${applicationId}/`)
    assert.equal(api.router.currentRoute.value.path, '/')
    assert.ok(state.requests.filter(request => request.url === '/menu/user-own/tree').every(request => request.data.terms[0]?.value === 'app'))
    scenarios++
  }

  for (const [runtimeScope, subApp] of [['tenant', false], ['project', true]]) {
    const api = await bundle('', runtimeScope, subApp)
    if (runtimeScope === 'tenant') {
      reset(api, 'http://localhost:9200/#/account/center?tab=Subscribe')
      assert.equal(api.useBasicLayoutVariant().value, 'tenant')
      scenarios++
    }
    reset(api)
    assert.equal(api.runtime.isApplicationRuntime(), false)
    assert.equal(api.context.getRequestHeaders()[api.scope.APPLICATION_SCOPE_HEADER], undefined)
    await api.useMenuStore().queryMenus()
    assert.equal(globalThis.__applicationRuntimeTest.requests.at(-1).headers[api.scope.APPLICATION_SCOPE_HEADER], undefined)
    scenarios++
  }

  {
    const api = await bundle('saas', 'tenant', false, { coreRouteOverrides: [
      { name: 'saas-tenant-root', path: '/', redirect: '/console/index', meta: { skipMenuFetch: true, security: 'authenticated' } },
      { name: 'saas-console/index', path: '/console/index', component: {}, meta: { security: 'authenticated' } },
    ] })
    reset(api, 'http://localhost:9100/#/')
    const state = globalThis.__applicationRuntimeTest
    state.user.isAdmin = false
    state.menus = []
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.router.currentRoute.value.fullPath, '/console/index')
    assert.equal(api.useMenuStore().hasNoAccessibleMenu, true)
    assert.deepEqual(api.router.getRoutes().filter(route => route.path === '/').map(route => route.name), ['saas-tenant-root'])
    scenarios++
  }

  {
    const api = await bundle('saas', 'tenant')
    reset(api, 'http://localhost:9200/#/')
    const state = globalThis.__applicationRuntimeTest
    state.user.isAdmin = false
    state.menus = []
    for (const name of ['account/center', 'account/message']) {
      api.router.addRoute({ path: `/${name}`, name, component: {}, meta: { security: 'authenticated' } })
    }
    for (const path of ['/account/center', '/account/center?tab=PersonalToken', '/account/message']) {
      await withNavigationDeadline(api.router.push(path))
      assert.equal(api.useMenuStore().hasNoAccessibleMenu, true)
      assert.equal(api.router.currentRoute.value.fullPath, path)
      scenarios++
    }
    api.router.addRoute({ path: '/protected', component: {} })
    await withNavigationDeadline(api.router.push('/protected'))
    assert.equal(api.router.currentRoute.value.fullPath, '/403?reason=no-menu')
    scenarios++
  }

  for (const [environment, runtimeScope] of [['', 'project'], ['saas', 'project'], ['saas', 'auto']]) {
    const cases = [
      { name: 'login', login: true },
      { name: 'sub-account login', login: true, subAccount: true },
      { name: 'project root refresh' },
      { name: 'sub-account direct center', subAccount: true, target: '/account/center' },
      { name: 'empty menu direct center', menus: [], overridePath: 'center', target: '/account/center' },
      { name: 'empty menu personal token', menus: [], overridePath: 'center', target: '/account/center?tab=PersonalToken' },
      { name: 'hidden static center', subAccount: true, overridePath: 'center' },
      { name: 'overridden static path', subAccount: true, overridePath: 'profile', target: '/account/profile' },
      { name: 'business menu takes priority', subAccount: true, menus: [personalCenterMenu, { ...menu, owner: 'iot' }], expected: '/overview' },
      { name: 'legacy user-owned menu without granted', menus: [{ ...personalCenterMenu, granted: undefined }] },
      { name: 'empty menu login', menus: [], login: true, subAccount: true },
      { name: 'explicitly denied center menu', menus: [{ ...personalCenterMenu, granted: false }] },
      { name: 'hidden page only', menus: [{ ...menu, options: { show: false } }] },
      { name: 'placeholder in a directory', menus: [{ code: 'group', url: '/group', children: [
        { ...menu, meta: { menuBadge: { type: 'comingSoon' } } },
      ] }] },
      { name: 'removed static center', menus: [], removeCenter: true },
      { name: 'authorized user direct center', menus: [menu], target: '/account/center', expected: '/account/center', home: '/overview' },
    ]

    for (const application of [false, true]) {
      for (const scenario of cases) {
        const api = await bundle(environment, runtimeScope)
        const page = scenario.login ? 'login' : ''
        reset(api, application
          ? environment
            ? `http://localhost:9200/app/${applicationId}/#/${page}`
            : `http://localhost:9200/#/${page}?applicationScope=${applicationId}`
          : `http://localhost:9200/project/#/${page}`)
        const state = globalThis.__applicationRuntimeTest
        state.user.isAdmin = false
        state.user.isSubAccount = Boolean(scenario.subAccount)
        state.menus = (scenario.menus || [personalCenterMenu]).map(item => ({ ...item, owner: application ? 'app' : 'iot' }))
        if (scenario.removeCenter) api.router.removeRoute('Account')
        if (scenario.overridePath) {
          // 模块可将个人中心隐藏或使用相对 child path；即使使用真实注册路径也不能绕过空菜单拦截。
          api.router.addRoute({
            path: '/account', name: 'Account', component: {}, meta: { hideInMenu: true },
            children: [{ path: scenario.overridePath, name: 'account/center', component: {}, meta: { hideInMenu: true, security: 'authenticated', skipMenuFetch: true } }],
          })
        }
        const store = api.useMenuStore()
        const queryResults = []
        store.$onAction(({ name, after }) => {
          if (name === 'queryMenus') after(result => queryResults.push(result))
        })
        if (scenario.login) await api.useLoginSuccess().handleLoginSuccess('new-token')
        const home = scenario.home || scenario.expected
        const usesAccountHome = !home && environment === 'saas' && !application && !scenario.removeCenter
        const accountPath = scenario.overridePath ? `/account/${scenario.overridePath}` : '/account/center'
        // 2.21 项目根跳工作台，应用根沿用首个业务菜单；SaaS 项目空菜单回退个人中心，私有化与应用保持 403。
        const rootPath = home ? (application ? home : '/workbench') : usesAccountHome ? accountPath : '/403'
        const expected = scenario.target && (home || usesAccountHome) ? (scenario.expected || scenario.target.split('?')[0]) : rootPath
        const label = `${environment || 'private'}/${runtimeScope}/${application ? 'application' : 'project'}: ${scenario.name}`
        const originalHref = window.location.href
        await withNavigationDeadline(api.router.push(scenario.target || '/'))
        assert.equal(api.router.currentRoute.value.path, expected, label)
        assert.equal(window.location.href, originalHref, `${label}: no full-page redirect loop`)
        assert.equal(queryResults.at(-1).firstMenuPath, home, label)
        assert.equal(api.router.currentRoute.value.query.reason, (home || usesAccountHome) ? undefined : 'no-menu', label)
        assert.equal(api.router.hasRoute('account-center'), false, `${label}: reuse the static route`)
        const menuRequests = state.requests.filter(request => request.url === '/menu/user-own/tree')
        assert.ok(menuRequests.length, label)
        assert.ok(menuRequests.every(request => request.data.terms[0]?.value === (application ? 'app' : 'iot')
          && request.headers[api.scope.APPLICATION_SCOPE_HEADER] === (application ? `business_application:${applicationId}` : undefined)), label)
        if (application) assert.equal(api.router.currentRoute.value.query.applicationScope, environment ? undefined : applicationId, label)
        if (!state.menus.length) assert.deepEqual(api.useAuthStore().permissions, {}, label)
        store.init()
        api.startup.resetRouteStartupState()
        await withNavigationDeadline(api.router.replace('/'))
        assert.equal(api.router.currentRoute.value.path, rootPath, `${label}: reload menus`)
        assert.equal(queryResults.at(-1).firstMenuPath, home, label)
        scenarios++
      }
    }
  }

  // Cold-load the actual no-menu URL with fresh stores: never trust the reason from the address bar.
  for (const [prefix, scope] of [['/project/', ''], [`/${applicationId}/`, applicationId], ['/', '']]) {
    const outcomes = ['still-empty', 'granted', 'request-failed', 'signed-out']
    if (scope) outcomes.push('admission-denied')
    for (const outcome of outcomes) {
      const api = await bundle('saas', prefix === '/' ? 'tenant' : 'project')
      const location = `/403?reason=no-menu${scope ? `&applicationScope=${scope}` : ''}`
      reset(api, `http://localhost:9200${prefix}#${location}`)
      const state = globalThis.__applicationRuntimeTest
      state.user = api.useSessionUserStore()
      state.identity = { id: 'me', name: '林悦', username: 'lin.yue', roleList: [{ name: '设备运维员' }] }
      state.menus = outcome === 'granted' ? [menu] : []
      if (outcome === 'signed-out') localStorage.removeItem('X-Access-Token')
      if (outcome === 'admission-denied') state.applications = []
      if (outcome === 'request-failed') state.menuResponse = { success: false, result: [] }
      const loggedErrors = []
      const originalError = console.error
      try {
        console.error = (...args) => loggedErrors.push(args)
        await withNavigationDeadline(api.router.push(location))
      } finally {
        console.error = originalError
      }
      assert.equal(loggedErrors.length, Number(outcome === 'request-failed' || outcome === 'admission-denied'))
      const route = api.router.currentRoute.value
      const label = `${prefix} ${outcome}`
      const projectAccountRecovery = prefix === '/project/' && outcome === 'still-empty'
      assert.equal(
        route.path,
        outcome === 'granted' ? '/overview' : outcome === 'signed-out' ? '/login' : projectAccountRecovery ? '/account/center' : '/403',
        label,
      )
      assert.equal(route.query.reason, outcome === 'still-empty' && !projectAccountRecovery ? 'no-menu' : undefined, label)
      if (projectAccountRecovery) assert.equal(route.query.tab, 'BasicInfo', label)
      assert.equal(route.query.applicationScope, scope || undefined, label)
      assert.equal(api.useMenuStore().hasNoAccessibleMenu, outcome === 'still-empty', label)
      const requests = state.requests.filter(request => request.url === '/menu/user-own/tree')
      assert.equal(requests.length, ['signed-out', 'admission-denied'].includes(outcome) ? 0 : 1, label)
      if (requests.length) {
        assert.equal(state.user.userInfo.username, 'lin.yue', label)
        assert.equal(requests[0].headers[api.scope.APPLICATION_SCOPE_HEADER], scope ? `business_application:${scope}` : undefined, label)
      }
      scenarios++
    }
  }

  {
    const api = await bundle('saas', 'project')
    reset(api, 'http://localhost:9200/project/#/')
    globalThis.__applicationRuntimeTest.menus = []
    await withNavigationDeadline(api.router.push('/account/center'))
    assert.equal(api.router.currentRoute.value.name, 'account/center')
    assert.equal(api.useMenuStore().isProjectAccountHome, true)
    await withNavigationDeadline(api.router.push('/workbench'))
    assert.equal(api.router.currentRoute.value.path, '/403')
    assert.equal(api.router.currentRoute.value.query.reason, 'no-menu')
    await withNavigationDeadline(api.router.push('/oauth'))
    assert.equal(api.router.currentRoute.value.path, '/oauth', 'a public page remains accessible')
    await withNavigationDeadline(api.router.push('/403'))
    assert.equal(api.router.currentRoute.value.query.reason, undefined, 'an unrelated 403 stays generic even with an empty menu store')
    scenarios++
  }

  // 仅业务应用角色且项目无菜单时，先回落个人中心默认页，名单迟到后仍应自动进入默认业务应用。
  {
    const api = await bundle('saas', 'project')
    reset(api, 'http://localhost:9200/project/#/')
    const state = globalThis.__applicationRuntimeTest
    const pending = Promise.withResolvers()
    state.applicationWait = pending.promise
    state.user.isAdmin = false
    state.dimensions = [{ type: 'role', options: { applicationId } }]
    state.menus = []
    await withNavigationDeadline(api.router.push('/'))
    assert.equal(api.router.currentRoute.value.name, 'account/center')
    assert.equal(api.useMenuStore().isProjectAccountHome, true)
    window.location.hash = '#/account/center?tab=BasicInfo'
    state.menus = [{ ...menu, owner: 'app' }]
    pending.resolve({ success: true, result: apps })
    await api.useBusinessApplicationStore().initialize()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(new URL(state.assignedUrl).pathname, `/app/${applicationId}/`)
    scenarios++
  }

  // 租户子账号仍然拒绝进入，其他旧租户路径仍返回项目根入口。
  {
    const api = await bundle('saas', 'tenant')
    reset(api, 'http://localhost:9200/#/account/center')
    globalThis.__applicationRuntimeTest.user.isSubAccount = true
    globalThis.__applicationRuntimeTest.menus = [personalCenterMenu]
    await withNavigationDeadline(api.router.push('/account/center'))
    assert.equal(api.router.currentRoute.value.path, '/403')
    scenarios++
  }
  {
    const api = await bundle('saas', 'project')
    reset(api, 'http://localhost:9200/project/#/account/legacy')
    globalThis.__applicationRuntimeTest.user.isSubAccount = true
    const redirected = new Promise(resolve => {
      window.location = new Proxy(window.location, {
        set(target, key, value) {
          const changed = Reflect.set(target, key, value, target)
          if (key === 'href') resolve(target.href)
          return changed
        },
      })
    })
    void api.router.push('/account/legacy')
    assert.equal(await withNavigationDeadline(redirected), 'http://localhost:9200/project/#/')
    scenarios++
  }

  // 公开企业授权页需先显示；标记不能让受保护路由绕过会话初始化。
  {
    const api = await bundle('saas', 'tenant')
    reset(api, 'http://localhost:9100/#/')
    const state = globalThis.__applicationRuntimeTest
    state.user.userInfo = {}
    let bootstraps = 0
    state.user.getUserInfo = async () => { bootstraps++; state.user.userInfo = { id: 'user' } }
    api.router.addRoute({ path: '/enterprise-public-test', name: 'enterprise-public-test', component: {}, meta: { security: 'public', deferSessionBootstrap: true } })
    await api.router.push('/enterprise-public-test')
    assert.equal(api.router.currentRoute.value.path, '/enterprise-public-test')
    assert.equal(bootstraps, 0, 'public intermediary must not bootstrap before it renders')
    api.router.addRoute({ path: '/enterprise-private-test', name: 'enterprise-private-test', component: {}, meta: { security: 'authenticated', deferSessionBootstrap: true, skipMenuFetch: true } })
    await api.router.push('/enterprise-private-test')
    assert.equal(bootstraps, 1, 'private route must still bootstrap')
    scenarios++
  }

  console.log(`application runtime: ${scenarios} production-chain scenarios passed`)
} finally {
  await rm(outputRoot, { recursive: true, force: true })
}
