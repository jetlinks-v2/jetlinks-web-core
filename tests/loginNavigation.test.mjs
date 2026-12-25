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
const fixture = (t, { vue = Vue, environment = 'saas', scope = 'auto', base = '/', href = `http://localhost:9201/${projectCode}/#/overview`, realStartup = false, subApp = false, coldStart = false } = {}) => {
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
  const environmentConfig = { VITE_APP_ENVIRONMENT: environment, VITE_APP_RUNTIME_SCOPE: scope, BASE_URL: base }
  const dependencies = {
    vue, pinia: Pinia, axios, rxjs: Rxjs, 'lodash-es': { isFunction, isObject },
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
    'ant-design-vue': { notification: { error() {} } },
    '@jetlinks-web-core/views/verify/index.vue': {},
    '@jetlinks-web-core/utils/consts': { isSubApp: subApp, isCloud: environment === 'cloud', langKey: 'lang', PersonalToken: { value: 'share-fixture' }, PersonalUrlKey: 'personal-token' },
    '@jetlinks-web-core/utils/navigation': {},
    '@jetlinks-web-core/utils/ai-client-tool-request': { isAiClientToolSilentRequest: () => false },
    '@jetlinks-web-core/utils/module-registry': {},
    '@jetlinks-web-core/utils/json/collector': {},
    '@jetlinks-web-core/store/route-loading': { useRouteLoadingStore: () => ({ start(_meta, query, path) { routeLoadingTargets.push({ query: { ...query }, path }) }, finish() { routeLoadingFinishes++ }, finishNavigation() {}, reset() {} }) },
    '@jetlinks-web-core/store/user': { useUserStore: () => user },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => menu },
    '@jetlinks-web-core/store': {
      useUserStore: () => user,
      useSystemStore: () => ({ language: 'zh', isSessionInitializedFor: () => true }),
      useApplication: () => ({ appList: [] }),
      useMenuStore: () => menu,
    },
    '@jetlinks-web-core/layout/components/noticeListHandler': {
      getNoticeDataSource: ([provider]) => provider === 'SystemBulletin' ? bulletinSource : undefined,
    },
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
    [resolve(root, 'src/router/default-entry.ts')]: {
      DefaultApplicationEntryError: class extends Error {},
      enterDefaultApplication: async () => false,
      initializeBusinessApplicationEntry: async () => undefined,
    },
    ...(!realStartup ? {
      [resolve(root, 'src/router/startup.ts')]: {
        resetSessionStores: () => { resets++ }, resetRouteStartupState() {},
        bootstrapSession: async () => { bootstraps++; return false }, ensureMenuRoutes: async () => false,
        ensureSystemBulletinSubscription() {},
      },
    } : {}),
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
    load, dependencies, storage, window, client, bulletinSource, api, verify, packageApi, navigation, navigations, tokensAtNavigation, reloads, utils, pinia, router, user, socketCalls, routeLoadingTargets,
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

for (const [name, path, domain, options, route = '/login'] of [
  ['project', `/${projectCode}/`, projectCode, {}],
  ['trailing slash', `/${projectCode}/`, projectCode, {}, '/login/'],
  ['case-insensitive login', `/${projectCode}/`, projectCode, {}, '/Login'],
  ['first project visit', '/new-project/', 'new-project', {}],
  ['host', '/', undefined, {}],
  ['application', '/app/app-a/', undefined, {}],
  ['private installation', '/iot/', undefined, { environment: '', scope: 'project', base: '/iot/' }],
]) {
  test(`identity login uses only the current entry domain on ${name}`, async t => {
    const f = fixture(t, { ...options, href: `http://localhost:9100${path}#${route}` })
    assert.equal(f.router.resolve(route).name, 'Login')
    f.storage.setItem(`project_${projectCode}`, JSON.stringify({ token: 'old', domain: 'old-project' }))
    f.storage.setItem('project_app-a', JSON.stringify({ token: 'old', domain: 'old-project' }))
    if (domain === projectCode) {
      f.storage.setItem(tokenKey, 'old-root')
      f.storage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'old', token: 'old' }))
    }
    f.client.defaults.headers.common['X-Asset-Scope'] = 'org:previous'
    const sent = []
    f.client.defaults.adapter = async config => { sent.push(config); return success(config, []) }
    await f.api.getIdentityProviders()
    await f.api.loginWithoutProjectContext({ username: 'user' })
    await f.api.identityRequest({ provider: 'email' })
    await f.api.identityConfirm({ provider: 'email' })
    assert.equal(sent.length, 4)
    for (const { headers } of sent) {
      assert.equal(headers.get('X-Tenant-Domain'), domain)
      assert.equal(headers.get('X-Asset-Scope'), undefined)
      assert.equal(headers.get(tokenKey), undefined)
      assert.equal(headers.get('x-verify-key'), undefined)
      assert.equal(headers.get('x-verify-token'), undefined)
    }
    await delay(0)
  })
}

