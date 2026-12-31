import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { transformSync } from 'esbuild'
import axios from 'axios'
import * as Rxjs from 'rxjs'
import { isFunction, isObject } from 'lodash-es'
import * as Vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import * as Pinia from 'pinia'
import * as VueRouter from 'vue-router'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '..')
const tokenKey = 'X-Access-Token'
const projectCode = 'p_gav8lf'
const deferred = () => {
  let resolve, reject
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail })
  return { promise, resolve, reject }
}
const memoryStorage = () => {
  const values = new Map()
  return {
    get length() { return values.size },
    key: index => Array.from(values.keys())[index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  }
}
const success = (config, result = {}) => ({
  config, status: 200, data: { status: 200, result }, headers: {},
})
const unauthorized = config => new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
  config, status: 401, data: {}, headers: {},
})

// 执行生产 router、退出 API、存储和 Axios 拦截器；仅隔离无关模块、浏览器与网络。
const fixture = (t, { environment = 'saas', scope = 'auto', base = '/', href = `http://localhost:9201/${projectCode}/#/overview`, realStartup = false, realDefaultEntry = false, subApp = false, coldStart = false, tokenRefresh = false, extraDependencies = {} } = {}) => {
  let location
  const navigations = []
  const tokensAtNavigation = []
  const reloads = []
  const setLocation = value => {
    location = new URL(value, location)
    const currentHref = location.href
    Object.defineProperty(location, 'href', {
      get: () => currentHref,
      set: value => {
        navigations.push(value)
        tokensAtNavigation.push(utils.getToken())
      },
      configurable: true,
    })
    location.assign = value => {
      navigations.push(value)
      tokensAtNavigation.push(utils.getToken())
    }
    location.reload = () => reloads.push({ href: location.href, token: utils.getToken() })
  }
  setLocation(href)
  const storage = memoryStorage()
  const sessionStorage = memoryStorage()
  const window = {
    localStorage: storage, sessionStorage,
    microApp: subApp ? { getGlobalData: () => ({}) } : undefined,
    get location() { return location },
    history: { state: { preserved: true }, replaceState(_state, _title, value) { setLocation(value) } },
  }
  const previous = Object.fromEntries(['window', 'localStorage', 'sessionStorage'].map(key => [key, globalThis[key]]))
  const activePinia = Pinia.getActivePinia()
  Object.assign(globalThis, { window, localStorage: storage, sessionStorage })
  Pinia.setActivePinia(undefined)
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    Pinia.setActivePinia(activePinia)
  })
  let router
  let resets = 0
  let bootstraps = 0
  let routeLoadingFinishes = 0
  const routeLoadingTargets = []
  const user = { userInfo: { id: 'user-1' }, isSubAccount: false }
  const bulletinSource = { isSupported: async () => true }
  const menu = { initialized: true, hasRouteMenu: () => true }
  const environmentConfig = { VITE_APP_ENVIRONMENT: environment, VITE_APP_RUNTIME_SCOPE: scope, BASE_URL: base, VITE_APP_BASE_API: '/api', ...(tokenRefresh ? { VITE_TOKEN_REFRESH: 'true' } : {}) }
  const dependencies = {
    vue: Vue, pinia: Pinia, axios, rxjs: Rxjs, 'lodash-es': { isFunction, isObject },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'vue-router': {
      ...VueRouter,
      createWebHashHistory: VueRouter.createMemoryHistory,
      createRouter(options) {
        router = VueRouter.createRouter(options)
        if (!coldStart) router.currentRoute.value = router.resolve('/overview?view=all')
        return router
      },
    },
    '@jetlinks-web/constants': { TOKEN_KEY: tokenKey, BASE_API: '/api', TOKEN_KEY_URL: 'token' },
    '@jetlinks-web-core/locales': { global: { t: key => key } },
    '@micro-zoe/micro-app': { router: { setBaseAppRouter() {} } },
    'ant-design-vue': { notification: { error() {} }, message: { success() {}, error() {}, warning() {} } },
    '@jetlinks-web-core/views/verify/index.vue': {},
    '@jetlinks-web-core/utils/consts': { isSubApp: subApp, isCloud: environment === 'cloud', langKey: 'lang', PersonalToken: { value: 'share-fixture' }, PersonalUrlKey: 'personal-token' },
    '@jetlinks-web-core/utils/request-context': {
      applyTimeZoneHeader() {},
      getRequestTenantDomain: flag => flag === false ? '' : projectCode,
      getBaseApi: () => '/api', getRequestBaseApi: () => '/api/', isFromCloud: () => false, stripEdgeRequestHeaders() {},
    },
    '@jetlinks-web-core/utils/navigation': {},
    '@jetlinks-web-core/utils/ai-client-tool-request': { isAiClientToolSilentRequest: () => false },
    '@jetlinks-web-core/utils/module-registry': {},
    '@jetlinks-web-core/utils/json/collector': {},
    '@jetlinks-web-core/store/route-loading': { useRouteLoadingStore: () => ({ start(_meta, query, path) { routeLoadingTargets.push({ query: { ...query }, path }) }, finish() { routeLoadingFinishes++ }, finishNavigation() {}, reset() {} }) },
    '@jetlinks-web-core/store/user': { useUserStore: () => user },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => menu },
    '@jetlinks-web-core/store': {
      useAIStore: () => ({ init() {} }),
      useUserStore: () => user,
      useSystemStore: () => ({ language: 'zh', isSessionInitializedFor: () => true }),
      useApplication: () => ({ appList: [] }),
      useMenuStore: () => menu,
    },
    '@jetlinks-web-core/layout/components/noticeListHandler': {
      getNoticeDataSource: ([provider]) => provider === 'SystemBulletin' ? bulletinSource : undefined,
    },
    ...extraDependencies,
  }
  const cache = new Map()
  const stubs = {
    [resolve(root, 'src/router/globModules.ts')]: { collectCoreRouteOverrides: () => [] },
    [resolve(root, 'src/router/coreRoutes.ts')]: {
      resolveCoreRoutes: () => ({
        routes: [
          { name: 'Login', path: '/login', component: {} },
          { name: 'Overview', path: '/overview', component: {} },
          { name: 'AccountTest', path: '/account-test', component: {}, meta: { routeLoadingOnQueryChange: false } },
          { name: 'ShareAuthorize', path: '/share/authorize', component: {}, meta: { security: 'public', shareSession: true } },
          { name: 'PublicRelease', path: '/visualization/release/:releaseId?', component: {}, meta: { security: 'public', shareSession: true } },
          { name: 'ReleaseMenu', path: '/visualization/release-page/:releaseId', component: {} },
        ], tokenFilterPaths: ['/login'], menuFilterPaths: [], registry: [],
      }),
    },
    ...(!realDefaultEntry ? {
      [resolve(root, 'src/router/default-entry.ts')]: {
        DefaultApplicationEntryError: class extends Error {},
        enterDefaultApplication: async () => false,
        initializeBusinessApplicationEntry: async () => undefined,
      },
    } : {}),
    ...(!realStartup ? {
      [resolve(root, 'src/router/startup.ts')]: {
        resetSessionStores: () => { resets++ }, resetRouteStartupState() {},
        bootstrapSession: async () => { bootstraps++; return false }, ensureMenuRoutes: async () => false,
        ensureSystemBulletinSubscription() {},
      },
    } : {}),
    [resolve(root, 'src/store/ai.ts')]: { useAIStore: () => dependencies['@jetlinks-web-core/store'].useAIStore() },
    [resolve(root, 'src/store/auth.ts')]: {
      useAuthStore: () => (dependencies['@jetlinks-web-core/store']?.useAuthStore?.() ?? { hasOnlyApplicationRoles: async () => false, cleanPermission() {}, init() {}, permissions: [] }),
    },
    [resolve(root, 'src/store/system.ts')]: {
      useSystemStore: () => (dependencies['@jetlinks-web-core/store']?.useSystemStore?.() ?? { language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
    },
  }
  const evaluate = (filename, source = readFileSync(filename, 'utf8')) => {
    if (cache.has(filename)) return cache.get(filename)
    if (filename in stubs) return stubs[filename]
    const { code } = transformSync(source, { loader: 'ts', format: 'cjs', define: { 'import.meta.env': JSON.stringify(environmentConfig) } })
    const module = { exports: {} }
    cache.set(filename, module.exports)
    new Function('require', 'module', 'exports', code)(name => {
      if (name in dependencies) return dependencies[name]
      if (name.startsWith('@jetlinks-web-core/')) return load(name.slice('@jetlinks-web-core/'.length))
      if (name.startsWith('.')) return evaluate(resolve(dirname(filename), `${name}.ts`))
      assert.fail(`Unisolated dependency: ${name}`)
    }, module, module.exports)
    cache.set(filename, module.exports)
    return module.exports
  }
  const load = name => evaluate(resolve(root, 'src', name.endsWith('.ts') ? name : `${name}.ts`))
  const utils = load('utils/shared/storage')
  dependencies['@jetlinks-web/utils'] = { ...utils, randomString: () => Math.random().toString(36), onlyMessage() {} }
  const core = evaluate(join(dirname(require.resolve('@jetlinks-web/core/package.json')), 'src/axios.ts'))
  const socketCalls = []
  const wsClient = {
    setOptions() {},
    initWebSocket: url => socketCalls.push(['init', url]),
    connect: () => socketCalls.push(['connect']),
    disconnect: () => socketCalls.push(['disconnect']),
  }
  dependencies['@jetlinks-web/core'] = { ...core, wsClient, ndJson: { create() {} } }
  const navigation = load('router/index')
  dependencies['@jetlinks-web-core/router'] = navigation
  const packageApi = load('package')
  packageApi.initAxios()
  const api = load('api/login')
  const verify = load('api/verify')
  const pinia = load('store/pinia').default
  const client = core.getInstance()
  client.defaults.adapter = async config => success(config)
  const startMain = () => {
    const app = { provide: () => app, use: () => app, mount() {} }
    Object.assign(dependencies, {
      vue: { createApp: () => app, watch() {} },
      './App.vue': {}, './components': {}, './views/relogin': {},
      '@jetlinks-web/components': {}, '@jetlinks-web-core/directive': {},
      '@jetlinks-web-core/package': { clearVerifyCache: packageApi.clearVerifyCache, initAxios() {}, loadMicroApp() {} },
      '@jetlinks-web-core/utils/modules': { registerModule() {}, getPackageConfig() {} },
      'ant-design-vue': { message: { config() {} } },
      dayjs: {}, 'dayjs/locale/zh-cn': {}, 'dayjs/locale/ja': {},
      '@jetlinks-web-core/style.css': {}, '@jetlinks-web-core/style/global.less': {}, 'vue3-json-viewer/dist/index.css': {},
    })
    const setToken = t.mock.method(dependencies['@jetlinks-web/utils'], 'setToken')
    load('main')
    return setToken.mock.callCount()
  }
  return {
    load, dependencies, stubs, storage, window, client, bulletinSource, api, verify, packageApi, navigation, navigations, tokensAtNavigation, reloads, utils, pinia, router, user, socketCalls, routeLoadingTargets,
    get resets() { return resets },
    get bootstraps() { return bootstraps },
    get routeLoadingFinishes() { return routeLoadingFinishes },
    setLocation, startMain,
  }
}

for (const failure of ['user', 'menu', 'forbidden']) {
  test(`cold tenant navigation with ${failure} failure`, async t => {
    const f = fixture(t, { href: 'http://localhost:9201/#/overview?tab=gateways', environment: 'cloud', coldStart: true })
    f.utils.setToken('expired-session')
    const requests = []
    const startup = f.load('router/startup')
    startup.bootstrapSession = async () => { await f.client.get('/user/detail'); return false }
    startup.ensureMenuRoutes = async () => { await f.client.post('/menu/user-own/tree'); return false }
    f.client.defaults.adapter = async config => {
      requests.push(config.url)
      if (config.url === (failure === 'menu' ? '/menu/user-own/tree' : '/user/detail')) {
        const error = unauthorized(config)
        if (failure === 'forbidden') error.response.status = 403
        throw error
      }
      return success(config)
    }
    const committed = []
    f.router.afterEach((to, _from, failure) => { if (!failure) committed.push(to.name) })
    await f.router.push('/overview?tab=gateways')
    await delay(10) // 也检查旧的异步 jumpLogin 没有再发起导航。
    assert.deepEqual(requests, failure === 'user' ? ['/user/detail'] : ['/user/detail', '/menu/user-own/tree'])
    assert.deepEqual(f.navigations, [])
    if (failure === 'forbidden') {
      assert.deepEqual(committed, ['Overview'])
      assert.equal(f.utils.getToken(), 'expired-session')
      assert.equal(f.resets, 0)
    } else {
      assert.deepEqual(committed, ['Login'])
      assert.equal(f.router.currentRoute.value.query.redirect, '/overview?tab=gateways')
      assert.equal(f.utils.getToken(), null)
      assert.equal(f.resets, 1)
    }
  })
}

test('a tenant 401 during lazy route loading redirects before the first page commits', async t => {
  const f = fixture(t, { href: 'http://localhost:9201/#/lazy', environment: 'cloud', coldStart: true })
  f.utils.setToken('current-session')
  const loading = deferred()
  const component = deferred()
  f.router.addRoute({ path: '/lazy', component: () => { loading.resolve(); return component.promise } })
  const navigation = f.router.push('/lazy?tab=1')
  await loading.promise
  f.client.defaults.adapter = async config => { throw unauthorized(config) }
  await assert.rejects(f.client.get('/user/detail'), error => error.response?.status === 401)
  component.resolve({})
  await navigation
  assert.equal(f.router.currentRoute.value.name, 'Login')
  assert.equal(f.router.currentRoute.value.query.redirect, '/lazy?tab=1')
  assert.equal(f.resets, 1)
})

test('a late tenant 401 belonging to a previous token preserves the new account', async t => {
  const f = fixture(t, { href: 'http://localhost:9201/#/overview', environment: 'cloud' })
  f.utils.setToken('old-session')
  const sent = deferred()
  const result = deferred()
  f.client.defaults.adapter = config => { sent.resolve(config); return result.promise }
  const request = f.client.get('/user/detail')
  const config = await sent.promise
  f.utils.setToken('new-session')
  result.reject(unauthorized(config))
  await assert.rejects(request, error => axios.isCancel(error))
  await delay(10)
  assert.equal(f.utils.getToken(), 'new-session')
  assert.deepEqual(f.navigations, [])
})

test('route skeleton receives the destination and leaves opted-in same-page query changes mounted', async t => {
  const f = fixture(t)
  f.utils.setToken('account-fixture')
  await f.router.push('/account-test?tab=PersonalToken')
  await f.router.replace('/account-test?tab=Subscribe#settings')
  assert.equal(f.router.currentRoute.value.fullPath, '/account-test?tab=Subscribe#settings')
  assert.deepEqual(f.routeLoadingTargets, [{ query: { tab: 'PersonalToken' }, path: '/account-test' }])
  await f.router.push('/overview?view=projects')
  assert.deepEqual(f.routeLoadingTargets.at(-1), { query: { view: 'projects' }, path: '/overview' })
})

test('an account document commits the share URL then reloads without switching the live socket', async t => {
  const f = fixture(t)
  f.utils.setToken('account-fixture')
  await f.router.push('/overview?first=1')
  assert.equal(f.bootstraps, 1)
  await f.router.push('/share/authorize')
  assert.equal(f.router.currentRoute.value.path, '/share/authorize')
  assert.equal(f.navigation.changingSessionDocument.value, true)
  assert.equal(f.reloads.length, 1)
  assert.deepEqual(f.socketCalls, [])
})

test('cold share and share-to-share skip account startup; back to a menu requires a new document', async t => {
  const f = fixture(t)
  f.utils.setToken('account-fixture')
  await f.router.push('/share/authorize')
  await f.router.push('/visualization/release/123')
  assert.equal(f.routeLoadingFinishes, 2)
  assert.equal(f.bootstraps, 0)
  assert.equal(f.reloads.length, 0)
  await f.router.replace('/visualization/release-page/123')
  assert.equal(f.router.currentRoute.value.path, '/visualization/release-page/123')
  assert.equal(f.reloads.length, 1)
  assert.equal(f.bootstraps, 0)
  assert.equal(f.navigation.changingSessionDocument.value, true)
})

test('embedded share navigation leaves the host socket and document under host control', async t => {
  const f = fixture(t, { subApp: true })
  f.utils.setToken('account-fixture')
  await f.router.push('/overview?first=1')
  f.packageApi.initPackages({ accountOnly: true })
  await f.router.push('/share/authorize')
  await f.router.push('/visualization/release/123')
  await f.router.push('/overview')
  assert.equal(f.bootstraps, 2)
  assert.equal(f.reloads.length, 0)
  assert.equal(f.navigation.changingSessionDocument.value, false)
  assert.deepEqual(f.socketCalls, [])
})

test('重置登录会话时同步重置 AI 缓存', t => {
  const f = fixture(t, { realStartup: true })
  const resetAI = t.mock.fn()
  const sessionStore = () => ({ init() {} })
  Object.assign(f.dependencies['@jetlinks-web-core/store'], {
    useAIStore: () => ({ init: resetAI }),
    useSystemStore: () => ({ resetSessionInitialization() {} }),
    useAuthStore: sessionStore,
    useApplication: sessionStore,
    useBusinessApplicationStore: sessionStore,
    useUserStore: sessionStore,
    useMenuStore: sessionStore,
  })
  f.load('router/startup').resetSessionStores()
  assert.equal(resetAI.mock.callCount(), 1)
})

const bulletinTopic = {
  id: 'bulletin-config',
  provider: 'SystemBulletin',
  name: '系统公告',
  channels: [{ id: 'inside-mail', channelProvider: 'inside-mail' }],
}

test('未启用系统公告时，多次导航都不查通知渠道和订阅', async t => {
  const f = fixture(t, { realStartup: true })
  f.bulletinSource.isSupported = async () => false
  const requests = []
  f.client.defaults.adapter = async config => { requests.push(config.url); return success(config) }
  f.utils.setToken('bulletin-token')
  await f.router.push('/overview?navigation=1')
  await f.router.push('/overview?navigation=2')
  await delay(0)
  assert.deepEqual(requests, [])
})

test('公告能力确认期间换号，不为旧会话请求通知渠道', async t => {
  const f = fixture(t, { realStartup: true })
  const pending = deferred()
  f.bulletinSource.isSupported = () => pending.promise
  const requests = []
  f.client.defaults.adapter = async config => { requests.push(config.url); return success(config, []) }
  f.utils.setToken('old-bulletin-token')
  await f.router.push('/overview?account=old')
  f.utils.setToken('new-bulletin-token')
  f.user.userInfo = { id: 'user-2' }
  pending.resolve(true)
  await delay(0)
  assert.deepEqual(requests, [])
  await f.router.push('/overview?account=new')
  await delay(0)
  assert.deepEqual(requests, ['/notify/channel/all'])
})

for (const configured of [false, true]) {
  test(configured ? '已绑定系统公告的账号只查询，不重复保存' : '没有可用系统公告配置时不查询个人订阅', async t => {
    const f = fixture(t, { realStartup: true })
    const requests = []
    f.client.defaults.adapter = async config => {
      requests.push(config.url)
      return success(config, config.url === '/notify/channel/all'
        ? (configured ? [bulletinTopic] : [{ ...bulletinTopic, channels: [] }])
        : { data: [{ topicProvider: 'SystemBulletin', notifyChannels: ['inside-mail'] }] })
    }

    await f.router.push('/overview?entry=anonymous')
    assert.deepEqual(requests, [])
    f.utils.setToken('bulletin-token')
    await f.router.push('/overview?entry=authenticated')
    await delay(0)

    assert.deepEqual(requests, configured
      ? ['/notify/channel/all', '/notifications/subscriptions/_query']
      : ['/notify/channel/all'])
  })
}

test('登录后的路由守卫依次查配置和绑定，默认只添加站内信且合并并发导航', async t => {
  const f = fixture(t, { realStartup: true })
  const pendingCatalogue = deferred()
  const requests = []
  f.utils.setToken('bulletin-token')
  f.client.defaults.adapter = async config => {
    const body = config.data ? JSON.parse(config.data) : undefined
    requests.push({ url: config.url, body })
    if (config.url === '/notify/channel/all') {
      await pendingCatalogue.promise
      return success(config, [bulletinTopic])
    }
    return success(config, { data: [] })
  }

  await f.router.push('/overview?navigation=1')
  await f.router.push('/overview?navigation=2')
  assert.deepEqual(requests.map(request => request.url), ['/notify/channel/all'])
  pendingCatalogue.resolve()
  await delay(0)
  await f.router.push('/overview?navigation=3')
  assert.deepEqual(requests, [
    { url: '/notify/channel/all', body: undefined },
    { url: '/notifications/subscriptions/_query', body: { paging: false, terms: [{ column: 'topicProvider', termType: 'eq', value: 'SystemBulletin' }] } },
    { url: '/notifications/subscribe', body: {
      topicProvider: 'SystemBulletin', providerId: bulletinTopic.id, subscribeName: bulletinTopic.name,
      locale: 'zh', state: 'enabled', notifyChannels: ['inside-mail'],
    } },
  ])
})

test('默认站内信补绑保留已有订阅，保存失败可在下一次导航重试', async t => {
  const f = fixture(t, { realStartup: true })
  const saves = []
  const subscription = {
    id: 'current-subscription', topicProvider: 'SystemBulletin', providerId: bulletinTopic.id,
    subscribeName: '已有订阅', topicConfig: { type: 'notice' }, state: { value: 'disabled' },
    locale: 'en', notifyChannels: ['email-channel'],
  }
  f.utils.setToken('bulletin-token')
  f.client.defaults.adapter = async config => {
    if (config.url === '/notify/channel/all') return success(config, [bulletinTopic])
    if (config.url === '/notifications/subscriptions/_query') return success(config, { data: [subscription] })
    saves.push(JSON.parse(config.data))
    return saves.length === 1
      ? { ...success(config), data: { status: 500, success: false } }
      : success(config)
  }

  await f.router.push('/overview?navigation=1')
  await delay(0)
  await f.router.push('/overview?navigation=2')
  await delay(0)
  const expected = { ...subscription, state: 'disabled', notifyChannels: ['email-channel', 'inside-mail'] }
  assert.deepEqual(saves, [expected, expected])
})

test('换号后废弃前一账号的在途订阅查询', async t => {
  const f = fixture(t, { realStartup: true })
  const pendingQuery = deferred()
  let oldSignal
  const savedFor = []
  f.utils.setToken('old-bulletin-token')
  f.client.defaults.adapter = async config => {
    if (config.url === '/notify/channel/all') return success(config, [bulletinTopic])
    const token = config.headers.get(tokenKey)
    if (config.url === '/notifications/subscriptions/_query') {
      if (token === 'old-bulletin-token') {
        oldSignal = config.signal
        await pendingQuery.promise
      }
      return success(config, { data: [] })
    }
    savedFor.push(token)
    return success(config)
  }

  await f.router.push('/overview?account=old')
  await delay(0)
  assert.ok(oldSignal)
  f.utils.removeToken()
  await f.router.push('/overview?account=anonymous')
  assert.equal(oldSignal.aborted, true)
  f.user.userInfo = { id: 'user-2' }
  f.utils.setToken('new-bulletin-token')
  await f.router.push('/overview?account=new')
  pendingQuery.resolve()
  await delay(0)
  assert.deepEqual(savedFor, ['new-bulletin-token'])
})

for (const entry of ['platform', 'project']) {
  test(`the ${entry} user menu returns to login without a reset request when the current token is missing`, async t => {
    const isProject = entry === 'project'
    const base = `http://localhost:9100/${isProject ? `${projectCode}/` : ''}`
    const f = fixture(t, { environment: 'cloud', href: `${base}#/overview` })
    if (isProject) {
      f.storage.setItem('pFrom', 'http://localhost:9100')
      f.storage.setItem(tokenKey, 'independent-platform-session')
    }
    f.storage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'previous-key', token: 'previous-verification' }))
    let requests = 0
    f.client.defaults.adapter = async config => {
      requests++
      return success(config)
    }
    const { handleLogout } = f.load('layout/components/useLayoutSidebarUser').useLayoutSidebarUser()

    assert.ok(!f.utils.getToken())
    await handleLogout()
    await delay(5)

    assert.equal(requests, 0)
    assert.deepEqual(f.navigations, [`${base}#/login?reason=logout${isProject ? '&clearToken=true' : ''}`])
    assert.equal(f.storage.getItem('jetlinks_verify_cache'), null)
    if (isProject) assert.equal(f.storage.getItem(tokenKey), 'independent-platform-session')
  })

  test(`the same document supports three login/logout cycles at the ${entry} entry`, async t => {
    const base = `http://localhost:9100/${entry === 'project' ? `${projectCode}/` : ''}`
    const f = fixture(t, { href: `${base}#/overview` })
    if (entry === 'project') {
      f.storage.setItem('pFrom', 'http://localhost:9100')
      f.storage.setItem(tokenKey, 'independent-platform-session')
    }
    let session = 0
    const resetTokens = []
    f.client.defaults.adapter = async config => {
      if (config.url === '/user-token/reset') {
        resetTokens.push(config.headers[tokenKey])
        return success(config)
      }
      return success(config, { token: `session-${++session}` })
    }
    for (let cycle = 1; cycle <= 3; cycle++) {
      const login = await f.api.login({ username: 'fixture-user', password: 'fixture-password' })
      f.utils.setToken(login.result.token)
      f.setLocation(`${base}#/overview`)
      await f.router.push('/overview')
      const response = await f.api.logout()
      assert.equal(response.success, true)
      f.navigation.jumpLogin({ reason: 'logout' })
      await delay(5)
      assert.equal(f.navigations.length, cycle, `logout ${cycle} must navigate without reloading the module`)
      const target = f.navigations.at(-1)
      assert.equal(target, `${base}#/login?reason=logout${entry === 'project' ? '&clearToken=true' : ''}`)
      f.setLocation(target)
      await f.router.push(new URL(target).hash.slice(1))
      assert.equal(f.router.currentRoute.value.name, 'Login')
      f.navigation.jumpLogin()
      await delay(5)
      assert.equal(f.navigations.length, cycle, 'late failures on the login page must not redirect again')
      if (entry === 'project') assert.equal(f.storage.getItem(tokenKey), 'independent-platform-session')
    }
    assert.deepEqual(resetTokens, ['session-1', 'session-2', 'session-3'])
  })
}

test('session expiration after logging back in does not inherit the previous logout reason', async t => {
  const f = fixture(t, { href: 'http://localhost:9100/#/overview' })
  f.utils.setToken('first-session')
  await f.api.logout()
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(5)
  f.setLocation(f.navigations[0])
  await f.router.push('/login?reason=logout')
  f.utils.setToken('next-session')
  f.setLocation('http://localhost:9100/#/overview')
  await f.router.push('/overview?view=all')
  f.client.defaults.adapter = async config => { throw unauthorized(config) }
  await assert.rejects(f.client.get('/user/detail'))
  await delay(5)
  assert.deepEqual(f.navigations, [
    'http://localhost:9100/#/login?reason=logout',
    'http://localhost:9100/#/login?redirect=%2Foverview%3Fview%3Dall',
  ])
})

test('an aborted login navigation cannot release the current transition lock', async t => {
  const f = fixture(t, { href: 'http://localhost:9100/#/overview' })
  f.utils.setToken('first-session')
  await f.api.logout()
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(5)
  f.router.beforeEach(to => to.name === 'Login' ? false : undefined)
  const failure = await f.router.push('/login?reason=logout')
  assert.equal(VueRouter.isNavigationFailure(failure, VueRouter.NavigationFailureType.aborted), true)
  f.navigation.jumpLogin()
  await delay(5)
  assert.equal(f.navigations.length, 1)
})

test('a pending timer from the previous transition cannot navigate after reaching login', async t => {
  const f = fixture(t, { href: 'http://localhost:9100/#/overview' })
  f.navigation.jumpLogin()
  await f.router.push('/login')
  await delay(5)
  assert.deepEqual(f.navigations, [])
  f.utils.setToken('next-session')
  await f.router.push('/overview')
  assert.equal(f.utils.getToken(), 'next-session')
})

test('a previous logout completion cannot change the next transition count or reason', async t => {
  const f = fixture(t, { href: 'http://localhost:9100/#/overview' })
  const { beginLogoutRequest } = f.load('router/login-transition')
  const previousComplete = beginLogoutRequest()
  f.navigation.jumpLogin()
  await f.router.push('/login')
  f.utils.setToken('next-session')
  await f.router.push('/overview')
  const currentComplete = beginLogoutRequest()
  f.navigation.jumpLogin()
  previousComplete(true)
  await delay(5)
  assert.deepEqual(f.navigations, [], 'only the current logout request may release its queued 401')
  currentComplete(false)
  await delay(5)
  assert.deepEqual(f.navigations, ['http://localhost:9100/#/login?redirect=%2Foverview'])
})

for (const order of ['401-first', 'logout-first']) {
  test(`project logout keeps the cloud project login and wins ${order}`, async t => {
    const f = fixture(t)
    f.storage.setItem('pFrom', 'http://localhost:9100')
    f.utils.setToken('project-session')
    f.storage.setItem(tokenKey, 'root-session')
    const pendingReset = deferred()
    f.client.defaults.adapter = async config => {
      if (config.url === '/user-token/reset') { await pendingReset.promise; return success(config) }
      throw unauthorized(config)
    }
    const exiting = f.api.logout().then(response => {
      if (response.success) f.navigation.jumpLogin({ reason: 'logout' })
    })
    if (order === '401-first') {
      await assert.rejects(f.client.get('/user/detail'))
      await delay(5)
      assert.deepEqual(f.navigations, [], '401 must wait for the active logout request')
    }
    pendingReset.resolve()
    await exiting
    if (order === 'logout-first') await assert.rejects(f.client.get('/user/detail'))
    await delay(5)
    assert.deepEqual(f.navigations, [`http://localhost:9100/${projectCode}/#/login?reason=logout&clearToken=true`])
    f.navigation.jumpLogin()
    await delay(5)
    assert.equal(f.navigations.length, 1, 'late failures cannot overwrite the chosen navigation')
    assert.equal(f.resets, 1)
    assert.equal(f.storage.getItem(tokenKey), 'root-session', 'project logout must retain the independent platform session')
    assert.equal(f.utils.getProjectStorage(projectCode), undefined)
  })
}

