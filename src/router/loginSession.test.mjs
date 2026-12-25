import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { transformSync } from 'esbuild'
import axios from 'axios'
import * as Vue from 'vue'
import * as VueRouter from 'vue-router'

function load(path, imports, location) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs', define: { 'import.meta.env.DEV': 'false' } })
  const module = { exports: {} }
  new Function('require', 'module', 'window', 'localStorage', code)(name => imports[name] ?? {}, module, { location }, { getItem: () => null })
  return module.exports
}

function fixture(status, onRequest) {
  const state = { token: 'project-token', requests: [], resets: 0, verificationClears: 0, bootstraps: 0, menus: 0 }
  const location = new URL('https://runtime.test/p_hab7ya/#/login')
  const routes = [{ name: 'Login', path: '/login', component: {} }, { path: '/', component: {} }]
  const imports = {
    vue: Vue, 'vue-router': { ...VueRouter, createWebHashHistory: VueRouter.createMemoryHistory },
    '@micro-zoe/micro-app': { router: { setBaseAppRouter() {} } },
    '@jetlinks-web/utils': { getToken: () => state.token, removeToken: () => { state.token = undefined } },
    '@jetlinks-web-core/utils/project-runtime': {
      isCloudTenantRuntime: () => false, isProjectRuntime: () => true, redirectLegacyProjectHash: () => false,
      getApplicationRuntimeEntry: () => ({}), getApplicationIdFromLocation: () => '',
    },
    '@jetlinks-web-core/utils/application-scope': {
      getRouteQueryParam: () => null, preserveApplicationScopeQuery: query => query, isProjectApplicationScope: () => false,
    },
    '@jetlinks-web-core/utils/request-context': {
      getRequestTenantDomain: () => 'p_hab7ya', getRequestBaseApi: () => '/api', stripEdgeRequestHeaders() {},
    },
    '@jetlinks-web-core/utils/api-error-handler': { clearVerifyCacheState: () => state.verificationClears++ },
    '@jetlinks-web-core/store/route-loading': { useRouteLoadingStore: () => ({ start() {}, finishNavigation() {}, reset() {} }) },
    '@jetlinks-web-core/store/user': { useUserStore: () => ({}) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({}) },
    '@jetlinks-web-core/views/login/utils/redirect': { consumeLoginRedirectNavigation() {}, clearLoginRedirect() {} },
    '@jetlinks-web/core': { Request: class {} },
    '@jetlinks-web/constants': { TOKEN_KEY: 'X-Access-Token' },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => undefined },
    './globModules': { collectCoreRouteOverrides: () => [] },
    './coreRoutes': { resolveCoreRoutes: () => ({ routes, tokenFilterPaths: ['/login'], menuFilterPaths: [] }) },
    './types': load('./types.ts', {}),
    './login-navigation': { isActiveLogoutLoginReason: () => false },
    './login-session': { markLogoutEntryConsumed() {}, resetLogoutLoginEntryConsumed() {} },
    '@jetlinks-web-core/utils/application-sso': { clearNonScanRootToken() {} },
    './login-transition': { completeLoginNavigation() {} },
    './startup': {
      resetSessionStores: () => state.resets++, resetRouteStartupState() {}, ensureSystemBulletinSubscription() {},
      async bootstrapSession() { state.bootstraps++; return false },
      async ensureMenuRoutes() { state.menus++; return false },
    },
    axios,
  }
  const adapter = async config => {
    state.requests.push(config)
    await onRequest?.(state)
    if (status !== 200) throw new axios.AxiosError('request failed', undefined, config, undefined, { status })
    return { config, status, data: { success: true, result: { username: 'alice' } } }
  }
  imports['./system/bind'] = load('../api/system/bind.ts', {
    ...imports, axios: { create: options => axios.create({ ...options, adapter }) },
  })
  imports['@jetlinks-web-core/api/login'] = load('../api/login.ts', imports)
  return { router: load('./index.ts', imports, location).default, state }
}

test('项目登录页只静默校验一次，401 清理会话并原地保留登录参数', async () => {
  const { router, state } = fixture(401)
  await router.push('/login?redirect=/overview')
  assert.equal(router.currentRoute.value.fullPath, '/login?redirect=/overview')
  assert.equal(router.currentRoute.value.redirectedFrom, undefined)
  assert.equal(state.requests.length, 1)
  const [request] = state.requests
  assert.equal(axios.getUri(request), '/api/user/detail')
  assert.equal(request.headers.get('X-Tenant-Domain'), 'p_hab7ya')
  assert.equal(request.headers.get('X-Access-Token'), 'project-token')
  assert.ok(request.signal instanceof AbortSignal)
  assert.equal(state.token, undefined)
  assert.equal(state.resets, 1)
  assert.equal(state.verificationClears, 1)
  assert.equal(state.bootstraps, 0)
  assert.equal(state.menus, 0)
})

for (const status of [200, 503]) {
  test(`登录校验返回 ${status} 不清除会话，沿用首页入口`, async () => {
    const { router, state } = fixture(status)
    await router.push('/login')
    assert.equal(state.requests.length, 1)
    assert.equal(router.currentRoute.value.path, '/')
    assert.equal(state.token, 'project-token')
    assert.equal(state.resets, 0)
    assert.equal(state.bootstraps, 1)
  })
}

test('旧请求的 401 不清除刚切换的会话', async () => {
  const { router, state } = fixture(401, state => { state.token = 'new-token' })
  await router.push('/login')
  assert.equal(state.token, 'new-token')
  assert.equal(state.resets, 0)
  assert.equal(state.verificationClears, 0)
})

test('离开登录页后，迟到的校验结果不能重置新导航', async () => {
  const started = Promise.withResolvers()
  const pending = Promise.withResolvers()
  const { router, state } = fixture(401, () => {
    started.resolve()
    return pending.promise
  })
  const login = router.push('/login')
  await started.promise
  await router.push('/')
  pending.resolve()
  await login
  assert.ok(state.requests[0].signal.aborted)
  assert.equal(router.currentRoute.value.path, '/')
  assert.equal(state.token, 'project-token')
  assert.equal(state.resets, 0)
})
