import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire, Module } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createRenderer, h, nextTick, reactive, ref } from 'vue'

const require = createRequire(import.meta.url)
const entry = fileURLToPath(new URL('./useCenter.ts', import.meta.url))
const noticeUtilsPath = fileURLToPath(new URL('../../../layout/components/noticeUtils.ts', import.meta.url))
const contextKey = '__jetlinksCenterTestContext'
const stubSources = {
  '@jetlinks-web-core/layout/hooks/useProjectSecondaryMenu': 'export const useOptionalProjectSecondaryMenu = () => undefined',
  '@jetlinks-web-core/store/menu': 'export const useMenuStore = () => context.menu',
  '@jetlinks-web-core/store/user': 'export const useUserStore = () => context.user',
  '@jetlinks-web/hooks': 'export const useRouterParams = () => ({ params: context.params })',
  'vue-router': 'export const useRoute = () => context.route; export const useRouter = () => context.router',
  '@jetlinks-web-core/api/login': 'export const queryModal = (...args) => context.queryModal(...args)',
  '@jetlinks-web-core/api/auth': 'export const getMe_api = (...args) => context.getAuthorization(...args)',
  '@jetlinks-web-core/api/account/center': 'export const getSelfIdentities_api = () => context.getIdentities(); export const getSsoBinds_api = () => context.getThirdAccounts(); export const getIdentityProviders_api = () => context.getProviders()',
  '@jetlinks-web-core/locales': "export default { global: { t: (key) => context.language.value + ':' + key } }",
  '@jetlinks-web-core/utils': 'export const isNoCommunity = context.isNoCommunity',
}
const bundle = await build({
  entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'cjs',
  external: ['vue', 'dayjs'],
  plugins: [{
    name: 'center-boundary-fixtures',
    setup(builder) {
      builder.onResolve({ filter: /^@jetlinks-web-core\/layout\/components\/noticeUtils$/ }, () => ({ path: noticeUtilsPath }))
      builder.onResolve({ filter: /^(?:@jetlinks-web|vue-router)/ }, ({ path }) => {
        if (stubSources[path]) return { path, namespace: 'center-fixture' }
      })
      builder.onLoad({ filter: /.*/, namespace: 'center-fixture' }, ({ path }) => ({
        contents: `const context = globalThis.${contextKey};\n${stubSources[path]}`,
      }))
    },
  }],
})

const renderer = createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {},
  parentNode: () => null, nextSibling: () => null,
})
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

// 挂载真实 composable 与 Vue 生命周期，只替换 Store、路由和 API 边界。
const mountCenter = async (t, options = {}) => {
  const calls = { identities: 0, thirdAccounts: 0, support: 0, user: 0, authorization: [] }
  const user = reactive({
    userInfo: {
      id: 'fixture-user', name: '账户测试', username: 'fixture', createTime: 1600000000000,
      telephone: '13800009999', email: 'fallback@example.test',
      roleList: [{ name: '管理员' }], orgList: [{ name: '研发' }], positions: [],
    },
    isApplicationUser: options.application || false,
    tabKey: 'BindThirdAccount', other: { tabKey: 'alarm' }, messageInfo: {}, unreadNoticeCount: options.unreadNoticeCount ?? 0,
    async getUserInfo() {
      calls.user += 1
      await options.loadUser?.(user)
    },
  })
  const context = {
    user, calls, menu: { isTenantWorkspace: !!options.tenant }, isNoCommunity: options.community !== true, language: ref('zh'),
    params: ref(options.params || {}), route: reactive({ query: options.query || {} }),
    async queryModal() { calls.support += 1; return { result: options.identitySupported !== false } },
    async getAuthorization(config) {
      calls.authorization.push(config)
      return options.authorizationRequest?.() || { success: true, result: { user: { id: user.userInfo.id }, dimensions: [] } }
    },
    async getProviders() { return { result: [{ id: 'mobile' }, { id: 'email' }] } },
    async getIdentities() {
      calls.identities += 1
      return options.identitiesRequest?.() || { result: [
        { provider: 'email', identity: 'second@example.test' },
        { provider: 'email', identity: 'primary@example.test', isPrimary: true },
        { provider: 'mobile', identity: '13600003333' },
        { provider: 'mobile', identity: '13900001234', isPrimary: true },
      ] }
    },
    async getThirdAccounts() {
      calls.thirdAccounts += 1
      return options.thirdAccountsRequest?.() || { result: [
        { id: 'supported', name: '第三方登录', bound: true, features: [] },
        { id: 'unsupported', name: '不可重定向', bound: false, features: ['ssoUnsupportedRedirect'] },
      ] }
    },
  }
  context.router = { async replace({ query }) { context.route.query = query } }
  globalThis[contextKey] = context
  const compiled = new Module(entry)
  compiled.filename = entry
  compiled.paths = require.resolve.paths('vue')
  compiled._compile(bundle.outputFiles[0].text, entry)
  delete globalThis[contextKey]
  let center
  const app = renderer.createApp({ setup() { center = compiled.exports.useCenter(); return () => h('div') } })
  app.mount({})
  let mounted = true
  const unmount = () => { if (mounted) { app.unmount(); mounted = false } }
  t.after(unmount)
  await flush()
  return { center, context, user, calls, unmount }
}