test('a successful self reset returns to the full source page despite a concurrent 401', async t => {
  const f = fixture(t)
  const source = 'https://platform.example.test/workbench/?tab=mine#/projects?view=grid'
  f.storage.setItem('pFrom', source)
  f.utils.setToken('project-session')
  f.storage.setItem(tokenKey, 'root-session')
  f.load('utils/project-storage').setProjectStorage('p_other', { token: 'another-project-session' })
  f.client.defaults.adapter = async config => { throw unauthorized(config) }

  const complete = f.load('router/login-transition').beginLogoutRequest()
  await assert.rejects(f.client.get('/user/detail'))
  await delay(5)
  assert.deepEqual(f.navigations, [], '401 must wait for the self reset result')
  f.navigation.jumpLogin({ reason: 'logout', destination: 'source-page' })
  complete(true)
  await assert.rejects(f.client.get('/user/detail'))
  await delay(5)

  assert.deepEqual(f.navigations, [source])
  assert.equal(f.tokensAtNavigation.length, 1)
  assert.equal(f.tokensAtNavigation[0], undefined)
  assert.equal(f.resets, 1)
  assert.equal(f.storage.getItem(tokenKey), 'root-session')
  assert.equal(f.utils.getProjectStorage('p_other')?.token, 'another-project-session')
})

for (const [name, source] of [
  ['no', null], ['blank', '  '], ['malformed', 'https://['], ['non-web', 'javascript:void(0)'],
]) {
  test(`a self reset with ${name} pFrom enters the current project login without a redirect`, async t => {
    const f = fixture(t, { href: `http://localhost:9201/${projectCode}/?config=old#/overview` })
    if (source !== null) f.storage.setItem('pFrom', source)
    f.utils.setToken('project-session')
    f.storage.setItem(tokenKey, 'root-session')

    f.navigation.jumpLogin({ reason: 'logout', destination: 'source-page' })
    await delay(5)

    assert.deepEqual(f.navigations, [`http://localhost:9201/${projectCode}/#/login?reason=logout`])
    assert.equal(f.tokensAtNavigation[0], undefined)
    f.setLocation(f.navigations[0])
    f.load('router/login-session').consumeLogoutLoginEntry(f.packageApi.clearVerifyCache)
    assert.equal(f.storage.getItem(tokenKey), 'root-session')
  })
}

test('a self reset without pFrom keeps the private deployment base path', async t => {
  const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
  f.utils.setToken('private-session')
  f.navigation.jumpLogin({ reason: 'logout', destination: 'source-page' })
  await delay(5)
  assert.deepEqual(f.navigations, ['http://localhost:9201/iot/#/login?reason=logout'])
  assert.equal(f.utils.getToken(), null)
})

test('a self reset returns to a same-document source with a fresh document', async t => {
  const f = fixture(t, { href: 'http://localhost:9201/#/overview' })
  const source = 'http://localhost:9201/#/workbench?view=mine'
  f.storage.setItem('pFrom', source)
  f.utils.setToken('platform-session')
  f.navigation.jumpLogin({ reason: 'logout', destination: 'source-page' })
  await delay(5)
  assert.deepEqual(f.navigations, [])
  assert.deepEqual(f.reloads, [{ href: source, token: null }])
})

for (const failure of ['network-error', 'unsuccessful-response']) {
  test(`logout ${failure} releases a waiting session-expired navigation`, async t => {
    const f = fixture(t)
    f.storage.setItem('pFrom', 'http://localhost:9100')
    f.utils.setToken('project-session')
    const pendingReset = deferred()
    f.client.defaults.adapter = async config => {
      if (config.url === '/user-token/reset') return pendingReset.promise
      throw unauthorized(config)
    }
    const exiting = f.api.logout().catch(error => error)
    await assert.rejects(f.client.get('/user/detail'))
    await delay(5)
    assert.equal(f.navigations.length, 0)
    if (failure === 'network-error') pendingReset.reject(new Error('offline'))
    else pendingReset.resolve({ config: {}, status: 200, data: { success: false }, headers: {} })
    await exiting
    await delay(5)
    assert.deepEqual(f.navigations, [`http://localhost:9100/${projectCode}/#/login?redirect=%2Foverview%3Fview%3Dall`])
  })
}

test('application logout returns to its stored project domain rather than its application ID', async t => {
  const f = fixture(t, { href: 'http://localhost:9201/2099407618896465920/#/overview' })
  f.storage.setItem('pFrom', 'http://localhost:9100')
  f.storage.setItem('project_2099407618896465920', JSON.stringify({ domain: projectCode, scope: '2099407618896465920', token: 'application-token' }))
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(5)
  assert.deepEqual(f.navigations, [`http://localhost:9100/${projectCode}/#/login?reason=logout&clearToken=true`])
})

test('ordinary, direct project, fixed private and expired-session entries retain their existing routing', t => {
  const f = fixture(t)
  const { createLoginNavigationHref } = f.load('router/login-navigation')
  const options = {
    currentPath: '/overview?tab=1', isProjectRuntime: false,
    location: new URL('http://localhost:9201/#/overview'), loginPath: '/login', reason: 'logout',
    runtimeConfig: { fixedProject: false, projectCode: '', basePath: '/' }, origin: null,
  }
  assert.equal(createLoginNavigationHref(options), 'http://localhost:9201/#/login?reason=logout')
  assert.equal(createLoginNavigationHref({ ...options, isProjectRuntime: true, runtimeConfig: { ...options.runtimeConfig, projectCode } }), 'http://localhost:9201/#/login?reason=logout')
  assert.equal(createLoginNavigationHref({ ...options, reason: 'session-expired' }), 'http://localhost:9201/#/login?redirect=%2Foverview%3Ftab%3D1')
})

test('a fixed private deployment retains its installation base path', t => {
  const f = fixture(t, { environment: '', scope: 'project', base: '/iot/' })
  const { createLoginNavigationHref } = f.load('router/login-navigation')
  assert.equal(createLoginNavigationHref({
    currentPath: '/overview', isProjectRuntime: true,
    location: new URL('http://localhost:9201/iot/#/overview'), loginPath: '/login', reason: 'logout',
    runtimeConfig: { fixedProject: true, basePath: '/iot/', projectCode }, origin: 'http://localhost:9100',
  }), 'http://localhost:9100/iot/#/login?reason=logout&clearToken=true')
})

test('project logout preserves the cloud session while login and every ALTCHA step exclude its credentials', async t => {
  const f = fixture(t, { href: `http://localhost:9100/${projectCode}/#/login?reason=logout&clearToken=true&token=old-url-token&from=old-entry&applicationAccess=old-bootstrap&loginRedirect=1&applicationScope=old-app&redirect=%2Foverview&pCode=${projectCode}` })
  f.storage.setItem(tokenKey, 'old-root-token')
  f.utils.setToken('old-project-token')
  f.storage.setItem('project_unrelated', JSON.stringify({ token: 'other-project-token' }))
  f.storage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'old-verify-key', token: 'old-verify-token' }))
  const sent = []
  f.client.defaults.adapter = async config => { sent.push(config); return success(config) }
  await f.api.login({ username: 'operator', password: 'example' })
  assert.equal(sent[0].headers.get(tokenKey), undefined, 'project login must never inherit the cloud session')
  assert.equal(sent[0].headers.get('x-verify-key'), undefined)
  Pinia.setActivePinia(undefined)
  const { consumeLogoutLoginEntry } = f.load('router/login-session')
  assert.equal(consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
  assert.equal(f.storage.getItem(tokenKey), 'old-root-token')
  assert.equal(f.utils.getToken(), undefined)
  assert.equal(f.storage.getItem('jetlinks_verify_cache'), null)
  assert.equal(JSON.parse(f.storage.getItem('project_unrelated')).token, 'other-project-token')
  const url = new URL(f.window.location.href)
  assert.equal(url.hash, `#/login?reason=logout&redirect=%2Foverview&pCode=${projectCode}`)
  await f.api.login({ username: 'operator', password: 'example' })
  await f.verify.createAltchaCaptchaContext('/authorize/captcha/context', { operation: 'login' })
  await f.verify.getAltchaCaptchaChallenge('/authorize/captcha/altcha/challenge', { key: 'new-key' })
  await f.verify.prevalidateAltchaCaptcha('/authorize/captcha/altcha/prevalidate', { key: 'new-key', payload: 'solution' })
  await f.verify.confirmCaptcha({ key: 'new-key', provider: 'altcha', params: { proof: 'new-proof' } })
  await f.client.post('/authorize/login', {}, { projectContext: false, headers: { 'x-access-token': 'explicit-old-token', 'X-Verify-Key': 'explicit-old-key', 'X-Verify-Token': 'explicit-old-proof' } })
  for (const config of sent.slice(1)) {
    assert.equal(config.headers.get(tokenKey), undefined, config.url)
    assert.equal(config.headers.get('x-verify-key'), undefined, config.url)
    assert.equal(config.headers.get('x-verify-token'), undefined, config.url)
  }
  assert.ok(sent.slice(2, 6).every(config => config.withCredentials), 'ALTCHA still sends its server-bound cookie')
  f.utils.setToken('new-session-token')
  f.storage.setItem(tokenKey, 'new-root-token')
  assert.equal(consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
  assert.equal(f.utils.getToken(), 'new-session-token', 'a consumed reason must not erase a later session')
  await f.client.get('/user/detail')
  assert.equal(sent.at(-1).headers.get(tokenKey), 'new-session-token', 'session bootstrap after project login must use its new token')
  f.setLocation('http://localhost:9100/#/console/index')
  await f.client.get('/user/detail')
  assert.equal(sent.at(-1).headers.get(tokenKey), 'new-root-token', 'the existing cloud tab still has an authenticated session')
  assert.equal(sent.at(-1).headers.get('x-verify-key'), undefined)
})

test('legacy search parameters are consumed while normal login and authenticated verification retain credentials', async t => {
  const f = fixture(t, { href: `http://localhost:9100/${projectCode}/?clearToken=true&token=old&applicationAccess=old#/login?token=older&reason=logout` })
  const { consumeLogoutLoginEntry } = f.load('router/login-session')
  assert.equal(consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
  assert.equal(f.window.location.search, '')
  assert.equal(f.window.location.hash, '#/login?reason=logout')
  f.setLocation(`http://localhost:9100/${projectCode}/#/login?token=new-entry`)
  f.storage.setItem(tokenKey, 'authenticated-session')
  f.utils.setToken('project-session')
  const verifyStore = f.load('store/verify').useVerifyStore(f.pinia)
  verifyStore.setCache('valid-verify-key', 'valid-verify-token')
  assert.equal(consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
  f.setLocation(`http://localhost:9100/${projectCode}/#/overview`)
  const sent = []
  f.client.defaults.adapter = async config => { sent.push(config); return success(config) }
  await f.verify.getAltchaCaptchaChallenge('/authorize/captcha/altcha/challenge', { key: 'authenticated-key' })
  assert.equal(sent[0].headers.get(tokenKey), 'authenticated-session')
  assert.equal(sent[0].headers.get('x-verify-key'), 'valid-verify-key')
  assert.equal(sent[0].headers.get('x-verify-token'), 'valid-verify-token')
})

async function bindingFixture(context, { token, query, respond }) {
  const requests = []
  const original = axios.defaults.adapter
  axios.defaults.adapter = async config => {
    requests.push(config)
    const result = respond(config.url, config)
    return success(config, result)
  }
  let app
  try {
    app = fixture(context, { href: 'https://runtime.test/#/account/center/bind' })
  } finally {
    axios.defaults.adapter = original
  }
  app.window.location.replace = value => app.navigations.push(value)
  if (token) {
    app.utils.LocalStore.set(tokenKey, 'platform-session')
    app.load('utils/project-storage').setProjectStorage('demo', { token, name: 'existing' })
  }
  const route = Vue.reactive({ query, fullPath: '/account/center/bind' })
  app.dependencies['vue-router'].useRoute = () => route
  app.dependencies['@jetlinks-web/utils'].encrypt = (password, key) => `encrypted:${key}:${password}`
  const scope = Vue.effectScope()
  context.after(() => scope.stop())
  const binding = scope.run(() => app.load('views/account/center/bind/useBinding').useBinding())
  await delay(0)
  return { ...app, binding, requests, route }
}

test('root binding sends the project identity on the wire and only navigates after successful binding', async context => {
  let bound = false
  const app = await bindingFixture(context, {
    query: { code: 'bind/a', pCode: 'demo' }, token: 'project-session',
    respond: url => {
      if (url === '/user/detail') return { username: 'current' }
      if (url === '/application/sso/bind-code/bind%2Fa') return { applicationName: 'Demo' }
      if (url === '/application/sso/me/bind/bind%2Fa') return bound
      assert.fail(url)
    },
  })
  assert.equal(app.binding.user.value.username, 'current')
  assert.equal(app.binding.usePassword.value, false)
  await app.binding.submit()
  assert.deepEqual(app.navigations, [])
  assert.equal(app.binding.error.value, 'Sso.bindFailed')
  bound = true
  await app.binding.submit()
  assert.deepEqual(app.navigations, ['/demo/#/'])
  assert.equal(app.utils.getProjectStorage('demo').name, 'existing')
  assert.equal(app.utils.getToken(), 'platform-session')
  assert.equal(app.requests.length, 4)
  for (const request of app.requests) {
    assert.equal(request.headers.get('X-Tenant-Domain'), 'demo')
    assert.equal(request.headers.get(tokenKey), 'project-session')
  }
})

test('switching accounts encrypts and submits a fresh captcha, then persists the new token before callback', async context => {
  let image = 0
  const redirect = 'https://runtime.test/demo/#/sso/authorize/app%2Fone?authorized=1'
  const app = await bindingFixture(context, {
    query: { code: 'bind+code', redirect }, token: 'before',
    respond: url => {
      if (url === '/user/detail') return { username: 'current' }
      if (url.startsWith('/application/sso/bind-code/')) return { applicationName: 'Demo' }
      if (url === '/authorize/captcha/config') return { enabled: true }
      if (url.startsWith('/authorize/captcha/image')) return { key: `key-${++image}`, base64: 'image' }
      if (url === '/authorize/login/configs') return { encrypt: { enabled: true, id: 'rsa', publicKey: 'key' } }
      if (url === '/authorize/login') return image === 1 ? {} : { token: 'after' }
      assert.fail(url)
    },
  })
  const { binding } = app
  await binding.switchAccount()
  Object.assign(binding.form, { username: 'another', password: 'test', verifyCode: '1234' })
  await binding.submit()
  assert.deepEqual(app.navigations, [])
  assert.equal(binding.form.verifyCode, '')
  assert.equal(binding.captcha.value.key, 'key-2')
  assert.equal(app.utils.getProjectStorage('demo').token, 'before')
  binding.form.verifyCode = '5678'
  await binding.submit()
  assert.deepEqual(JSON.parse(app.requests.at(-1).data), {
    username: 'another', password: 'encrypted:key:test', encryptId: 'rsa',
    bindCode: 'bind+code', expires: 3600000, verifyKey: 'key-2', verifyCode: '5678',
  })
  assert.deepEqual(app.navigations, [redirect])
  assert.equal(app.utils.getProjectStorage('demo').token, 'after')
  assert.equal(app.utils.getToken(), 'after')
  for (const request of app.requests) {
    assert.equal(request.headers.get('X-Tenant-Domain'), 'demo')
    assert.equal(request.headers.get(tokenKey), 'before')
  }
})

test('anonymous binding needs a code and does not send phantom tokens or disabled captcha data', async context => {
  const app = await bindingFixture(context, {
    query: {}, respond: url => url === '/authorize/login' ? { token: 'created' } : { enabled: false },
  })
  assert.equal(app.binding.error.value, 'Sso.missingCode')
  assert.equal(app.requests.length, 0)
  app.route.query = { code: 'new-code', pCode: 'demo' }
  app.route.fullPath += '?code=new-code&pCode=demo'
  await delay(0)
  assert.equal(app.binding.usePassword.value, true)
  Object.assign(app.binding.form, { username: 'account', password: 'test' })
  await app.binding.submit()
  assert.equal(app.requests.some(request => request.headers.has(tokenKey)), false)
  assert.deepEqual(JSON.parse(app.requests.at(-1).data), { username: 'account', password: 'test', bindCode: 'new-code', expires: 3600000 })
  assert.deepEqual(app.navigations, ['/demo/#/'])
  assert.equal(app.utils.getProjectStorage('demo').token, 'created')
})

test('SSO route accepts one optional path segment and never treats extra segments as authorization', context => {
  const app = fixture(context)
  const { SsoAuthorize, NOT_FOUND_ROUTE } = app.load('router/basic')
  const { isAuthorizationEntryUrl } = app.load('router/login-session')
  app.router.addRoute(SsoAuthorize)
  app.router.addRoute(NOT_FOUND_ROUTE)
  for (const path of ['/sso/authorize', '/sso/authorize/app%2Fone', '/sso/authorize/app/extra']) {
    const valid = !path.endsWith('/extra')
    assert.equal(app.router.resolve(path).name === SsoAuthorize.name, valid)
    assert.equal(isAuthorizationEntryUrl(new URL(`https://runtime.test/demo/#${path}?authorized=1`)), valid)
    assert.equal(isAuthorizationEntryUrl(new URL(`https://runtime.test${path}?authorized=1`)), valid)
  }
  assert.equal(SsoAuthorize.meta.security, 'public')
  assert.equal(SsoAuthorize.meta.deferSessionBootstrap, true)
})

test('organization SSO entry accepts at most one path segment in pathname and hash URLs', context => {
  const app = fixture(context)
  const { isAuthorizationEntryPath, isAuthorizationEntryUrl } = app.load('router/login-session')
  for (const [path, expected] of [
    ['/organization/sso/authorize/sample', true],
    ['/organization/sso/authorize/org%2Fid', true],
    ['/organization/sso/authorize', true],
    ['/organization/sso/authorize/a/b', false],
  ]) {
    assert.equal(isAuthorizationEntryPath(path), expected, path)
    assert.equal(isAuthorizationEntryUrl(new URL(`https://runtime.test${path}?authorized=1`)), expected, path)
    assert.equal(isAuthorizationEntryUrl(new URL(`https://runtime.test/#${path}?authorized=1`)), expected, path)
  }
})

test('SSO reads router, hash and pathname IDs once before falling back to legacy query links', context => {
  const app = fixture(context, { href: 'https://runtime.test/demo/#/sso/authorize' })
  const { readEntry } = app.load('views/sso/authorize/entry')
  app.router.addRoute(app.load('router/basic').SsoAuthorize)
  assert.equal(readEntry({ appId: 'legacy' }).appId, 'legacy')
  assert.equal(readEntry({ appId: 'legacy' }, { appId: [null, '', '..', 'a%2Fb%26c%23d'] }).appId, 'a/b&c#d')
  for (const value of ['', ' ', '.', '..', '%2E%2E', '%E0%A4%A']) {
    assert.equal(readEntry({}, { appId: value }).appId, '')
  }
  for (const id of ['应用/a&b#1', 'literal%2Fvalue', '100%']) {
    const path = `/sso/authorize/${encodeURIComponent(id)}`
    app.setLocation(`https://runtime.test/demo/#${path}?appId=legacy`)
    assert.equal(readEntry({ appId: 'legacy' }).appId, id)
    assert.equal(readEntry({ appId: 'legacy' }, app.router.resolve(path).params).appId, id)
    app.setLocation(`https://runtime.test${path}`)
    assert.equal(readEntry({}).appId, id)
    assert.equal(readEntry({ pCode: 'demo' }).projectCode, 'demo')
  }
})

test('SSO handoff preserves project and nested destination without overriding application policy', context => {
  const app = fixture(context, { href: 'https://runtime.test/demo/#/sso/authorize' })
  const { readEntry, startAuthorization } = app.load('views/sso/authorize/entry')
  const redirect = 'https://business.test/orders?sort=name&item=12#view'
  const start = new URL(startAuthorization(readEntry({ redirect }, { appId: 'wx/中文&#' })), app.window.location.origin)
  assert.equal(start.pathname, '/api/application/sso/wx%2F%E4%B8%AD%E6%96%87%26%23/login')
  assert.equal(start.searchParams.get('browserHandoff'), 'true')
  assert.equal(start.searchParams.has('autoCreateUser'), false)
  const callback = new URL(start.searchParams.get('redirect'))
  assert.equal(callback.pathname, '/demo/')
  assert.equal(callback.hash.split('?')[0], '#/sso/authorize/wx%2F%E4%B8%AD%E6%96%87%26%23')
  assert.deepEqual(Object.fromEntries(new URLSearchParams(callback.hash.split('?')[1])), { authorized: '1', next: redirect })
})

test('SSO callback requires a token and restores project metadata only from a successful callback', context => {
  const app = fixture(context, { href: 'https://runtime.test/demo/#/sso/authorize/app?authorized=1' })
  const { readEntry, completeAuthorization } = app.load('views/sso/authorize/entry')
  const entry = readEntry({ authorized: '1' })
  assert.equal(completeAuthorization(entry), undefined)
  app.utils.LocalStore.set(tokenKey, 'gateway')
  for (const field of ['error', 'errorCode', 'message']) {
    assert.equal(completeAuthorization(readEntry({ authorized: '1', appId: 'app', [field]: 'denied' })), undefined)
  }
  assert.equal(app.utils.getProjectStorage('demo'), undefined)
  assert.equal(completeAuthorization(entry), '/demo/#/')
  assert.deepEqual(app.utils.getProjectStorage('demo'), { token: 'gateway', domain: 'demo', apiUrl: '/api' })
  app.utils.LocalStore.set(tokenKey, 'other')
  assert.equal(completeAuthorization(readEntry({ authorized: '1', appId: 'app', next: 'https://business.test/orders' })), 'https://business.test/orders')
  assert.equal(app.utils.getToken(), 'gateway')
})

test('binding reads outer and hash parameters once, excludes application paths and unsafe return URLs', context => {
  const app = fixture(context, { href: 'https://runtime.test/?code=one%2Btwo&appProvider=wechat&appId=outer#/account/center/bind' })
  const { readEntry, finishBinding } = app.load('views/sso/authorize/entry')
  const redirect = 'https://runtime.test/demo/#/sso/authorize?authorized=1&appId=a&next=%2Fhome'
  const entry = readEntry({ redirect, appId: 'inner' })
  assert.equal(entry.bindCode, 'one+two')
  assert.equal(entry.appProvider, 'wechat')
  assert.equal(entry.appId, 'inner')
  assert.equal(entry.projectCode, 'demo')
  assert.equal(readEntry({ redirect: '/sso/authorize?authorized=1', pCode: 'demo' }).redirect, 'https://runtime.test/demo/#/sso/authorize?authorized=1')
  for (const path of ['/sso/authorize/a%2Fb%26c%23d?authorized=1', '/sso/authorize/login?authorized=1']) {
    const expected = `https://runtime.test/demo/#${path}`
    assert.equal(readEntry({ redirect: path, pCode: 'demo' }).redirect, expected)
    assert.equal(readEntry({ redirect: expected }).redirect, expected)
    assert.equal(readEntry({ next: expected }).next, '')
    assert.equal(readEntry({ next: path }).next, '')
  }
  assert.equal(readEntry({ redirect: '/demo/#/sso/authorize/a/b?authorized=1' }).redirect, '')
  assert.equal(finishBinding(entry, 'new'), redirect)
  assert.equal(app.utils.getProjectStorage('demo').token, 'new')
  assert.equal(app.utils.getToken(), 'new')
  for (const url of ['/app/client/#/', 'https://other.test/demo/#/', '/orders/42']) {
    assert.equal(readEntry({ redirect: url }).projectCode, '')
  }
  for (const url of ['javascript:alert(1)', 'data:text/plain,x', '//other.test', '/\\other.test', 'http://other.test', 'https://u@other.test', '/#/login', '/demo/#/account/center/bind?code=x', '/demo/#/login/']) {
    assert.equal(finishBinding(readEntry({ redirect: url, pCode: 'demo' }), 'new'), '/demo/#/', url)
    assert.equal(readEntry({ next: url }).next, '')
  }
  assert.equal(readEntry({ next: '/demo/#/sso/authorize?authorized=1' }).next, '')
  assert.equal(readEntry({ next: '/orders/list' }).next, 'https://runtime.test/orders/list')
})

test('standalone SSO uses its installation path and never reads stored projects', context => {
  const app = fixture(context, { environment: '', base: '/install/', href: 'https://runtime.test/install/#/sso/authorize' })
  const { readEntry, completeAuthorization, startAuthorization } = app.load('views/sso/authorize/entry')
  const entry = readEntry({ appId: 'a', pCode: 'ignored', authorized: '1' })
  assert.equal(entry.projectCode, '')
  const start = new URL(startAuthorization(entry), app.window.location.origin)
  assert.equal(start.searchParams.get('redirect'), 'https://runtime.test/install/#/sso/authorize/a?authorized=1')
  app.utils.setToken('standalone')
  assert.equal(completeAuthorization(entry), '/install/#/')
  assert.equal(app.storage.getItem('project_ignored'), null)
})

for (const entry of [
  '/demo/#/sso/authorize/a%2Fb?clearToken=true&authorized=1&reason=logout',
  '/demo/#/sso/authorize?clearToken=true&appId=a&authorized=1&reason=logout',
  '/#/platform/sso/authorize?clearToken=true&token=x&from=y',
  '/#/organization/sso/authorize/sample?clearToken=true&reason=logout&applicationAccess=sample',
  '/platform/sso/authorize?reason=logout&applicationAccess=sample',
  '/organization/sso/authorize/sample?clearToken=true&from=a%2Fb',
]) {
  test(`authorization entry preserves the original URL and session: ${entry}`, context => {
    const href = `http://localhost:9100${entry}`
    const app = fixture(context, { href })
    app.utils.setToken('platform-session')
    const { consumeLogoutLoginEntry } = app.load('router/login-session')
    assert.equal(consumeLogoutLoginEntry(() => assert.fail('unexpected verification reset')), false)
    assert.equal(app.startMain(), 0)
    assert.equal(app.window.location.href, href)
    assert.equal(app.utils.getToken(), 'platform-session')
  })
}

for (const path of ['/team/invite', '/organization/invite']) {
  test(`same-tab invitation stays isolated before and after route normalization: ${path}`, context => {
    const app = fixture(context, { href: 'http://192.168.32.183:9100/#/console' })
    const { isAuthorizationEntryPath, isAuthorizationEntryUrl, consumeLogoutLoginEntry } = app.load('router/login-session')
    app.utils.setToken('platform-session')
    assert.equal(isAuthorizationEntryPath(path), true)
    assert.equal(isAuthorizationEntryPath(`${path}/other`), false)
    for (const entry of [`/#${path}?token=invite-value&clearToken=true`, `/#${path}#invite-value`, `${path}?token=invite-value`]) {
      app.setLocation(entry)
      assert.equal(isAuthorizationEntryUrl(app.window.location), true)
      assert.equal(consumeLogoutLoginEntry(() => assert.fail('unexpected verification reset')), false)
      assert.equal(app.storage.getItem(tokenKey), 'platform-session')
    }
    app.setLocation('/#/login?clearToken=true')
    assert.equal(consumeLogoutLoginEntry(() => {}), true)
    assert.equal(app.storage.getItem(tokenKey), null)
  })
}

for (const [path, legacy] of [['/platform/sso/authorize'], ['/team/invite'], ['/organization/invite'], ['/overview'], ['/overview', true]]) {
  test(`startup only applies cross-origin application access outside authorization: ${path}${legacy ? ' (legacy)' : ''}`, context => {
    const app = fixture(context)
    const entry = app.load('utils/application-access').prepareApplicationAccess({
      applicationId: 'sample-app', domain: 'https://app.example.test', path,
      accessContext: { token: 'application-session' },
    })
    assert.equal(entry.crossOrigin, true)
    const target = new URL(entry.url)
    assert.equal(target.pathname, '/app/sample-app/')
    if (legacy) {
      target.pathname = '/sample-app/'
      target.hash += '&applicationScope=sample-app'
    }
    app.setLocation(target.href)
    app.utils.setToken('existing-session')
    const { getProjectStorage } = app.load('utils/project-storage')
    const original = getProjectStorage('sample-app')
    const tokenWrites = app.startMain()
    if (path === '/overview') {
      assert.equal(tokenWrites, 1)
      if (legacy) {
        assert.equal(app.window.location.href, 'https://app.example.test/sample-app/#/overview?applicationScope=sample-app')
        assert.equal(app.window.location.hash, '#/overview?applicationScope=sample-app')
      } else {
        assert.equal(app.window.location.href, 'https://app.example.test/app/sample-app/#/overview')
      }
      assert.equal(getProjectStorage('sample-app')?.scope, 'sample-app')
      assert.equal(app.utils.getToken(), 'application-session')
    } else {
      assert.equal(tokenWrites, 0)
      assert.equal(app.window.location.href, entry.url)
      assert.deepEqual(getProjectStorage('sample-app'), original)
      assert.equal(app.utils.getToken(), 'existing-session')
    }
  })
}

test('logout from a projectless module clears only the root session and returns to root login', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9100/app/default/fire-control/#/overview' })
  const project = JSON.stringify({ domain: 'default', token: 'independent-session' })
  f.storage.setItem('project_default', project)
  f.storage.setItem(tokenKey, 'root-session')
  await f.router.push('/overview')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(5)
  assert.deepEqual(f.navigations, ['http://localhost:9100/#/login?reason=logout'])
  assert.equal(f.storage.getItem(tokenKey), null)
  assert.equal(f.storage.getItem('project_default'), project)
})

test('a platform logout still clears its own root token and persisted verification before Pinia installation', t => {
  const f = fixture(t, { href: 'http://localhost:9100/#/login?reason=logout&token=old-entry' })
  f.storage.setItem(tokenKey, 'platform-session')
  f.storage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'platform-key', token: 'platform-proof' }))
  const verifyStore = f.load('store/verify').useVerifyStore(f.pinia)
  assert.equal(verifyStore.getCache().key, 'platform-key')
  Pinia.setActivePinia(undefined)
  assert.equal(f.load('router/login-session').consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
  assert.equal(f.storage.getItem(tokenKey), null)
  assert.equal(f.storage.getItem('jetlinks_verify_cache'), null)
  assert.equal(verifyStore.getCache(), null)
})

const redirectKey = 'saas-manager-ui:login-redirect'
const ownerKey = redirectKey + '-owner'

for (const loginMode of ['register', ['login', 'register']]) {
  test(`注册入口保留回跳并清除残留会话：${loginMode}`, async t => {
    const redirect = '/organization/sso/authorize/org?pId=project&code=bind&accountReady=true'
    const f = fixture(t, { href: 'http://localhost:9100/#/login', coldStart: true })
    f.router.addRoute({ ...f.load('router/basic').LOGIN_ROUTE, component: {} })
    f.router.addRoute({ path: '/', component: {} })
    f.utils.setToken('expired')
    sessionStorage.setItem(redirectKey, '/overview')
    sessionStorage.setItem(ownerKey, 'user-1')
    await f.router.push({ path: '/login', query: { loginMode, redirect } })
    assert.equal(f.router.currentRoute.value.name, 'Login')
    assert.deepEqual(f.router.currentRoute.value.query, { loginMode, redirect })
    assert.equal(f.bootstraps, 0)
    assert.deepEqual(f.navigations, [])
    assert.equal(f.resets, 1)
    assert.equal(f.utils.getToken(), null)
    assert.equal(sessionStorage.getItem(redirectKey), null)
    assert.equal(sessionStorage.getItem(ownerKey), null)
  })
}

