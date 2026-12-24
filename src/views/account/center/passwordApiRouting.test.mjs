import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { transformSync } from 'esbuild'

const source = readFileSync(new URL('../../../api/account/center.ts', import.meta.url), 'utf8')
const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
const profile = { id: 'self-profile', actions: ['*'] }
const legacy = { id: 'user', actions: ['update-self-pwd'] }
const context = permissions => ({ success: true, result: { permissions } })

function fixture() {
  const user = { userInfo: { id: 'alice' }, isPlatformAdmin: false, isSuperAdmin: false }
  const auth = { permissions: {} }
  const state = { token: 'first', probe: () => context([profile]), queries: [], calls: [] }
  const request = {
    async get(...args) {
      state.queries.push(args)
      return state.probe()
    },
    async put(...args) { state.calls.push(['PUT', ...args]) },
    async post(...args) { state.calls.push(['POST', ...args]) },
  }
  const imports = {
    '@jetlinks-web/core': { request },
    '@jetlinks-web/utils': { getToken: () => state.token },
    '@jetlinks-web-core/store/user': { useUserStore: () => user },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => auth },
    '@jetlinks-web-core/layout/components/noticeListHandler': {},
    './theme': {},
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => imports[name], module, module.exports)
  return { api: module.exports, user, auth, state, imports, request }
}

async function checkRoutes({ api, state }, consoleProfile) {
  const change = { oldPassword: 'old', newPassword: 'new' }
  const reset = { password: 'new' }
  await Promise.all([api.checkOldPassword_api('old'), api.updateMepsd_api(change)])
  await api.resetPassword_api(reset)
  const base = consoleProfile ? '/console/profile/password' : '/user/passwd'
  assert.deepEqual(state.calls.splice(0), [
    ['POST', consoleProfile ? `${base}/_validate` : '/user/me/password/_validate', 'old', { headers: { 'Content-Type': 'text/plain' } }],
    ['PUT', base, change],
    ['POST', `${base}/_reset`, reset],
  ])
}

test('超级管理员与未挂载 Pinia 的页面不探测权限，沿用用户密码接口', async () => {
  const setup = fixture()
  setup.user.isSuperAdmin = true
  setup.user.isPlatformAdmin = true
  await checkRoutes(setup, false)
  setup.imports['@jetlinks-web-core/store/user'].useUserStore = () => { throw new Error('No active Pinia') }
  await checkRoutes(setup, false)
  assert.equal(setup.state.queries.length, 0)
})

test('非自注册零角色 SaaS 账号即使 isPlatformAdmin 为 true 仍走控制台密码接口', async () => {
  const setup = fixture()
  setup.user.isPlatformAdmin = true
  setup.user.isSuperAdmin = false
  await checkRoutes(setup, true)
  setup.auth.permissions = { user: ['update-self-pwd'] }
  setup.state.probe = () => context([profile, legacy])
  await checkRoutes(setup, false)
  assert.equal(setup.state.queries.length, 2)
})

test('无角色用户共享一次权限探测，非管理员同时拥有旧权限时仍走控制台', async () => {
  const setup = fixture()
  await checkRoutes(setup, true)
  assert.deepEqual(setup.state.queries, [['/authorize/context', {}, { projectContext: false, hiddenError: true }]])
  setup.auth.permissions = { user: ['update-self-pwd'] }
  setup.state.probe = () => context([profile, legacy])
  await checkRoutes(setup, true)
  assert.equal(setup.state.queries.length, 2)
})

test('切换用户、更新令牌和刷新权限后重新判断，不向独立部署发送控制台请求', async () => {
  const setup = fixture()
  await checkRoutes(setup, true)
  setup.user.userInfo.id = 'bob'
  setup.state.probe = () => context([legacy])
  await checkRoutes(setup, false)
  setup.state.token = 'second'
  setup.state.probe = () => context([profile])
  await checkRoutes(setup, true)
  setup.auth.permissions = {}
  setup.state.probe = () => context([])
  await checkRoutes(setup, false)
  assert.equal(setup.state.queries.length, 4)
})

test('探测异常、失败或缺少权限列表时回退，下一次仍可重新探测', async () => {
  const { api, state } = fixture()
  for (const probe of [() => { throw new Error('offline') }, () => ({ ...context([profile]), success: false }), () => context(null)]) {
    state.probe = probe
    await api.updateMepsd_api({})
    assert.equal(state.calls.pop()[1], '/user/passwd')
  }
  state.probe = () => context([profile])
  await api.updateMepsd_api({})
  assert.equal(state.calls.pop()[1], '/console/profile/password')
})

test('旧会话探测晚到时取消原操作，不发送密码或覆盖新会话结果', async () => {
  const { api, state } = fixture()
  const pending = Promise.withResolvers()
  state.probe = () => pending.promise
  const previous = api.resetPassword_api({ password: 'first' })
  state.token = 'second'
  state.probe = () => context([])
  await api.updateMepsd_api({})
  pending.resolve(context([profile]))
  await assert.rejects(previous)
  await api.updateMepsd_api({})
  assert.deepEqual(state.calls, [['PUT', '/user/passwd', {}], ['PUT', '/user/passwd', {}]])
  assert.equal(state.queries.length, 2)
})

test('密码写入失败不向另一套路由重发', async () => {
  const { api, request, state } = fixture()
  request.put = async path => { state.calls.push(path); throw new Error('denied') }
  await assert.rejects(api.updateMepsd_api({}), /denied/)
  assert.deepEqual(state.calls, ['/console/profile/password'])
})