test('租户使用身份验证改密，旧链接、临时参数与 Store 均不能打开个人令牌', async t => {
  const { center, context, user } = await mountCenter(t, { tenant: true, query: { tab: 'PersonalToken', organizationId: 'team' } })
  assert.equal(center.profile.value.passwordByIdentity, true)
  assert.deepEqual(center.segments.value.map(item => item.value), ['BasicInfo', 'StationMessage', 'Subscribe'])
  assert.deepEqual(context.route.query, { tab: 'BasicInfo', organizationId: 'team' })
  center.selectContent('Subscribe')
  context.params.value = { tabKey: 'PersonalToken' }
  await flush()
  assert.equal(center.activeKey.value, 'BasicInfo')
  user.tabKey = 'PersonalToken'
  assert.equal(user.tabKey, 'BasicInfo')
})

test('默认基本信息，四个功能入口平铺独立切换并同步未读角标', async t => {
  const { center, user } = await mountCenter(t, { unreadNoticeCount: 3 })
  assert.equal(center.activeKey.value, 'BasicInfo')
  assert.equal(user.tabKey, 'BasicInfo')
  assert.equal(center.profile.value.passwordByIdentity, false)
  assert.equal(center.accountInfoVisible.value, false)
  assert.equal(center.contactVerificationState.value, 'ready')
  assert.deepEqual(center.profile.value.items.map(item => item.key), ['id', 'username', 'roles', 'orgs', 'mobile', 'email', 'createTime'])
  assert.deepEqual(center.segments.value.map(item => item.value), ['BasicInfo', 'PersonalToken', 'StationMessage', 'Subscribe'])
  assert.deepEqual(center.frameworkItems.value.map(item => ({ key: item.key, hasChildren: !!item.children, badge: item.menuBadge?.text })), [
    { key: 'BasicInfo', hasChildren: false, badge: undefined },
    { key: 'PersonalToken', hasChildren: false, badge: undefined },
    { key: 'StationMessage', hasChildren: false, badge: '3' },
    { key: 'Subscribe', hasChildren: false, badge: undefined },
  ])
  user.unreadNoticeCount = 120
  assert.equal(center.frameworkItems.value.find(item => item.key === 'StationMessage')?.menuBadge?.text, '99+')
  user.unreadNoticeCount = 0
  assert.equal(center.frameworkItems.value.find(item => item.key === 'StationMessage')?.menuBadge, undefined)

  center.selectContent('PersonalToken')
  await flush()
  assert.equal(center.activeKey.value, 'PersonalToken')
  center.selectContent('unknown')
  await flush()
  assert.equal(center.activeKey.value, 'BasicInfo')
})