test('无 Token 进入注册页不记录来源页或沿用旧账号归属', async t => {
  const f = fixture(t)
  f.router.addRoute({ ...f.load('router/basic').LOGIN_ROUTE, component: {} })
  sessionStorage.setItem(redirectKey, '/overview')
  sessionStorage.setItem(ownerKey, 'user-1')
  await f.router.push('/login?loginMode=register')
  assert.equal(sessionStorage.getItem(redirectKey), null)
  assert.equal(sessionStorage.getItem(ownerKey), null)
})

test('普通登录入口有 Token 时仍进入首页', async t => {
  const f = fixture(t, { href: 'http://localhost:9100/#/login', coldStart: true })
  f.router.addRoute({ path: '/', component: {} })
  f.utils.setToken('current')
  await f.router.push('/login')
  assert.equal(f.router.currentRoute.value.path, '/')
  assert.equal(f.router.currentRoute.value.redirectedFrom?.name, 'Login')
  assert.equal(f.utils.getToken(), 'current')
  assert.equal(f.resets, 0)
})

for (const method of ['identityRequest', 'identityConfirm']) {
  test(`${method} 无 Token 请求及 HTTP 401 不触发全局登录跳转`, async t => {
    const f = fixture(t)
    f.client.defaults.adapter = async config => { throw unauthorized(config) }
    await assert.rejects(f.api[method]({}), error => error.response?.status === 401)
    await delay(10)
    assert.deepEqual(f.navigations, [])
    assert.equal(f.resets, 0)
  })
}

test('reset 的真实 HTTP 401 仍完成主动退出，清除上一账号的回跳和应用 Scope', async t => {
  const f = fixture(t)
  f.utils.setToken('expired')
  const scope = f.load('utils/application-scope')
  scope.setApplicationScope(scope.PROJECT_APPLICATION_SCOPE)
  sessionStorage.setItem(redirectKey, '/overview')
  sessionStorage.setItem(ownerKey, 'user-1')
  sessionStorage.setItem('identity', 'previous')
  f.client.defaults.adapter = async config => {
    assert.equal(config.url, '/user-token/reset')
    throw unauthorized(config)
  }
  assert.deepEqual(await f.api.logout(), { success: true })
  // 即使退出调用方还没跳转，拦截器排队的 401 也必须按主动退出处理。
  await delay(10)
  assert.deepEqual(f.navigations, ['http://localhost:9201/#/login?reason=logout'])
  for (const key of [redirectKey, ownerKey, 'identity']) assert.equal(sessionStorage.getItem(key), null)
  assert.equal(scope.getApplicationScopeFromLocation(), undefined)
})

for (const oldScope of ['__jetlinks_project__', 'old-app']) {
  test(`主动退出登录路由不继承 ${oldScope}，普通应用登录仍保留显式目标`, async t => {
    const f = fixture(t)
    const { LOGIN_ROUTE } = f.load('router/basic')
    f.router.addRoute({ ...LOGIN_ROUTE, component: {} })
    const scope = f.load('utils/application-scope')
    f.setLocation(`http://localhost:9201/${projectCode}/#/overview?applicationScope=${oldScope}`)
    sessionStorage.setItem(redirectKey, '/overview')
    sessionStorage.setItem(ownerKey, 'user-1')
    await f.router.push('/login?reason=logout&redirect=/overview')
    assert.equal(f.router.currentRoute.value.query.applicationScope, undefined)
    assert.equal(sessionStorage.getItem(redirectKey), null)
    assert.equal(sessionStorage.getItem(ownerKey), null)
    f.setLocation(`http://localhost:9201/${projectCode}/#/login?reason=logout`)
    assert.equal(scope.getApplicationScopeFromLocation(), undefined)
    f.setLocation('http://localhost:9201/app-b/#/login?applicationScope=app-b')
    await f.router.push('/login?applicationScope=app-b')
    assert.equal(f.router.currentRoute.value.query.applicationScope, 'app-b')
  })
}

test('401 在重置前保存归属，登录守卫不能把原回跳改为新账号所有', async t => {
  const f = fixture(t)
  f.utils.setToken('expired')
  f.client.defaults.adapter = async config => { throw unauthorized(config) }
  await assert.rejects(f.client.get('/user/detail'))
  await delay(10)
  assert.equal(sessionStorage.getItem(ownerKey), 'user-1')
  f.user.userInfo.id = 'other'
  f.setLocation(f.navigations[0])
  f.router.addRoute({ ...f.load('router/basic').LOGIN_ROUTE, component: {} })
  await f.router.push(f.window.location.hash.slice(1))
  assert.equal(sessionStorage.getItem(ownerKey), 'user-1')
  const { takeLoginRedirect } = f.load('views/login/utils/redirect')
  assert.equal(takeLoginRedirect(f.router.currentRoute.value.query.redirect, { currentUserId: 'other' }), '')
  assert.equal(sessionStorage.getItem(redirectKey), null)
  assert.equal(sessionStorage.getItem(ownerKey), null)
})

test('冷启动 401 从本地账号恢复归属，同账号可重登，主动退出优先于 URL 和缓存', async t => {
  const f = fixture(t, { environment: 'cloud', href: 'http://localhost:9100/#/overview', coldStart: true })
  f.user.userInfo = {}
  f.utils.LocalStore.set('userId', 'saved')
  f.utils.setToken('expired')
  f.load('router/startup').bootstrapSession = () => f.client.get('/user/detail')
  f.client.defaults.adapter = async config => { throw unauthorized(config) }
  await f.router.push('/overview?tab=1')
  const { takeLoginRedirect } = f.load('views/login/utils/redirect')
  assert.equal(sessionStorage.getItem(ownerKey), 'saved')
  assert.equal(takeLoginRedirect(f.router.currentRoute.value.query.redirect, { currentUserId: 'saved' }), '/overview?tab=1')
  assert.equal(sessionStorage.getItem(ownerKey), null)
  sessionStorage.setItem(redirectKey, '/old')
  assert.equal(takeLoginRedirect('/overview', { ignoreRedirect: true }), '')
  assert.equal(takeLoginRedirect(), '')
  assert.equal(takeLoginRedirect('/device-asset/scan?t=123'), '/device-asset/scan?t=123')
})

test('App 启动消费跨源登录参数，业务 query 保留，回跳标记不写入 localStorage', async t => {
  const f = fixture(t, {
    coldStart: true,
    href: `http://localhost:9201/${projectCode}/#/overview?tab=all&token=new&loginRedirect=1`,
  })
  // 仅执行生产 App 的 URL 监听段，隔离主题、语言和页面渲染。
  const app = readFileSync(resolve(root, 'src/App.vue'), 'utf8')
  const source = app.slice(app.indexOf('const parseHashQuery'), app.indexOf('installEdgeImageProxy()'))
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
  const replacements = []
  const route = { query: {}, hash: '', meta: {} }
  const bindings = {
    ...f.load('router/login-session'),
    route, router: { resolve: f.router.resolve, replace: value => replacements.push(value) },
    watch: (_source, callback) => callback(),
    clearVerifyCache: f.packageApi.clearVerifyCache,
    changingSessionDocument: { value: false }, isSubApp: false, setToken: f.utils.setToken,
  }
  const run = new Function(...Object.keys(bindings), code)
  run(...Object.values(bindings))
  assert.equal(f.utils.getToken(), 'new')
  assert.equal(f.window.location.hash, '#/overview?tab=all')
  assert.equal(f.storage.getItem('loginRedirect'), null)
  route.query = { tab: 'all', loginRedirect: '1' }
  run(...Object.values(bindings))
  assert.deepEqual(replacements, [{ query: { tab: 'all' }, hash: '' }])
  assert.equal(f.storage.getItem('loginRedirect'), null)
})

for (const querySource of ['hash', 'route']) {
  test(`App 跨源项目入口保存 pName 和完整项目上下文（${querySource} query）`, async t => {
    const pName = '2026年12月21日生成项目'
    const params = new URLSearchParams({
      token: 'project-token', pName, pFrom: 'http://localhost:9100',
      pRuntime: '61', pId: 'project-id', pCode: 'project-code', pOrg: 'org-id',
    })
    const f = fixture(t, {
      coldStart: true,
      href: `http://localhost:9201/${projectCode}/#/overview${querySource === 'hash' ? `?${params}` : ''}`,
    })
    const app = readFileSync(resolve(root, 'src/App.vue'), 'utf8')
    const source = app.slice(app.indexOf('const parseHashQuery'), app.indexOf('installEdgeImageProxy()'))
    const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
    const route = { query: querySource === 'route' ? Object.fromEntries(params) : {}, hash: '', meta: {} }
    const bindings = {
      ...f.load('router/login-session'),
      setProjectStorage: f.load('utils/project-storage').setProjectStorage,
      route, router: { resolve: f.router.resolve, replace() {} },
      watch: (_source, callback) => callback(),
      clearVerifyCache: f.packageApi.clearVerifyCache,
      changingSessionDocument: { value: false }, isSubApp: false, setToken: f.utils.setToken,
    }
    new Function(...Object.keys(bindings), code)(...Object.values(bindings))
    assert.deepEqual(JSON.parse(f.storage.getItem('project_project-code')), {
      domain: 'project-code', token: 'project-token', name: pName,
      runtime: '61', id: 'project-id', organizationId: 'org-id',
    })
  })
}

for (const fromCloud of [true, false]) {
  test(`application logout keeps the selected application (cloud source: ${fromCloud})`, async t => {
    const f = fixture(t, { href: 'http://localhost:9201/app/a/#/overview' })
    if (fromCloud) f.storage.setItem('pFrom', 'http://localhost:9100')
    f.storage.setItem(tokenKey, 'root-token')
    f.storage.setItem('project_a', JSON.stringify({ domain: projectCode, scope: 'a', token: 'app-token' }))
    f.navigation.jumpLogin({ reason: 'logout' })
    await delay(5)
    const target = fromCloud
      ? 'http://localhost:9100/app/a/#/login?reason=logout&clearToken=true'
      : 'http://localhost:9201/app/a/#/login?reason=logout'
    assert.deepEqual(f.navigations, [target])
    assert.equal(f.storage.getItem(tokenKey), 'root-token')
    assert.deepEqual(JSON.parse(f.storage.getItem('project_a')), { domain: projectCode, scope: 'a' })

    f.setLocation(target)
    f.utils.setToken(fromCloud ? 'old-destination-token' : 'new-tab-token')
    f.storage.setItem('jetlinks_verify_cache', 'old-verification')
    const login = f.load('router/login-session')
    assert.equal(login.isProjectLoginEntry(), true)
    if (fromCloud) {
      // 跨站点退出带 clearToken=true，目标站点消费时清除旧凭证并保留独立根账号。
      assert.equal(login.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
      assert.equal(f.utils.getToken(), undefined)
      assert.equal(f.storage.getItem('jetlinks_verify_cache'), null)
    } else {
      // 同源同路径已由 jumpLogin 本地清理，落地登录页不再二次删除期间其他标签页写入的新凭证。
      assert.equal(login.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
      assert.equal(f.utils.getToken(), 'new-tab-token')
    }
    assert.equal(f.storage.getItem(tokenKey), 'root-token')
  })
}

test('application session expiry preserves its pathname and deep link', async t => {
  const f = fixture(t, { href: 'http://localhost:9201/app/a/#/overview?view=all' })
  f.navigation.jumpLogin()
  await delay(5)
  assert.deepEqual(f.navigations, ['http://localhost:9201/app/a/#/login?redirect=%2Foverview%3Fview%3Dall'])
})

for (const [label, options] of [
  ['SaaS project', { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` }],
  ['SaaS application', { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/app-a/#/overview' }],
  ['private deployment', { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' }],
]) {
  test(`late 401 from an old session preserves the new token in ${label}`, async t => {
    const f = fixture(t, options)
    f.utils.setToken('old-session')
    const sent = deferred()
    const result = deferred()
    f.client.defaults.adapter = config => { sent.resolve(config); return result.promise }
    const request = f.client.get('/user/detail')
    const config = await sent.promise
    f.utils.setToken('new-session')
    result.reject(unauthorized(config))
    await assert.rejects(request, error => axios.isCancel(error))
    await delay(10)
    assert.equal(f.utils.getToken(), 'new-session')
    assert.deepEqual(f.navigations, [])
    assert.equal(f.resets, 0)
  })

  test(`late 401 from a pre-login anonymous request preserves the new session in ${label}`, async t => {
    const f = fixture(t, options)
    const sent = []
    const waiters = new Map()
    f.client.defaults.adapter = config => {
      sent.push(config)
      const wait = deferred()
      waiters.set(config.url, { config, wait })
      return wait.promise
    }
    const providers = f.api.getIdentityProviders()
    const encryption = f.api.encryptionConfig()
    await delay(0)
    assert.equal(sent.length, 2)
    assert.deepEqual(f.navigations, [], 'anonymous login-page requests must not trigger pre-request expiration')
    f.utils.setToken('new-session')
    for (const { config, wait } of waiters.values()) wait.reject(unauthorized(config))
    await assert.rejects(providers, error => axios.isCancel(error))
    await assert.rejects(encryption, error => axios.isCancel(error))
    await delay(10)
    assert.equal(f.utils.getToken(), 'new-session')
    assert.deepEqual(f.navigations, [])
    assert.equal(f.resets, 0)
  })
}

for (const rootToken of ['expired-root-token', null]) {
  test(`projectContext:false 401 (${rootToken ? 'expired root token' : 'no root token'}) never clears the active project session`, async t => {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
    f.utils.setToken('valid-project-token')
    if (rootToken) f.storage.setItem(tokenKey, rootToken)
    f.client.defaults.adapter = async config => { throw unauthorized(config) }
    await assert.rejects(f.client.get('/system/version', { projectContext: false, tenantDomain: false }), error => axios.isCancel(error))
    await delay(10)
    assert.equal(f.utils.getToken(), 'valid-project-token')
    assert.deepEqual(f.navigations, [])
    assert.equal(f.resets, 0)
  })
}

test('skipTokenExpiration allows optional endpoints to degrade 401 without logging out', async t => {
  for (const options of [
    { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` },
    { environment: '', scope: 'project', href: 'http://localhost:9201/#/overview' },
  ]) {
    const f = fixture(t, options)
    f.utils.setToken('active-session')
    f.client.defaults.adapter = async config => { throw unauthorized(config) }
    await assert.rejects(
      f.client.post('/marketplace/capabilities/version/_query', {}, { hiddenError: true, skipTokenExpiration: true }),
      error => error.response?.status === 401,
    )
    await delay(10)
    assert.equal(f.utils.getToken(), 'active-session')
    assert.deepEqual(f.navigations, [])
  }
})

test('queued jumpLogin aborts before clearing when a newer token has been written (with or without initial token)', async t => {
  for (const [label, options] of [
    ['SaaS project', { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` }],
    ['private deployment', { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' }],
    ['cloud tenant', { environment: 'cloud', scope: 'auto', href: 'http://localhost:9201/#/overview' }],
  ]) {
    for (const initialToken of ['expired-session', undefined]) {
      const f = fixture(t, options)
      if (initialToken) f.utils.setToken(initialToken)
      f.navigation.jumpLogin(initialToken ? { expiredToken: initialToken } : {})
      f.utils.setToken('new-session')
      await delay(10)
      assert.equal(f.utils.getToken(), 'new-session', `${label} (${initialToken ?? 'no-token'})`)
      assert.deepEqual(f.navigations, [], `${label} (${initialToken ?? 'no-token'})`)
      assert.equal(f.resets, 0, `${label} (${initialToken ?? 'no-token'})`)
    }
  }
})

test('late logout response does not clear a newer token written by another tab', async t => {
  for (const status of [200, 401]) {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
    f.utils.setToken('old-session')
    const pendingReset = deferred()
    f.client.defaults.adapter = async config => {
      if (config.url === '/user-token/reset') {
        await pendingReset.promise
        if (status === 401) throw unauthorized(config)
        return success(config)
      }
      return success(config)
    }
    const exiting = f.api.logout()
    await delay(0)
    f.utils.setToken('new-tab-session')
    pendingReset.resolve()
    const resp = await exiting
    await delay(10)
    assert.equal(resp.success, false)
    assert.equal(f.utils.getToken(), 'new-tab-session')
    assert.deepEqual(f.navigations, [])
    assert.equal(f.resets, 0)
  }
})

test('jumpLogin removes token before resetting stores so userStore clears its session snapshot', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
  f.utils.setToken('active-session')
  let tokenDuringReset = 'unobserved'
  f.load('router/startup').resetSessionStores = () => { tokenDuringReset = f.utils.getToken() }
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.equal(tokenDuringReset, undefined)
})

for (const [label, options, loginHref] of [
  ['SaaS project', { environment: 'saas', scope: 'project' }, `http://localhost:9201/${projectCode}/#/login?reason=logout`],
  ['private deployment', { environment: '', scope: 'project', base: '/iot/' }, 'http://localhost:9201/iot/#/login?reason=logout'],
]) {
  test(`reloading or navigating back to a consumed reason=logout tab does not erase a newer token in ${label}`, async t => {
    const f = fixture(t, { ...options, href: loginHref })
    f.utils.setToken('old-session')
    const sessionBeforeReload = f.load('router/login-session')
    assert.equal(sessionBeforeReload.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
    assert.equal(Boolean(f.utils.getToken()), false)

    // 模拟另一个标签页写入新 token 后，本页刷新重新加载 login-session 模块（保留本 tab 的 sessionStorage）。
    f.utils.setToken('new-tab-session')
    const reloadedSource = readFileSync(resolve(root, 'src/router/login-session.ts'), 'utf8')
    const { code } = transformSync(reloadedSource, {
      loader: 'ts', format: 'cjs', define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: options.environment, VITE_APP_RUNTIME_SCOPE: options.scope, BASE_URL: options.base || '/' }) },
    })
    const reloadedModule = { exports: {} }
    new Function('require', 'module', 'exports', code)(name => {
      if (name === '@jetlinks-web/utils') return f.dependencies['@jetlinks-web/utils']
      if (name === '@jetlinks-web-core/utils/application-scope') return f.load('utils/application-scope')
      if (name === '@jetlinks-web-core/utils/project-runtime') return f.load('utils/project-runtime')
      if (name === '@jetlinks-web-core/utils/project-storage') return f.load('utils/project-storage')
      if (name === './login-navigation') return f.load('router/login-navigation')
      assert.fail(`unexpected import: ${name}`)
    }, reloadedModule, reloadedModule.exports)

    assert.equal(reloadedModule.exports.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
    assert.equal(f.utils.getToken(), 'new-tab-session')

    // 进入业务页后再历史回退到旧退出地址，依然不能误删新 token。
    await f.router.push('/overview')
    f.setLocation(loginHref)
    assert.equal(reloadedModule.exports.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
    assert.equal(f.utils.getToken(), 'new-tab-session')

    // 发起同源同路径主动退出后，jumpLogin 已本地清理当前会话；落地前另一标签页写入的新凭证不能被重复删除。
    f.navigation.jumpLogin({ reason: 'logout' })
    await delay(10)
    assert.equal(Boolean(f.utils.getToken()), false)
    f.utils.setToken('new-tab-after-logout')
    f.setLocation(loginHref)
    assert.equal(sessionBeforeReload.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
    assert.equal(f.utils.getToken(), 'new-tab-after-logout')
  })
}

test('consumed logout marker is scoped per pathname and another app logout does not reset previous app markers', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/a/#/login?reason=logout' })
  f.utils.setToken('token-a-old')
  const session = f.load('router/login-session')
  assert.equal(session.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
  f.utils.setToken('token-a-new')

  // 应用 B 主动退出，不得清空应用 A 的已消费标记。
  f.setLocation('http://localhost:9201/app/b/#/overview')
  f.utils.setToken('token-b')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.equal(f.utils.getToken(), undefined)

  // 回退到应用 A 的历史退出地址，应用 A 的新凭证仍保持完整。
  f.setLocation('http://localhost:9201/app/a/#/login?reason=logout')
  assert.equal(session.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
  assert.equal(f.utils.getToken(), 'token-a-new')
})

test('direct SaaS project logout without pFrom preserves independent root account on root login landing', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'auto', href: `http://localhost:9201/${projectCode}/#/overview` })
  f.storage.setItem(tokenKey, 'independent-root-token')
  f.utils.setToken('project-token')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.deepEqual(f.navigations, ['http://localhost:9201/#/login?reason=logout'])
  assert.equal(f.storage.getItem(tokenKey), 'independent-root-token')
  f.setLocation(f.navigations[0])
  assert.equal(f.load('router/login-session').consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
  assert.equal(f.storage.getItem(tokenKey), 'independent-root-token')
})

test('same-origin logout with clearToken=true cleans URL params without erasing a token written by another tab', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9100/${projectCode}/#/overview` })
  f.storage.setItem('pFrom', 'http://localhost:9100')
  f.utils.setToken('old-session')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.deepEqual(f.navigations, [`http://localhost:9100/${projectCode}/#/login?reason=logout&clearToken=true`])
  f.setLocation(f.navigations[0])
  f.utils.setToken('other-tab-new-token')
  assert.equal(f.load('router/login-session').consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)
  assert.equal(f.utils.getToken(), 'other-tab-new-token')
  assert.equal(f.window.location.hash, '#/login?reason=logout')
})

test('private deployment with scope=auto retains its /iot/ basePath on ordinary active logout', async t => {
  const f = fixture(t, { environment: '', scope: 'auto', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
  f.utils.setToken('private-session')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.deepEqual(f.navigations, ['http://localhost:9201/iot/#/login?reason=logout'])
})

test('logout request is canceled before reaching transport if another tab replaces the session before send', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
  f.utils.setToken('session-a')
  const sent = []
  f.client.defaults.adapter = async config => {
    sent.push({ url: config.url, token: config.headers[tokenKey] })
    return success(config)
  }
  const exiting = f.api.logout()
  // 在 Axios 异步请求拦截器执行前切到新会话 B。
  f.utils.setToken('session-b')
  const resp = await exiting
  assert.equal(resp.success, false)
  assert.deepEqual(sent, [])
  assert.equal(f.utils.getToken(), 'session-b')
})

test('no-token sidebar logout does not delete a new token written before await resumes', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
  const { handleLogout } = f.load('layout/components/useLayoutSidebarUser').useLayoutSidebarUser()
  assert.equal(f.utils.getToken(), undefined)
  const pending = handleLogout()
  f.utils.setToken('session-b')
  await pending
  await delay(10)
  assert.equal(f.utils.getToken(), 'session-b')
  assert.deepEqual(f.navigations, [])
  assert.equal(f.resets, 0)
})

test('private deployment relogin switching accounts emits switch-account and reloads preserving basePath', async t => {
  for (const [isSuperAdmin, expectedHref, scopeMode] of [
    [false, 'http://localhost:9201/iot/#/', 'project'],
    [true, 'http://localhost:9201/iot/#/init-home', 'auto'],
  ]) {
    const f = fixture(t, { environment: '', scope: scopeMode, base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-private-token')
    f.storage.setItem('userId', 'old-user')
    f.user.isSuperAdmin = isSuperAdmin
    f.user.syncSessionToken = () => {}
    f.user.getUserInfo = async () => {}
    f.dependencies['@jetlinks-web/hooks'] = {
      useRequest: (fn, opts = {}) => ({
        data: Vue.ref({}),
        loading: Vue.ref(false),
        run: async (...args) => {
          const res = await fn(...args)
          await opts.onSuccess?.(res)
          return res
        },
      }),
    }
    f.dependencies['@jetlinks-web-core/package'] = { initPackages() {} }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    f.client.defaults.adapter = async config => {
      if (config.url === '/user/settings/init') return success(config, [])
      return success(config, { token: 'new-private-token', userId: 'other-user' })
    }
    const emitted = []
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const relogin = scope.run(() => f.load('views/relogin/components/useReloginForm').useReloginForm({ type: 'relogin' }, event => emitted.push(event)))
    relogin.submit({ password: 'secret' })
    await delay(10)
    assert.ok(emitted.includes('switch-account'))
    assert.equal(emitted.includes('submit'), false)
    assert.deepEqual(f.reloads, [{ href: expectedHref, token: 'new-private-token' }])
  }
})

test('unmounted relogin form ignores late login success and does not overwrite a newer session', async t => {
  const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
  f.utils.setToken('expired-private-token')
  f.storage.setItem('userId', 'old-user')
  f.user.syncSessionToken = () => {}
  f.user.getUserInfo = async () => {}
  const pendingLogin = deferred()
  f.dependencies['@jetlinks-web/hooks'] = {
    useRequest: (fn, opts = {}) => ({
      data: Vue.ref({}),
      loading: Vue.ref(false),
      run: async (...args) => {
        const res = await fn(...args)
        await opts.onSuccess?.(res)
        return res
      },
    }),
  }
  f.dependencies['@jetlinks-web-core/package'] = { initPackages() {} }
  f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
  f.client.defaults.adapter = async config => {
    if (config.url === '/authorize/login') return pendingLogin.promise
    return success(config)
  }
  const scope = Vue.effectScope()
  const relogin = scope.run(() => f.load('views/relogin/components/useReloginForm').useReloginForm({ type: 'relogin' }, () => {}))
  relogin.submit({ password: 'secret' })
  scope.stop()
  f.utils.setToken('other-tab-new-session')
  pendingLogin.resolve(success({}, { token: 'late-old-login-token', userId: 'old-user' }))
  await delay(10)
  assert.equal(f.utils.getToken(), 'other-tab-new-session')
  assert.deepEqual(f.navigations, [])
  assert.deepEqual(f.reloads, [])
})

test('deferred active jumpLogin aborts if another tab writes a newer token before execution', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
  f.utils.setToken('old-session')
  f.navigation.jumpLogin({ reason: 'logout' })
  f.utils.setToken('new-tab-session')
  await delay(10)
  assert.equal(f.utils.getToken(), 'new-tab-session')
  assert.deepEqual(f.navigations, [])
  assert.equal(f.resets, 0)
})

test('SSO login popup correlates per-attempt handoff, ignores blocked popups and unrelated root logins, and preserves runtime path', async t => {
  const listeners = new Map()
  const openedUrls = []
  let nextPopup = { closed: false }
  const setupWindowEvents = (target) => {
    listeners.clear()
    openedUrls.length = 0
    target.addEventListener = (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    }
    target.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn)
    target.open = url => {
      openedUrls.push(url)
      return nextPopup
    }
  }
  const emit = (type, event) => {
    for (const fn of [...(listeners.get(type) || [])]) fn(event)
  }

  // 1. 弹窗被浏览器拦截时，不得挂起监听去误承接其他标签页的根账号登录。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
    nextPopup = null
    setupWindowEvents(globalThis.window)
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ run: () => {} }) }
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const sso = scope.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'sso-app' })
    f.storage.setItem('X-Access-Token', 'other-tab-root-token')
    emit('storage', { key: 'X-Access-Token', newValue: 'other-tab-root-token' })
    assert.equal(f.utils.getToken(), undefined)
    assert.deepEqual(f.navigations, [])
  }

  // 2. SaaS 应用入口弹窗正常打开：忽略无关根账号登录，仅接受匹配本次 attemptId 的回调并进入 /app/alpha/#/。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
    nextPopup = { closed: false }
    setupWindowEvents(globalThis.window)
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ run: () => {} }) }
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const sso = scope.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'sso-app' })
    const startUrl = new URL(openedUrls[0], 'http://localhost:9201')
    const callbackUrl = new URL(startUrl.searchParams.get('redirect'))
    assert.equal(callbackUrl.pathname, '/app/alpha/')
    const attemptId = new URLSearchParams(callbackUrl.hash.split('?')[1]).get('ssoAttempt')
    assert.ok(attemptId)

    // 其他标签页登录平台根账号，应用 alpha 不应受影响，且本轮被污染的尝试在收到不一致 token 时也必须中止。
    f.storage.setItem('X-Access-Token', 'unrelated-root-token')
    emit('storage', { key: 'X-Access-Token', newValue: 'unrelated-root-token' })
    assert.equal(f.utils.getToken(), undefined)
    assert.deepEqual(f.navigations, [])

    // 发起干净的新 SSO 尝试：网关写入 app-sso-token 后通过匹配 attemptId 的 postMessage 回传，写入 project_alpha 并进入 /app/alpha/#/。
    sso.openSsoLogin({ id: 'sso-app' })
    const cleanAttemptId = new URLSearchParams(new URL(new URL(openedUrls[1], 'http://localhost:9201').searchParams.get('redirect')).hash.split('?')[1]).get('ssoAttempt')
    f.storage.setItem('X-Access-Token', 'app-sso-token')
    emit('storage', { key: 'X-Access-Token', newValue: 'app-sso-token' })
    emit('message', {
      origin: 'http://localhost:9201',
      data: { type: 'jetlinks:sso-login-complete', attemptId: cleanAttemptId, token: 'app-sso-token', gatewayToken: 'app-sso-token' },
    })
    assert.equal(f.utils.getToken(), 'app-sso-token')
    assert.deepEqual(f.navigations, ['/app/alpha/#/'])
  }

  // 3. 私有化固定子路径 /iot/ 与云根入口 / 在网关先写入根 X-Access-Token、再经 COOP/postMessage 交接时必须正常登录并保留入口路径。
  for (const [envOptions, loginHref, expectedHref] of [
    [{ environment: '', scope: 'auto', base: '/iot/' }, 'http://localhost:9201/iot/#/login', '/iot/#/'],
    [{ environment: 'cloud', scope: 'auto', base: '/' }, 'http://localhost:9201/#/login', '/#/'],
    [{ environment: 'saas', scope: 'project', base: '/' }, 'http://localhost:9201/app/default/fire-control/#/login', '/app/default/fire-control/#/'],
    [{ environment: 'saas', scope: 'project', base: '/' }, 'http://localhost:9201/app/abc/fire-control/#/login', '/app/abc/fire-control/#/'],
    [{ environment: 'saas', scope: 'project', base: '/' }, 'http://localhost:9201/abc/#/login', '/abc/#/'],
  ]) {
    const f = fixture(t, { ...envOptions, href: loginHref })
    nextPopup = { closed: true, close() {} }
    setupWindowEvents(globalThis.window)
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ run: () => {} }) }
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const sso = scope.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'sso-entry' })
    const startUrl = new URL(openedUrls[0], 'http://localhost:9201')
    const callbackUrl = new URL(startUrl.searchParams.get('redirect'))
    const attemptId = new URLSearchParams(callbackUrl.hash.split('?')[1]).get('ssoAttempt')
    assert.ok(attemptId)
    await delay(10)
    // 真实网关顺序：网关先写共享根 X-Access-Token，再通过存储通道或 postMessage 交接。
    f.storage.setItem(tokenKey, 'gateway-sso-token')
    const storageKey = f.load('utils/application-sso').getSsoPopupHandoffStorageKey(attemptId)
    emit('storage', { key: storageKey, newValue: JSON.stringify({ attemptId, token: 'gateway-sso-token', gatewayToken: 'gateway-sso-token' }) })
    assert.equal(f.utils.getToken(), 'gateway-sso-token', loginHref)
    assert.equal(f.storage.getItem('project_fire-control'), null)
    assert.deepEqual(f.navigations, [expectedHref], loginHref)
  }

  // 4. 连续两次发起 SSO：
  //    a) 顺序完成（旧弹窗先写并标记污染 -> 新弹窗写入新 token）必须登录新账号；
  //    b) 交错完成（旧弹窗在较晚时机覆盖共享 X-Access-Token）必须识别污染/歧义并中止，绝不能让新弹窗误登录旧账号；
  //    c) 授权期间其他标签页更新当前应用存储，不得误采纳其他标签页账号。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
    nextPopup = { closed: false, close() {} }
    setupWindowEvents(globalThis.window)
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ run: () => {} }) }
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const sso = scope.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'sso-app' })
    const attempt1 = new URLSearchParams(new URL(new URL(openedUrls[0], 'http://localhost:9201').searchParams.get('redirect')).hash.split('?')[1]).get('ssoAttempt')
    sso.openSsoLogin({ id: 'sso-app' })
    const attempt2 = new URLSearchParams(new URL(new URL(openedUrls[1], 'http://localhost:9201').searchParams.get('redirect')).hash.split('?')[1]).get('ssoAttempt')
    assert.notEqual(attempt1, attempt2)

    const authorizeEntry = f.load('views/sso/authorize/entry')
    // 旧弹窗先完成：被识别为过期尝试，返回 undefined 并把 first-account-token 登记为污染值，不写 project_alpha。
    f.setLocation(`http://localhost:9201/app/alpha/#/sso/authorize/sso-app?authorized=1&ssoAttempt=${attempt1}`)
    f.storage.setItem(tokenKey, 'first-account-token')
    const firstResult = authorizeEntry.resolvePopupAuthorizationResult(authorizeEntry.readEntry({ authorized: '1', ssoAttempt: attempt1 }, { appId: 'sso-app' }))
    assert.equal(firstResult, undefined)
    assert.equal(f.utils.getProjectStorage('alpha')?.token, undefined)

    // 若交错时序导致共享根凭证仍停留在被污染的 first-account-token，attempt2 必须拒绝承接。
    f.setLocation(`http://localhost:9201/app/alpha/#/sso/authorize/sso-app?authorized=1&ssoAttempt=${attempt2}`)
    const contaminatedResult = authorizeEntry.resolvePopupAuthorizationResult(authorizeEntry.readEntry({ authorized: '1', ssoAttempt: attempt2 }, { appId: 'sso-app' }))
    assert.equal(contaminatedResult, undefined)

    // 网关写入真正属于 attempt2 的 second-account-token 后，attempt2 正常解析并登录 second-account-token。
    f.storage.setItem(tokenKey, 'second-account-token')
    const secondResult = authorizeEntry.resolvePopupAuthorizationResult(authorizeEntry.readEntry({ authorized: '1', ssoAttempt: attempt2 }, { appId: 'sso-app' }))
    f.setLocation('http://localhost:9201/app/alpha/#/login')
    emit('message', { origin: 'http://localhost:9201', data: { type: 'jetlinks:sso-login-complete', attemptId: attempt2, ...secondResult } })
    assert.equal(f.utils.getToken(), 'second-account-token')
    assert.deepEqual(f.navigations, ['/app/alpha/#/'])
  }

  // 5. 授权期间多次写入不同共享根凭证（网关交错写）或其他标签页写入当前应用存储，发起窗口必须中止承接。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
    nextPopup = { closed: false, close() {} }
    setupWindowEvents(globalThis.window)
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ run: () => {} }) }
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const sso = scope.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'sso-app' })
    const attemptId = new URLSearchParams(new URL(new URL(openedUrls[0], 'http://localhost:9201').searchParams.get('redirect')).hash.split('?')[1]).get('ssoAttempt')
    // 模拟两次交错写共享 X-Access-Token
    emit('storage', { key: tokenKey, newValue: 'second-token' })
    emit('storage', { key: tokenKey, newValue: 'stale-first-token' })
    emit('message', { origin: 'http://localhost:9201', data: { type: 'jetlinks:sso-login-complete', attemptId, token: 'stale-first-token', gatewayToken: 'stale-first-token' } })
    assert.equal(f.utils.getToken(), undefined)
    assert.deepEqual(f.navigations, [])

    // 另一标签页写入当前应用存储时，也不得被 SSO 承接覆盖或误跳转。
    sso.openSsoLogin({ id: 'sso-app' })
    const attemptNext = new URLSearchParams(new URL(new URL(openedUrls[1], 'http://localhost:9201').searchParams.get('redirect')).hash.split('?')[1]).get('ssoAttempt')
    f.utils.setToken('other-tab-app-token')
    emit('storage', { key: 'project_alpha', newValue: JSON.stringify({ token: 'other-tab-app-token' }) })
    emit('message', { origin: 'http://localhost:9201', data: { type: 'jetlinks:sso-login-complete', attemptId: attemptNext, token: 'sso-token', gatewayToken: 'sso-token' } })
    assert.equal(f.utils.getToken(), 'other-tab-app-token')
    assert.deepEqual(f.navigations, [])
  }

  // 6. 另一标签页普通登录写入根凭证 B（带 markNonScanRootToken）或与已观察网关凭证 A 矛盾时，SSO 必须拒绝承接 B。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
    nextPopup = { closed: false, close() {} }
    setupWindowEvents(globalThis.window)
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ run: () => {} }) }
    const appSso = f.load('utils/application-sso')
    const authorizeEntry = f.load('views/sso/authorize/entry')
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const sso = scope.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'sso-app' })
    const attemptId = new URLSearchParams(new URL(new URL(openedUrls[0], 'http://localhost:9201').searchParams.get('redirect')).hash.split('?')[1]).get('ssoAttempt')

    // 发起窗口先观察到网关凭证 A，随后另一标签页普通登录写入 B（尚未处理第二个 storage 事件）
    emit('storage', { key: tokenKey, newValue: 'gateway-token-a' })
    appSso.markNonScanRootToken('normal-login-token-b')
    f.storage.setItem(tokenKey, 'normal-login-token-b')
    // 存储中不得出现明文 token 副本。
    assert.equal(f.storage.getItem(appSso.NON_SCAN_ROOT_TOKEN_STORAGE_KEY)?.includes('normal-login-token-b'), false)

    // 回调解析层和发起窗口承接层均拒绝 B。
    f.setLocation(`http://localhost:9201/app/alpha/#/sso/authorize/sso-app?authorized=1&ssoAttempt=${attemptId}`)
    assert.equal(authorizeEntry.resolvePopupAuthorizationResult(authorizeEntry.readEntry({ authorized: '1', ssoAttempt: attemptId }, { appId: 'sso-app' })), undefined)
    f.setLocation('http://localhost:9201/app/alpha/#/login')
    emit('message', { origin: 'http://localhost:9201', data: { type: 'jetlinks:sso-login-complete', attemptId, token: 'normal-login-token-b', gatewayToken: 'normal-login-token-b' } })
    assert.equal(f.utils.getToken(), undefined)
    assert.deepEqual(f.navigations, [])
  }
})