for (const [environment, path, domain] of [
  ['cloud', '/#/login', undefined],
  ['saas', `/${projectCode}/#/login`, projectCode],
  ['saas', `/${projectCode}/#/login/`, projectCode],
]) {
  test(`identity login keeps only the current captcha proof on retry at ${path}`, async t => {
    const previous = globalThis.document
    t.after(() => { globalThis.document = previous })
    const vue = {
      ...Vue,
      createApp: ({ render }) => ({
        use() { return this },
        mount() {
          const { verifyResult, onSuccess } = render().props
          onSuccess({ ...verifyResult, token: 'current-proof' })
        },
        unmount() {},
      }),
    }
    const f = fixture(t, { vue, environment, href: 'http://localhost:9100' + path })
    await f.router.push(f.window.location.hash.slice(1))
    globalThis.document = { createElement: () => ({ remove() {} }), body: { appendChild() {} } }
    f.storage.setItem(tokenKey, 'old-session')
    f.storage.setItem('jetlinks_verify_cache', JSON.stringify({ key: 'old-key', token: 'old-proof' }))
    const sent = []
    f.client.defaults.adapter = async config => {
      sent.push(config.headers.toJSON())
      if (sent.length === 1) {
        throw new axios.AxiosError('verify required', 'ERR_BAD_REQUEST', config, null, {
          config, status: 403, headers: {},
          data: { code: 'verify.required', result: { key: 'current-key', type: 'captcha', disposable: true } },
        })
      }
      return success(config)
    }
    await f.api.identityRequest({ provider: 'email' })
    await f.api.getIdentityProviders()
    assert.deepEqual(sent.map(h => h['x-verify-key']), [undefined, 'current-key', undefined])
    assert.deepEqual(sent.map(h => h['x-verify-token']), [undefined, 'current-proof', undefined])
    for (const headers of sent) {
      assert.equal(headers[tokenKey], undefined)
      assert.equal(headers['X-Tenant-Domain'], domain)
    }
    await delay(0)
  })
}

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
    f.utils.setToken('old-destination-token')
    f.storage.setItem('jetlinks_verify_cache', 'old-verification')
    const login = f.load('router/login-session')
    assert.equal(login.isProjectLoginEntry(), true)
    assert.equal(login.consumeLogoutLoginEntry(f.packageApi.clearVerifyCache), true)
    assert.equal(f.utils.getToken(), undefined)
    assert.equal(f.storage.getItem(tokenKey), 'root-token')
    assert.equal(f.storage.getItem('jetlinks_verify_cache'), null)
  })
}

test('application session expiry preserves its pathname and deep link', async t => {
  const f = fixture(t, { href: 'http://localhost:9201/app/a/#/overview?view=all' })
  f.navigation.jumpLogin()
  await delay(5)
  assert.deepEqual(f.navigations, ['http://localhost:9201/app/a/#/login?redirect=%2Foverview%3Fview%3Dall'])
})