test('角色和组织提示实际缺项，历史职位字段保留但不展示', async t => {
  const { center, user } = await mountCenter(t)
  user.userInfo.roleList = []
  user.userInfo.orgList = []
  user.userInfo.positions = [{ name: '值班员' }]
  const fields = Object.fromEntries(center.profile.value.items.map(item => [item.key, item.value]))
  assert.equal(fields.roles, 'zh:PersonalCenter.unassignedRole')
  assert.equal(fields.orgs, 'zh:PersonalCenter.unassignedOrganization')
  assert.equal(center.profile.value.items.find(item => item.key === 'orgs').label, 'zh:AccountInfo.orgs')
  assert.equal(fields.positions, undefined)
  assert.deepEqual(user.userInfo.positions, [{ name: '值班员' }])
  assert.deepEqual(center.profile.value.items.filter(item => item.unassigned).map(item => item.key), ['roles', 'orgs'])
  user.userInfo.roleList = [{ name: '管理员' }]
  assert.deepEqual(center.profile.value.items.filter(item => item.unassigned).map(item => item.key), ['orgs'])
  user.userInfo.orgList = [{ name: '研发' }]
  assert.deepEqual(center.profile.value.items.filter(item => item.unassigned).map(item => item.key), [])
  user.userInfo.roleList = [{ name: 'zh:PersonalCenter.unassignedRole' }]
  assert.equal(center.profile.value.items.find(item => item.key === 'roles').unassigned, false)
  user.userInfo.orgList = [{ name: '   ' }, null]
  assert.deepEqual(center.profile.value.items.filter(item => item.unassigned).map(item => item.key), ['orgs'])
})

const roleAuthorization = (userId = 'fixture-user', applicationName = '应用A') => ({
  success: true,
  result: {
    user: { id: userId },
    dimensions: [
      { id: 'global', name: '全局管理员', type: 'role' },
      { id: 'app-a', name: applicationName, type: { id: 'business_application' } },
      { id: 'app-b', name: '应用B', type: 'business_application' },
      { id: 'role-a', type: { id: 'role' }, options: { applicationId: 'app-a' } },
      { id: 'role-b', type: 'role', options: { applicationId: 'app-b' } },
      { id: 'missing', type: 'role', options: { applicationId: 'unavailable-app' } },
      { id: 'extra', name: '额外角色', type: 'role', options: { applicationId: 'app-a' } },
    ],
  },
})
const namedRoles = () => [
  { id: 'global', name: '管理员' }, { id: 'role-a', name: '管理员' },
  { id: 'role-b', name: '管理员' }, { id: 'missing', name: '历史角色' },
]
const roleField = center => center.profile.value.items.find(item => item.key === 'roles')

test('个人中心角色摘要和完整标签使用应用名称，保留原角色集合与全局角色名', async t => {
  const { center, user, calls } = await mountCenter(t, {
    loadUser: user => { user.userInfo.roleList = namedRoles() },
    authorizationRequest: () => roleAuthorization(),
  })
  assert.deepEqual(calls.authorization, [{ applicationScope: false, orgScope: false, hiddenError: true }])
  assert.deepEqual(roleField(center).tags, ['管理员', '应用A-管理员', '应用B-管理员', '历史角色'])
  assert.equal(roleField(center).value, '管理员、应用A-管理员、应用B-管理员、历史角色')
  assert.deepEqual(user.userInfo.roleList, namedRoles())
  assert.deepEqual(user.userInfo.orgList, [{ name: '研发' }])
})

test('授权名称查询失败回退角色原名，重试恢复展示且不保留过期前缀', async t => {
  let response = () => roleAuthorization()
  const { center } = await mountCenter(t, {
    loadUser: user => { user.userInfo.roleList = namedRoles() },
    authorizationRequest: () => response(),
  })
  for (const fail of [() => Promise.reject(new Error('unavailable')), () => ({ success: false }), () => ({ result: {} })]) {
    response = fail
    await center.loadAccount()
    assert.equal(center.loadError.value, true)
    assert.deepEqual(roleField(center).tags, namedRoles().map(role => role.name))
    response = () => roleAuthorization()
    await center.loadAccount()
    assert.equal(center.loadError.value, false)
    assert.equal(roleField(center).tags[1], '应用A-管理员')
  }
})

test('账号变化后立即停用旧应用名称，旧账号迟到响应不会补入当前角色', async t => {
  let response = () => roleAuthorization()
  const { center, user } = await mountCenter(t, {
    loadUser: user => { user.userInfo.roleList = namedRoles() },
    authorizationRequest: () => response(),
  })
  const pending = deferred()
  response = () => pending.promise
  const loading = center.loadAccount()
  user.userInfo.id = 'other-user'
  assert.equal(roleField(center).tags[1], '管理员')
  pending.resolve(roleAuthorization())
  await loading
  assert.equal(roleField(center).tags[1], '管理员')
  response = () => roleAuthorization('other-user', '当前应用')
  await center.loadAccount()
  assert.equal(roleField(center).tags[1], '当前应用-管理员')
})