test('non-scan root token marker stores only fingerprints and is cleared on logout', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
  const appSso = f.load('utils/application-sso')
  appSso.markNonScanRootToken('secret-root-token')
  const raw = f.storage.getItem(appSso.NON_SCAN_ROOT_TOKEN_STORAGE_KEY)
  assert.ok(raw && !raw.includes('secret-root-token'))
  assert.equal(appSso.isNonScanRootToken('secret-root-token'), true)
  f.utils.setToken('active-session')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.equal(f.storage.getItem(appSso.NON_SCAN_ROOT_TOKEN_STORAGE_KEY), null)
})

test('enterDefaultApplication forwards isCurrent into immediate enterFirstApplication so stale attempts do not navigate', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', realDefaultEntry: true, href: `http://localhost:9201/${projectCode}/#/` })
  let active = true
  let receivedIsCurrent
  const waitPreflight = deferred()
  Object.assign(f.dependencies['@jetlinks-web-core/store'], {
    useMenuStore: () => ({ initialized: false }),
    useUserStore: () => ({ isAdmin: false }),
    useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true }),
    useBusinessApplicationStore: () => ({
      initialized: true,
      scopeSupported: true,
      applications: [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }],
      enterFirstApplication: async (opts = {}) => {
        receivedIsCurrent = opts.isCurrent
        await waitPreflight.promise
        if (opts.isCurrent && !opts.isCurrent()) return false
        return true
      },
    }),
  })
  const { enterDefaultApplication } = f.load('router/default-entry')
  const pending = enterDefaultApplication({ isCurrent: () => active })
  await delay(5)
  assert.equal(typeof receivedIsCurrent, 'function')
  active = false
  waitPreflight.resolve()
  assert.equal(await pending, false)
})

test('binding entry preserves application pathname for popup SSO and finishBinding publishes without mutating project storage', t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/?code=bind-1#/account/center/bind' })
  const posted = []
  globalThis.window.opener = { closed: false, postMessage: (data, origin) => posted.push({ data, origin }) }
  const appSso = f.load('utils/application-sso')
  const { readEntry, finishBinding } = f.load('views/sso/authorize/entry')
  const redirect = 'http://localhost:9201/app/alpha/#/sso/authorize/s?authorized=1&ssoAttempt=bind-attempt'
  const entry = readEntry({ redirect, appId: 's', code: 'bind-1' })
  assert.equal(entry.redirect, redirect)

  // 活动尝试匹配时直接发布 verified 凭证且不提前污染 project_alpha。
  f.storage.setItem(appSso.SSO_ACTIVE_ATTEMPT_STORAGE_KEY, JSON.stringify({ attemptId: 'bind-attempt', startedAt: Date.now() }))
  assert.equal(finishBinding(entry, 'bound-token', true), '')
  assert.equal(f.utils.getProjectStorage('alpha')?.token, undefined)
  assert.equal(posted.length, 1)
  assert.deepEqual(posted[0].data, {
    type: appSso.SSO_POPUP_HANDOFF_MESSAGE,
    attemptId: 'bind-attempt',
    token: 'bound-token',
    gatewayToken: 'bound-token',
    verified: true,
  })
})

test('scan login completion ignores root storage events from non-iframe states, other tabs and active SSO popups', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
  const completed = []
  let iframeActive = false
  const appSso = f.load('utils/application-sso')
  const { onCredentialStorage } = f.load('views/login/hooks/useScanLoginCompletion').useScanLoginCompletion({
    beforeComplete() {},
    complete: async token => { completed.push(token) },
    iframeActive: () => iframeActive,
    onError() {},
  })
  // 1. 非 iframe 状态（如公众号二维码）必须忽略 X-Access-Token 存储事件。
  onCredentialStorage({ key: tokenKey, newValue: 'other-root-token', url: 'http://localhost:9201/#/login' })
  assert.deepEqual(completed, [])

  // 2. iframe 激活时，来自登录页或其他标签页主动写入标记的根凭证也必须忽略。
  iframeActive = true
  onCredentialStorage({ key: tokenKey, newValue: 'other-root-token', url: 'http://localhost:9201/#/login' })
  appSso.markNonScanRootToken('marked-root-token')
  onCredentialStorage({ key: tokenKey, newValue: 'marked-root-token', url: 'http://localhost:9201/api/callback' })
  f.storage.setItem(appSso.SSO_ACTIVE_ATTEMPT_STORAGE_KEY, JSON.stringify({ attemptId: 'active-sso', startedAt: Date.now() }))
  onCredentialStorage({ key: tokenKey, newValue: 'sso-root-token', url: 'http://localhost:9201/api/callback' })
  assert.deepEqual(completed, [])

  // 3. 真实的 iframe 扫码回调在无冲突时正常完成。
  appSso.clearActiveSsoAttempt()
  onCredentialStorage({ key: tokenKey, newValue: 'real-iframe-scan-token', url: 'http://localhost:9201/api/application/sso/callback' })
  await delay(0)
  assert.deepEqual(completed, ['real-iframe-scan-token'])
})

test('sidebar logout aborts before sending /user-token/reset if another tab already replaced the session', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/overview` })
  f.utils.setToken('session-b')
  f.user.isCurrentSession = () => false
  let resetCalls = 0
  f.client.defaults.adapter = async config => {
    if (config.url === '/user-token/reset') resetCalls++
    return success(config)
  }
  const { handleLogout } = f.load('layout/components/useLayoutSidebarUser').useLayoutSidebarUser()
  await handleLogout()
  await delay(10)
  assert.equal(resetCalls, 0)
  assert.equal(f.utils.getToken(), 'session-b')
  assert.deepEqual(f.navigations, [])
})

test('relogin refuses to replay old queue when LocalStore userId is stale or sessionBound expectedUserId is unknown', async t => {
  const mountRelogin = (f, props) => {
    f.user.syncSessionToken = () => {}
    f.user.getUserInfo = async () => {}
    f.dependencies['@jetlinks-web/hooks'] = {
      useRequest: (fn, opts = {}) => ({
        data: Vue.ref({}),
        loading: Vue.ref(false),
        run: async (...args) => {
          const res = await fn(...args)
          await opts.onSuccess?.(res)
          return res
        },
      }),
    }
    f.dependencies['@jetlinks-web-core/package'] = { initPackages() {} }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    const emitted = []
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const relogin = scope.run(() => f.load('views/relogin/components/useReloginForm').useReloginForm(props, event => emitted.push(event)))
    return { relogin, emitted }
  }

  // 1. 共享 LocalStore('userId') 为旧脏值 user-b，但当前 Store 为 user-a：续登 user-b 必须按换号拒绝旧队列。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-a')
    f.storage.setItem('userId', 'user-b')
    f.user.userInfo = { id: 'user-a' }
    f.user.isCurrentSession = () => true
    f.client.defaults.adapter = async config => success(config, { token: 'new-b', userId: 'user-b' })
    const { relogin, emitted } = mountRelogin(f, { type: 'relogin' })
    relogin.submit({ password: 'secret' })
    await delay(10)
    assert.ok(emitted.includes('switch-account'))
    assert.equal(emitted.includes('submit'), false)
  }

  // 2. openRelogin 打开时身份未知（sessionBound=true, expectedUserId=undefined），挂载前 Store/缓存出现 user-b：仍必须按换号拒绝旧队列。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-a')
    f.storage.setItem('userId', 'user-b')
    f.user.userInfo = { id: 'user-b' }
    f.user.isCurrentSession = () => true
    f.client.defaults.adapter = async config => success(config, { token: 'new-b', userId: 'user-b' })
    const { relogin, emitted } = mountRelogin(f, { type: 'relogin', sessionBound: true, expectedToken: 'expired-a', expectedUserId: undefined })
    relogin.submit({ password: 'secret' })
    await delay(10)
    assert.ok(emitted.includes('switch-account'))
    assert.equal(emitted.includes('submit'), false)
  }
})

test('handleLoginSuccess stops navigation and returns false when unmounted during getUserInfo', async t => {
  const f = fixture(t, { environment: '', scope: 'auto', base: '/iot/', href: 'http://localhost:9201/iot/#/login' })
  let active = true
  const waitUser = deferred()
  f.user.init = async () => {}
  f.user.getUserInfo = async () => { await waitUser.promise }
  f.dependencies['@jetlinks-web-core/store'] = {
    useUserStore: () => f.user,
    useMenuStore: () => ({ init: async () => {} }),
    useAuthStore: () => ({ init: async () => {} }),
    useBusinessApplicationStore: () => ({ init() {} }),
  }
  f.dependencies['@jetlinks-web-core/utils/business-application-runtime'] = { isBusinessApplicationRuntime: () => false }
  f.dependencies['vue-router'].useRoute = () => ({ query: {}, params: {} })
  f.dependencies['vue-router'].useRouter = () => f.router
  const { handleLoginSuccess } = f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
  const running = handleLoginSuccess('fresh-private-token', { shouldContinue: () => active })
  await delay(5)
  active = false
  waitUser.resolve()
  const completed = await running
  assert.equal(completed, false)
  assert.deepEqual(f.navigations, [])
})

test('SSO authorization retry preserves application pathname and ssoAttempt parameter', t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/sso/authorize/sso-app?authorized=1&ssoAttempt=retry-id&error=access_denied' })
  const { readEntry, startAuthorization } = f.load('views/sso/authorize/entry')
  const entry = readEntry({ authorized: '1', ssoAttempt: 'retry-id', error: 'access_denied' }, { appId: 'sso-app' })
  assert.equal(entry.login, '/app/alpha/#/login')
  const retryUrl = new URL(startAuthorization(entry), 'http://localhost:9201')
  const callback = new URL(retryUrl.searchParams.get('redirect'))
  assert.equal(callback.pathname, '/app/alpha/')
  const callbackParams = new URLSearchParams(callback.hash.split('?')[1])
  assert.equal(callbackParams.get('authorized'), '1')
  assert.equal(callbackParams.get('ssoAttempt'), 'retry-id')
})

test('ordinary same-origin logout demotes local marker on landing so a later cross-site clearToken still clears', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'auto', href: 'http://localhost:9201/#/overview' })
  f.utils.setToken('session-1')
  f.navigation.jumpLogin({ reason: 'logout' })
  await delay(10)
  assert.deepEqual(f.navigations, ['http://localhost:9201/#/login?reason=logout'])
  f.setLocation(f.navigations[0])
  const session = f.load('router/login-session')
  // 首次落地去重（不重复删 token），同时把 local 降级为普通已消费态 '1'。
  assert.equal(session.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), false)

  // 同标签页重新登录后，再次遇到外部站点带 clearToken=true 的退出交接，必须正常清理新凭证。
  f.utils.setToken('session-2')
  f.setLocation('http://localhost:9201/#/login?reason=logout&clearToken=true')
  assert.equal(session.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
  assert.equal(f.utils.getToken(), null)
})

test('private deployment relogin binds initial session and rejects cleared, missing, or pre-submit switched sessions', async t => {
  const mountRelogin = (f, props = { type: 'relogin' }) => {
    f.user.syncSessionToken = () => {}
    f.user.getUserInfo = async () => {}
    f.dependencies['@jetlinks-web/hooks'] = {
      useRequest: (fn, opts = {}) => ({
        data: Vue.ref({}),
        loading: Vue.ref(false),
        run: async (...args) => {
          const res = await fn(...args)
          await opts.onSuccess?.(res)
          return res
        },
      }),
    }
    f.dependencies['@jetlinks-web-core/package'] = { initPackages() {} }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    const emitted = []
    const scope = Vue.effectScope()
    t.after(() => scope.stop())
    const relogin = scope.run(() => f.load('views/relogin/components/useReloginForm').useReloginForm(props, event => emitted.push(event)))
    return { relogin, emitted }
  }

  // 1. 提交后另一标签页清空凭证，迟到成功不能重新写入凭证。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-a')
    f.storage.setItem('userId', 'user-a')
    const wait = deferred()
    f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
    const { relogin, emitted } = mountRelogin(f)
    relogin.submit({ password: 'secret' })
    f.utils.removeToken()
    wait.resolve(success({}, { token: 'late-token', userId: 'user-a' }))
    await delay(10)
    assert.equal(f.utils.getToken(), null)
    assert.deepEqual(emitted, ['cancel'])
  }

  // 2. 弹窗打开后、提交前另一标签页切换到 B（且共享 userId 已变为 B），提交时立即取消，不发送请求也不重放旧队列。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-a')
    f.storage.setItem('userId', 'user-a')
    let loginCalls = 0
    f.client.defaults.adapter = async config => {
      if (config.url === '/authorize/login') loginCalls++
      return success(config, { token: 'new-b', userId: 'user-b' })
    }
    const { relogin, emitted } = mountRelogin(f)
    f.utils.setToken('session-b')
    f.storage.setItem('userId', 'user-b')
    relogin.submit({ password: 'secret' })
    await delay(10)
    assert.equal(loginCalls, 0)
    assert.equal(f.utils.getToken(), 'session-b')
    assert.deepEqual(emitted, ['cancel'])
  }

  // 3. 打开时缺少初始凭证、返回前建立 B，迟到成功不能覆盖 B。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    let loginCalls = 0
    f.client.defaults.adapter = async config => {
      if (config.url === '/authorize/login') loginCalls++
      return success(config, { token: 'late-token', userId: 'user-a' })
    }
    const { relogin, emitted } = mountRelogin(f)
    f.utils.setToken('session-b')
    relogin.submit({ password: 'secret' })
    await delay(10)
    assert.equal(loginCalls, 0)
    assert.equal(f.utils.getToken(), 'session-b')
    assert.deepEqual(emitted, ['cancel'])
  }

  // 4. 无法确认原等待队列的 userId 时，不得误判同账号重放旧队列，必须走 switch-account。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-a')
    f.client.defaults.adapter = async config => success(config, { token: 'fresh-token', userId: 'user-a' })
    const { relogin, emitted } = mountRelogin(f)
    relogin.submit({ password: 'secret' })
    await delay(10)
    assert.ok(emitted.includes('switch-account'))
    assert.equal(emitted.includes('submit'), false)
  }
})

test('private deployment scope=auto preserves basePath for toRuntimeHashHref and toDefaultLoginSuccessHref', t => {
  const priv = fixture(t, { environment: '', scope: 'auto', base: '/iot/', href: 'http://localhost:9201/iot/#/login' })
  const redirect = priv.load('views/login/utils/redirect')
  assert.equal(redirect.toRuntimeHashHref('/init-home'), '/iot/#/init-home')
  assert.equal(redirect.toDefaultLoginSuccessHref(), '/iot/#/')
})

test('SaaS discards cross-project redirects while private deployment preserves its base-path redirect', t => {
  const saas = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/projectB/#/login' })
  sessionStorage.setItem(redirectKey, '/projectA/#/overview')
  assert.equal(saas.load('views/login/utils/redirect').takeLoginRedirect(), '')
  sessionStorage.setItem(redirectKey, '/projectB/#/overview')
  assert.equal(saas.load('views/login/utils/redirect').takeLoginRedirect(), '/projectB/#/overview')

  const priv = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/login' })
  sessionStorage.setItem(redirectKey, '/iot/#/overview')
  assert.equal(priv.load('views/login/utils/redirect').takeLoginRedirect(), '/iot/#/overview')
})

test('useLogin and useLoginSuccess share write-target checks across applicationScope, /app/ entry, and private deployment', async t => {
  const setupLoginFlow = ({ environment = 'saas', scope = 'auto', base = '/', href }) => {
    const f = fixture(t, { environment, scope, base, href })
    const prevLocation = globalThis.location
    Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
    t.after(() => {
      if (prevLocation === undefined) delete globalThis.location
      else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
    })
    const messages = { success: [], error: [], warn: [] }
    f.dependencies['ant-design-vue'] = {
      notification: { error() {} },
      message: {
        success: m => messages.success.push(m),
        error: m => messages.error.push(m),
        warn: m => messages.warn.push(m),
        warning: m => messages.warn.push(m),
      },
    }
    f.dependencies['@jetlinks-web/hooks'] = {
      useRequest: () => ({ data: Vue.ref({}), loading: Vue.ref(false), run: async () => ({}) }),
    }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    f.dependencies['vue-router'] = {
      ...f.dependencies['vue-router'],
      useRoute: () => ({ query: {}, params: {} }),
      useRouter: () => ({ hasRoute: () => false }),
    }
    const menuApplicationId = f.load('utils/project-runtime').getApplicationRuntimeEntry().applicationId
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => ({
        userInfo: { id: 'u1', username: 'operator' },
        isSuperAdmin: false,
        isAdmin: false,
        init: async () => {},
        getUserInfo: async () => {},
        resolvePlatformAdmin: async () => false,
      }),
      useMenuStore: () => ({ initialized: false, init: async () => {} }),
      useAuthStore: () => ({ init: async () => {}, hasOnlyApplicationRoles: async () => false }),
      useBusinessApplicationStore: () => ({ init() {}, menuApplicationId }),
    })
    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const login = scopeEffect.run(() => f.load('views/login/hooks/useLogin').useLogin(Vue.ref({})))
    return { f, login, messages }
  }

  // 1. /abc/#/login?applicationScope=alpha：请求期间其他标签页建立 project_alpha，迟到响应不得覆盖 project_alpha。
  {
    const { f, login, messages } = setupLoginFlow({ href: 'http://localhost:9201/abc/#/login?applicationScope=alpha' })
    const wait = deferred()
    f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
    login.formData.username = 'operator'
    login.formData.password = 'secret'
    const pending = login.handleLogin('password')
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'new-alpha', scope: 'alpha' })
    wait.resolve(success({}, { token: 'late-login-token' }))
    await pending
    assert.equal(f.load('utils/project-storage').getProjectStorage('alpha')?.token, 'new-alpha')
    assert.equal(f.load('utils/project-storage').getProjectStorage('abc')?.token, undefined)
    assert.deepEqual(f.navigations, [])
    assert.deepEqual(messages.success, [])
  }

  // 2. /app/alpha/#/login + operator@abc：请求期间其他标签页建立独立 project_abc，应用登录应正常成功。
  {
    const { f, login, messages } = setupLoginFlow({ href: 'http://localhost:9201/app/alpha/#/login' })
    const wait = deferred()
    f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
    login.formData.username = 'operator@abc'
    login.formData.password = 'secret'
    const pending = login.handleLogin('password')
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'independent-abc', domain: 'abc' })
    wait.resolve(success({}, { token: 'fresh-alpha' }))
    await pending
    assert.equal(f.load('utils/project-storage').getProjectStorage('alpha')?.token, 'fresh-alpha')
    assert.equal(f.load('utils/project-storage').getProjectStorage('alpha')?.domain, 'abc')
    assert.equal(f.load('utils/project-storage').getProjectStorage('abc')?.token, 'independent-abc')
    assert.equal(messages.success.length, 1)
    assert.deepEqual(f.navigations, ['/app/alpha/#/'])
  }

  // 3. /app/alpha/#/login：请求期间其他标签页建立 project_alpha，迟到响应中止不覆盖。
  {
    const { f, login, messages } = setupLoginFlow({ href: 'http://localhost:9201/app/alpha/#/login' })
    const wait = deferred()
    f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
    login.formData.username = 'operator@abc'
    login.formData.password = 'secret'
    const pending = login.handleLogin('password')
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'new-alpha', scope: 'alpha' })
    wait.resolve(success({}, { token: 'late-alpha' }))
    await pending
    assert.equal(f.load('utils/project-storage').getProjectStorage('alpha')?.token, 'new-alpha')
    assert.deepEqual(f.navigations, [])
    assert.deepEqual(messages.success, [])
  }

  // 4. 私有化 /iot/：请求期间无关 project_alpha 写入不影响私有化正常登录并保留 /iot/。
  {
    const { f, login, messages } = setupLoginFlow({ environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/login' })
    const wait = deferred()
    f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
    login.formData.username = 'operator'
    login.formData.password = 'secret'
    const pending = login.handleLogin('password')
    await delay(5)
    f.storage.setItem('project_alpha', JSON.stringify({ token: 'stale-saas-alpha' }))
    wait.resolve(success({}, { token: 'private-token' }))
    await pending
    assert.equal(f.utils.getToken(), 'private-token')
    assert.equal(messages.success.length, 1)
    assert.deepEqual(f.navigations, ['/iot/#/'])
  }
})

test('default-entry, businessApplication and bootstrapSession protect source and target app sessions during preflight in SaaS and private deployment', async t => {
  const setupRuntime = ({ environment = 'saas', scope = 'project', base = '/', href }) => {
    const f = fixture(t, { environment, scope, base, href, realStartup: true, realDefaultEntry: true })
    const errors = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => errors.push(args)
    f.dependencies['@jetlinks-web-core/utils/request-context'] = {
      ...f.dependencies['@jetlinks-web-core/utils/request-context'],
      getApplicationAccessContext: () => ({ token: f.utils.getToken(), apiUrl: '/api', domain: 'abc' }),
    }
    const preflightWait = deferred()
    const listWait = deferred()
    let preflightCalls = 0
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => {
        preflightCalls += 1
        await preflightWait.promise
      },
    }
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => {
        await listWait.promise
        return { success: true, result: [{ id: 'app-1', name: 'App 1' }] }
      },
    }
    const menuMock = { initialized: false, requestedScope: false, init() {}, queryMenus: async () => ({ applied: true, firstMenuPath: '/overview' }) }
    const userMock = {
      userInfo: { id: 'u1', username: 'u1' },
      isAdmin: false,
      isSuperAdmin: false,
      availableOrganizations: [],
      isCurrentSession: () => true,
      getUserInfo: async () => {},
      resolvePlatformAdmin: async () => false,
      init() {},
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const { useBusinessApplicationStore } = f.load('store/businessApplication')
    const businessStore = useBusinessApplicationStore(f.pinia)
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })
    return {
      f,
      businessStore,
      preflightWait,
      listWait,
      errors,
      get preflightCalls() { return preflightCalls },
    }
  }

  // 1. 立即进入默认应用预检期间，目标应用 app-1 在其他标签页建立新会话 → 不覆盖 project_app-1、不导航、不报错。
  {
    const r = setupRuntime({ href: 'http://localhost:9201/abc/#/' })
    r.f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-1', domain: 'abc', apiUrl: '/api' })
    r.businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    r.businessStore.initialized = true
    r.businessStore.scopeSupported = true
    const { enterDefaultApplication } = r.f.load('router/default-entry')
    const pending = enterDefaultApplication()
    await delay(5)
    assert.equal(r.preflightCalls, 1)
    r.f.load('utils/project-storage').setProjectStorage('app-1', { token: 'fresh-app-1', scope: 'app-1' })
    r.preflightWait.resolve()
    assert.equal(await pending, false)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'fresh-app-1')
    assert.deepEqual(r.f.navigations, [])
    assert.deepEqual(r.errors, [['components.BusinessApplicationSwitcher.sessionConflict', 'warning']])
  }

  // 2. 延后进入默认应用（!initialized）期间，目标应用 app-1 建立新会话 → 不覆盖 project_app-1、不导航。
  {
    const r = setupRuntime({ href: 'http://localhost:9201/abc/#/' })
    r.f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-1', domain: 'abc', apiUrl: '/api' })
    const { enterDefaultApplication } = r.f.load('router/default-entry')
    assert.equal(await enterDefaultApplication(), false)
    r.f.load('utils/project-storage').setProjectStorage('app-1', { token: 'fresh-app-deferred', scope: 'app-1' })
    r.listWait.resolve()
    await delay(5)
    r.preflightWait.resolve()
    await delay(10)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'fresh-app-deferred')
    assert.deepEqual(r.f.navigations, [])
  }

  // 3. 路由 bootstrapSession 预检期间来源项目凭证变化 → 不把变化后的凭证复制给目标应用，也不导航。
  {
    const r = setupRuntime({ href: 'http://localhost:9201/abc/#/' })
    r.f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-1', domain: 'abc', apiUrl: '/api' })
    r.businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    r.businessStore.initialized = true
    r.businessStore.scopeSupported = true
    const { bootstrapSession } = r.f.load('router/startup')
    const pending = bootstrapSession(true, false)
    await delay(5)
    r.f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-2', domain: 'abc', apiUrl: '/api' })
    r.preflightWait.resolve()
    assert.equal(await pending, false)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, undefined)
    assert.deepEqual(r.f.navigations, [])
    assert.deepEqual(r.errors, [])
  }

  // 4. 私有化 /iot/ 路由 bootstrapSession 预检期间根凭证变化 → 中止跳转；根凭证未变化时正常保留 /iot/。
  {
    const r = setupRuntime({ environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/' })
    r.f.utils.setToken('priv-1')
    r.businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    r.businessStore.initialized = true
    r.businessStore.scopeSupported = true
    const { bootstrapSession } = r.f.load('router/startup')
    const pending = bootstrapSession(true, false)
    await delay(5)
    r.f.utils.setToken('priv-2')
    r.preflightWait.resolve()
    assert.equal(await pending, false)
    assert.deepEqual(r.f.navigations, [])

    const okRuntime = setupRuntime({ environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/' })
    okRuntime.f.utils.setToken('priv-ok')
    okRuntime.businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    okRuntime.businessStore.initialized = true
    okRuntime.businessStore.scopeSupported = true
    const okPending = okRuntime.f.load('router/startup').bootstrapSession(true, false)
    await delay(5)
    okRuntime.preflightWait.resolve()
    assert.equal(await okPending, true)
    assert.equal(okRuntime.f.navigations.length, 1)
    assert.ok(okRuntime.f.navigations[0].startsWith('http://localhost:9201/iot/'))
  }

  // 5. SaaS 正常对照：来源与目标应用会话均未变化时正常复制凭证并进入目标应用。
  {
    const okSaas = setupRuntime({ href: 'http://localhost:9201/abc/#/' })
    okSaas.f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-ok', domain: 'abc', apiUrl: '/api' })
    okSaas.businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    okSaas.businessStore.initialized = true
    okSaas.businessStore.scopeSupported = true
    const okPending = okSaas.f.load('router/startup').bootstrapSession(true, false)
    await delay(5)
    okSaas.preflightWait.resolve()
    assert.equal(await okPending, true)
    assert.equal(okSaas.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'src-ok')
    assert.equal(okSaas.f.navigations.length, 1)
    assert.ok(okSaas.f.navigations[0].includes('/app/app-1/#/'))
  }
})

test('WechatScanLogin clears iframe on stream error and rejects stale scan on applicationScope entries', async t => {
  const compileSfc = (f, relPath) => {
    const filename = resolve(root, 'src', relPath)
    const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
    const script = compileScript(descriptor, { id: relPath })
    const { code } = transformSync(script.content, { loader: 'ts', format: 'cjs' })
    const mod = { exports: {} }
    new Function('require', 'module', 'exports', code)(name => {
      if (name in f.dependencies) return f.dependencies[name]
      if (name.endsWith('.png')) return name
      if (name.startsWith('@jetlinks-web-core/')) return f.load(name.slice('@jetlinks-web-core/'.length))
      if (name.startsWith('.')) {
        const resolvedRel = resolve(dirname(filename), name).slice(resolve(root, 'src').length + 1)
        const depKey = `@jetlinks-web-core/${resolvedRel}`
        if (depKey in f.dependencies) return f.dependencies[depKey]
        return f.load(`${resolvedRel}.ts`)
      }
      assert.fail(`Unisolated SFC dependency: ${name}`)
    }, mod, mod.exports)
    return mod.exports.default
  }

  const mountScan = (f, props) => {
    const listeners = new Map()
    f.window.addEventListener = (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    }
    f.window.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn)
    f.dependencies['ant-design-vue'] = {
      QRCode: {},
      message: { success() {}, error() {}, warning() {} },
    }
    f.dependencies['@jetlinks-web-core/views/login/hooks/useResponsiveQRCodeSize'] = {
      useResponsiveQRCodeSize: () => ({ qrcodeSize: Vue.ref(200), qrcodeIconStyle: Vue.ref({}), updateQRCodeSize() {} }),
    }
    const authenticated = []
    f.dependencies['@jetlinks-web-core/views/login/hooks/useLoginSuccess'] = {
      useLoginSuccess: () => ({
        handleLoginSuccess: async token => { authenticated.push(token); return true },
      }),
    }
    const comp = compileSfc(f, 'views/login/components/WechatScanLogin.vue')
    comp.render = () => null
    const renderer = Vue.createRenderer({
      createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
      setText() {}, setElementText() {}, patchProp() {}, insert() {}, remove() {},
      parentNode: () => null, nextSibling: () => null,
    })
    const app = renderer.createApp({
      render: () => Vue.h(comp, props),
    })
    app.mount({})
    return {
      authenticated,
      unmount: () => app.unmount(),
      dispatchStorage: event => listeners.get('storage')?.forEach(fn => fn(event)),
    }
  }

  // 1. iframe 扫码流 error 后必须清空 iframeUrl，禁止后续根存储事件触发登录完成。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/login' })
    const subject = new Rxjs.Subject()
    const { authenticated, dispatchStorage, unmount } = mountScan(f, {
      record: { id: 'ding-1', provider: 'dingtalk-ent-app' },
      requestScan: () => subject,
    })
    subject.next({ type: 'init', result: { url: 'https://sso.example.com/qr' } })
    subject.error(new Error('stream broken'))
    dispatchStorage({ key: tokenKey, newValue: 'late-root-token', url: 'http://localhost:9201/api/callback' })
    await delay(5)
    assert.deepEqual(authenticated, [])
    unmount()
  }

  // 2. /abc/#/login?applicationScope=alpha 扫码流等待期间另一标签页建立 project_alpha，迟到扫码 success 不得覆盖。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/login?applicationScope=alpha' })
    const subject = new Rxjs.Subject()
    const { authenticated, unmount } = mountScan(f, {
      record: { id: 'wx-1', provider: 'wechat-official-account' },
      requestScan: () => subject,
    })
    subject.next({ type: 'init', result: { url: 'https://wx.example.com/qr' } })
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'new-alpha-tab', scope: 'alpha' })
    subject.next({ type: 'success', result: { token: 'late-scan-token' } })
    await delay(5)
    assert.deepEqual(authenticated, [])
    unmount()
  }
})

test('login aborts when runtime entry drifts from project to application during submit', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'auto', href: 'http://localhost:9201/abc/#/login' })
  const prevLocation = globalThis.location
  Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
  t.after(() => {
    if (prevLocation === undefined) delete globalThis.location
    else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
  })
  const messages = { success: [], error: [], warn: [] }
  f.dependencies['ant-design-vue'] = {
    notification: { error() {} },
    message: {
      success: m => messages.success.push(m),
      error: m => messages.error.push(m),
      warn: m => messages.warn.push(m),
      warning: m => messages.warn.push(m),
    },
  }
  f.dependencies['@jetlinks-web/hooks'] = {
    useRequest: () => ({ data: Vue.ref({}), loading: Vue.ref(false), run: async () => ({}) }),
  }
  f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
  f.dependencies['vue-router'] = {
    ...f.dependencies['vue-router'],
    useRoute: () => ({ query: {}, params: {} }),
    useRouter: () => ({ hasRoute: () => false }),
  }
  Object.assign(f.dependencies['@jetlinks-web-core/store'], {
    useUserStore: () => ({
      userInfo: { id: 'u1', username: 'operator' },
      isSuperAdmin: false,
      isAdmin: false,
      init: async () => {},
      getUserInfo: async () => {},
      resolvePlatformAdmin: async () => false,
    }),
    useMenuStore: () => ({ initialized: false, init: async () => {} }),
    useAuthStore: () => ({ init: async () => {}, hasOnlyApplicationRoles: async () => false }),
    useBusinessApplicationStore: () => ({ init() {}, menuApplicationId: 'abc' }),
  })
  const wait = deferred()
  f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
  const scopeEffect = Vue.effectScope()
  t.after(() => scopeEffect.stop())
  const login = scopeEffect.run(() => f.load('views/login/hooks/useLogin').useLogin(Vue.ref({})))
  login.formData.username = 'operator@xyz'
  login.formData.password = 'secret'
  const pending = login.handleLogin('password')
  await delay(5)
  // 另一标签页从 /app/abc/ 登录写入带 scope=abc 的会话，导致当前路径解析结果漂移为应用 abc。
  f.load('utils/project-storage').setProjectStorage('abc', { token: 'new-app-abc', scope: 'abc' })
  wait.resolve(success({}, { token: 'late-cross-token' }))
  await pending
  assert.equal(f.load('utils/project-storage').getProjectStorage('abc')?.token, 'new-app-abc')
  assert.equal(f.load('utils/project-storage').getProjectStorage('xyz')?.token, undefined)
  assert.deepEqual(f.navigations, [])
  assert.deepEqual(messages.success, [])
})

test('SSO login at applicationScope entry writes target app token and enters app without bouncing to login', async t => {
  const setupSso = ({ environment = 'saas', scope = 'project', base = '/', href }) => {
    const f = fixture(t, { environment, scope, base, href })
    const listeners = new Map()
    f.window.addEventListener = (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    }
    f.window.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn)
    let openedUrl = ''
    const popup = { closed: false, focus() {} }
    f.window.open = url => { openedUrl = url; return popup }
    f.dependencies['@jetlinks-web/hooks'] = {
      useRequest: () => ({ data: Vue.ref([]), loading: Vue.ref(false), run: async () => ({}) }),
    }
    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const sso = scopeEffect.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    return {
      f,
      sso,
      popup,
      get openedUrl() { return openedUrl },
      dispatchMessage: (data, origin = 'http://localhost:9201') => listeners.get('message')?.forEach(fn => fn({ origin, data })),
    }
  }

  // 1. /abc/#/login?applicationScope=alpha：写入 project_alpha 并跳转 /app/alpha/#/，目标路由可读取有效凭证。
  {
    const s = setupSso({ href: 'http://localhost:9201/abc/#/login?applicationScope=alpha' })
    s.sso.openSsoLogin({ id: 'bind-1' })
    const redirectParam = new URL(s.openedUrl, 'http://localhost:9201').searchParams.get('redirect')
    const attemptId = new URL(redirectParam).hash.match(/ssoAttempt=([^&]+)/)[1]
    assert.ok(redirectParam.includes('/app/alpha/#/sso/authorize/bind-1'))
    s.f.storage.setItem(tokenKey, 'sso-alpha-token')
    s.dispatchMessage({
      type: s.f.load('utils/application-sso').SSO_POPUP_HANDOFF_MESSAGE,
      attemptId,
      entryToken: '',
      gatewayToken: 'sso-alpha-token',
      token: 'sso-alpha-token',
    })
    assert.deepEqual(s.f.navigations, ['/app/alpha/#/'])
    const storedAlpha = s.f.load('utils/project-storage').getProjectStorage('alpha')
    assert.equal(storedAlpha?.token, 'sso-alpha-token')
    assert.equal(storedAlpha?.scope, 'alpha')
    assert.equal(storedAlpha?.domain, 'abc')
    // 落地 /app/alpha/#/ 时 getToken() 读到有效凭证，不会跳回登录页。
    s.f.setLocation('http://localhost:9201/app/alpha/#/')
    assert.equal(s.f.utils.getToken(), 'sso-alpha-token')
  }

  // 2. /abc/#/login?applicationScope=alpha 授权期间其他标签页建立 project_alpha，迟到 SSO 结果不得覆盖。
  {
    const s = setupSso({ href: 'http://localhost:9201/abc/#/login?applicationScope=alpha' })
    s.sso.openSsoLogin({ id: 'bind-1' })
    const redirectParam = new URL(s.openedUrl, 'http://localhost:9201').searchParams.get('redirect')
    const attemptId = new URL(redirectParam).hash.match(/ssoAttempt=([^&]+)/)[1]
    s.f.load('utils/project-storage').setProjectStorage('alpha', { token: 'other-tab-alpha', scope: 'alpha' })
    s.f.storage.setItem(tokenKey, 'late-sso-token')
    s.dispatchMessage({
      type: s.f.load('utils/application-sso').SSO_POPUP_HANDOFF_MESSAGE,
      attemptId,
      entryToken: '',
      gatewayToken: 'late-sso-token',
      token: 'late-sso-token',
    })
    assert.equal(s.f.load('utils/project-storage').getProjectStorage('alpha')?.token, 'other-tab-alpha')
    assert.deepEqual(s.f.navigations, [])
  }

  // 3. 私有化 /iot/#/login?applicationScope=alpha：网关预写根 token 后正常完成并保留 /iot/。
  {
    const s = setupSso({ environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/login?applicationScope=alpha' })
    s.sso.openSsoLogin({ id: 'bind-1' })
    const redirectParam = new URL(s.openedUrl, 'http://localhost:9201').searchParams.get('redirect')
    const attemptId = new URL(redirectParam).hash.match(/ssoAttempt=([^&]+)/)[1]
    s.f.storage.setItem(tokenKey, 'private-sso-token')
    s.dispatchMessage({
      type: s.f.load('utils/application-sso').SSO_POPUP_HANDOFF_MESSAGE,
      attemptId,
      entryToken: 'private-sso-token',
      gatewayToken: 'private-sso-token',
      token: 'private-sso-token',
    })
    assert.equal(s.f.utils.getToken(), 'private-sso-token')
    assert.equal(s.f.navigations.length, 1)
    assert.ok(s.f.navigations[0].startsWith('/iot/#'))
  }
})

test('aborted default-app preflight persists conflict across subsequent bootstrapSession in immediate and deferred flows', async t => {
  const setupFullFlow = (href = 'http://localhost:9201/abc/#/login') => {
    const f = fixture(t, { environment: 'saas', scope: 'project', href, realStartup: true, realDefaultEntry: true })
    const prevLocation = globalThis.location
    Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
    t.after(() => {
      if (prevLocation === undefined) delete globalThis.location
      else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
    })
    const errors = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => errors.push(args)
    f.dependencies['@jetlinks-web-core/utils/request-context'] = {
      ...f.dependencies['@jetlinks-web-core/utils/request-context'],
      getApplicationAccessContext: () => ({ token: f.utils.getToken(), apiUrl: '/api', domain: 'abc' }),
    }
    f.dependencies['vue-router'] = {
      ...f.dependencies['vue-router'],
      useRoute: () => ({ query: {}, params: {} }),
      useRouter: () => ({ hasRoute: () => false }),
    }
    const listWait = deferred()
    let preflightCalls = 0
    let preflightWait = deferred()
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => {
        preflightCalls += 1
        await preflightWait.promise
      },
    }
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => {
        await listWait.promise
        return { success: true, result: [{ id: 'app-1', name: 'App 1' }] }
      },
    }
    const menuMock = { initialized: false, requestedScope: false, init() {}, queryMenus: async () => ({ applied: true, firstMenuPath: '/overview' }) }
    const userMock = {
      userInfo: { id: 'u1', username: 'u1' },
      isAdmin: false,
      isSuperAdmin: false,
      availableOrganizations: [],
      isCurrentSession: () => true,
      getUserInfo: async () => {},
      resolvePlatformAdmin: async () => false,
      init() {},
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const { useBusinessApplicationStore } = f.load('store/businessApplication')
    const businessStore = useBusinessApplicationStore(f.pinia)
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })
    return {
      f,
      businessStore,
      listWait,
      errors,
      get preflightCalls() { return preflightCalls },
      get preflightWait() { return preflightWait },
      resetPreflightWait: () => { preflightWait = deferred() },
    }
  }

  // 1. 立即分支：首次预检期间其他标签页建立 project_app-1=new-other → handleLoginSuccess 返回 false，后续 bootstrapSession 不重复预检也不覆盖。
  {
    const r = setupFullFlow()
    const origInit = r.businessStore.init
    r.businessStore.init = () => {
      origInit()
      r.businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
      r.businessStore.initialized = true
      r.businessStore.scopeSupported = true
    }
    const { handleLoginSuccess } = r.f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
    const pending = handleLoginSuccess('src-1')
    await delay(5)
    assert.equal(r.preflightCalls, 1)
    r.f.load('utils/project-storage').setProjectStorage('app-1', { token: 'new-other', scope: 'app-1' })
    r.preflightWait.resolve()
    assert.equal(await pending, false)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'new-other')
    // 目标应用冲突时应给用户明确提示并安全落地至当前项目入口，绝不覆盖目标应用新会话。
    assert.deepEqual(r.f.navigations, ['/abc/#/'])

    // 紧接路由启动再次尝试默认应用进入：命中本标签页目标冲突记忆，不再发预检也不覆盖 new-other。
    r.f.setLocation('http://localhost:9201/abc/#/')
    r.resetPreflightWait()
    r.preflightWait.resolve()
    assert.equal(await r.f.load('router/startup').bootstrapSession(true, false), false)
    assert.equal(r.preflightCalls, 1)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'new-other')
    assert.deepEqual(r.f.navigations, ['/abc/#/'])
  }

  // 2. 延后分支：名单尚未就绪期间其他标签页写入 project_app-1=new-other，重叠触发的 bootstrapSession 不得重捕快照覆盖。
  {
    const r = setupFullFlow()
    const { handleLoginSuccess } = r.f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
    assert.equal(await handleLoginSuccess('src-deferred'), true)
    assert.deepEqual(r.f.navigations, ['/abc/#/'])
    r.f.setLocation('http://localhost:9201/abc/#/')
    r.f.load('utils/project-storage').setProjectStorage('app-1', { token: 'new-other-deferred', scope: 'app-1' })
    // 路由启动与未完成的延后初始化重叠。
    assert.equal(await r.f.load('router/startup').bootstrapSession(true, false), false)
    r.listWait.resolve()
    r.preflightWait.resolve()
    await delay(10)
    assert.equal(r.preflightCalls, 0)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'new-other-deferred')
    assert.deepEqual(r.f.navigations, ['/abc/#/'])
    // 名单初始化完成后再次触发路由启动，仍不得覆盖 new-other-deferred。
    assert.equal(await r.f.load('router/startup').bootstrapSession(true, false), false)
    assert.equal(r.preflightCalls, 0)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'new-other-deferred')
  }

  // 3. 延后分支正常对照：登录完成并卸载登录页后若无冲突，延后默认应用切换仍正常进入目标应用。
  {
    const r = setupFullFlow()
    let loginMounted = true
    const { handleLoginSuccess } = r.f.load('views/login/hooks/useLoginSuccess').useLoginSuccess({
      shouldContinue: () => loginMounted,
    })
    assert.equal(await handleLoginSuccess('src-ok-deferred'), true)
    loginMounted = false
    r.f.setLocation('http://localhost:9201/abc/#/')
    r.listWait.resolve()
    await delay(5)
    r.preflightWait.resolve()
    await delay(10)
    assert.equal(r.f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'src-ok-deferred')
    assert.ok(r.f.navigations.some(url => url.includes('/app/app-1/#/')))
  }
})

test('aborted project switch preserves active application routes, menus, and permissions, and manual switch conflict suppresses error toast', async t => {
  // 1. 切回项目时目标项目建立新会话：queryMenus 不得提交项目路由、菜单和按钮权限。
  {
    const prevGlobals = { ref: globalThis.ref, computed: globalThis.computed }
    Object.assign(globalThis, { ref: Vue.ref, computed: Vue.computed })
    t.after(() => {
      for (const [key, value] of Object.entries(prevGlobals)) {
        if (value === undefined) delete globalThis[key]
        else globalThis[key] = value
      }
    })
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/overview' })
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'app-tok', domain: 'abc', scope: 'alpha', apiUrl: '/api' })
    const removedRoutes = []
    const addedRoutes = []
    const permissionsHistory = []
    const menuWait = deferred()
    f.dependencies['@jetlinks-web-core/router'] = {
      __esModule: true,
      default: {
        hasRoute: () => false,
        getRoutes: () => [],
        addRoute: route => {
          addedRoutes.push(route.name)
          return () => removedRoutes.push(route.name)
        },
        resolve: () => ({ meta: {} }),
      },
    }
    f.dependencies['lodash-es'] = { ...f.dependencies['lodash-es'], cloneDeep: v => JSON.parse(JSON.stringify(v)) }
    f.dependencies['@jetlinks-web/hooks'] = { setParamsValue() {} }
    f.dependencies['@jetlinks-web-core/utils/menuLocale'] = {
      getMenuLocaleText: (item, field) => item[field],
      retainMenuSourceLabels: meta => meta ?? {},
      getMenuSourceTexts: () => new Set(),
    }
    f.dependencies['@jetlinks-web-core/utils/modules'] = { getModulesMenu: () => [] }
    f.stubs[resolve(root, 'src/utils/modules.ts')] = { getModulesMenu: () => [] }
    f.stubs[resolve(root, 'src/utils/menuLocale.ts')] = f.dependencies['@jetlinks-web-core/utils/menuLocale']
    f.stubs[resolve(root, 'src/store/menuFilters.ts')] = { applyModuleMenuFilters: async menus => menus }
    f.dependencies['@jetlinks-web-core/utils'] = {
      ...f.load('utils/menu'),
      ...f.load('utils/project-runtime'),
      ...f.load('utils/request-context'),
      ...f.load('utils/project-storage'),
      ...f.load('utils/application-scope'),
      modules: () => ({}),
      routerFallback() {},
    }
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      getOwnMenuThree: async () => menuWait.promise,
      readOwnMenuTree: resp => resp.result,
      preflightBusinessApplicationMenus: async () => {},
    }
    f.dependencies['@jetlinks-web-core/router/globModules'] = {
      collectCoreRouteOverrides: () => [],
      getGlobModules: () => ({ 'app-view': async () => ({}), 'proj-view': async () => ({}) }),
    }
    f.dependencies['@jetlinks-web-core/router/extraMenu'] = { getExtraRouters: () => ({}) }
    f.dependencies['@jetlinks-web-core/locales/translation/languages'] = { builtInLanguage: ['zh'], DEFAULT_LANGUAGE: 'zh' }
    const authStore = {
      setPermissionsAll: buttons => permissionsHistory.push(buttons),
    }
    f.stubs[resolve(root, 'src/store/auth.ts')] = { useAuthStore: () => authStore }
    f.stubs[resolve(root, 'src/store/application.ts')] = { useApplication: () => ({ appList: [] }) }
    f.stubs[resolve(root, 'src/store/system.ts')] = { useSystemStore: () => ({ language: 'zh' }) }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const menuStore = f.load('store/menu').useMenuStore(f.pinia)
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuStore }
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)

    // 先加载应用 alpha 的菜单与按钮权限。
    const appMenuResp = {
      result: [{
        id: 'm-app', code: 'app-home', name: 'AppHome', url: '/app-home',
        options: { show: true }, buttons: [{ id: 'btn-app' }],
      }],
    }
    f.dependencies['@jetlinks-web-core/api/system/menu'].getOwnMenuThree = async () => appMenuResp
    assert.equal((await menuStore.queryMenus('alpha')).applied, true)
    assert.equal(menuStore.requestedScope, 'alpha')
    assert.equal(permissionsHistory.length, 1)
    const appRoutesSnapshot = menuStore.menu.map(r => r.name)

    // 切回项目 abc，请求在途期间另一标签页建立新的 project_abc 会话。
    const appEntry = { id: 'alpha', name: 'Alpha', runtimeType: 'application' }
    const projEntry = { id: '__project__', name: 'ABC', runtimeType: 'project', projectCode: 'abc' }
    businessStore.applications = [appEntry, projEntry]
    businessStore.currentApplication = appEntry
    f.dependencies['@jetlinks-web-core/api/system/menu'].getOwnMenuThree = async () => menuWait.promise

    const switching = businessStore.switchApplication('__project__')
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'new-project-session', domain: 'abc' })
    menuWait.resolve({
      result: [{
        id: 'm-proj', code: 'proj-home', name: 'ProjHome', url: '/proj-home',
        options: { show: true }, buttons: [{ id: 'btn-proj' }],
      }],
    })
    assert.equal(await switching, false)
    assert.equal(businessStore.currentApplication?.id, 'alpha')
    assert.equal(menuStore.requestedScope, 'alpha')
    assert.deepEqual(menuStore.menu.map(r => r.name), appRoutesSnapshot)
    assert.deepEqual(removedRoutes, [])
    assert.equal(permissionsHistory.length, 1)
    assert.deepEqual(f.navigations, [])
  }

  // 2. 手动切换应用预检失败前目标应用已建立新会话：不弹出 switchFailed 错误提示。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/' })
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-1', domain: 'abc', apiUrl: '/api' })
    const messages = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => messages.push(args)
    const preflightWait = deferred()
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => preflightWait.promise,
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => ({ initialized: false }) }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    const pending = businessStore.switchApplication('app-1')
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'new-app-1', scope: 'app-1' })
    preflightWait.reject(new Error('network error'))
    assert.equal(await pending, false)
    assert.deepEqual(messages, [])
  }
})

test('legacy single-segment application redirect aborts on token change and private deployment logout preserves unrelated project cache', async t => {
  // 1. 旧单段应用入口 /alpha/#/workbench 拉取名单期间来源凭证变化，不得触发 /app/alpha/#/workbench 导航。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/alpha/#/workbench' })
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'old-tok', apiUrl: '/api' })
    const listWait = deferred()
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => {
        await listWait.promise
        return { success: true, result: [{ id: 'alpha', name: 'Alpha' }] }
      },
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => ({ requestedScope: false }) }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => ({ isSuperAdmin: false, userInfo: {}, availableOrganizations: [] }) }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    const pending = businessStore.initialize()
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'new-tok', apiUrl: '/api' })
    listWait.resolve()
    await pending
    assert.deepEqual(f.navigations, [])
    assert.equal(businessStore.initialized, false)
  }

  // 2. 私有化 scope=auto、安装目录 /iot/ 主动退出只清理根 token，不误删同源独立 project_iot 缓存。
  {
    const f = fixture(t, { environment: '', scope: 'auto', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('private-session')
    f.storage.setItem('project_iot', JSON.stringify({ token: 'unrelated-saas-iot-token' }))
    f.navigation.jumpLogin({ reason: 'logout' })
    await delay(10)
    assert.equal(f.utils.getToken(), null)
    assert.equal(JSON.parse(f.storage.getItem('project_iot')).token, 'unrelated-saas-iot-token')
  }
})

test('overlapping deferred default-app preflight and bootstrapSession share one result without 403 in SaaS and private deployment', async t => {
  for (const config of [
    { name: 'saas-project', environment: 'saas', scope: 'project', base: '/', loginHref: 'http://localhost:9201/abc/#/login', homeHref: 'http://localhost:9201/abc/#/', expectedPrefix: 'http://localhost:9201/app/app-1/#/' },
    { name: 'private-project', environment: '', scope: 'project', base: '/iot/', loginHref: 'http://localhost:9201/iot/#/login', homeHref: 'http://localhost:9201/iot/#/', expectedPrefix: 'http://localhost:9201/iot/' },
    { name: 'private-auto', environment: '', scope: 'auto', base: '/iot/', loginHref: 'http://localhost:9201/iot/#/login', homeHref: 'http://localhost:9201/iot/#/', expectedPrefix: 'http://localhost:9201/iot/' },
  ]) {
    const f = fixture(t, { environment: config.environment, scope: config.scope, base: config.base, href: config.loginHref, realStartup: true, realDefaultEntry: true })
    const prevLocation = globalThis.location
    Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
    const errors = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => errors.push(args)
    f.dependencies['@jetlinks-web-core/utils/request-context'] = {
      ...f.dependencies['@jetlinks-web-core/utils/request-context'],
      getApplicationAccessContext: () => ({ token: f.utils.getToken(), apiUrl: '/api', domain: 'abc' }),
    }
    f.dependencies['vue-router'] = {
      ...f.dependencies['vue-router'],
      useRoute: () => ({ query: {}, params: {} }),
      useRouter: () => ({ hasRoute: () => false }),
    }
    const listWait = deferred()
    const preflightWait = deferred()
    let preflightCalls = 0
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => {
        preflightCalls += 1
        await preflightWait.promise
      },
    }
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => {
        await listWait.promise
        return { success: true, result: [{ id: 'app-1', name: 'App 1' }] }
      },
    }
    const menuMock = { initialized: false, requestedScope: false, init() {} }
    const userMock = {
      userInfo: { id: 'u1', username: 'u1' },
      isAdmin: false,
      isSuperAdmin: false,
      availableOrganizations: [],
      isCurrentSession: () => true,
      getUserInfo: async () => {},
      resolvePlatformAdmin: async () => false,
      init() {},
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })

    // 1. 仅应用角色账号登录：名单尚未返回，登录先导航项目首页并在后台开启延后默认应用进入。
    const { handleLoginSuccess } = f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
    assert.equal(await handleLoginSuccess('tok-overlap'), true, config.name)
    f.setLocation(config.homeHref)

    // 2. 名单返回，延后任务进入预检（switching=true）。
    listWait.resolve()
    await delay(10)
    assert.equal(businessStore.initialized, true, config.name)
    assert.equal(businessStore.switching, true, config.name)
    assert.equal(preflightCalls, 1, config.name)

    // 3. 首页路由守卫重叠调用 bootstrapSession：共享在途预检，不抛出 DefaultApplicationEntryError，不进入 403。
    const overlappingBootstrap = f.load('router/startup').bootstrapSession(true, false)
    await delay(5)
    assert.equal(preflightCalls, 1, config.name)

    // 4. 首次预检完成：正常进入应用，重叠 bootstrapSession 同步返回 true。
    preflightWait.resolve()
    assert.equal(await overlappingBootstrap, true, config.name)
    assert.equal(preflightCalls, 1, config.name)
    assert.deepEqual(errors, [], config.name)
    assert.ok(f.navigations.some(url => url.startsWith(config.expectedPrefix)), `${config.name}: ${JSON.stringify(f.navigations)}`)
    assert.equal(f.navigations.some(url => url.includes('/403')), false, config.name)

    if (prevLocation === undefined) delete globalThis.location
    else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
  }
})

test('useLogin captures target app snapshot before getUserInfo so another tab session created during init is not overwritten', async t => {
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/login', realDefaultEntry: true })
  const prevLocation = globalThis.location
  Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
  t.after(() => {
    if (prevLocation === undefined) delete globalThis.location
    else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
  })
  const messages = { success: [], error: [], warn: [] }
  f.dependencies['ant-design-vue'] = {
    notification: { error() {} },
    message: {
      success: m => messages.success.push(m),
      error: m => messages.error.push(m),
      warn: m => messages.warn.push(m),
      warning: m => messages.warn.push(m),
    },
  }
  f.dependencies['@jetlinks-web/hooks'] = {
    useRequest: () => ({ data: Vue.ref({}), loading: Vue.ref(false), run: async () => ({}) }),
  }
  f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
  f.dependencies['@jetlinks-web-core/utils/request-context'] = {
    ...f.dependencies['@jetlinks-web-core/utils/request-context'],
    getApplicationAccessContext: () => ({ token: f.utils.getToken(), apiUrl: '/api', domain: 'abc' }),
  }
  f.dependencies['vue-router'] = {
    ...f.dependencies['vue-router'],
    useRoute: () => ({ query: {}, params: {} }),
    useRouter: () => ({ hasRoute: () => false }),
  }
  const userInfoWait = deferred()
  let preflightCalls = 0
  f.dependencies['@jetlinks-web-core/api/system/menu'] = {
    preflightBusinessApplicationMenus: async () => { preflightCalls += 1 },
  }
  f.dependencies['@jetlinks-web-core/api/application'] = {
    getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'app-1', name: 'App 1' }] }),
  }
  const menuMock = { initialized: false, requestedScope: false, init: async () => {} }
  const userMock = {
    userInfo: { id: 'u1', username: 'operator' },
    isAdmin: false,
    isSuperAdmin: false,
    availableOrganizations: [],
    isCurrentSession: () => true,
    init: async () => {},
    getUserInfo: async () => userInfoWait.promise,
    resolvePlatformAdmin: async () => false,
  }
  f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
  f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
  f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
  Pinia.setActivePinia(f.pinia)
  const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
  Object.assign(f.dependencies['@jetlinks-web-core/store'], {
    useUserStore: () => userMock,
    useMenuStore: () => menuMock,
    useAuthStore: () => ({ init: async () => {}, hasOnlyApplicationRoles: async () => true, cleanPermission() {} }),
    useBusinessApplicationStore: () => businessStore,
    useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true }),
  })
  f.client.defaults.adapter = async config => success(config, { token: 'src-early' })

  const scopeEffect = Vue.effectScope()
  t.after(() => scopeEffect.stop())
  const login = scopeEffect.run(() => f.load('views/login/hooks/useLogin').useLogin(Vue.ref({})))
  login.formData.username = 'operator'
  login.formData.password = 'secret'
  const pending = login.handleLogin('password')
  await delay(10)
  // getUserInfo() 仍在等待期间，另一标签页新建 project_app-1=other-tab。
  f.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab', scope: 'app-1' })
  userInfoWait.resolve()
  await pending
  assert.equal(f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab')
  assert.equal(preflightCalls, 0)
  // 当前项目登录有效，弹出目标应用冲突提示并安全落地项目入口，不误报普通成功也不覆盖 other-tab。
  assert.deepEqual(f.navigations, ['/abc/#/'])
  assert.deepEqual(messages.success, [])
  assert.ok(messages.warn.some(item => item === 'components.BusinessApplicationSwitcher.sessionConflict' || item?.content === 'components.BusinessApplicationSwitcher.sessionConflict'))
})

test('enterProject commits menus and handoff atomically, manual switch suppresses toast on cleared target, profile save cancels before transport on session switch, and login 401 uses i18n', async t => {
  // 1. 切回项目提交菜单与切换状态同步原子执行：即使在提交后微任务变更目标凭证，也不会出现已换菜单却返回 false 的分裂态。
  {
    const prevGlobals = { ref: globalThis.ref, computed: globalThis.computed }
    Object.assign(globalThis, { ref: Vue.ref, computed: Vue.computed })
    t.after(() => {
      for (const [key, value] of Object.entries(prevGlobals)) {
        if (value === undefined) delete globalThis[key]
        else globalThis[key] = value
      }
    })
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/overview' })
    f.load('utils/project-storage').setProjectStorage('alpha', { token: 'app-tok', domain: 'abc', scope: 'alpha', apiUrl: '/api' })
    f.dependencies['@jetlinks-web-core/router'] = {
      __esModule: true,
      default: { hasRoute: () => false, getRoutes: () => [], addRoute: () => () => {}, resolve: () => ({ meta: {} }) },
    }
    f.dependencies['lodash-es'] = { ...f.dependencies['lodash-es'], cloneDeep: v => JSON.parse(JSON.stringify(v)) }
    f.dependencies['@jetlinks-web/hooks'] = { setParamsValue() {} }
    f.dependencies['@jetlinks-web-core/utils/menuLocale'] = {
      getMenuLocaleText: (item, field) => item[field],
      retainMenuSourceLabels: meta => meta ?? {},
      getMenuSourceTexts: () => new Set(),
    }
    f.dependencies['@jetlinks-web-core/utils/modules'] = { getModulesMenu: () => [] }
    f.stubs[resolve(root, 'src/utils/modules.ts')] = { getModulesMenu: () => [] }
    f.stubs[resolve(root, 'src/utils/menuLocale.ts')] = f.dependencies['@jetlinks-web-core/utils/menuLocale']
    f.stubs[resolve(root, 'src/store/menuFilters.ts')] = { applyModuleMenuFilters: async menus => menus }
    f.dependencies['@jetlinks-web-core/utils'] = {
      ...f.load('utils/menu'),
      ...f.load('utils/project-runtime'),
      ...f.load('utils/request-context'),
      ...f.load('utils/project-storage'),
      ...f.load('utils/application-scope'),
      modules: () => ({}),
      routerFallback() {},
    }
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      getOwnMenuThree: async () => ({
        result: [{ id: 'm-proj', code: 'proj-home', name: 'ProjHome', url: '/proj-home', options: { show: true }, buttons: [{ id: 'btn-proj' }] }],
      }),
      readOwnMenuTree: resp => resp.result,
      preflightBusinessApplicationMenus: async () => {},
    }
    f.dependencies['@jetlinks-web-core/router/globModules'] = { collectCoreRouteOverrides: () => [], getGlobModules: () => ({}) }
    f.dependencies['@jetlinks-web-core/router/extraMenu'] = { getExtraRouters: () => ({}) }
    f.dependencies['@jetlinks-web-core/locales/translation/languages'] = { builtInLanguage: ['zh'], DEFAULT_LANGUAGE: 'zh' }
    let observedNavigationAtPermissionCommit = 0
    f.stubs[resolve(root, 'src/store/auth.ts')] = {
      useAuthStore: () => ({
        setPermissionsAll() {
          // 权限提交后，同一同步帧稍后立刻交接并导航；即使立刻排入微任务篡改目标凭证，也不能令 switchApplication 返回 false。
          queueMicrotask(() => {
            f.load('utils/project-storage').setProjectStorage('abc', { token: 'late-after-commit', domain: 'abc' })
          })
          observedNavigationAtPermissionCommit = f.navigations.length
        },
      }),
    }
    f.stubs[resolve(root, 'src/store/application.ts')] = { useApplication: () => ({ appList: [] }) }
    f.stubs[resolve(root, 'src/store/system.ts')] = { useSystemStore: () => ({ language: 'zh' }) }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const menuStore = f.load('store/menu').useMenuStore(f.pinia)
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuStore }
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    const appEntry = { id: 'alpha', name: 'Alpha', runtimeType: 'application' }
    const projEntry = { id: '__project__', name: 'ABC', runtimeType: 'project', projectCode: 'abc' }
    businessStore.applications = [appEntry, projEntry]
    businessStore.currentApplication = appEntry
    assert.equal(await businessStore.switchApplication('__project__'), true)
    assert.equal(observedNavigationAtPermissionCommit, 0)
    assert.equal(businessStore.currentApplication?.id, '__project__')
    assert.equal(f.navigations.length, 1)
  }

  // 2. 手动切换应用预检失败前目标应用原有凭证被清除，不弹出 switchFailed 错误提示。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/' })
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-1', domain: 'abc', apiUrl: '/api' })
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'old-app-1', scope: 'app-1' })
    const messages = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => messages.push(args)
    const preflightWait = deferred()
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => preflightWait.promise,
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => ({ initialized: false }) }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    const pending = businessStore.switchApplication('app-1')
    await delay(5)
    f.load('utils/project-storage').removeProjectStorage('app-1')
    preflightWait.reject(new Error('network error'))
    assert.equal(await pending, false)
    assert.deepEqual(messages, [])
  }

  // 3. 个人资料保存调用后、Axios 请求拦截器执行前切换账号：写请求被 expectedToken 在传输层前取消。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/account/center` })
    f.utils.setToken('token-A')
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push({ url: config.url, token: config.headers?.[tokenKey], data: config.data })
      return success(config)
    }
    f.dependencies['vue-clipboard3'] = () => ({ toClipboard: async () => {} })
    f.dependencies['dayjs'] = Object.assign(v => ({ isValid: () => false, format: () => '' }), {})
    f.stubs[resolve(root, 'src/store/auth.ts')] = { useAuthStore: () => ({ permissions: [] }) }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.user.userInfo = { id: 'user-A', name: 'OldName' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'
    f.user.patchUserInfo = () => false
    f.user.getUserInfo = async () => {}
    const profileHook = f.load('views/account/center/components/useBasicProfile').useBasicProfile(() => ({ canEdit: true, items: [] }))
    const pending = profileHook.saveName('A-modified')
    // 紧接调用后、Axios 请求拦截器运行前切换为 token-B。
    f.utils.setToken('token-B')
    assert.equal(await pending, false)
    assert.deepEqual(sent, [])
    assert.equal(profileHook.saveError.value, false)
  }

  // 4. 私有化续登模式下登录接口 401 无 result.text 时使用三语 i18n key（非中文硬编码）。
  {
    const notifications = []
    const f = fixture(t, {
      environment: '',
      scope: 'project',
      base: '/iot/',
      href: 'http://localhost:9201/iot/#/login',
      tokenRefresh: true,
      extraDependencies: {
        'ant-design-vue': {
          notification: { error: opt => notifications.push(opt) },
          message: { success() {}, error() {}, warning() {} },
        },
        '@jetlinks-web-core/locales': {
          global: { t: key => key === 'Login.loginFailed' ? 'LOGIN_FAILED_I18N' : key },
        },
      },
    })
    f.packageApi.initAxios({}, { handleReconnect: async () => {} })
    f.dependencies['@jetlinks-web/core'].getInstance().defaults.adapter = async config => Promise.reject(unauthorized(config))
    await assert.rejects(() => f.api.loginWithoutProjectContext({ username: 'a', password: 'b' }))
    assert.equal(notifications.length, 1)
    assert.equal(notifications[0].description, 'LOGIN_FAILED_I18N')
    assert.notEqual(notifications[0].description, '用户未登录')
  }
})