test('新请求优先且卸载后不回填迟到的角色应用名称', async t => {
  let response = () => roleAuthorization()
  const { center, unmount } = await mountCenter(t, {
    loadUser: user => { user.userInfo.roleList = namedRoles() },
    authorizationRequest: () => response(),
  })
  const pending = deferred()
  response = () => pending.promise
  const earlier = center.loadAccount()
  response = () => roleAuthorization('fixture-user', '最新应用')
  await center.loadAccount()
  pending.resolve(roleAuthorization('fixture-user', '过期应用'))
  await earlier
  assert.equal(roleField(center).tags[1], '最新应用-管理员')
  const afterUnmount = deferred()
  response = () => afterUnmount.promise
  const loading = center.loadAccount()
  unmount()
  afterUnmount.resolve(roleAuthorization('fixture-user', '卸载后应用'))
  await loading
  assert.equal(roleField(center).tags[1], '最新应用-管理员')
})

test('路由指定订阅页且慢速用户加载完成后仍保持手动选择', async t => {
  const loaded = deferred()
  const { center } = await mountCenter(t, { params: { tabKey: 'Subscribe' }, loadUser: () => loaded.promise })
  assert.equal(center.activeKey.value, 'Subscribe')
  center.selectContent('PersonalToken')
  loaded.resolve()
  await flush()
  assert.equal(center.activeKey.value, 'PersonalToken')
})

test('历史首页视图和账号信息参数打开辅助入口', async t => {
  const { center, context, user } = await mountCenter(t, { params: { tabKey: 'HomeView' } })
  assert.equal(center.homeViewVisible.value, true)
  user.tabKey = 'StationMessage'
  assert.equal(center.homeViewVisible.value, false)
  context.params.value = { tabKey: 'BindThirdAccount' }
  await flush()
  assert.equal(center.accountInfoVisible.value, false)
  assert.equal(center.activeKey.value, 'BasicInfo')
  assert.equal(center.homeViewVisible.value, false)
  context.params.value = { tabKey: 'PersonalToken' }
  await flush()
  assert.equal(center.accountInfoVisible.value, false)
  assert.equal(center.activeKey.value, 'PersonalToken')
})

test('应用用户无法从历史参数或辅助入口打开首页视图', async t => {
  const { center } = await mountCenter(t, { application: true, params: { tabKey: 'HomeView' } })
  assert.equal(center.homeViewVisible.value, false)
  assert.equal(center.profile.value.canConfigureHome, false)
  center.openHomeView()
  assert.equal(center.homeViewVisible.value, false)
})

test('异步识别到应用用户后关闭首页视图', async t => {
  const loaded = deferred()
  const { center } = await mountCenter(t, {
    params: { tabKey: 'HomeView' },
    loadUser: async user => { await loaded.promise; user.isApplicationUser = true },
  })
  assert.equal(center.homeViewVisible.value, true)
  loaded.resolve()
  await flush()
  assert.equal(center.homeViewVisible.value, false)
})

test('新通知切回消息中心，旧通知不干扰订阅和令牌切换', async t => {
  const { center, context, user } = await mountCenter(t)
  center.selectContent('Subscribe')
  center.openAccountInfo('email-section')
  user.messageInfo = { id: 'notice-1', topicProvider: 'alarm' }
  await flush()
  assert.equal(center.activeKey.value, 'StationMessage')
  assert.equal(center.accountInfoVisible.value, false)
  center.selectContent('PersonalToken')
  await flush()
  assert.equal(center.activeKey.value, 'PersonalToken')
  context.params.value = { row: { id: 'notice-2', topicProvider: 'alarm' }, tabKey: 'StationMessage' }
  await flush()
  assert.equal(center.activeKey.value, 'StationMessage')
})

test('验证返回的联系方式锚点不会被 Store 回声关闭', async t => {
  const { center, context } = await mountCenter(t, { query: { anchor: 'email-section' } })
  assert.equal(center.accountInfoVisible.value, true)
  center.openAccountInfo('phone-section')
  await flush()
  assert.equal(center.accountInfoVisible.value, true)
  assert.equal(center.contactTarget.value, 'phone-section')
})

test('从通知设置打开手机号弹窗时切换到基本信息并保持弹窗打开', async t => {
  const { center, context } = await mountCenter(t, { query: { tab: 'Subscribe' } })
  assert.equal(center.activeKey.value, 'Subscribe')
  center.openAccountInfo('phone-section')
  await flush()
  assert.equal(context.route.query.tab, 'BasicInfo')
  assert.equal(center.activeKey.value, 'BasicInfo')
  assert.equal(center.contactTarget.value, 'phone-section')
  assert.equal(center.accountInfoVisible.value, true)
})

test('主身份优先、无身份服务时回退账户联系方式，并保留接口返回的绑定状态', async t => {
  const { center } = await mountCenter(t)
  assert.equal(center.profile.value.items.find(item => item.key === 'mobile').value, '139****1234')
  assert.equal(center.profile.value.items.find(item => item.key === 'email').value, 'pr****@example.test')
  assert.equal(center.profile.value.items.find(item => item.key === 'email').editTarget, 'email-section')
  assert.deepEqual(center.profile.value.thirdAccounts.map(item => item.key), ['supported', 'unsupported'])
  const fallback = await mountCenter(t, { identitySupported: false })
  assert.equal(fallback.center.contactVerificationState.value, 'unavailable')
  assert.equal(fallback.calls.identities, 0)
  assert.equal(fallback.center.profile.value.items.find(item => item.key === 'mobile').value, '138****9999')
  assert.equal(fallback.center.profile.value.items.find(item => item.key === 'mobile').editTarget, 'phone-section')
  assert.equal(fallback.center.profile.value.items.find(item => item.key === 'email').value, 'fa****@example.test')
  assert.equal(fallback.center.profile.value.items.find(item => item.key === 'email').editTarget, 'email-section')
})

test('未填写邮箱时展示占位，资料刷新后更新脱敏邮箱', async t => {
  const { center, user } = await mountCenter(t, { identitySupported: false })
  user.userInfo.email = ''
  assert.equal(center.profile.value.items.find(item => item.key === 'email').value, 'zh:AccountInfo.unbound')
  user.userInfo.email = 'updated@example.test'
  assert.equal(center.profile.value.items.find(item => item.key === 'email').value, 'up****@example.test')
  user.userInfo.email = 'a@example.test'
  assert.equal(center.profile.value.items.find(item => item.key === 'email').value, 'a****@example.test')
})

test('部分账户加载失败保留可用数据，重试成功后清除错误', async t => {
  let failed = true
  const { center } = await mountCenter(t, {
    thirdAccountsRequest: () => failed ? Promise.reject(new Error('fixture failure')) : { result: [] },
  })
  assert.equal(center.loadError.value, true)
  assert.equal(center.loading.value, false)
  assert.equal(center.profile.value.name, '账户测试')
  assert.equal(center.profile.value.items.find(item => item.key === 'mobile').value, '139****1234')
  failed = false
  await center.loadAccount()
  assert.equal(center.loadError.value, false)
})

test('关闭详细编辑后重新读取绑定，卸载使迟到响应失效', async t => {
  const pending = deferred()
  let delaying = false
  const { center, calls, unmount } = await mountCenter(t, {
    identitiesRequest: () => delaying ? pending.promise : { result: [] },
  })
  center.openAccountInfo()
  center.closeAccountInfo()
  await flush()
  assert.equal(calls.identities, 2)
  delaying = true
  const request = center.loadAccount()
  unmount()
  pending.resolve({ result: [{ provider: 'mobile', identity: '13700006666' }] })
  await request
  assert.equal(center.profile.value.items.find(item => item.key === 'mobile').value, '138****9999')
})

test('社区版保持原账户能力边界，文案跟随语言切换', async t => {
  const { center, calls, context } = await mountCenter(t, { community: true })
  assert.equal(center.profile.value.canEdit, false)
  assert.equal(calls.support, 0)
  assert.equal(calls.thirdAccounts, 0)
  center.openAccountInfo()
  assert.equal(center.accountInfoVisible.value, false)
  assert.equal(center.activeTitle.value, 'zh:PersonalCenter.basic')
  context.language.value = 'en'
  assert.equal(center.activeTitle.value, 'en:PersonalCenter.basic')
})