for (const sameDocument of [true, false]) {
  test(sameDocument
    ? 'same-document application switch and committed project return each reset AI once'
    : 'cross-document application switch preserves AI and menus on the source page', async t => {
    const f = fixture(t, sameDocument
      ? { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' }
      : { environment: 'saas', scope: 'project' })
    const resetAI = t.mock.fn()
    const resetMenu = t.mock.fn()
    const menu = {
      init: resetMenu,
      async queryMenus({ onCommitted }) {
        assert.equal(resetAI.mock.callCount(), 1)
        onCommitted('/overview')
        assert.equal(resetAI.mock.callCount(), 2)
        return { applied: true }
      },
    }
    f.dependencies['@jetlinks-web-core/store'].useAIStore = () => ({ init: resetAI })
    f.dependencies['@jetlinks-web-core/utils/request-context'].getApplicationAccessContext = () => ({
      token: 'token-1', apiUrl: '/api', domain: projectCode,
    })
    f.dependencies['@jetlinks-web-core/api/system/menu'] = { preflightBusinessApplicationMenus: async () => {} }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menu }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => f.user }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({}) }
    const store = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    store.applications = [
      { id: 'app-1', name: 'App 1', runtimeType: 'application' },
      { id: '__project__', name: 'Project', runtimeType: 'project', projectCode },
    ]

    assert.equal(await store.switchApplication('app-1'), true)
    assert.equal(new URL(f.navigations[0]).pathname === f.window.location.pathname, sameDocument)
    assert.equal(resetMenu.mock.callCount(), sameDocument ? 1 : 0)
    assert.equal(resetAI.mock.callCount(), sameDocument ? 1 : 0)
    if (sameDocument) {
      f.setLocation(f.navigations[0])
      assert.equal(await store.switchApplication('__project__'), true)
      assert.equal(f.navigations[1], '/iot/#/overview')
      assert.equal(resetAI.mock.callCount(), 2)
    }
  })
}

test('private deployment default-app hash navigation updates menuApplicationId, resets menu/auth and loads app menus without 403 across auto/project and refresh true/false', async t => {
  for (const scope of ['auto', 'project']) {
    for (const tokenRefresh of [true, false]) {
      const label = `private-${scope}-refresh-${tokenRefresh}`
      const f = fixture(t, {
        environment: '',
        scope,
        base: '/iot/',
        href: 'http://localhost:9201/iot/#/login',
        realStartup: true,
        realDefaultEntry: true,
        tokenRefresh,
      })
      const prevLocation = globalThis.location
      Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
      f.dependencies['@jetlinks-web-core/utils/request-context'] = {
        ...f.dependencies['@jetlinks-web-core/utils/request-context'],
        getApplicationAccessContext: () => ({ token: f.utils.getToken(), apiUrl: '/api', domain: '' }),
      }
      f.dependencies['vue-router'] = {
        ...f.dependencies['vue-router'],
        useRoute: () => ({ query: {}, params: {} }),
        useRouter: () => ({ hasRoute: () => false }),
      }
      const queriedScopes = []
      let permissionCleans = 0
      const menuMock = {
        initialized: false,
        requestedScope: false,
        init() { this.initialized = false; this.requestedScope = false },
        queryMenus: async scopeArg => {
          queriedScopes.push(scopeArg)
          menuMock.initialized = true
          return { applied: true, firstMenuPath: '/app-home' }
        },
      }
      const userMock = {
        userInfo: { id: 'u1', username: 'u1' },
        isAdmin: false,
        isSuperAdmin: false,
        availableOrganizations: [],
        isCurrentSession: () => true,
        getUserInfo: async () => {},
        resolvePlatformAdmin: async () => false,
        init() {},
      }
      const authMock = {
        hasOnlyApplicationRoles: async () => true,
        cleanPermission() { permissionCleans += 1 },
        init() {},
      }
      f.dependencies['@jetlinks-web-core/api/system/menu'] = {
        preflightBusinessApplicationMenus: async () => {},
      }
      f.dependencies['@jetlinks-web-core/api/application'] = {
        getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'app-1', name: 'App 1' }] }),
      }
      f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
      f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
      f.stubs[resolve(root, 'src/store/auth.ts')] = { useAuthStore: () => authMock }
      f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
      Pinia.setActivePinia(f.pinia)
      const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
      Object.assign(f.dependencies['@jetlinks-web-core/store'], {
        useUserStore: () => userMock,
        useMenuStore: () => menuMock,
        useAuthStore: () => authMock,
        useBusinessApplicationStore: () => businessStore,
        useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
        useApplication: () => ({ appList: ['loaded'], init() {} }),
      })

      // 1. 登录并进入应用（私有化同文档 hash 切换至 /iot/#/?applicationScope=app-1）。
      const { handleLoginSuccess } = f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
      assert.equal(await handleLoginSuccess(`tok-${label}`), true, label)
      await delay(10)
      const appHref = f.navigations.find(url => url.includes('applicationScope=app-1'))
      assert.ok(appHref, `${label}: expected app navigation, got ${JSON.stringify(f.navigations)}`)
      assert.equal(businessStore.menuApplicationId, 'app-1', label)
      assert.ok(permissionCleans >= 1, label)

      // 2. 实际落地到该目标地址，执行下一轮路由守卫的 bootstrapSession + ensureMenuRoutes：绝不抛 403 且真实拉取 app-1 菜单。
      f.setLocation(appHref)
      const startup = f.load('router/startup')
      assert.equal(await startup.bootstrapSession(true, false), false, label)
      const fakeRouter = { hasRoute: () => true, addRoute() {} }
      assert.equal(await startup.ensureMenuRoutes(fakeRouter, false), true, label)
      assert.deepEqual(queriedScopes, ['app-1'], label)

      if (prevLocation === undefined) delete globalThis.location
      else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
    }
  }
})

test('SSO and cross-project login carry target baseline across navigation so another tab app session is not overwritten', async t => {
  const runBootstrapAtProject = async (f, sourceToken) => {
    f.setLocation('http://localhost:9201/abc/#/')
    let preflightCalls = 0
    f.dependencies['@jetlinks-web-core/utils/request-context'] = {
      ...f.dependencies['@jetlinks-web-core/utils/request-context'],
      getApplicationAccessContext: () => ({ token: sourceToken, apiUrl: '/api', domain: 'abc' }),
    }
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => { preflightCalls += 1 },
    }
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'app-1', name: 'App 1' }] }),
    }
    const menuMock = { initialized: false, requestedScope: false, init() {} }
    const userMock = {
      userInfo: { id: 'u1', username: 'u1' },
      isAdmin: false,
      isSuperAdmin: false,
      availableOrganizations: [],
      isCurrentSession: () => true,
      getUserInfo: async () => {},
      resolvePlatformAdmin: async () => false,
      init() {},
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    businessStore.initialized = true
    businessStore.scopeSupported = true
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })
    const entered = await f.load('router/startup').bootstrapSession(true, false)
    return { entered, preflightCalls }
  }

  // 1. SSO 弹窗等待期间另一标签页建立 project_app-1=other-tab，受控绑定完成后目标入口启动不得覆盖 other-tab。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/login', realStartup: true, realDefaultEntry: true })
    const listeners = new Map()
    f.window.addEventListener = (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    }
    f.window.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn)
    let openedUrl = ''
    f.window.open = url => { openedUrl = url; return { closed: false, focus() {} } }
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ data: Vue.ref([]), loading: Vue.ref(false), run: async () => ({}) }) }
    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const sso = scopeEffect.run(() => f.load('views/login/hooks/useSsoLogin').useSsoLogin())
    sso.openSsoLogin({ id: 'bind-1' })
    const redirectParam = new URL(openedUrl, 'http://localhost:9201').searchParams.get('redirect')
    const attemptId = new URL(redirectParam).hash.match(/ssoAttempt=([^&]+)/)[1]
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab', scope: 'app-1' })
    listeners.get('message')?.forEach(fn => fn({
      origin: 'http://localhost:9201',
      data: {
        type: f.load('utils/application-sso').SSO_POPUP_HANDOFF_MESSAGE,
        attemptId,
        token: 'sso-source',
        gatewayToken: 'sso-source',
        verified: true,
      },
    }))
    assert.deepEqual(f.navigations, ['/abc/#/'])
    const res = await runBootstrapAtProject(f, 'sso-source')
    assert.equal(res.entered, false)
    assert.equal(res.preflightCalls, 0)
    assert.equal(f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab')
  }

  // 2. 根入口跨项目提交 operator@abc 期间另一标签页建立 project_app-1=other-tab，跳到 /abc/#/ 启动后不得覆盖。
  {
    const f = fixture(t, { environment: 'saas', scope: 'auto', href: 'http://localhost:9201/#/login', realStartup: true, realDefaultEntry: true })
    const prevLocation = globalThis.location
    Object.defineProperty(globalThis, 'location', { configurable: true, get: () => f.window.location })
    t.after(() => {
      if (prevLocation === undefined) delete globalThis.location
      else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
    })
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ data: Vue.ref({}), loading: Vue.ref(false), run: async () => ({}) }) }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    f.dependencies['vue-router'] = { ...f.dependencies['vue-router'], useRoute: () => ({ query: {}, params: {} }), useRouter: () => ({ hasRoute: () => false }) }
    Object.assign(f.dependencies['@jetlinks-web-core/store'], { useAuthStore: () => ({ init: async () => {} }) })
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => ({ userInfo: {}, isSuperAdmin: false, isAdmin: false, init: async () => {}, getUserInfo: async () => {} }),
      useMenuStore: () => ({ initialized: false, init: async () => {} }),
      useAuthStore: () => ({ init: async () => {}, hasOnlyApplicationRoles: async () => true }),
      useBusinessApplicationStore: () => ({ init() {} }),
    })
    const wait = deferred()
    f.client.defaults.adapter = async config => config.url === '/authorize/login' ? wait.promise : success(config)
    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const login = scopeEffect.run(() => f.load('views/login/hooks/useLogin').useLogin(Vue.ref({})))
    login.formData.username = 'operator@abc'
    login.formData.password = 'secret'
    const pending = login.handleLogin('password')
    await delay(5)
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab-cross', scope: 'app-1' })
    wait.resolve(success({}, { token: 'cross-source' }))
    await pending
    assert.deepEqual(f.navigations, ['/abc/#/'])
    const res = await runBootstrapAtProject(f, 'cross-source')
    assert.equal(res.entered, false)
    assert.equal(res.preflightCalls, 0)
    assert.equal(f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab-cross')
  }
})

test('enterProject preserves old routes, menus and permissions when project storage write throws QuotaExceededError', async t => {
  const prevGlobals = { ref: globalThis.ref, computed: globalThis.computed }
  Object.assign(globalThis, { ref: Vue.ref, computed: Vue.computed })
  t.after(() => {
    for (const [key, value] of Object.entries(prevGlobals)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/app/alpha/#/overview' })
  f.load('utils/project-storage').setProjectStorage('alpha', { token: 'app-tok', domain: 'abc', scope: 'alpha', apiUrl: '/api' })
  const removedRoutes = []
  const permissionsHistory = []
  f.dependencies['@jetlinks-web-core/router'] = {
    __esModule: true,
    default: {
      hasRoute: () => false,
      getRoutes: () => [],
      addRoute: route => () => removedRoutes.push(route.name),
      resolve: () => ({ meta: {} }),
    },
  }
  f.dependencies['lodash-es'] = { ...f.dependencies['lodash-es'], cloneDeep: v => JSON.parse(JSON.stringify(v)) }
  f.dependencies['@jetlinks-web/hooks'] = { setParamsValue() {} }
  f.dependencies['@jetlinks-web-core/utils/menuLocale'] = {
    getMenuLocaleText: (item, field) => item[field],
    retainMenuSourceLabels: meta => meta ?? {},
    getMenuSourceTexts: () => new Set(),
  }
  f.dependencies['@jetlinks-web-core/utils/modules'] = { getModulesMenu: () => [] }
  f.stubs[resolve(root, 'src/utils/modules.ts')] = { getModulesMenu: () => [] }
  f.stubs[resolve(root, 'src/utils/menuLocale.ts')] = f.dependencies['@jetlinks-web-core/utils/menuLocale']
  f.stubs[resolve(root, 'src/store/menuFilters.ts')] = { applyModuleMenuFilters: async menus => menus }
  f.dependencies['@jetlinks-web-core/utils'] = {
    ...f.load('utils/menu'),
    ...f.load('utils/project-runtime'),
    ...f.load('utils/request-context'),
    ...f.load('utils/project-storage'),
    ...f.load('utils/application-scope'),
    modules: () => ({}),
    routerFallback() {},
  }
  let menuResp = { result: [{ id: 'm-alpha', code: 'alpha-home', name: 'AlphaHome', url: '/alpha-home', options: { show: true }, buttons: [{ id: 'btn-alpha' }] }] }
  f.dependencies['@jetlinks-web-core/api/system/menu'] = {
    getOwnMenuThree: async () => menuResp,
    readOwnMenuTree: resp => resp.result,
    preflightBusinessApplicationMenus: async () => {},
  }
  f.dependencies['@jetlinks-web-core/router/globModules'] = { collectCoreRouteOverrides: () => [], getGlobModules: () => ({}) }
  f.dependencies['@jetlinks-web-core/router/extraMenu'] = { getExtraRouters: () => ({}) }
  f.dependencies['@jetlinks-web-core/locales/translation/languages'] = { builtInLanguage: ['zh'], DEFAULT_LANGUAGE: 'zh' }
  f.stubs[resolve(root, 'src/store/auth.ts')] = { useAuthStore: () => ({ setPermissionsAll: buttons => permissionsHistory.push(buttons) }) }
  f.stubs[resolve(root, 'src/store/application.ts')] = { useApplication: () => ({ appList: [] }) }
  f.stubs[resolve(root, 'src/store/system.ts')] = { useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {} }) }
  f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
  Pinia.setActivePinia(f.pinia)
  const menuStore = f.load('store/menu').useMenuStore(f.pinia)
  f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuStore }
  const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)

  assert.equal((await menuStore.queryMenus('alpha')).applied, true)
  const alphaRoutes = menuStore.menu.map(r => r.name)
  const appEntry = { id: 'alpha', name: 'Alpha', runtimeType: 'application' }
  const projEntry = { id: '__project__', name: 'ABC', runtimeType: 'project', projectCode: 'abc' }
  businessStore.applications = [appEntry, projEntry]
  businessStore.currentApplication = appEntry
  menuResp = { result: [{ id: 'm-proj', code: 'proj-home', name: 'ProjHome', url: '/proj-home', options: { show: true }, buttons: [{ id: 'btn-proj' }] }] }

  // 模拟目标项目存储写入抛出 QuotaExceededError：旧应用路由、菜单、按钮权限与 requestedScope 均不得变化。
  const origSetItem = f.storage.setItem
  f.storage.setItem = (key, value) => {
    if (key === 'project_abc') throw new DOMException('QuotaExceededError', 'QuotaExceededError')
    return origSetItem(key, value)
  }
  assert.equal(await businessStore.switchApplication('__project__'), false)
  assert.equal(businessStore.currentApplication?.id, 'alpha')
  assert.equal(menuStore.requestedScope, 'alpha')
  assert.deepEqual(menuStore.menu.map(r => r.name), alphaRoutes)
  assert.deepEqual(removedRoutes, [])
  assert.equal(permissionsHistory.length, 1)
  assert.deepEqual(f.navigations, [])
})

test('contact save, EditPassword modal, private same-account relogin replay, and unmounted sendCode enforce session ownership', async t => {
  // 1. 联系方式保存验证等待期间换号：PUT /user/detail 在到达传输层前取消且不报成功。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/account/center` })
    f.utils.setToken('token-A')
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push({ url: config.url, token: config.headers?.[tokenKey], data: config.data })
      return success(config)
    }
    const validateWait = deferred()
    f.dependencies['ant-design-vue'] = {
      ...f.dependencies['ant-design-vue'],
      Form: { useForm: () => ({ validate: () => validateWait.promise, validateInfos: {} }) },
    }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.user.userInfo = { id: 'user-A', email: 'old@example.com' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'
    f.user.getUserInfo = async () => {}
    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const contact = scopeEffect.run(() => f.load('views/account/center/components/AccountInfo/useContactInfo').useContactInfo())
    contact.contactForm.email = 'new@example.com'
    const pending = contact.saveContact('email')
    await delay(5)
    f.utils.setToken('token-B')
    validateWait.resolve()
    assert.equal(await pending, false)
    assert.deepEqual(sent, [])
  }

  // 2. EditPassword 迟到成功或旧警告框确认在另一账号登录后不得清除新会话。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/account/center' })
    f.utils.setToken('token-A')
    const modals = []
    const pwWait = deferred()
    const prevRef = globalThis.ref
    globalThis.ref = Vue.ref
    t.after(() => {
      if (prevRef === undefined) delete globalThis.ref
      else globalThis.ref = prevRef
    })
    f.dependencies['ant-design-vue'] = {
      ...f.dependencies['ant-design-vue'],
      Modal: { warning: opt => modals.push(opt) },
    }
    f.dependencies['@jetlinks-web-core/package'] = { clearVerifyCache: f.packageApi.clearVerifyCache }
    f.dependencies['@jetlinks-web-core/api/account/center'] = {
      updateMepsd_api: async () => pwWait.promise,
      resetPassword_api: async () => pwWait.promise,
      checkOldPassword_api: async () => ({ success: true, result: { passed: true } }),
      validateField_api: async () => ({ success: true, result: { passed: true } }),
    }
    f.user.userInfo = { id: 'user-A' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'
    const filename = resolve(root, 'src/views/account/center/components/EditPassword/index.vue')
    const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
    const script = compileScript(descriptor, { id: 'EditPassword.vue' })
    const { code } = transformSync(script.content, { loader: 'ts', format: 'cjs' })
    const mod = { exports: {} }
    new Function('require', 'module', 'exports', code)(name => {
      if (name in f.dependencies) return f.dependencies[name]
      if (name.startsWith('@jetlinks-web-core/')) return f.load(name.slice('@jetlinks-web-core/'.length))
      if (name.startsWith('.')) return f.load(resolve(dirname(filename), `${name}.ts`).slice(resolve(root, 'src').length + 1))
      assert.fail(`Unisolated EditPassword dep: ${name}`)
    }, mod, mod.exports)
    const comp = mod.exports.default
    let handleOk
    const origSetup = comp.setup
    comp.setup = (props, ctx) => {
      const exposed = origSetup(props, ctx)
      handleOk = exposed.handleOk
      exposed.formRef.value = { validate: async () => {} }
      exposed.form.value = { oldPassword: 'old', newPassword: 'new', confirmPassword: 'new' }
      return () => null
    }
    const renderer = Vue.createRenderer({
      createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
      setText() {}, setElementText() {}, patchProp() {}, insert() {}, remove() {},
      parentNode: () => null, nextSibling: () => null,
    })
    const app = renderer.createApp({ render: () => Vue.h(comp) })
    app.mount({})
    handleOk()
    await delay(5)
    // 请求成功弹出确认框后，另一账号 B 完成登录；用户再点击旧确认框 OK 不得删除 B 的凭证。
    pwWait.resolve({ success: true, status: 200, result: true })
    await delay(5)
    assert.equal(modals.length, 1)
    f.utils.setToken('token-B')
    modals[0].onOk()
    await delay(10)
    assert.equal(f.utils.getToken(), 'token-B')
    assert.deepEqual(f.navigations, [])
    app.unmount()
  }

  // 3. 私有化同账号续登（VITE_TOKEN_REFRESH=true）后，个人资料 PUT /user/detail 自动重放并保存成功。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/account/center', tokenRefresh: true })
    f.utils.setToken('token-A')
    let activeSessionToken = 'token-A'
    f.user.userInfo = { id: 'user-A', name: 'Old' }
    f.user.isCurrentSession = () => f.utils.getToken() === activeSessionToken
    f.user.syncSessionToken = () => { activeSessionToken = f.utils.getToken() }
    f.user.patchUserInfo = patch => {
      if (!f.user.isCurrentSession()) return false
      f.user.userInfo = { ...f.user.userInfo, ...patch }
      return true
    }
    f.user.getUserInfo = async () => {}
    f.dependencies['vue-clipboard3'] = () => ({ toClipboard: async () => {} })
    f.dependencies['dayjs'] = Object.assign(() => ({ isValid: () => false, format: () => '' }), {})
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    const transition = f.load('router/login-transition')
    let putAttempts = 0
    f.packageApi.initAxios({}, {
      handleReconnect: async () => {
        transition.recordSameAccountReloginToken('token-A', 'token-A2')
        f.utils.setToken('token-A2')
        f.user.syncSessionToken()
        return true
      },
    })
    f.dependencies['@jetlinks-web/core'].getInstance().defaults.adapter = async config => {
      if (config.url === '/user/detail') {
        putAttempts += 1
        if (putAttempts === 1) return Promise.reject(unauthorized(config))
        assert.equal(config.headers?.[tokenKey], 'token-A2')
        return success(config, true)
      }
      return success(config)
    }
    const profileHook = f.load('views/account/center/components/useBasicProfile').useBasicProfile(() => ({ canEdit: true, items: [] }))
    assert.equal(await profileHook.saveName('UpdatedAfterRelogin'), true)
    assert.equal(putAttempts, 2)
    assert.equal(f.user.userInfo.name, 'UpdatedAfterRelogin')
  }

  // 4. 验证码发送请求在登录组件卸载后返回：不得恢复 sessionStorage.identity、不得弹提示或启动倒计时。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/login' })
    const sentMessages = []
    f.dependencies['ant-design-vue'] = {
      notification: { error() {} },
      message: { success: m => sentMessages.push(m), error() {}, warn() {}, warning() {} },
    }
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ data: Vue.ref({}), loading: Vue.ref(false), run: async () => ({}) }) }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    f.dependencies['vue-router'] = { ...f.dependencies['vue-router'], useRoute: () => ({ query: {}, params: {} }), useRouter: () => ({ hasRoute: () => false }) }
    Object.assign(f.dependencies['@jetlinks-web-core/store'], { useAuthStore: () => ({ init: async () => {} }) })
    const codeWait = deferred()
    f.client.defaults.adapter = async config => config.url === '/user/identity/login/_request' ? codeWait.promise : success(config)
    let loginHook
    const Comp = Vue.defineComponent({
      setup() {
        loginHook = f.load('views/login/hooks/useLogin').useLogin(Vue.ref({}))
        return () => null
      },
    })
    const renderer = Vue.createRenderer({
      createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
      setText() {}, setElementText() {}, patchProp() {}, insert() {}, remove() {},
      parentNode: () => null, nextSibling: () => null,
    })
    const app = renderer.createApp(Comp)
    app.mount({})
    loginHook.formData.identity = '13800138000'
    const sending = loginHook.handleSendCode('sms')
    app.unmount()
    f.load('views/login/utils/redirect').clearLoginTransientState()
    codeWait.resolve(success({}, { requestId: 'req-1', token: 'code-tok', intervalSeconds: 60 }))
    await sending
    assert.equal(sessionStorage.getItem('identity'), null)
    assert.equal(loginHook.countdown.value, 0)
    assert.deepEqual(sentMessages, [])
  }
})