test('URL 页签优先并支持刷新恢复，旧入口重复导航会覆盖手动选择', async t => {
  const { center, context } = await mountCenter(t, { query: { tab: 'Security' }, params: { tabKey: 'PersonalToken' } })
  assert.equal(center.activeKey.value, 'BasicInfo')
  center.selectContent('Sso')
  await flush()
  assert.equal(context.route.query.tab, 'BasicInfo')
  context.params.value = { tabKey: 'PersonalToken' }
  await flush()
  assert.equal(center.activeKey.value, 'PersonalToken')
  center.selectContent('BasicInfo')
  context.params.value = { tabKey: 'PersonalToken' }
  await flush()
  assert.equal(center.activeKey.value, 'PersonalToken')
  context.route.query = { tab: 'Subscribe' }
  await flush()
  assert.equal(center.activeKey.value, 'Subscribe')
})

test('关闭联系方式编辑清除一次性锚点并保留当前页签', async t => {
  const { center, context } = await mountCenter(t, { query: { anchor: 'email-section', tab: 'BasicInfo' } })
  assert.equal(center.accountInfoVisible.value, true)
  center.closeAccountInfo()
  await flush()
  assert.equal(context.route.query.anchor, undefined)
  assert.equal(context.route.query.tab, 'BasicInfo')
  assert.equal(center.accountInfoVisible.value, false)
})

test('基本信息摘要与单点登录列表一致保留已绑定第三方账号', async t => {
  const { center } = await mountCenter(t, { thirdAccountsRequest: () => ({ result: [
    { id: 'legacy-bound', name: '已绑定账号', provider: 'legacy', bound: true, features: ['ssoUnsupportedRedirect'] },
    { id: 'legacy-unbound', name: '不可用入口', provider: 'legacy', bound: false, features: ['ssoUnsupportedRedirect'] },
    { id: 'oauth', name: '可用入口', provider: 'oauth', bound: false, features: [] },
  ] }) })
  assert.deepEqual(center.profile.value.thirdAccounts.map(item => item.key), ['legacy-bound', 'legacy-unbound', 'oauth'])
})

test('基本信息单点绑定摘要兼容接口直接返回数组', async t => {
  const { center } = await mountCenter(t, { thirdAccountsRequest: () => [
    { id: 'direct', name: '直接返回', provider: 'oauth', bound: true, features: [] },
  ] })
  assert.deepEqual(center.profile.value.thirdAccounts.map(item => item.key), ['direct'])
})

test('旧安全与单点登录 URL 收敛基本信息，验证身份不会被资料联系方式冒充', async t => {
  const { center, context } = await mountCenter(t)
  assert.equal(center.profile.value.contacts.mobile.verified, true)
  assert.equal(center.profile.value.contacts.email.verified, true)
  assert.equal(center.profile.value.contacts.mobile.notificationSeparate, true)
  assert.equal(center.profile.value.contacts.mobile.notificationValue, '138****9999')
  assert.equal(center.profile.value.contacts.email.notificationSeparate, true)
  assert.equal(center.profile.value.contacts.email.notificationValue, 'fa****@example.test')
  center.selectContent('PersonalToken')
  context.route.query = { tab: 'Sso' }
  await flush()
  assert.equal(center.activeKey.value, 'BasicInfo')
  assert.equal(context.route.query.tab, 'BasicInfo')
  const fallback = await mountCenter(t, { identitySupported: false })
  assert.equal(fallback.center.profile.value.contacts.mobile.value, '138****9999')
  assert.equal(fallback.center.profile.value.contacts.mobile.verified, false)
  assert.equal(fallback.center.profile.value.contacts.email.verified, false)
})

test('只有登录身份与通知资料不一致时才提示单独的通知接收地址', async t => {
  const { center, user } = await mountCenter(t, { identitiesRequest: () => ({ result: [
    { provider: 'mobile', identity: '13800009999', isPrimary: true },
    { provider: 'email', identity: 'fallback@example.test', isPrimary: true },
  ] }) })
  assert.equal(center.profile.value.contacts.mobile.notificationSeparate, false)
  assert.equal(center.profile.value.contacts.email.notificationSeparate, false)
  user.userInfo.telephone = ''
  assert.equal(center.profile.value.contacts.mobile.notificationSeparate, true)
  assert.equal(center.profile.value.contacts.mobile.notificationValue, '')
})