test('ensureMenuRoutes isolates in-flight project and application menu tasks on private deployment same-document switch', async t => {
  for (const scope of ['auto', 'project']) {
    for (const oldRequestFails of [false, true]) {
      const label = `private-${scope}-oldFails-${oldRequestFails}`
      const f = fixture(t, {
        environment: '',
        scope,
        base: '/iot/',
        href: 'http://localhost:9201/iot/#/',
        realStartup: true,
        realDefaultEntry: true,
      })
      f.utils.setToken('priv-tok')
      const projectMenuWait = deferred()
      const appMenuWait = deferred()
      const queriedScopes = []
      let menuRequestSeq = 0
      const menuMock = {
        initialized: false,
        requestedScope: false,
        init() {
          menuRequestSeq += 1
          this.initialized = false
          this.requestedScope = false
        },
        async queryMenus(scopeArg) {
          const req = ++menuRequestSeq
          queriedScopes.push(scopeArg)
          if (scopeArg === false) {
            await projectMenuWait.promise
            if (req !== menuRequestSeq) return { applied: false }
            this.initialized = true
            return { applied: true }
          }
          await appMenuWait.promise
          if (req !== menuRequestSeq) return { applied: false }
          this.initialized = true
          return { applied: true }
        },
      }
      const businessStore = { menuApplicationId: undefined }
      Object.assign(f.dependencies['@jetlinks-web-core/store'], {
        useMenuStore: () => menuMock,
        useBusinessApplicationStore: () => businessStore,
      })
      const startup = f.load('router/startup')
      const fakeRouter = { hasRoute: () => true, addRoute() {} }

      // 1. 项目路由守卫先发起项目菜单请求（仍在途）。
      const projectTask = startup.ensureMenuRoutes(fakeRouter, false)
      await delay(5)
      assert.deepEqual(queriedScopes, [false], label)

      // 2. 默认应用预检完成并执行同文档 hash 切换：重置 menuStore 并设置 menuApplicationId='app-1'。
      businessStore.menuApplicationId = 'app-1'
      menuMock.init()
      f.setLocation('http://localhost:9201/iot/#/?applicationScope=app-1')

      // 3. 应用路由守卫在旧项目请求未结束时立即调用 ensureMenuRoutes：必须发起新的 app-1 菜单请求，而非复用旧项目 Promise。
      const appTask = startup.ensureMenuRoutes(fakeRouter, false)
      await delay(5)
      assert.deepEqual(queriedScopes, [false, 'app-1'], label)

      // 4. 旧项目菜单请求随后成功或失败：既不能清掉 app-1 任务，也不能把旧异常向上传播阻断 app-1。
      if (oldRequestFails) {
        projectMenuWait.reject(new Error('stale project menu failed'))
        assert.equal(await projectTask, false, label)
      } else {
        projectMenuWait.resolve()
        assert.equal(await projectTask, false, label)
      }

      appMenuWait.resolve()
      assert.equal(await appTask, true, label)
      assert.equal(menuMock.initialized, true, label)
    }
  }
})

test('concurrent bootstrapSession shares login target baseline and handles sessionStorage quota failure safely', async t => {
  // 1. 并发 bootstrapSession 共享同一登录目标基线：第二次启动不得把新会话当成初始值覆盖。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/', realStartup: true, realDefaultEntry: true })
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'sso-tok', domain: 'abc', apiUrl: '/api' })
    const access = f.load('utils/application-access')
    const initialBaseline = access.captureProjectStorageTokens()
    assert.equal(access.saveLoginTargetBaseline('sso-tok', initialBaseline), true)
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab', scope: 'app-1' })

    const userWait1 = deferred()
    let userCalls = 0
    let preflightCalls = 0
    f.dependencies['@jetlinks-web-core/utils/request-context'] = {
      ...f.dependencies['@jetlinks-web-core/utils/request-context'],
      getApplicationAccessContext: () => ({ token: 'sso-tok', apiUrl: '/api', domain: 'abc' }),
    }
    f.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => { preflightCalls += 1 },
    }
    const menuMock = { initialized: false, requestedScope: false, init() {} }
    const userMock = {
      userInfo: {},
      isAdmin: false,
      isSuperAdmin: false,
      availableOrganizations: [],
      isCurrentSession: () => true,
      getUserInfo: async () => {
        userCalls += 1
        if (userCalls === 1) await userWait1.promise
        userMock.userInfo = { id: 'u1', username: 'u1' }
      },
      resolvePlatformAdmin: async () => false,
      init() {},
    }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    businessStore.initialized = true
    businessStore.scopeSupported = true
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })

    const startup = f.load('router/startup')
    const first = startup.bootstrapSession(true, false)
    await delay(5)
    // 第一次仍在等 getUserInfo，第二次抢先启动并立刻完成：必须共享同一基线，绝不覆盖 other-tab。
    const second = startup.bootstrapSession(true, false)
    assert.equal(await second, false)
    userWait1.resolve()
    assert.equal(await first, false)
    assert.equal(preflightCalls, 0)
    assert.equal(f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab')
  }

  // 2. sessionStorage 配额溢出时，saveLoginTargetBaseline 回退到 window.name；若两者均不可写则返回 false 并走项目入口保守降级。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/', realStartup: true, realDefaultEntry: true })
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'quota-tok', domain: 'abc', apiUrl: '/api' })
    const access = f.load('utils/application-access')
    const baseline = access.captureProjectStorageTokens()
    f.window.sessionStorage.setItem = () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') }
    f.window.name = ''
    assert.equal(access.saveLoginTargetBaseline('quota-tok', baseline), true)
    assert.ok(f.window.name.startsWith('__jetlinks_login_target_baseline__:'))
    // 模拟跨文档重载：仅清空内存基线后仍能从 window.name 一次性恢复。
    const consumed = access.consumeLoginTargetBaseline('quota-tok')
    assert.ok(consumed instanceof Map)
    assert.equal(f.window.name, '')
    assert.equal(access.hasProjectStorageTokenChanged(consumed, 'app-1', 'other-tab'), true)

    // 两者均不可写（window.name 被第三方占用）：返回 false，并把当前会话基线标为 untrusted。
    f.window.name = 'third-party-window-name'
    assert.equal(access.saveLoginTargetBaseline('quota-tok-2', baseline), false)
    assert.equal(f.window.name, 'third-party-window-name')
    assert.equal(access.resolveSessionTargetBaseline('quota-tok-2'), 'untrusted')
    assert.equal(access.hasProjectStorageTokenChanged('untrusted', 'app-1', 'other-tab'), true)
  }
})

test('contact dialog confirm cancels identity confirm and refresh before transport on session switch, and private /iot/ never misidentifies iot as legacy app ID', async t => {
  // 1. 联系方式确认绑定：提交后、Axios 请求拦截器运行前切换为 token-B，_confirm / _me / PUT 均不得到达传输层。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/account/center` })
    f.utils.setToken('token-A')
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push({ method: config.method, url: config.url, token: config.headers?.[tokenKey] })
      return success(config, config.url === '/user/identity/_me' ? [] : true)
    }
    f.dependencies['ant-design-vue'] = {
      ...f.dependencies['ant-design-vue'],
      Form: { useForm: () => ({ validate: async () => {}, validateInfos: {} }) },
    }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.user.userInfo = { id: 'user-A', email: 'old@example.com' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'
    f.user.getUserInfo = async () => {}

    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const dialog = scopeEffect.run(() => f.load('views/account/center/components/ContactDialog/useContactDialog').useContactDialog('email', Vue.ref('ready')))
    dialog.contactForm.email = 'new@example.com'
    dialog.validation.value = { requestId: 'req-1', token: 'v-tok', identity: 'new@example.com', context: {} }
    dialog.code.value = '123456'
    assert.equal(dialog.canConfirm.value, true)
    const pending = dialog.confirm()
    // 提交后、Axios 请求拦截器实际执行前切换会话为 token-B。
    f.utils.setToken('token-B')
    assert.equal(await pending, false)
    assert.deepEqual(sent, [])
  }

  // 2. 私有化安装目录 /iot/ 及 /iot/index.html 即使应用名单含同名 iot 应用，也不得误识别为旧单段应用并改写地址。
  {
    for (const scope of ['auto', 'project']) {
      for (const href of ['http://localhost:9201/iot/#/overview', 'http://localhost:9201/iot/index.html#/overview']) {
        const f = fixture(t, { environment: '', scope, base: '/iot/', href })
        f.utils.setToken('priv-tok')
        assert.equal(f.load('utils/project-runtime').getLegacyApplicationPathCode(), '', `${scope}:${href}`)
        f.dependencies['@jetlinks-web-core/api/application'] = {
          getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'iot', name: 'IoT App' }] }),
        }
        f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => ({ requestedScope: false }) }
        f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => ({ isSuperAdmin: false, userInfo: {}, availableOrganizations: [] }) }
        f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
        Pinia.setActivePinia(f.pinia)
        const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
        await businessStore.initialize()
        assert.deepEqual(f.navigations, [], `${scope}:${href}`)
        assert.equal(businessStore.menuApplicationId, undefined, `${scope}:${href}`)
      }
    }
  }
})

test('private deployment stale project menu failure or late 401 never overrides active app route, clears token, or triggers relogin', async t => {
  for (const scope of ['auto', 'project']) {
    for (const tokenRefresh of [false, true]) {
      for (const failureKind of ['error', '401']) {
        const label = `private-${scope}-refresh-${tokenRefresh}-${failureKind}`
        const prevGlobals = { ref: globalThis.ref, computed: globalThis.computed }
        Object.assign(globalThis, { ref: Vue.ref, computed: Vue.computed })
        const f = fixture(t, {
          environment: '',
          scope,
          base: '/iot/',
          href: 'http://localhost:9201/iot/#/',
          realStartup: true,
          realDefaultEntry: true,
          tokenRefresh,
        })
        f.utils.setToken('priv-active-tok')
        let reconnectCalls = 0
        f.packageApi.initAxios({}, {
          handleReconnect: async () => { reconnectCalls += 1; return true },
        })
        const projectMenuDeferred = deferred()
        const queriedScopes = []
        let errorNotifications = 0
        f.dependencies['ant-design-vue'].notification = { error: () => { errorNotifications += 1 } }
        f.dependencies['@jetlinks-web/core'].getInstance().defaults.adapter = async config => {
          if (config.url === '/menu/user-own/tree') {
            const scopeHeader = config.headers?.['X-Asset-Scope']
            queriedScopes.push(scopeHeader || false)
            if (!scopeHeader) {
              return projectMenuDeferred.promise.then(mode => {
                if (mode === '401') return Promise.reject(unauthorized(config))
                return Promise.reject(new Error('stale project menu 500'))
              })
            }
            return success(config, [{
              id: 'm-app', code: 'app-home', name: 'AppHome', url: '/app-home',
              component: { template: '<div />' },
              options: { show: true }, buttons: [],
            }])
          }
          return success(config)
        }
        f.dependencies['lodash-es'] = { ...f.dependencies['lodash-es'], cloneDeep: v => JSON.parse(JSON.stringify(v)) }
        f.dependencies['@jetlinks-web/hooks'] = { setParamsValue() {} }
        f.dependencies['@jetlinks-web-core/utils/menuLocale'] = {
          getMenuLocaleText: (item, field) => item[field],
          retainMenuSourceLabels: meta => meta ?? {},
          getMenuSourceTexts: () => new Set(),
        }
        f.dependencies['@jetlinks-web-core/utils/modules'] = { getModulesMenu: () => [] }
        f.stubs[resolve(root, 'src/utils/modules.ts')] = { getModulesMenu: () => [] }
        f.stubs[resolve(root, 'src/utils/menuLocale.ts')] = f.dependencies['@jetlinks-web-core/utils/menuLocale']
        f.stubs[resolve(root, 'src/store/menuFilters.ts')] = { applyModuleMenuFilters: async menus => menus }
        f.dependencies['@jetlinks-web-core/utils'] = {
          ...f.load('utils/menu'),
          ...f.load('utils/project-runtime'),
          ...f.load('utils/request-context'),
          ...f.load('utils/project-storage'),
          ...f.load('utils/application-scope'),
          modules: () => ({}),
          routerFallback() {},
        }
        f.dependencies['@jetlinks-web-core/router/globModules'] = {
          collectCoreRouteOverrides: () => [],
          getGlobModules: () => ({}),
        }
        f.dependencies['@jetlinks-web-core/router/extraMenu'] = { getExtraRouters: () => ({}) }
        f.dependencies['@jetlinks-web-core/locales/translation/languages'] = { builtInLanguage: ['zh'], DEFAULT_LANGUAGE: 'zh' }
        const authMock = { setPermissionsAll() {}, hasOnlyApplicationRoles: async () => false, cleanPermission() {}, init() {} }
        const appMock = { appList: ['loaded'], init() {} }
        const systemMock = { language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }
        f.stubs[resolve(root, 'src/store/auth.ts')] = { useAuthStore: () => authMock }
        f.stubs[resolve(root, 'src/store/application.ts')] = { useApplication: () => appMock }
        f.stubs[resolve(root, 'src/store/system.ts')] = { useSystemStore: () => systemMock }
        f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
        f.router.addRoute({ name: 'Forbidden', path: '/403', component: {} })
        Pinia.setActivePinia(f.pinia)
        const menuStore = f.load('store/menu').useMenuStore(f.pinia)
        const businessStore = { menuApplicationId: undefined, initialized: true, scopeSupported: true, applications: [], init() {} }
        Object.assign(f.dependencies['@jetlinks-web-core/store'], {
          useAuthStore: () => authMock,
          useApplication: () => appMock,
          useSystemStore: () => systemMock,
          useMenuStore: () => menuStore,
          useBusinessApplicationStore: () => businessStore,
        })
        f.dependencies['@jetlinks-web-core/store/menu'] = { useMenuStore: () => menuStore }

        // 1. 项目路由导航先启动并挂起在项目菜单请求上。
        const staleNav = f.router.push('/overview').catch(() => {})
        await delay(10)
        assert.deepEqual(queriedScopes, [false], label)

        // 2. 同文档切换至应用 app-1：重置 menuStore（中止旧项目请求信号）并进入 /app-home?applicationScope=app-1。
        businessStore.menuApplicationId = 'app-1'
        menuStore.init()
        f.setLocation('http://localhost:9201/iot/#/?applicationScope=app-1')
        await f.router.push('/?applicationScope=app-1').catch(() => {})
        await delay(10)
        assert.deepEqual(queriedScopes, [false, 'business_application:app-1'], label)
        assert.equal(menuStore.initialized, true, label)
        assert.equal(f.router.currentRoute.value.path, '/app-home', label)

        // 3. 旧项目菜单请求此时迟到失败（500 或 401）：绝不跳 403、不删 token、不弹续登、不弹错误提示。
        projectMenuDeferred.resolve(failureKind)
        await staleNav
        await delay(15)
        assert.equal(f.utils.getToken(), 'priv-active-tok', label)
        assert.equal(reconnectCalls, 0, label)
        assert.equal(errorNotifications, 0, label)
        assert.deepEqual(f.navigations, [], label)
        assert.equal(f.router.currentRoute.value.path, '/app-home', label)

        for (const [key, value] of Object.entries(prevGlobals)) {
          if (value === undefined) delete globalThis[key]
          else globalThis[key] = value
        }
      }
    }
  }
})

test('persisted login target baseline survives refresh during bootstrap, quota fallback skips throwing in application-scope, deferred conflict notifies once, and contact sendCode cancels on session switch', async t => {
  // 1. 首次启动等 getUserInfo 期间刷新页面：sessionStorage 基线未过早删除，新文档仍阻止覆盖 other-tab。
  {
    const sharedSession = memoryStorage()
    const sharedLocal = memoryStorage()
    const setupDoc = () => {
      const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/', realStartup: true, realDefaultEntry: true })
      Object.assign(f.window, { localStorage: sharedLocal, sessionStorage: sharedSession })
      Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: sharedSession })
      return f
    }

    const doc1 = setupDoc()
    doc1.load('utils/project-storage').setProjectStorage('abc', { token: 'refresh-tok', domain: 'abc', apiUrl: '/api' })
    const baseline = doc1.load('utils/application-access').captureProjectStorageTokens()
    assert.equal(doc1.load('utils/application-access').saveLoginTargetBaseline('refresh-tok', baseline), true)
    doc1.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab-refresh', scope: 'app-1' })

    const waitDoc1User = deferred()
    Object.assign(doc1.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => ({ userInfo: {}, isAdmin: false, isCurrentSession: () => true, getUserInfo: () => waitDoc1User.promise }),
      useMenuStore: () => ({ initialized: false }),
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true }),
      useBusinessApplicationStore: () => ({ initialized: true, scopeSupported: true, applications: [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }] }),
      useSystemStore: () => ({ language: 'zh', isSessionInitializedFor: () => true }),
      useApplication: () => ({ appList: ['loaded'] }),
    })
    void doc1.load('router/startup').bootstrapSession(true, false)
    await delay(5)

    // 模拟刷新页面（全新模块实例，复用同一个 sessionStorage/localStorage）。
    const doc2 = setupDoc()
    let preflightCalls = 0
    doc2.dependencies['@jetlinks-web-core/utils/request-context'] = {
      ...doc2.dependencies['@jetlinks-web-core/utils/request-context'],
      getApplicationAccessContext: () => ({ token: 'refresh-tok', apiUrl: '/api', domain: 'abc' }),
    }
    doc2.dependencies['@jetlinks-web-core/api/system/menu'] = {
      preflightBusinessApplicationMenus: async () => { preflightCalls += 1 },
    }
    const menuMock = { initialized: false, requestedScope: false, init() {} }
    const userMock = { userInfo: { id: 'u1', username: 'u1' }, isAdmin: false, isSuperAdmin: false, availableOrganizations: [], isCurrentSession: () => true, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false, init() {} }
    doc2.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    doc2.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    doc2.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(doc2.pinia)
    const businessStore = doc2.load('store/businessApplication').useBusinessApplicationStore(doc2.pinia)
    businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    businessStore.initialized = true
    businessStore.scopeSupported = true
    Object.assign(doc2.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })

    assert.equal(await doc2.load('router/startup').bootstrapSession(true, false), false)
    assert.equal(preflightCalls, 0)
    assert.equal(doc2.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab-refresh')
    waitDoc1User.resolve()
  }

  // 2. sessionStorage 配额耗尽时，显式 applicationScope=__jetlinks_project__ 路由解析与启动不抛异常。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/?applicationScope=__jetlinks_project__', realStartup: true, realDefaultEntry: true })
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'quota-explicit-tok', domain: 'abc', apiUrl: '/api' })
    f.window.sessionStorage.setItem = () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') }
    const appScope = f.load('utils/application-scope')
    assert.equal(appScope.getApplicationScopeFromLocation(f.window.location, f.window.sessionStorage), '__jetlinks_project__')
    assert.deepEqual(f.load('utils/project-runtime').getApplicationRuntimeEntry(), { type: 'project' })
    assert.equal(await f.load('router/default-entry').resolveDefaultApplicationEntry(), 'skipped')
  }

  // 3. 延后名单分支命中目标应用新会话冲突时触发一次明确冲突 warning 提示。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/', realStartup: true, realDefaultEntry: true })
    f.load('utils/project-storage').setProjectStorage('abc', { token: 'src-def-notify', domain: 'abc', apiUrl: '/api' })
    const warnings = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => warnings.push(args)
    const listWait = deferred()
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => {
        await listWait.promise
        return { success: true, result: [{ id: 'app-1', name: 'App 1' }] }
      },
    }
    f.dependencies['@jetlinks-web-core/api/system/menu'] = { preflightBusinessApplicationMenus: async () => {} }
    const menuMock = { initialized: false, requestedScope: false, init() {} }
    const userMock = { userInfo: { id: 'u1', username: 'u1' }, isAdmin: false, isSuperAdmin: false, availableOrganizations: [], isCurrentSession: () => true, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false, init() {} }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })

    assert.equal(await f.load('router/default-entry').enterDefaultApplication(), false)
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab-deferred-notify', scope: 'app-1' })
    listWait.resolve()
    await delay(10)
    assert.equal(f.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab-deferred-notify')
    assert.deepEqual(warnings, [['components.BusinessApplicationSwitcher.sessionConflict', 'warning']])
  }

  // 4. 联系方式发送验证码在 Axios 请求拦截器执行前换号：POST /user/identity/_validation 在传输层前取消。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/account/center` })
    f.utils.setToken('token-A')
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push({ url: config.url, token: config.headers?.[tokenKey] })
      return success(config, { requestId: 'req-1', token: 'v-tok', intervalSeconds: 60 })
    }
    f.dependencies['ant-design-vue'] = {
      ...f.dependencies['ant-design-vue'],
      Form: { useForm: () => ({ validate: async () => {}, validateInfos: {} }) },
    }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.user.userInfo = { id: 'user-A', email: 'old@example.com' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'
    f.user.getUserInfo = async () => {}

    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const dialog = scopeEffect.run(() => f.load('views/account/center/components/ContactDialog/useContactDialog').useContactDialog('email', Vue.ref('ready')))
    dialog.contactForm.email = 'new@example.com'
    assert.equal(dialog.canSendCode.value, true)
    const sending = dialog.sendCode()
    f.utils.setToken('token-B')
    await sending
    assert.deepEqual(sent, [])
  }
})

test('private deployment root legacy single-segment app link preserves applicationScope and X-Asset-Scope across auto/project and tokenRefresh', async t => {
  for (const scope of ['auto', 'project']) {
    for (const tokenRefresh of [false, true]) {
      const label = `private-root-${scope}-refresh-${tokenRefresh}`
      // 1. 先验证根路径不带 applicationScope 时，auto 模式维持原有非项目运行态语义。
      {
        const plain = fixture(t, { environment: '', scope, base: '/', href: 'http://localhost:9201/#/overview', tokenRefresh })
        assert.equal(plain.load('utils/project-runtime').isProjectRuntime(), scope === 'project', `${label}:plain`)
      }

      // 2. 访问旧单段链接 /alpha/#/overview，且项目菜单已开始加载：重定向到 /#/overview?applicationScope=alpha。
      let redirectedHref = ''
      {
        const legacy = fixture(t, { environment: '', scope, base: '/', href: 'http://localhost:9201/alpha/#/overview', tokenRefresh })
        legacy.utils.setToken('priv-tok')
        legacy.dependencies['@jetlinks-web-core/api/application'] = {
          getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'alpha', name: 'Alpha App' }] }),
        }
        legacy.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => ({ requestedScope: false }) }
        legacy.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => ({ isSuperAdmin: false, userInfo: {}, availableOrganizations: [] }) }
        legacy.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
        Pinia.setActivePinia(legacy.pinia)
        const businessStore = legacy.load('store/businessApplication').useBusinessApplicationStore(legacy.pinia)
        await businessStore.initialize()
        assert.equal(legacy.navigations.length, 1, `${label}:redirect`)
        redirectedHref = new URL(legacy.navigations[0], 'http://localhost:9201').href
        assert.equal(redirectedHref, 'http://localhost:9201/#/overview?applicationScope=alpha', `${label}:href`)
      }

      // 3. 在目标文档中加载重定向后的地址：auto/project 均必须识别为 application:alpha 并携带 X-Asset-Scope 请求菜单。
      {
        const target = fixture(t, { environment: '', scope, base: '/', href: redirectedHref, realStartup: true, realDefaultEntry: true, tokenRefresh })
        target.utils.setToken('priv-tok')
        const runtime = target.load('utils/project-runtime')
        assert.equal(runtime.isProjectRuntime(), true, `${label}:isProjectRuntime`)
        assert.deepEqual(runtime.getApplicationRuntimeEntry(), { type: 'application', applicationId: 'alpha', kind: 'business' }, `${label}:entry`)

        const menuHeaders = []
        target.client.defaults.adapter = async config => {
          if (config.url === '/menu/user-own/tree') {
            menuHeaders.push(config.headers?.['X-Asset-Scope'])
            return success(config, [])
          }
          return success(config)
        }
        target.dependencies['@jetlinks-web-core/api/application'] = {
          getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'alpha', name: 'Alpha App' }] }),
        }
        const menuMock = {
          initialized: false,
          requestedScope: undefined,
          async queryMenus(appScope) {
            await target.load('api/system/menu').getOwnMenuThree({ paging: false }, appScope)
            this.initialized = true
            return { applied: true }
          },
          init() {},
        }
        const userMock = { userInfo: { id: 'u1', username: 'u1' }, isAdmin: false, isSuperAdmin: false, availableOrganizations: [], isCurrentSession: () => true, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false, init() {} }
        target.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
        target.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
        target.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
        Pinia.setActivePinia(target.pinia)
        const businessStore = target.load('store/businessApplication').useBusinessApplicationStore(target.pinia)
        Object.assign(target.dependencies['@jetlinks-web-core/store'], {
          useUserStore: () => userMock,
          useMenuStore: () => menuMock,
          useAuthStore: () => ({ hasOnlyApplicationRoles: async () => false, cleanPermission() {}, init() {} }),
          useBusinessApplicationStore: () => businessStore,
          useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
          useApplication: () => ({ appList: ['loaded'], init() {} }),
        })

        const startup = target.load('router/startup')
        assert.equal(await startup.bootstrapSession(true, false), false, `${label}:bootstrap`)
        await startup.ensureMenuRoutes({ hasRoute: () => true, addRoute() {} }, false)
        assert.deepEqual(menuHeaders, ['business_application:alpha'], `${label}:menuHeader`)
      }
    }
  }
})

test('expired login target baseline (>TTL) degrades conservatively to untrusted across sessionStorage and window.name, and cross-document ready list notifies conflict once', async t => {
  // 1. 超过 2 分钟 TTL 后刷新（sessionStorage 与 window.name 两种通道）：均降级为 untrusted，绝不覆盖 other-tab。
  for (const channel of ['sessionStorage', 'window.name']) {
    const sharedSession = memoryStorage()
    const sharedLocal = memoryStorage()
    let sharedWindowName = ''
    let fakeNow = 1_700_000_000_000
    t.mock.method(Date, 'now', () => fakeNow)

    const setupDoc = (quotaFull = false) => {
      const f = fixture(t, { environment: 'saas', scope: 'project', href: 'http://localhost:9201/abc/#/', realStartup: true, realDefaultEntry: true })
      const sessionProxy = quotaFull
        ? {
          getItem: k => sharedSession.getItem(k),
          removeItem: k => sharedSession.removeItem(k),
          clear: () => sharedSession.clear(),
          setItem: () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') },
        }
        : sharedSession
      Object.defineProperty(f.window, 'name', {
        configurable: true,
        get: () => sharedWindowName,
        set: v => { sharedWindowName = String(v) },
      })
      Object.assign(f.window, { localStorage: sharedLocal, sessionStorage: sessionProxy })
      Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: sessionProxy })
      return f
    }

    const doc1 = setupDoc(channel === 'window.name')
    doc1.load('utils/project-storage').setProjectStorage('abc', { token: 'ttl-source', domain: 'abc', apiUrl: '/api' })
    const baseline = doc1.load('utils/application-access').captureProjectStorageTokens()
    assert.equal(doc1.load('utils/application-access').saveLoginTargetBaseline('ttl-source', baseline), true, channel)

    // 另一标签页在 121 秒后建立目标应用新会话，随后刷新页面。
    fakeNow += 121_000
    doc1.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab-after-ttl', scope: 'app-1' })

    // 连续刷新两次，均必须保持保守降级且不覆盖 other-tab-after-ttl。
    for (const reloadPass of [1, 2]) {
      const doc = setupDoc(channel === 'window.name')
      let preflightCalls = 0
      const warnings = []
      doc.dependencies['@jetlinks-web/utils'].onlyMessage = (msg, type) => warnings.push([msg, type])
      doc.dependencies['@jetlinks-web-core/api/system/menu'] = { preflightBusinessApplicationMenus: async () => { preflightCalls += 1 } }
      const menuMock = { initialized: false, requestedScope: false, init() {} }
      const userMock = { userInfo: { id: 'u1', username: 'u1' }, isAdmin: false, isSuperAdmin: false, availableOrganizations: [], isCurrentSession: () => true, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false, init() {} }
      doc.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
      doc.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
      doc.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
      Pinia.setActivePinia(doc.pinia)
      const businessStore = doc.load('store/businessApplication').useBusinessApplicationStore(doc.pinia)
      businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
      businessStore.initialized = true
      businessStore.scopeSupported = true
      Object.assign(doc.dependencies['@jetlinks-web-core/store'], {
        useUserStore: () => userMock,
        useMenuStore: () => menuMock,
        useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
        useBusinessApplicationStore: () => businessStore,
        useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
        useApplication: () => ({ appList: ['loaded'], init() {} }),
      })

      assert.equal(await doc.load('router/startup').bootstrapSession(true, false), false, `${channel}:reload-${reloadPass}`)
      assert.equal(preflightCalls, 0, `${channel}:reload-${reloadPass}`)
      assert.equal(doc.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab-after-ttl', `${channel}:reload-${reloadPass}`)
      assert.deepEqual(warnings, [['components.BusinessApplicationSwitcher.sessionConflict', 'warning']], `${channel}:reload-${reloadPass}`)
      // 同一文档二次启动不得重复弹冲突提示。
      assert.equal(await doc.load('router/startup').bootstrapSession(true, false), false, `${channel}:reload-${reloadPass}:dedup`)
      assert.equal(warnings.length, 1, `${channel}:reload-${reloadPass}:dedup`)
    }
  }
})

test('sessionStorage quota exhaustion never blocks login redirect, jumpLogin, or permanently locks login-transition', async t => {
  // 1. 私有化 /iot/#/login?redirect=%2Foverview 在 sessionStorage.setItem 抛 QuotaExceededError 时仍正常登录并跳转。
  for (const scope of ['auto', 'project']) {
    for (const tokenRefresh of [false, true]) {
      const label = `quota-login-${scope}-refresh-${tokenRefresh}`
      const f = fixture(t, {
        environment: '',
        scope,
        base: '/iot/',
        href: 'http://localhost:9201/iot/#/login?redirect=%2Foverview',
        tokenRefresh,
      })
      f.window.sessionStorage.setItem = () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') }
      f.dependencies['vue-router'] = {
        ...f.dependencies['vue-router'],
        useRoute: () => ({ query: { redirect: '/overview' }, params: {} }),
        useRouter: () => ({ hasRoute: () => false }),
      }
      f.dependencies['@jetlinks-web-core/api/login'] = { getInitSet: async () => ({ success: true, result: true }) }
      Object.assign(f.dependencies['@jetlinks-web-core/store'], {
        useUserStore: () => ({ userInfo: { id: 'u1' }, isAdmin: false, init() {}, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false }),
        useMenuStore: () => ({ init() {} }),
        useAuthStore: () => ({ init() {} }),
        useBusinessApplicationStore: () => ({ init() {} }),
      })

      const { handleLoginSuccess } = f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
      assert.equal(await handleLoginSuccess('quota-priv-tok'), true, label)
      assert.equal(f.utils.getToken(), 'quota-priv-tok', label)
      assert.deepEqual(f.navigations, ['/iot/#/overview'], label)
    }
  }

  // 2. 会话失效 jumpLogin 时 sessionStorage.setItem 抛 QuotaExceededError：仍清理凭证并跳登录页，且不锁死后续主动退出。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/overview' })
    f.utils.setToken('expired-quota-tok')
    f.window.sessionStorage.setItem = () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') }
    f.navigation.jumpLogin({ expiredToken: 'expired-quota-tok' })
    await delay(10)
    assert.equal(f.utils.getToken(), null)
    assert.equal(f.navigations.length, 1)
    assert.ok(f.navigations[0].startsWith('http://localhost:9201/iot/#/login?redirect='))

    // 模拟协调器回调意外抛错时，navigationStarted 必须释放，避免锁死后续退出导航。
    const transition = f.load('router/login-transition')
    transition.completeLoginNavigation()
    let calls = 0
    transition.requestLoginNavigation('session-expired', () => {
      calls += 1
      throw new Error('simulated navigation error')
    })
    await delay(15)
    assert.equal(calls, 1)
    transition.requestLoginNavigation('logout', () => { calls += 1 })
    await delay(15)
    assert.equal(calls, 2)
  }
})

test('non-popup SSO binding late login response never overwrites newer root or project sessions', async t => {
  const f = fixture(t, {
    environment: 'saas',
    scope: 'project',
    href: 'http://localhost:9201/#/account/center/bind?code=bc-1&pCode=alpha&redirect=http%3A%2F%2Flocalhost%3A9201%2Falpha%2F%23%2Foverview',
  })
  const replaces = []
  let closed = 0
  f.window.location.replace = url => { replaces.push(url) }
  f.window.close = () => { closed += 1 }

  const authLoginWait = deferred()
  f.dependencies['vue-router'] = {
    ...f.dependencies['vue-router'],
    useRoute: () => ({
      fullPath: '/account/center/bind?code=bc-1&pCode=alpha&redirect=http%3A%2F%2Flocalhost%3A9201%2Falpha%2F%23%2Foverview',
      query: { code: 'bc-1', pCode: 'alpha', redirect: 'http://localhost:9201/alpha/#/overview' },
      params: {},
    }),
  }
  f.dependencies['@jetlinks-web/utils'] = { ...f.dependencies['@jetlinks-web/utils'], encrypt: v => v }
  f.dependencies['@jetlinks-web-core/api/login'] = {
    encryptionConfig: async () => ({ result: { encrypt: { enabled: false } } }),
    captchaConfig: async () => ({ result: { enabled: false } }),
    codeUrl: async () => ({ result: {} }),
    userDetail: async () => ({ result: undefined }),
    authLogin: async () => authLoginWait.promise,
  }
  f.dependencies['@jetlinks-web-core/api/system/bind'] = {
    applicationInfo: async () => ({ result: { applicationName: 'ThirdApp' } }),
    bindAccount: async () => ({ result: true }),
  }

  const scopeEffect = Vue.effectScope()
  t.after(() => scopeEffect.stop())
  const binding = scopeEffect.run(() => f.load('views/account/center/bind/useBinding').useBinding())
  await delay(10)
  assert.equal(binding.usePassword.value, true)
  assert.equal(binding.ready.value, true)
  binding.form.username = 'alice'
  binding.form.password = 'secret'

  const submitting = binding.submit()
  await delay(5)
  // 绑定登录在途时，另一标签页建立新的根会话与目标项目会话。
  f.utils.LocalStore.set(tokenKey, 'root-newer-session')
  f.load('utils/project-storage').setProjectStorage('alpha', { token: 'proj-newer-session', domain: 'alpha', apiUrl: '/api' })

  authLoginWait.resolve({ result: { token: 'stale-bind-token' } })
  await submitting
  assert.equal(f.utils.LocalStore.get(tokenKey), 'root-newer-session')
  assert.equal(f.load('utils/project-storage').getProjectStorage('alpha')?.token, 'proj-newer-session')
  assert.deepEqual(replaces, [])
  assert.equal(closed, 0)
})

test('personal center third-party SSO unbind and personal token save/delete cancel before transport on session switch', async t => {
  // 1. 第三方账号解绑（私有化与 SaaS）：调用后、Axios 请求拦截器运行前切换为 token-B，请求不得到达传输层。
  for (const mode of [
    { name: 'private', environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/account/center' },
    { name: 'saas', environment: 'saas', scope: 'project', base: '/', href: `http://localhost:9201/${projectCode}/#/account/center` },
  ]) {
    const f = fixture(t, mode)
    f.utils.setToken('token-A')
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push({ method: config.method, url: config.url, token: config.headers?.[tokenKey] })
      return success(config, [])
    }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.dependencies['@jetlinks-web-core/assets/notice'] = { DingTalk: '', WeixinCorp: '' }
    f.dependencies['@jetlinks-web-core/assets/apply'] = { InternalStandalone: '', ThirdParty: '' }
    f.user.userInfo = { id: 'user-A' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'

    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const ssoBindings = scopeEffect.run(() => f.load('views/account/center/components/BindThirdAccount/useSsoBindings').useSsoBindings())
    const pending = ssoBindings.unbind('app-sso-1')
    f.utils.setToken('token-B')
    await pending
    assert.deepEqual(sent, [], `${mode.name}:unbind`)
  }

  // 2. 个人令牌新增/编辑/重置（异步表单校验期间换号）与删除（拦截器前换号）：均不得到达传输层。
  {
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/account/center` })
    f.utils.setToken('token-A')
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push({ method: config.method, url: config.url, token: config.headers?.[tokenKey] })
      return success(config, { accessToken: 'tok-x' })
    }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.dependencies.dayjs = Object.assign((...args) => ({
      add: () => ({ valueOf: () => Date.now() + 86400000 }),
      valueOf: () => Date.now(),
      diff: () => 30,
      isSame: () => false,
    }), { isDayjs: () => false })
    f.dependencies['@jetlinks-web/hooks'] = {
      useRequest: () => ({ reload: async () => {}, loading: Vue.ref(false) }),
    }
    f.user.userInfo = { id: 'user-A' }
    f.user.isCurrentSession = () => f.utils.getToken() === 'token-A'

    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    for (const mode of ['add', 'edit', 'regenerate']) {
      f.utils.setToken('token-A')
      const validateWait = deferred()
      const props = Vue.reactive({
        visible: true,
        mode,
        token: mode === 'add' ? null : { id: 'tk-1', name: 'Old', expires: -1, scope: { permissions: [{ id: 'device', actions: ['query'] }] } },
      })
      const dialog = scopeEffect.run(() => f.load('views/account/center/components/PersonalToken/components/useTokenDialog').useTokenDialog(props, () => {}))
      dialog.formRef.value = { validate: () => validateWait.promise, clearValidate() {} }
      dialog.permissionsReady.value = true
      dialog.formData.value.name = 'My Token'
      dialog.formData.value.expires = -1
      dialog.formData.value.scope.permissions = [{ id: 'device', actions: ['query'] }]
      const pendingSave = dialog.handleOk(true)
      f.utils.setToken('token-B')
      validateWait.resolve()
      await pendingSave
      assert.deepEqual(sent, [], `token:${mode}`)
    }

    // 删除个人令牌：拦截器执行前切换为 token-B，DELETE 请求取消。
    f.utils.setToken('token-A')
    const tokens = scopeEffect.run(() => f.load('views/account/center/components/PersonalToken/usePersonalToken').usePersonalToken())
    const pendingDelete = tokens.handleDelete({ id: 'tk-1', name: 'Old' })
    f.utils.setToken('token-B')
    await pendingDelete
    assert.deepEqual(sent, [], 'token:delete')
  }
})

test('cross-document active logout protects independent root account under quota exhaustion and private /iot/index.html -> /iot/ new tab session', async t => {
  // 1. SaaS 项目直连退出到根登录页，sessionStorage 配额耗尽（分别测试 window.name 可用与被第三方占用两种场景）：
  // 跨文档新实例落地根登录页后，绝不能误删独立的云平台根账号凭证。
  for (const windowNameOccupied of [false, true]) {
    const sharedLocal = memoryStorage()
    const sharedSession = memoryStorage()
    let sharedWindowName = windowNameOccupied ? 'third-party-owner' : ''
    const createDoc = (href) => {
      const f = fixture(t, { environment: 'saas', scope: 'auto', href })
      const quotaSession = {
        getItem: k => sharedSession.getItem(k),
        removeItem: k => sharedSession.removeItem(k),
        clear: () => sharedSession.clear(),
        setItem: () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') },
      }
      Object.defineProperty(f.window, 'name', {
        configurable: true,
        get: () => sharedWindowName,
        set: v => { sharedWindowName = String(v) },
      })
      Object.assign(f.window, { localStorage: sharedLocal, sessionStorage: quotaSession })
      Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: quotaSession })
      return f
    }

    const sourceDoc = createDoc(`http://localhost:9201/${projectCode}/#/overview`)
    sharedLocal.setItem(tokenKey, 'independent-platform-root')
    sourceDoc.load('utils/project-storage').setProjectStorage(projectCode, { token: 'proj-logout-tok', domain: projectCode, apiUrl: '/api' })
    sourceDoc.navigation.jumpLogin({ reason: 'logout' })
    await delay(10)
    assert.equal(sourceDoc.navigations.length, 1, `occupied=${windowNameOccupied}`)
    assert.equal(sharedLocal.getItem(tokenKey), 'independent-platform-root')

    // 模拟跨文档新实例加载目标登录地址。
    const targetDoc = createDoc(sourceDoc.navigations[0])
    assert.equal(targetDoc.load('router/login-session').consumeLogoutLoginEntry(targetDoc.packageApi.clearVerifyCache), false, `occupied=${windowNameOccupied}`)
    assert.equal(sharedLocal.getItem(tokenKey), 'independent-platform-root', `occupied=${windowNameOccupied}`)
    if (windowNameOccupied) {
      assert.equal(sharedWindowName, 'third-party-owner')
    }
  }

  // 2. 私有化从 /iot/index.html 退出至 /iot/（正常配额与配额耗尽两种情况）：
  // 另一标签页在退出与目标文档启动之间建立的新会话不得被重复删除。
  for (const quotaFull of [false, true]) {
    const sharedLocal = memoryStorage()
    const sharedSession = memoryStorage()
    let sharedWindowName = quotaFull ? 'third-party-private' : ''
    const createPrivDoc = (href) => {
      const f = fixture(t, { environment: '', scope: 'auto', base: '/iot/', href })
      const sessionObj = quotaFull
        ? {
          getItem: k => sharedSession.getItem(k),
          removeItem: k => sharedSession.removeItem(k),
          clear: () => sharedSession.clear(),
          setItem: () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') },
        }
        : sharedSession
      Object.defineProperty(f.window, 'name', {
        configurable: true,
        get: () => sharedWindowName,
        set: v => { sharedWindowName = String(v) },
      })
      Object.assign(f.window, { localStorage: sharedLocal, sessionStorage: sessionObj })
      Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: sessionObj })
      return f
    }

    const sourceDoc = createPrivDoc('http://localhost:9201/iot/index.html#/overview')
    sourceDoc.utils.setToken('old-private-session')
    sourceDoc.navigation.jumpLogin({ reason: 'logout' })
    await delay(10)
    assert.equal(sourceDoc.navigations.length, 1, `quotaFull=${quotaFull}`)
    assert.equal(sourceDoc.utils.getToken(), null, `quotaFull=${quotaFull}`)

    // 另一标签页在目标文档加载前完成新登录。
    sharedLocal.setItem(tokenKey, 'new-tab-private-session')
    const targetDoc = createPrivDoc(sourceDoc.navigations[0])
    assert.equal(targetDoc.load('router/login-session').consumeLogoutLoginEntry(targetDoc.packageApi.clearVerifyCache), false, `quotaFull=${quotaFull}`)
    assert.equal(sharedLocal.getItem(tokenKey), 'new-tab-private-session', `quotaFull=${quotaFull}`)
  }

  // 3. 私有化页面在 # 前携带查询串（如 /iot/?lang=zh#/overview），退出去掉 search 触发浏览器重建文档，
  // 且 sessionStorage 与 window.name 双通道均不可用时，四种部署组合（auto/project × refresh=false/true）均不误删新会话。
  for (const scope of ['auto', 'project']) {
    for (const tokenRefresh of [false, true]) {
      for (const destination of [undefined, 'source-page']) {
        const label = `search-reload-${scope}-refresh-${tokenRefresh}-${destination || 'default'}`
        const sharedLocal = memoryStorage()
        const sharedSession = memoryStorage()
        const createSearchDoc = (href) => {
          const f = fixture(t, { environment: '', scope, base: '/iot/', href, tokenRefresh })
          const quotaSession = {
            getItem: k => sharedSession.getItem(k),
            removeItem: k => sharedSession.removeItem(k),
            clear: () => sharedSession.clear(),
            setItem: () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') },
          }
          Object.assign(f.window, { localStorage: sharedLocal, sessionStorage: quotaSession, name: 'third-party-occupied' })
          Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: quotaSession })
          return f
        }

        const sourceDoc = createSearchDoc('http://localhost:9201/iot/?lang=zh#/overview')
        sharedLocal.setItem(tokenKey, 'old-search-session')
        sourceDoc.navigation.jumpLogin({ reason: 'logout', ...(destination ? { destination } : {}) })
        await delay(10)
        assert.equal(sourceDoc.navigations.length, 1, label)
        assert.equal(sharedLocal.getItem(tokenKey), null, label)

        sharedLocal.setItem(tokenKey, 'new-tab-after-search-logout')
        const targetDoc = createSearchDoc(sourceDoc.navigations[0])
        assert.equal(targetDoc.load('router/login-session').consumeLogoutLoginEntry(targetDoc.packageApi.clearVerifyCache), false, label)
        assert.equal(sharedLocal.getItem(tokenKey), 'new-tab-after-search-logout', label)
      }
    }
  }
})

test('private deployment root legacy single-segment link preserves alpha through login and under sessionStorage quota exhaustion', async t => {
  // 1. 未登录访问 /alpha/#/overview 经登录页登录，名单早于/晚于用户信息返回均保留 applicationScope=alpha。
  for (const scope of ['auto', 'project']) {
    for (const tokenRefresh of [false, true]) {
      for (const listEarly of [true, false]) {
        const label = `legacy-login-${scope}-refresh-${tokenRefresh}-early-${listEarly}`
        const f = fixture(t, {
          environment: '',
          scope,
          base: '/',
          href: 'http://localhost:9201/alpha/#/login?redirect=%2Foverview',
          realStartup: true,
          realDefaultEntry: true,
          tokenRefresh,
        })
        const userWait = deferred()
        const listWait = deferred()
        f.dependencies['vue-router'] = {
          ...f.dependencies['vue-router'],
          useRoute: () => ({ query: { redirect: '/overview' }, params: {} }),
          useRouter: () => ({ hasRoute: () => false }),
        }
        f.dependencies['@jetlinks-web-core/api/login'] = { getInitSet: async () => ({ success: true, result: true }) }
        f.dependencies['@jetlinks-web-core/api/application'] = {
          getMyBusinessApplications: async () => {
            if (!listEarly) await listWait.promise
            return { success: true, result: [{ id: 'alpha', name: 'Alpha App' }] }
          },
        }
        const menuMock = { initialized: false, requestedScope: undefined, init() {} }
        const userMock = {
          userInfo: { id: 'u1', username: 'u1' },
          isAdmin: false,
          isSuperAdmin: false,
          availableOrganizations: [],
          isCurrentSession: () => true,
          init() {},
          getUserInfo: async () => {
            if (listEarly) await userWait.promise
          },
          resolvePlatformAdmin: async () => false,
        }
        f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
        f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
        f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
        Pinia.setActivePinia(f.pinia)
        const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
        Object.assign(f.dependencies['@jetlinks-web-core/store'], {
          useUserStore: () => userMock,
          useMenuStore: () => menuMock,
          useAuthStore: () => ({ hasOnlyApplicationRoles: async () => false, cleanPermission() {}, init() {} }),
          useBusinessApplicationStore: () => businessStore,
          useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
          useApplication: () => ({ appList: ['loaded'], init() {} }),
        })

        const { handleLoginSuccess } = f.load('views/login/hooks/useLoginSuccess').useLoginSuccess()
        const pending = handleLoginSuccess('priv-legacy-tok')
        await delay(5)
        if (listEarly) userWait.resolve()
        else listWait.resolve()
        assert.equal(await pending, true, label)
        assert.deepEqual(f.navigations, ['/#/overview?applicationScope=alpha'], label)
      }
    }
  }

  // 2. 已有登录态访问 /alpha/#/overview，菜单尚未请求且 sessionStorage 配额耗尽：
  // Store 选中 alpha，当前文档菜单请求携带 X-Asset-Scope: business_application:alpha，且同步规范化 URL。
  {
    const f = fixture(t, {
      environment: '',
      scope: 'auto',
      base: '/',
      href: 'http://localhost:9201/alpha/#/overview',
      realStartup: true,
      realDefaultEntry: true,
    })
    f.utils.setToken('priv-quota-alpha')
    f.window.sessionStorage.setItem = () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') }
    const menuHeaders = []
    f.client.defaults.adapter = async config => {
      if (config.url === '/menu/user-own/tree') {
        menuHeaders.push(config.headers?.['X-Asset-Scope'])
        return success(config, [])
      }
      return success(config)
    }
    f.dependencies['@jetlinks-web-core/api/application'] = {
      getMyBusinessApplications: async () => ({ success: true, result: [{ id: 'alpha', name: 'Alpha App' }] }),
    }
    const menuMock = {
      initialized: false,
      requestedScope: undefined,
      async queryMenus(appScope) {
        await f.load('api/system/menu').getOwnMenuThree({ paging: false }, appScope)
        this.initialized = true
        return { applied: true }
      },
      init() {},
    }
    const userMock = { userInfo: { id: 'u1', username: 'u1' }, isAdmin: false, isSuperAdmin: false, availableOrganizations: [], isCurrentSession: () => true, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false, init() {} }
    f.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    f.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    f.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(f.pinia)
    const businessStore = f.load('store/businessApplication').useBusinessApplicationStore(f.pinia)
    Object.assign(f.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => false, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })

    await businessStore.initialize()
    assert.deepEqual(f.load('utils/project-runtime').getApplicationRuntimeEntry(), { type: 'application', applicationId: 'alpha', kind: 'business' })
    assert.deepEqual(f.navigations, ['/#/overview?applicationScope=alpha'])
    await f.load('router/startup').ensureMenuRoutes({ hasRoute: () => true, addRoute() {} }, false)
    assert.deepEqual(menuHeaders, ['business_application:alpha'])
  }
})

test('code login resend uses newest in-memory challenge under quota exhaustion, non-popup binding downgrades when baseline persistence fails, and HomeView cancels on session switch', async t => {
  // 1. 已有旧 sessionStorage.identity，重发验证码成功但 setItem 抛 QuotaExceededError：提交必须使用最新 requestId 与 token。
  {
    const f = fixture(t, { environment: '', scope: 'project', base: '/iot/', href: 'http://localhost:9201/iot/#/login' })
    f.window.sessionStorage.setItem('identity', JSON.stringify({ requestId: 'old-req', token: 'old-tok', context: {} }))
    f.window.sessionStorage.setItem = () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') }
    const confirmed = []
    f.dependencies['@jetlinks-web-core/api/login'] = {
      identityRequest: async () => ({ success: true, result: { requestId: 'new-req', token: 'new-tok', intervalSeconds: 0, context: { v: 2 } } }),
      identityConfirm: async params => { confirmed.push(params); return { success: true, result: { token: 'code-tok' } } },
      codeUrlWithoutProjectContext: async () => ({ result: {} }),
      loginWithoutProjectContext: async () => ({ success: true, result: {} }),
      getLoginConfig: async () => ({ result: {} }),
    }
    f.dependencies['@jetlinks-web/hooks'] = { useRequest: () => ({ data: Vue.ref(''), loading: Vue.ref(false), run: async () => {} }) }
    f.dependencies['@jetlinks-web-core/utils/shared/encrypt'] = { encrypt: v => v }
    f.stubs[resolve(root, 'src/views/login/hooks/useLoginSuccess.ts')] = {
      useLoginSuccess: () => ({ handleLoginSuccess: async () => true }),
    }
    f.dependencies['vue-router'] = { ...f.dependencies['vue-router'], useRoute: () => ({ query: {}, params: {} }), useRouter: () => ({ hasRoute: () => false }) }

    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const login = scopeEffect.run(() => f.load('views/login/hooks/useLogin').useLogin(Vue.ref({})))
    login.formData.type = 'sms'
    login.formData.identity = '13800001111'
    await login.handleSendCode('sms')
    login.formData.code = '654321'
    await login.handleLogin('code')
    assert.equal(confirmed.length, 1)
    assert.equal(confirmed[0].requestId, 'new-req')
    assert.equal(confirmed[0].token, 'new-tok')
  }

  // 2. 非弹窗绑定登录时 sessionStorage 与 window.name 均不可持久化基线：目标地址附加显式项目 Scope，目标文档不覆盖 other-tab。
  {
    const sharedLocal = memoryStorage()
    const sharedSession = memoryStorage()
    const f = fixture(t, {
      environment: 'saas',
      scope: 'project',
      href: 'http://localhost:9201/#/account/center/bind?code=bc-q&pCode=alpha&redirect=http%3A%2F%2Flocalhost%3A9201%2Falpha%2F%23%2Foverview',
    })
    const quotaSession = {
      getItem: k => sharedSession.getItem(k),
      removeItem: k => sharedSession.removeItem(k),
      clear: () => sharedSession.clear(),
      setItem: () => { throw new DOMException('QuotaExceededError', 'QuotaExceededError') },
    }
    Object.assign(f.window, { localStorage: sharedLocal, sessionStorage: quotaSession, name: 'third-party-occupied' })
    Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: quotaSession })

    const entryApi = f.load('views/sso/authorize/entry')
    const parsed = entryApi.readEntry({ code: 'bc-q', pCode: 'alpha', redirect: 'http://localhost:9201/alpha/#/overview' })
    const snapshot = entryApi.captureBindingSessionSnapshot(parsed)
    // 另一标签页在绑定登录期间建立目标应用 app-1 会话。
    f.load('utils/project-storage').setProjectStorage('app-1', { token: 'other-tab-bind-quota', scope: 'app-1' })
    const nextHref = entryApi.finishBinding(parsed, 'new-bind-tok', true, snapshot)
    assert.equal(nextHref, 'http://localhost:9201/alpha/#/overview?applicationScope=__jetlinks_project__')

    // 模拟目标文档启动：由于显式项目 Scope 降级，不得覆盖 app-1 的 other-tab-bind-quota。
    const targetDoc = fixture(t, { environment: 'saas', scope: 'project', href: nextHref, realStartup: true, realDefaultEntry: true })
    Object.assign(targetDoc.window, { localStorage: sharedLocal, sessionStorage: quotaSession, name: 'third-party-occupied' })
    Object.assign(globalThis, { localStorage: sharedLocal, sessionStorage: quotaSession })
    let preflightCalls = 0
    targetDoc.dependencies['@jetlinks-web-core/api/system/menu'] = { preflightBusinessApplicationMenus: async () => { preflightCalls += 1 } }
    const menuMock = { initialized: false, requestedScope: false, init() {} }
    const userMock = { userInfo: { id: 'u1', username: 'u1' }, isAdmin: false, isSuperAdmin: false, availableOrganizations: [], isCurrentSession: () => true, getUserInfo: async () => {}, resolvePlatformAdmin: async () => false, init() {} }
    targetDoc.stubs[resolve(root, 'src/store/menu.ts')] = { useMenuStore: () => menuMock }
    targetDoc.stubs[resolve(root, 'src/store/user.ts')] = { useUserStore: () => userMock }
    targetDoc.stubs[resolve(root, 'src/store/organizationScope.ts')] = { useOrganizationScopeStore: () => ({ syncAvailableOrganizations() {} }) }
    Pinia.setActivePinia(targetDoc.pinia)
    const businessStore = targetDoc.load('store/businessApplication').useBusinessApplicationStore(targetDoc.pinia)
    businessStore.applications = [{ id: 'app-1', name: 'App 1', runtimeType: 'application' }]
    businessStore.initialized = true
    businessStore.scopeSupported = true
    Object.assign(targetDoc.dependencies['@jetlinks-web-core/store'], {
      useUserStore: () => userMock,
      useMenuStore: () => menuMock,
      useAuthStore: () => ({ hasOnlyApplicationRoles: async () => true, cleanPermission() {}, init() {} }),
      useBusinessApplicationStore: () => businessStore,
      useSystemStore: () => ({ language: 'zh', layout: { title: '' }, changeTitle() {}, isSessionInitializedFor: () => true, resetSessionInitialization() {} }),
      useApplication: () => ({ appList: ['loaded'], init() {} }),
    })

    assert.equal(await targetDoc.load('router/startup').bootstrapSession(true, false), false)
    assert.equal(preflightCalls, 0)
    assert.equal(targetDoc.load('utils/project-storage').getProjectStorage('app-1')?.token, 'other-tab-bind-quota')
  }

  // 3. 个人中心 HomeView 首页视图设置在换号后（isCurrentSession=false）点击确认：不发送 PATCH 也不误报成功。
  {
    const prevGlobals = { ref: globalThis.ref, onMounted: globalThis.onMounted, onUnmounted: globalThis.onUnmounted }
    Object.assign(globalThis, { ref: Vue.ref, onMounted: Vue.onMounted, onUnmounted: Vue.onUnmounted })
    const f = fixture(t, { environment: 'saas', scope: 'project', href: `http://localhost:9201/${projectCode}/#/account/center` })
    f.utils.setToken('token-B')
    const sent = []
    const msgs = []
    f.dependencies['@jetlinks-web/utils'].onlyMessage = (...args) => msgs.push(args)
    f.client.defaults.adapter = async config => {
      sent.push({ method: config.method, url: config.url, token: config.headers?.[tokenKey] })
      return success(config, true)
    }
    f.stubs[resolve(root, 'src/api/account/theme.ts')] = { getThemeStyle_api: async () => ({}), saveThemeStyle_api: async () => ({}) }
    f.dependencies['@jetlinks-web-core/components/HomeView/index.vue'] = {}
    f.user.userInfo = { id: 'user-A' }
    f.user.isCurrentSession = () => false

    const sfc = readFileSync(resolve(root, 'src/views/account/center/components/HomeView/index.vue'), 'utf8')
    const { descriptor } = parse(sfc)
    const compiled = compileScript(descriptor, { id: 'home-view-test' })
    const { code } = transformSync(compiled.content, { loader: 'ts', format: 'cjs' })
    const mod = { exports: {} }
    new Function('require', 'module', 'exports', code)(name => {
      if (name in f.dependencies) return f.dependencies[name]
      if (name === '../../sessionGuard') return f.load('views/account/center/sessionGuard')
      if (name.startsWith('@jetlinks-web-core/')) return f.load(name.slice('@jetlinks-web-core/'.length))
      throw new Error(`Unexpected dep: ${name}`)
    }, mod, mod.exports)
    const comp = mod.exports.default
    const scopeEffect = Vue.effectScope()
    t.after(() => scopeEffect.stop())
    const state = scopeEffect.run(() => comp.setup({}, { expose() {}, attrs: {}, slots: {}, emit() {} }))
    state.currentView.value = 'device'
    state.confirm()
    await delay(10)
    assert.deepEqual(sent, [])
    assert.deepEqual(msgs, [])

    for (const [key, value] of Object.entries(prevGlobals)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  }
})
