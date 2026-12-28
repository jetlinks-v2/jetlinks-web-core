import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire, Module } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { Subject } from 'rxjs'
import dayjs from 'dayjs'
import { createRenderer, h, nextTick, reactive, ref } from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

const require = createRequire(import.meta.url)
const directory = fileURLToPath(new URL('.', import.meta.url))
const source = [
  "export {useLoginMethods} from './components/LoginMethods/useLoginMethods'",
  "export {usePasswordValidation} from './components/EditPassword/usePasswordValidation'",
  "export {default as EditPassword} from './components/EditPassword/index.vue'",
  "export {usePersonalToken} from './components/PersonalToken/usePersonalToken'",
  "export {useSsoBindings} from './components/BindThirdAccount/useSsoBindings'",
  "export {useNotificationSettings} from './components/Subscribe/useNotificationSettings'",
  "export {useIdentityBinding} from './components/ContactDialog/useIdentityBinding'",
  "export {useBasicProfile} from './components/useBasicProfile'",
  "export {useStationMessage} from './components/StationMessage/useStationMessage'",
  "export {useNotificationRecords} from './components/StationMessage/components/NotificationRecord/useNotificationRecords'",
  "export {buildQueryFilter} from '../../../components/ConditionFilter/utils'",
  "export {tokenStatus,tokenDate,tokenExpiryDays,permissionCount} from './components/PersonalToken/tokenPresentation'",
].join('\n')
const contextKey = '__personalCenterFlowTest'
const stubs = {
  '@jetlinks-web/constants': 'export const BASE_API="/api";export const TOKEN_KEY="X-Access-Token"',
  '@jetlinks-web/core': 'export const request={}',
  '@jetlinks-web-core/assets/notice': 'export const DingTalk="";export const WeixinCorp="";export const Telegram="/assets/telegram.png"',
  '@jetlinks-web-core/assets/apply': 'export const InternalStandalone="";export const ThirdParty=""',
  'vue-i18n': 'export const useI18n=()=>({t:(key,params)=>key==="EditPassword.currentPasswordNotVerified"?`${key}: ${params.reason}`:key,locale:ctx.locale})',
  '@jetlinks-web/utils': 'export const onlyMessage=(...args)=>ctx.messages.push(args);export const randomString=()=>"fixture"',
  'ant-design-vue': 'export const Modal={warning:options=>ctx.passwordWarnings.push(options)}',
  '@jetlinks-web-core/package': 'export const clearVerifyCache=()=>ctx.loginActions.push(["clearVerifyCache"])',
  '@jetlinks-web-core/router': 'export const jumpLogin=(options)=>ctx.loginActions.push(["jumpLogin",options])',
  '@jetlinks-web-core/locales': 'export default {global:{t:key=>key}}',
  '@jetlinks-web-core/hooks/useNotificationConfigNavigation': `import {computed} from 'vue'; export const useNotificationConfigNavigation=(refresh,menuCode='system/MessageNotification/Templates')=>{ctx.refreshNotificationConfiguration=refresh;return {available:computed(()=>ctx.menu.hasMenu(menuCode)),open:(...args)=>{if(ctx.menu.hasMenu(menuCode))ctx.calls.push({method:menuCode.endsWith('/Channels')?'openChannel':'openTemplate',args})}}}`,
  '@jetlinks-web-core/store/menu': 'export const useMenuStore=()=>ctx.menu',
  '@jetlinks-web-core/utils/project-runtime': 'export const getProjectCodeFromLocation=()=>ctx.projectCode;export const getApplicationRuntimeEntry=()=>({applicationId:ctx.applicationId})',
  '@jetlinks-web-core/utils/request-context': 'export const getApplicationAccessContext=()=>ctx.access',
  '@jetlinks-web-core/store/auth': 'export const useAuthStore=()=>({hasPermission:codes=>!ctx.permissions||(Array.isArray(codes)?codes:[codes]).some(ctx.permissions)})',
  '@jetlinks-web-core/layout/hooks/useBasicLayoutVariant': 'export const useBasicLayoutVariant=()=>ctx.layoutVariant',
  '@jetlinks-web-core/api/login': 'export const getIdentityProviders=(...args)=>ctx.request("getIdentityProviders",args)',
  '@jetlinks-web-core/store/user': 'export const useUserStore=()=>ctx.user',
  '@jetlinks-web-core/store': 'export const useSystemStore=()=>({language:"zh"});export const useUserStore=()=>ctx.user',
  '@jetlinks-web/hooks': `import {ref,onMounted} from 'vue';
    export const usePermission=code=>({hasPerm:ref(ctx.permissions ? ctx.permissions(code.value) : true)});
    export const useRouterParams=()=>({params:ctx.params,clear:()=>{ctx.params.value={}}});
    export const useRequest=(request,options)=>{
      const loading=ref(false);
      const reload=async()=>{loading.value=true;try{const response=await request(options.defaultParams);options.onSuccess?.(response)}catch(error){options.onError?.(error)}finally{loading.value=false}};
      onMounted(reload);return {reload,loading};
    }`,
  '@jetlinks-web-core/utils/components-registry': 'export const componentsRegistry={getRegistry:()=>ctx.registeredProviders}',
  '@jetlinks-web-core/layout/components/noticeTextResolver': 'export const resolveNoticeTexts=async records=>records',
  '@jetlinks-web-core/layout/components/noticeListHandler': `
    export const filterSupportedNoticeProviders=async providers=>ctx.filterProviders?ctx.filterProviders(providers):providers;
    export const queryNoticeRecords=(_providers,params)=>ctx.request('getList_api',[params]);
    export const changeNoticeReadState=(_providers,state,ids)=>ctx.request('changeStatus_api',[state,ids]);
    export const getNoticeDataSource=()=>undefined;
    export const useNoticeDataSourceChanges=()=>{};
    export const queryNoticeUnreadSummary=(_providers,params)=>ctx.request('getUnreadSummary_api',[params]);
    export const markNoticeProvidersRead=providers=>ctx.request('changeAllStatus',['_read',providers]);
  `,
  '@jetlinks-web-core/api/account/notificationRecord': ['getList_api','changeStatus_api','changeAllStatus','getUnreadSummary_api'].map(name => 'export const '+name+'=(...args)=>ctx.request('+JSON.stringify(name)+',args)').join('\n'),
  '@jetlinks-web-core/api/account/center': [
    'getCreatedPersonalTokens_api', 'deletePersonalToken_api', 'getPasswordChangeSetting_api', 'getAllNotice', 'getSsoBinds_api', 'unBind_api', 'getSelfIdentities_api', 'requestIdentityValidation_api',
    'confirmIdentityValidation_api', 'unbindIdentity_api', 'updateMeInfo_api', 'checkOldPassword_api', 'validateField_api',
    'updateMepsd_api', 'resetPassword_api',
  ].map(name => 'export const '+name+'=(...args)=>ctx.request('+JSON.stringify(name)+',args)').join('\n') +
    '\nexport const getReceivedNoticeProviders=(...args)=>ctx.request("getAllNotice",args)' +
    '\nexport const getSsoBindingEvents_api=id=>{ctx.calls.push({method:"binding.start",args:[id]});const stream=ctx.newStream();return stream}',
  '@jetlinks-web-core/api/account/notificationSubscription': [
    'getNoticeList_api', 'getIsBindThird', 'save_api', 'getTypeList_api', 'getNotificationChannelDefinitions_api', 'getNotificationNotifierConfigs_api', 'changeSubscriptionState_api',
  ].map(name => 'export const '+name+'=(...args)=>ctx.request('+JSON.stringify(name)+',args)').join('\n') +
    '\nexport const SYSTEM_BULLETIN_PROVIDER="SystemBulletin"',
}
const bundle = await build({
  stdin: { contents: source, resolveDir: directory, loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'cjs', mainFields: ['module', 'main'], external: ['vue', 'dayjs'],
  plugins: [{ name: 'flow-boundaries', setup(builder) {
    builder.onResolve({ filter: /^@jetlinks-web-core\/(?:api\/system\/menu|utils\/application-scope)$/ }, ({ path }) => ({
      path: fileURLToPath(new URL('../../../' + path.replace('@jetlinks-web-core/', '') + '.ts', import.meta.url)),
    }))
    builder.onResolve({ filter: /^@jetlinks-web-core\/layout\/components\/noticeUtils$/ }, () => ({ path: fileURLToPath(new URL('../../../layout/components/noticeUtils.ts', import.meta.url)) }))
    builder.onResolve({ filter: /^@jetlinks-web-core\/components\/ConditionFilter\/utils$/ }, () => ({ path: fileURLToPath(new URL('../../../components/ConditionFilter/utils.ts', import.meta.url)) }))
    builder.onResolve({ filter: /^(?:@jetlinks-web|vue-i18n|ant-design-vue)/ }, ({ path }) => stubs[path] ? { path, namespace: 'fixture' } : undefined)
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
      contents: 'const ctx=globalThis.'+contextKey+';\n'+stubs[path],
    }))
    builder.onLoad({ filter: /\/EditPassword\/index\.vue$/ }, ({ path }) => {
      const { descriptor, errors } = parse(readFileSync(path, 'utf8'), { filename: path })
      assert.deepEqual(errors, [])
      return { contents: "import {ref} from 'vue';\n" + compileScript(descriptor, { id: path, inlineTemplate: true }).content, loader: 'ts' }
    })
  }}],
})
const renderer = createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {},
  parentNode: () => null, nextSibling: () => null,
})
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
const channel = { id: 'site', name: '站内信', channelProvider: 'inside-mail' }
const mail = { id: 'mail', name: '邮箱', channelProvider: 'notifier-email', channelConfiguration: { templateId: 'mail-template' } }
const row = { provider: 'alarm', name: '告警', channels: [channel, mail], defaultSubscribed: true, defaultNotifyChannels: ['site'], type: { id: 'alarm', name: '告警' } }
const iotMenuCode = 'iot-user/device/alarm'
const visualMenuCode = 'machine-vision/VisualAlarm'
const alarmTopics = ['alarm-device', 'alarm-device-relieve', 'aiComplianceAlarm', 'aiSecurityAlarm'].map(provider => ({
  ...row, id: `provider-${provider}`, provider, name: provider,
}))
const grantedMenu = code => ({ code, granted: true })

async function mount(t, name, args = [], overrides = {}) {
  const calls = [], messages = []
  const user = reactive({
    userInfo: { id: 'fixture-user', username: 'tester', name: 'Tester', email: 'test@example.test', type: { id: 'projectOwner', name: '项目所有者' } },
    other: { tabKey: '' }, messageInfo: {}, unreadNoticeCount: 7, alarmUpdateCount: 0, isSubAccount: false,
    getUserInfo: async () => {},
    updateAlarm() { this.alarmUpdateCount += 1 },
  })
  const responses = {
    getCreatedPersonalTokens_api: () => [],
    deletePersonalToken_api: () => true,
    getPasswordChangeSetting_api: () => ({ content: "" }),
    getAllNotice: () => [row],
    getTypeList_api: () => [],
    getNotificationChannelDefinitions_api: () => [
      'inside-mail', 'notifier-dingTalk', 'notifier-weixin', 'notifier-email',
      'notifier-voice', 'notifier-sms', 'notifier-webhook',
    ].map(id => ({ id, receiverPolicy: id === 'notifier-webhook' ? 'explicit' : 'subscriber' })),
    getNotificationNotifierConfigs_api: () => [
      ['email', 'embedded'], ['dingTalk', 'dingTalkMessage'], ['weixin', 'corpMessage'], ['voice', 'aliyun'], ['sms', 'aliyunSms'],
    ].map(([type, provider]) => ({ id: `${type}-notifier`, type, provider })),
    getUnreadSummary_api: () => ({ topics: [] }),
    getList_api: () => ({ data: [], total: 0 }),
    changeStatus_api: () => true,
    changeAllStatus: () => true,
    getSsoBinds_api: () => [{id:'wechat',name:'微信',provider:'wechat-official-account',bound:false,features:['ssoUnsupportedRedirect']}],
    unBind_api: () => true,
    getNoticeList_api: () => ({ data: [] }),
    requestMenus: () => [grantedMenu(iotMenuCode), grantedMenu(visualMenuCode)],
    changeSubscriptionState_api: () => true,
    getSelfIdentities_api: () => [],
    getIdentityProviders: () => [],
    checkOldPassword_api: () => ({ passed: true }),
    validateField_api: () => ({ passed: true }),
    getIsBindThird: () => [],
    requestIdentityValidation_api: () => ({ requestId: 'challenge', token: 'test-only', intervalSeconds: 0 }),
    confirmIdentityValidation_api: () => true,
    unbindIdentity_api: () => true,
    updateMeInfo_api: data => { user.userInfo = { ...data }; return data },
    save_api: data => data,
    ...overrides,
  }
  const ctx = {
    user, calls, messages, params: ref(overrides.__params || {}), locale: ref('zh'), streams: [],
    passwordWarnings: [], loginActions: [],
    filterProviders: overrides.__filterProviders, permissions: overrides.__permissions,
    layoutVariant: ref(overrides.__layoutVariant || 'project'),
    projectCode: 'fixture-project',
    applicationId: overrides.__applicationId,
    access: { token: 'fixture-token', apiUrl: '/api', domain: 'fixture-project' },
    menu: {
      isGranted: () => true,
      hasMenu: key => (overrides.__menus || []).includes(key),
      jumpPage: (...args) => calls.push({ method: 'jumpPage', args }),
      requestMenus: (...args) => ctx.request('requestMenus', args),
    },
    registeredProviders: overrides.__registeredProviders ?? [{ code: 'bulletin', props: { messageCategory: 'announcement' } }],
    newStream() { const stream = new Subject(); this.streams.push(stream); return stream },
    window: { addEventListener() {}, removeEventListener() {}, open() {} },
    storage: { setItem() {}, clear: () => ctx.loginActions.push(['clearLocalStorage']) },
    async request(method, args) {
      calls.push({ method, args })
      return { success: true, status: 200, result: await responses[method](...args) }
    },
  }
  globalThis[contextKey] = ctx
  const mod = new Module(directory+'flows.cjs')
  mod.filename = directory+'flows.cjs'
  mod.paths = require.resolve.paths('vue')
  mod._compile('const fixture=globalThis.'+contextKey+';const window=fixture.window;const localStorage=fixture.storage;const useRouter=()=>({push:path=>fixture.loginActions.push(["push",path])});\n'+bundle.outputFiles[0].text, mod.filename)
  delete globalThis[contextKey]
  let hook
  const app = name === 'EditPassword'
    ? renderer.createApp(mod.exports.EditPassword, { type: args[0] || false, onClose: () => calls.push({ method: 'close' }) })
    : renderer.createApp({ setup() { hook = mod.exports[name](...args); return () => h('div') } })
  if (name === 'EditPassword') {
    app.config.globalProperties.$t = key => key
    app.component('a-modal', { setup(_props, { slots }) { return () => h('div', [slots.default?.(), slots.footer?.()]) } })
    app.component('a-form', { setup(_props, { expose }) { expose({ validate: async () => {} }); return () => h('div') } })
    app.component('a-button', { setup(_props, { attrs }) {
      if (attrs.type === 'primary') ctx.submitPassword = attrs.onClick
      return () => h('button')
    } })
    app.component('a-typography-paragraph', { render() { return h('p') } })
    app.component('a-form-item', { render() { return h('div') } })
    app.component('a-input-password', { render() { return h('input') } })
  }
  app.mount({})
  t.after(() => app.unmount())
  await flush()
  return { hook, ctx, exports: mod.exports }
}

test('通知矩阵使用默认订阅，保存单个渠道并保留其他渠道', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings')
  assert.deepEqual(hook.selected(row), ['site'])
  await hook.toggle(row, mail, true)
  assert.deepEqual(hook.selected(row), ['site', 'mail'])
  await hook.toggle(row, channel, false)
  assert.deepEqual(hook.selected(row), ['mail'])
  assert.equal(ctx.calls.filter(call => call.method === 'save_api').length, 2)
})
test('停用订阅不显示已开通，失败不改变开关且允许重试', async t => {
  let failed = true
  const { hook } = await mount(t, 'useNotificationSettings', [], {
    getNoticeList_api: () => ({ data: [{ topicProvider: 'alarm', state: { value: 'disabled' }, notifyChannels: ['site', 'mail'] }] }),
    save_api: data => { if (failed) throw Error('network'); return data },
  })
  assert.deepEqual(hook.selected(row), [])
  await hook.toggle(row, channel, true)
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.selected(row), [])
  failed = false
  await hook.toggle(row, channel, true)
  assert.deepEqual(hook.selected(row), ['site', 'mail'])
  assert.equal(hook.failed.value, false)
})
test('订阅保存串行，重复点击不会发出冲突请求', async t => {
  const pending = deferred()
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], { save_api: () => pending.promise })
  const saving = hook.toggle(row, mail, true)
  await flush()
  await hook.toggle(row, channel, false)
  assert.equal(ctx.calls.filter(call => call.method === 'save_api').length, 1)
  pending.resolve({ topicProvider: 'alarm', notifyChannels: ['site', 'mail'] })
  await saving
  assert.equal(hook.saving.value, '')
})
test('未绑定接收地址先打开既有绑定引导，绑定完成才保存订阅', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings')
  ctx.user.userInfo.email = ''
  await hook.toggle(row, mail, true)
  assert.equal(hook.pendingBinding.value.channel.id, 'mail')
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  await hook.bindingComplete()
  assert.equal(hook.pendingBinding.value, undefined)
  assert.deepEqual(hook.selected(row), ['site', 'mail'])
})
test('通知设置只显示已启用类型，按模板顺序展示个人订阅渠道并保留关闭的类型行', async t => {
  const enabled = { ...row, state: 'enabled' }
  const disabled = { ...row, provider: 'disabled-topic', state: { value: 'disabled' } }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [enabled, disabled],
    getNoticeList_api: () => ({ data: [{ topicProvider: 'alarm', state: 'disabled', notifyChannels: ['site', 'mail'] }] }),
    getTypeList_api: () => [{ id: 'unconfigured-topic', name: '未启用类型' }],
  })
  assert.deepEqual(hook.providers.value.map(item => item.provider), ['alarm'])
  assert.deepEqual(hook.channelTypes.value, [
    'notifier-dingTalk', 'notifier-weixin', 'notifier-email', 'notifier-voice', 'notifier-sms',
  ])
  assert.deepEqual(hook.selected(hook.providers.value[0]), [])
  assert.equal(ctx.calls.some(call => call.method === 'getTypeList_api'), false)
  await hook.toggle(enabled, channel, true)
  assert.equal(hook.providers.value.length, 1)
  await hook.toggle(enabled, mail, false)
  assert.equal(hook.providers.value.length, 1)
})

test('通知设置隐藏系统公告和场景联动，场景告警仍在订阅矩阵中', async t => {
  const bulletin = { ...row, id: 'bulletin-config', provider: 'SystemBulletin', name: 'System Announcement' }
  const scene = { ...row, id: 'scene-record', provider: 'scene', name: 'Scene Linkage' }
  const sceneAlarm = { ...row, id: 'scene-alarm-record', provider: 'alarm-other', name: '场景告警' }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [bulletin, scene, sceneAlarm],
    getNoticeList_api: () => ({ data: [{ topicProvider: scene.provider, state: 'enabled', notifyChannels: [channel.id] }] }),
  })

  assert.deepEqual(hook.providers.value.map(item => item.provider), [sceneAlarm.provider])
  assert.deepEqual(hook.matrixCells(bulletin.id, 'inside-mail'), [])
  assert.deepEqual(hook.matrixCells(scene.id, 'inside-mail'), [])
  assert.equal(hook.matrixCells(sceneAlarm.id, 'inside-mail')[0].checked, true)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('物联和视觉告警分别按当前授权菜单显示，四种菜单组合均独立生效', async t => {
  const menuCodes = [iotMenuCode, visualMenuCode]
  for (const codes of [[], [iotMenuCode], [visualMenuCode], menuCodes]) {
    const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
      __menus: menuCodes,
      getAllNotice: () => [row, ...alarmTopics],
      requestMenus: () => [{
        code: 'alarm-center', granted: false,
        children: menuCodes.map(code => ({ code, granted: codes.includes(code) })),
      }],
    })
    const visible = alarmTopics.filter((_topic, index) => codes.includes(index < 2 ? iotMenuCode : visualMenuCode))
    assert.deepEqual(hook.providers.value.map(item => item.provider), [row, ...visible].map(item => item.provider))
    assert.deepEqual(ctx.calls.filter(call => call.method === 'requestMenus').map(call => call.args), [[true, false]])
    assert.equal(ctx.calls.some(call => call.method === 'changeSubscriptionState_api'), false)
  }
})

test('按订阅记录停用已撤权的告警，授权恢复后仍保留关闭状态及原渠道', async t => {
  const [device, relief, compliance, security] = alarmTopics
  let devicePermitted = false
  let records = [
    { id: 'device-1', topicProvider: device.provider, state: { value: 'enabled' }, notifyChannels: ['site', 'mail'] },
    { id: 'relief-disabled', topicProvider: relief.provider, state: 'disabled', notifyChannels: ['site'] },
    { id: 'compliance-1', topicProvider: compliance.provider, state: 'enabled', notifyChannels: ['site'] },
    { topicProvider: relief.provider, state: 'enabled', notifyChannels: ['site'] },
    { id: 'other', topicProvider: row.provider, state: 'enabled', notifyChannels: ['site'] },
  ]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => devicePermitted ? [row, ...alarmTopics] : [row, compliance, security],
    getNoticeList_api: () => ({ data: records }),
    requestMenus: () => devicePermitted ? [grantedMenu(iotMenuCode), grantedMenu(visualMenuCode)] : [grantedMenu(visualMenuCode)],
    changeSubscriptionState_api: (id, state) => {
      records = records.map(record => record.id === id ? { ...record, state } : record)
    },
  })
  const changes = () => ctx.calls.filter(call => call.method === 'changeSubscriptionState_api')

  assert.deepEqual(changes().map(call => call.args.slice(0, 2)), [['device-1', 'disabled']])
  assert.equal(changes()[0].args[2].signal.aborted, false)
  assert.deepEqual(hook.selected(device), [])
  assert.deepEqual(hook.selected(compliance), ['site'])
  assert.deepEqual(records[0].notifyChannels, ['site', 'mail'])
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  await hook.load()
  assert.equal(changes().length, 1)

  devicePermitted = true
  await hook.load()
  assert.deepEqual(hook.providers.value.map(item => item.provider), [row, ...alarmTopics].map(item => item.provider))
  assert.deepEqual(hook.selected(device), [])
  assert.equal(changes().length, 1)
})

test('应用内无告警菜单时隐藏该类型，项目其他授权来源可以保留订阅', async t => {
  const [device] = alarmTopics
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __applicationId: 'app-1',
    getAllNotice: () => [device],
    getNoticeList_api: () => [{ id: 'device-1', topicProvider: device.provider, state: 'enabled', notifyChannels: ['site'] }],
    requestMenus: hasOwnerFilter => hasOwnerFilter ? [] : [grantedMenu(iotMenuCode)],
  })
  assert.deepEqual(hook.providers.value, [])
  assert.deepEqual(hook.selected(device), ['site'])
  assert.deepEqual(ctx.calls.filter(call => call.method === 'requestMenus').map(call => call.args), [[true, 'app-1'], [false, false]])
  assert.equal(ctx.calls.some(call => call.method === 'changeSubscriptionState_api'), false)
})

test('菜单等待、查询失败或无效响应时不把存量订阅判为已撤权', async t => {
  const [device] = alarmTopics
  const menus = deferred()
  let displayReady = false
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [device],
    getNoticeList_api: () => [{ id: 'device-1', topicProvider: device.provider, state: 'enabled', notifyChannels: ['site'] }],
    requestMenus: hasOwnerFilter => {
      if (!displayReady) return menus.promise
      if (!hasOwnerFilter) throw new Error('Project menus unavailable')
      return []
    },
  })
  assert.equal(hook.loading.value, true)
  assert.deepEqual(hook.providers.value, [])
  assert.equal(ctx.calls.some(call => call.method === 'changeSubscriptionState_api'), false)
  menus.resolve({ data: [] })
  await flush()
  assert.equal(hook.failed.value, true)
  assert.equal(ctx.calls.some(call => call.method === 'changeSubscriptionState_api'), false)

  displayReady = true
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.selected(device), ['site'])
  assert.equal(ctx.calls.some(call => call.method === 'changeSubscriptionState_api'), false)
})

test('停用失败保留现有订阅并允许重试，成功的记录不重复写入', async t => {
  const [device, relief] = alarmTopics
  let offline = true
  let records = [
    { id: 'device-1', topicProvider: device.provider, state: 'enabled', notifyChannels: ['site'] },
    { id: 'relief-1', topicProvider: relief.provider, state: 'enabled', notifyChannels: ['site'] },
  ]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [device, relief],
    getNoticeList_api: () => records,
    requestMenus: () => [],
    changeSubscriptionState_api: (id, state) => {
      if (offline && id === 'device-1') throw new Error('Subscription state update failed')
      records = records.map(record => record.id === id ? { ...record, state } : record)
    },
  })
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.selected(device), ['site'])
  assert.deepEqual(hook.selected(relief), [])
  offline = false
  await hook.load()
  assert.equal(hook.failed.value, false)
  assert.deepEqual(hook.selected(device), [])
  assert.deepEqual(ctx.calls.filter(call => call.method === 'changeSubscriptionState_api').map(call => call.args[0]),
    ['device-1', 'relief-1', 'device-1'])
})

test('账号或项目切换后忽略迟到的完整菜单结果，不发出停用请求', async t => {
  const [device] = alarmTopics
  for (const changeContext of [
    ctx => { ctx.user.userInfo.id = 'another-user' },
    ctx => { ctx.projectCode = 'another-project' },
  ]) {
    const projectMenus = deferred()
    const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
      getAllNotice: () => [device],
      getNoticeList_api: () => [{ id: 'device-1', topicProvider: device.provider, state: 'enabled', notifyChannels: ['site'] }],
      requestMenus: hasOwnerFilter => hasOwnerFilter ? [] : projectMenus.promise,
    })
    assert.deepEqual(ctx.calls.filter(call => call.method === 'requestMenus').map(call => call.args), [[true, false], [false, false]])
    changeContext(ctx)
    projectMenus.resolve([])
    await flush()
    assert.equal(hook.loading.value, false)
    assert.equal(ctx.calls.some(call => call.method === 'changeSubscriptionState_api'), false)
  }
})

test('只有默认站内信的已启用类型仍展示，可个人订阅渠道不补造配置', async t => {
  const configured = { ...row, id: 'announcement-provider', provider: 'bulletin', channels: [channel] }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], { getAllNotice: () => [configured] })
  assert.equal(hook.providers.value.length, 1)
  assert.deepEqual(hook.providers.value[0].channels.map(item => item.channelProvider), ['inside-mail'])
  assert.equal(hook.channelTypes.value.length, 5)
  assert.equal(hook.channelTypes.value.includes('inside-mail'), false)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('通知渠道查询失败保留旧状态并支持重试，不用类型目录补入未启用项', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings')
  const request = ctx.request
  ctx.request = async (method, args) => method === 'getAllNotice' ? Promise.reject(Error('channels unavailable')) : request(method, args)
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.providers.value.map(item => item.provider), ['alarm'])
  ctx.request = request
  await hook.load()
  assert.equal(hook.failed.value, false)
})

test('WebHook 的统一发送策略不允许伪装个人订阅或触发账号绑定', async t => {
  const webhook = { id: 'webhook', name: 'WebHook', channelProvider: 'notifier-webhook', channelConfiguration: { templateId: 'webhook-template' } }
  const configured = { ...row, channels: [channel, webhook] }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [configured],
    getNoticeList_api: () => ({ data: [{ topicProvider: 'alarm', state: 'enabled', notifyChannels: ['site', 'webhook'] }] }),
  })
  assert.equal(hook.channelTypes.value.includes('notifier-webhook'), false)
  assert.equal(hook.channelUnavailable(webhook), 'PersonalCenter.notificationPersonalSubscriptionUnsupported')
  assert.equal(hook.channelChecked(configured, webhook), false)
  await hook.toggle(configured, webhook, true)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  assert.equal(ctx.calls.some(call => call.method === 'getIsBindThird'), false)
  assert.equal(hook.pendingBinding.value, undefined)
})

test('任意渠道均按后端接收策略决定是否显示，支持但未配置的渠道仍保留', async t => {
  const { hook } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [{ ...row, channels: [channel] }],
    getNotificationChannelDefinitions_api: () => [
      { id: 'notifier-weixin', receiverPolicy: 'explicit' },
      { id: 'notifier-email', receiverPolicy: { value: 'subscriber' } },
      { id: 'notifier-sms', receiverPolicy: 'subscriber' },
      { id: 'notifier-webhook', receiverPolicy: 'explicit' },
    ],
  })
  assert.deepEqual(hook.channelTypes.value, ['notifier-email', 'notifier-sms'])
  assert.deepEqual(hook.providers.value[0].channels.map(item => item.channelProvider), ['inside-mail'])
})

test('接收设置沿用通知渠道定义名称及国际化标识，配置入口仍定位同一渠道', async t => {
  let definitions = [
    { id: 'notifier-weixin', name: '微信', receiverPolicy: 'subscriber' },
    { id: 'notifier-email', name: '邮件', i18nName: 'channel.email.displayName', receiverPolicy: 'subscriber' },
    { id: 'notifier-dingTalk', name: '钉钉', receiverPolicy: 'subscriber' },
  ]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Templates'],
    getNotificationChannelDefinitions_api: () => definitions,
  })
  assert.equal(hook.channelLabel('notifier-weixin'), '微信')
  assert.equal(hook.tableColumns.value.find(column => column.key === 'notifier-weixin').title, '微信')
  assert.equal(hook.channelLabel('notifier-email'), 'channel.email.displayName')
  assert.equal(hook.channelLabel('notifier-dingTalk'), 'PersonalCenter.dingtalk')
  hook.checkTemplate(hook.providers.value[0], 'notifier-weixin')
  assert.deepEqual(ctx.calls.at(-1), { method: 'openTemplate', args: ['alarm', 'notifier-weixin'] })
  definitions = [{ id: 'notifier-weixin', name: 'WeChat', receiverPolicy: 'subscriber' }]
  await hook.load()
  assert.equal(hook.channelLabel('notifier-weixin'), 'WeChat')
})

test('渠道接收策略查询失败时禁用无法确认的外部开关，重试后恢复', async t => {
  let failing = true
  const definitions = [
    { id: 'notifier-email', receiverPolicy: 'subscriber' },
    { id: 'inside-mail', receiverPolicy: 'subscriber' },
  ]
  const { hook } = await mount(t, 'useNotificationSettings', [], {
    getNotificationChannelDefinitions_api: () => {
      if (failing) throw Error('channel metadata unavailable')
      return definitions
    },
  })
  assert.equal(hook.failed.value, true)
  assert.equal(hook.channelUnavailable(mail), 'PersonalCenter.notificationChannelInfoUnavailable')
  failing = false
  await hook.load()
  assert.equal(hook.failed.value, false)
  assert.equal(hook.channelUnavailable(mail), '')
})

test('通知保存保留原条件和订阅名称，并从通道所属 Provider 回填标识', async t => {
  const configured = { ...row, id: 'configured-provider' }
  const existing = {
    id: 'subscription-1', topicProvider: 'alarm', subscribeName: '原订阅',
    state: 'enabled', notifyChannels: ['site'], topicConfig: { alarmConfigId: 'rule-1', level: [1, 2] },
  }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [configured],
    getNoticeList_api: () => ({ data: [existing] }),
    save_api: data => [{ ...data, id: existing.id }],
  })
  const record = hook.providers.value[0]
  await hook.toggle(record, record.channels.find(item => item.id === 'mail'), true)
  const saved = ctx.calls.find(call => call.method === 'save_api').args[0]
  assert.equal(saved.providerId, configured.id)
  assert.equal(saved.subscribeName, existing.subscribeName)
  assert.deepEqual(saved.topicConfig, existing.topicConfig)
  assert.deepEqual(saved.notifyChannels, ['site', 'mail'])
  assert.deepEqual(hook.selected(record), ['site', 'mail'])
  await hook.toggle(record, record.channels.find(item => item.id === 'site'), false)
  assert.equal(ctx.calls.filter(call => call.method === 'save_api').at(-1).args[0].id, existing.id)
})

const dingPage = (page, topicProvider = '', query = {}) => ({
  method: 'jumpPage', args: [`system/MessageNotification/${page}`, { query: { ...query, topicProvider, channelProvider: 'notifier-dingTalk' } }],
})

const dingType = 'notifier-dingTalk'
const dingChannel = (id, notifierId) => ({ id, name: '钉钉', channelProvider: dingType, channelConfiguration: { notifierId, templateId: `tpl-${id}` } })
const dingConfig = id => ({ id, type: { value: 'dingTalk' }, provider: { value: 'dingTalkMessage' } })
const dingMember = provider => ({ type: 'dingTalk_dingTalkMessage', provider, providerName: '钉钉成员', thirdPartyUserId: 'member' })

for (const denied of [false, true]) {
  test(`仅有工作通知时按本行成员对应订阅，刷新回显，解绑后仍可取消（配置列表 ${denied ? '403' : '200'}）`, async t => {
    const work = dingChannel('work-delivery', 'work'), other = dingChannel('other-delivery', 'other')
    let bindings = [dingMember('work'), { ...dingMember('other'), type: 'dingTalk_sso' }]
    let record = { id: 'sub', topicProvider: row.provider, notifyChannels: ['site', 'mail'], topicConfig: { scope: 'current' } }
    const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
      getAllNotice: () => [{ ...row, channels: [channel, mail, work] }, { ...row, provider: 'other-topic', channels: [other] }],
      getNotificationNotifierConfigs_api: () => {
        if (denied) throw Object.assign(new Error('forbidden'), { isAxiosError: true, response: { status: 403 } })
        return [dingConfig('work'), dingConfig('other')]
      },
      getIsBindThird: () => bindings, getNoticeList_api: () => [record],
      save_api: data => { record = data; return [record] },
    })
    const cell = () => hook.matrixCells(row.provider, dingType)[0]
    assert.equal(hook.receiverStatus(dingType), '钉钉成员')
    assert.equal(cell().channel.id, work.id)
    assert.equal(cell().unavailable, '')
    assert.ok(hook.matrixCells('other-topic', dingType)[0].unavailable)
    await hook.toggleMatrixChannel('other-topic', other, true)
    await hook.toggleMatrixChannel(row.provider, work, true)
    assert.deepEqual(record.notifyChannels, ['site', 'mail', work.id])
    bindings = []
    await hook.load()
    assert.equal(cell().checked, true)
    assert.equal(cell().unavailable, '')
    await hook.toggleMatrixChannel(row.provider, work, false)
    await hook.load()
    assert.equal(cell().checked, false)
    assert.ok(cell().unavailable)
    assert.deepEqual(record.notifyChannels, ['site', 'mail'])
    assert.equal(record.id, 'sub')
    assert.deepEqual(record.topicConfig, { scope: 'current' })
    assert.equal(ctx.calls.filter(call => call.method === 'save_api').length, 2)
  })
}

test('停用、缺模板或绑定到旧群机器人的行即使表头有姓名也不能订阅', async t => {
  const work = dingChannel('ok', 'work'), robot = dingChannel('robot-delivery', 'robot')
  const disabled = { ...work, id: 'off', state: { value: 'disabled' } }
  const incomplete = { ...work, id: 'no-template', channelConfiguration: { notifierId: 'work' } }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [work, robot, disabled, incomplete].map(ch => ({ ...row, provider: ch.id, channels: [ch] })),
    getNotificationNotifierConfigs_api: () => [dingConfig('work'), { id: 'robot', type: 'dingTalk', provider: 'dingTalkRobotWebHook' }],
    getIsBindThird: () => [dingMember('work')],
  })
  assert.equal(hook.receiverStatus(dingType), '钉钉成员')
  assert.deepEqual(hook.matrixCells(robot.id, dingType), [])
  assert.equal(hook.matrixCells(disabled.id, dingType)[0].unavailable, 'PersonalCenter.notificationChannelDisabled')
  assert.equal(hook.matrixCells(incomplete.id, dingType)[0].unavailable, 'PersonalCenter.notificationChannelIncomplete')
  for (const ch of [robot, disabled, incomplete]) await hook.toggleMatrixChannel(ch.id, ch, true)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('勾选时发现成员已解绑，不按缓存姓名保存或打开扫码绑定', async t => {
  const work = dingChannel('delivery', 'work')
  let bindings = [dingMember('work')]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [{ ...row, channels: [work] }],
    getNotificationNotifierConfigs_api: () => [dingConfig('work')],
    getIsBindThird: () => bindings,
  })
  assert.equal(hook.matrixCells(row.provider, dingType)[0].unavailable, '')
  bindings = []
  await hook.toggleMatrixChannel(row.provider, work, true)
  assert.equal(hook.matrixCells(row.provider, dingType)[0].unavailable, 'PersonalCenter.notificationDingTalkMemberMissing')
  assert.equal(hook.pendingBinding.value, undefined)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('工作通知配置和本人绑定查询失败均不使用旧数据提交，重试后恢复', async t => {
  const work = dingChannel('delivery', 'work')
  let failure
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [{ ...row, channels: [work] }],
    getNotificationNotifierConfigs_api: () => { if (failure === 'config') throw Error('offline'); return [dingConfig('work')] },
    getIsBindThird: () => { if (failure === 'member') throw Error('offline'); return [dingMember('work')] },
  })
  failure = 'config'
  await hook.load()
  assert.deepEqual(hook.matrixCells(row.provider, dingType), [])
  assert.equal(hook.receiverStatus(dingType), 'PersonalCenter.notificationChannelInfoUnavailable')
  await hook.toggleMatrixChannel(row.provider, work, true)
  failure = undefined
  await hook.load()
  failure = 'member'
  await hook.toggleMatrixChannel(row.provider, work, true)
  assert.ok(hook.recipientsFailed.value)
  assert.equal(hook.receiverStatus(dingType), 'PersonalCenter.notificationReceiverUnavailable')
  assert.ok(hook.matrixCells(row.provider, dingType)[0].unavailable)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  failure = undefined
  await hook.loadRecipients()
  assert.equal(hook.matrixCells(row.provider, dingType)[0].unavailable, '')
  await hook.toggleMatrixChannel(row.provider, work, true)
  assert.equal(hook.matrixCells(row.provider, dingType)[0].checked, true)
})

test('企业微信缺少本人对应时禁用订阅，绑定刷新后可订阅，解绑后仍可取消', async t => {
  const wechat = { id: 'wechat', name: '企业微信', channelProvider: 'notifier-weixin', channelConfiguration: { notifierId: 'weixin-notifier', templateId: 'work-template' } }
  let bindings = []
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Channels'], getAllNotice: () => [{ ...row, channels: [wechat] }],
    getIsBindThird: () => bindings,
  })
  const cell = () => hook.matrixCells(row.provider, wechat.channelProvider)[0]
  assert.equal(hook.receiverStatus(wechat.channelProvider), 'PersonalCenter.notificationWeComMemberMissing')
  assert.equal(hook.channelHeaderAction(wechat.channelProvider), undefined)
  assert.equal(cell().unavailable, 'PersonalCenter.notificationWeComMemberMissing')
  await hook.toggleMatrixChannel(row.provider, wechat, true)
  assert.equal(hook.pendingBinding.value, undefined)
  assert.equal(ctx.calls.some(call => ['openChannel', 'jumpPage', 'save_api'].includes(call.method)), false)

  bindings = [{ type: 'weixin_corpMessage', provider: 'weixin-notifier', thirdPartyUserId: 'member' }]
  await hook.loadRecipients()
  assert.equal(cell().unavailable, '')
  // 勾选前绑定已撤销时，重新读取后禁用，不能按缓存保存或开启扫码弹窗。
  bindings = []
  await hook.toggleMatrixChannel(row.provider, wechat, true)
  assert.equal(cell().unavailable, 'PersonalCenter.notificationWeComMemberMissing')
  assert.equal(hook.pendingBinding.value, undefined)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)

  bindings = [{ type: 'weixin_corpMessage', provider: 'weixin-notifier', thirdPartyUserId: 'member' }]
  await hook.loadRecipients()
  await hook.toggleMatrixChannel(row.provider, wechat, true)
  assert.equal(cell().checked, true)
  bindings = []
  await hook.loadRecipients()
  assert.equal(cell().unavailable, '')
  await hook.toggleMatrixChannel(row.provider, wechat, false)
  assert.equal(cell().checked, false)
  assert.equal(cell().unavailable, 'PersonalCenter.notificationWeComMemberMissing')
  assert.equal(ctx.calls.filter(call => call.method === 'save_api').length, 2)
})

test('通知接收账号查询失败不冒充未绑定，重试成功后允许继续操作', async t => {
  const wechat = { id: 'wechat', name: '企业微信', channelProvider: 'notifier-weixin', channelConfiguration: { notifierId: 'wechat-notifier', templateId: 'wechat-template' } }
  const configured = { ...row, channels: [wechat] }
  let failed = true
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [configured],
    getIsBindThird: () => {
      if (failed) throw Error('recipient unavailable')
      return [{ type: 'weixin_corpMessage', provider: 'wechat-notifier', providerName: '企业微信接收账号', thirdPartyUserId: 'member-1' }]
    },
  })
  assert.equal(hook.recipientsFailed.value, true)
  assert.equal(hook.receiverStatus('notifier-weixin'), 'PersonalCenter.notificationReceiverUnavailable')
  assert.equal(hook.matrixCells(row.provider, wechat.channelProvider)[0].unavailable, 'PersonalCenter.notificationReceiverUnavailable')
  await hook.toggle(configured, wechat, true)
  assert.equal(hook.pendingBinding.value, undefined)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  failed = false
  assert.equal(await hook.loadRecipients(), true)
  assert.equal(hook.recipientsFailed.value, false)
  assert.equal(hook.receiverStatus('notifier-weixin'), '企业微信接收账号')
  assert.equal(hook.matrixCells(row.provider, wechat.channelProvider)[0].unavailable, '')
  const pending = deferred()
  const request = ctx.request
  ctx.request = async (method, args) => method === 'getIsBindThird' ? pending.promise : request(method, args)
  const refreshing = hook.loadRecipients()
  assert.equal(hook.matrixCells(row.provider, wechat.channelProvider)[0].unavailable, 'PersonalCenter.notificationReceiverUnavailable')
  await hook.toggleMatrixChannel(row.provider, wechat, true)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  pending.resolve({ success: true, result: [{ type: 'weixin_corpMessage', provider: 'wechat-notifier', thirdPartyUserId: 'member-1' }] })
  await refreshing
  assert.equal(hook.matrixCells(row.provider, wechat.channelProvider)[0].unavailable, '')
})

test('无配置权限的账号用已授权通道显示配置和成员对应状态', async t => {
  const ding = { id: 'ding-work', name: '钉钉工作通知', channelProvider: 'notifier-dingTalk', channelConfiguration: { notifierId: 'ding-config', templateId: 'ding-template' } }
  const wechat = { id: 'wecom-work', name: '企业微信', channelProvider: 'notifier-weixin', channelConfiguration: { notifierId: 'wecom-config', templateId: 'wecom-template' } }
  let bindings = [
    { type: 'dingTalk_sso', provider: 'ding-config', providerName: '登录账号', thirdPartyUserId: 'sso-user' },
    { type: 'weixin_corpMessage', provider: 'other-config', providerName: '其他企业', thirdPartyUserId: 'other-user' },
  ]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Channels', 'system/MessageNotification/Templates'],
    __permissions: code => code.endsWith(':query'),
    getAllNotice: () => [{ ...row, channels: [channel, ding, wechat] }],
    getNotificationNotifierConfigs_api: () => {
      throw Object.assign(new Error('forbidden'), { isAxiosError: true, response: { status: 403 } })
    },
    getIsBindThird: () => bindings,
  })

  assert.equal(hook.configsFailed.value, false)
  assert.equal(hook.receiverStatus('notifier-email'), 'PersonalCenter.channelUnconfiguredAdmin')
  assert.equal(hook.channelHeaderAction('notifier-email'), undefined)
  hook.openChannelSettings('notifier-email')
  assert.equal(ctx.calls.some(call => ['openChannel', 'openTemplate'].includes(call.method)), false)
  assert.equal(hook.receiverStatus('notifier-dingTalk'), 'PersonalCenter.notificationDingTalkMemberMissing')
  assert.equal(hook.receiverStatus('notifier-weixin'), 'PersonalCenter.notificationWeComMemberMissing')
  assert.equal(hook.matrixCells(row.provider, 'notifier-dingTalk')[0].unavailable, 'PersonalCenter.notificationDingTalkMemberMissing')
  assert.equal(hook.matrixCells(row.provider, 'notifier-weixin')[0].unavailable, 'PersonalCenter.notificationWeComMemberMissing')

  bindings = [...bindings,
    { type: 'dingTalk_dingTalkMessage', provider: 'ding-config', providerName: '钉钉成员', thirdPartyUserId: 'ding-user' },
    { type: 'weixin_corpMessage', provider: 'wecom-config', providerName: '企微成员', thirdPartyUserId: 'wecom-user' },
  ]
  await hook.loadRecipients()
  assert.equal(hook.receiverStatus('notifier-dingTalk'), '钉钉成员')
  assert.equal(hook.receiverStatus('notifier-weixin'), '企微成员')
  assert.equal(hook.matrixCells(row.provider, 'notifier-dingTalk')[0].unavailable, '')
  assert.equal(hook.matrixCells(row.provider, 'notifier-weixin')[0].unavailable, '')
})

test('停用或缺少通知器配置的渠道不发起保存或无效绑定', async t => {
  const disabled = { ...mail, state: { value: 'disabled', text: '已停用' } }
  const incomplete = { id: 'ding', name: '钉钉', channelProvider: 'notifier-dingTalk' }
  const configured = { ...row, channels: [disabled, incomplete] }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], { getAllNotice: () => [configured] })
  assert.equal(hook.channelUnavailable(disabled), 'PersonalCenter.notificationChannelDisabled')
  assert.equal(hook.channelUnavailable(incomplete), 'PersonalCenter.notificationChannelIncomplete')
  await hook.toggle(configured, disabled, true)
  await hook.toggle(configured, incomplete, true)
  assert.equal(hook.pendingBinding.value, undefined)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('通知查询或保存显式失败时保留已有渠道与开关，重试后可恢复', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings')
  const request = ctx.request
  ctx.request = async (method, args) => method === 'getAllNotice'
    ? { success: false, status: 200, result: [] }
    : request(method, args)
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.equal(hook.providers.value[0].provider, 'alarm')
  ctx.request = async (method, args) => method === 'save_api'
    ? { success: false, status: 200, result: true }
    : request(method, args)
  await hook.toggle(row, mail, true)
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.selected(row), ['site'])
  ctx.request = request
  await hook.load()
  assert.equal(hook.failed.value, false)
})

test('验证码对应原始身份，改地址后不能用旧验证码确认', async t => {
  const { hook, ctx } = await mount(t, 'useIdentityBinding', ['email', true])
  hook.identity.value = 'first@example.test'
  await hook.sendCode()
  assert.equal(hook.validation.value.identity, 'first@example.test')
  hook.code.value = '123456'
  hook.identity.value = 'second@example.test'
  await flush()
  await hook.confirm()
  assert.equal(ctx.calls.some(call => call.method === 'confirmIdentityValidation_api'), false)
  await hook.sendCode()
  hook.code.value = '123456'
  const request = ctx.request
  ctx.request = async (method, args) => method === 'confirmIdentityValidation_api' ? { success: false, status: 200 } : request(method, args)
  await hook.confirm()
  assert.equal(hook.failed.value, true)
  assert.equal(hook.errorMessage.value, 'PersonalCenter.identityConfirmFailed')
  assert.ok(hook.validation.value)
  ctx.request = request
  await hook.confirm()
  assert.equal(ctx.calls.filter(call => call.method === 'confirmIdentityValidation_api').length, 1)
  assert.equal(hook.validation.value, undefined)
})
test('验证码请求失败后保留输入并支持重试', async t => {
  let failed = true
  const { hook } = await mount(t, 'useIdentityBinding', ['mobile', true], {
    requestIdentityValidation_api: () => { if (failed) throw Error('network'); return { requestId: 'new', token: 'test-only', intervalSeconds: 0 } },
  })
  hook.identity.value = 'invalid'
  await hook.sendCode()
  assert.equal(hook.validation.value, undefined)
  hook.identity.value = '13800001234'
  await hook.sendCode()
  assert.equal(hook.failed.value, true)
  assert.equal(hook.errorMessage.value, 'PersonalCenter.identitySendFailed')
  assert.equal(hook.countdown.value, 0)
  assert.equal(hook.validation.value, undefined)
  assert.equal(hook.identity.value, '13800001234')
  failed = false
  await hook.sendCode()
  assert.equal(hook.failed.value, false)
  assert.equal(hook.validation.value.requestId, 'new')
})
test('资料编辑保留其他字段，失败可重新保存并支持恢复默认头像', async t => {
  let failed = true
  const profile = () => ({ canEdit: true, items: [], name: 'Tester' })
  const { hook, ctx } = await mount(t, 'useBasicProfile', [profile], {
    updateMeInfo_api: data => { if (failed) throw Error('network'); return data },
  })
  await hook.saveName(' Updated ')
  assert.equal(hook.saveError.value, true)
  failed = false
  await hook.saveName(' Updated ')
  const payload = ctx.calls.filter(call => call.method === 'updateMeInfo_api').at(-1).args[0]
  assert.equal(payload.name, 'Updated')
  assert.equal(payload.email, 'test@example.test')
  await hook.saveAvatar('')
  assert.equal(ctx.calls.at(-1).args[0].avatar, '')
})

test('资料更新显式失败时保留失败状态，不误报保存成功', async t => {
  const { hook, ctx } = await mount(t, 'useBasicProfile', [() => ({ canEdit: true, items: [] })])
  ctx.request = async () => ({ success: false, status: 200 })
  assert.equal(await hook.saveName('New name'), false)
  assert.equal(hook.saveError.value, true)
  assert.deepEqual(ctx.messages, [])
})
test('消息按实际 provider 分为通知和公告，顶部定位与手动切换互不覆盖', async t => {
  const second = { ...row, provider: 'task', type: { id: 'task', name: '任务' } }
  const bulletin = { ...row, provider: 'bulletin', type: { id: 'bulletin', name: '公告' } }
  const { hook, ctx } = await mount(t, 'useStationMessage', [], {
    getAllNotice: () => [row, second, bulletin],
    getUnreadSummary_api: () => ({ topics: [
      { topicProvider: 'alarm', count: 2 }, { topicProvider: 'task', count: 1 }, { topicProvider: 'bulletin', count: 4 },
    ] }),
  })
  assert.deepEqual(hook.tabs.value.map(tab => [tab.key, tab.children.map(item => item.provider)]), [
    ['notification', ['alarm', 'task']], ['announcement', ['bulletin']],
  ])
  assert.equal(hook.countFor('notification'), 3)
  assert.equal(hook.countFor('announcement'), 4)
  ctx.user.messageInfo = { id: 'notice', topicProvider: 'bulletin' }
  await flush()
  assert.equal(hook.activeKey.value, 'announcement')
  hook.selectCategory('notification')
  await flush()
  assert.equal(hook.activeKey.value, 'notification')
  ctx.user.other.tabKey = 'bulletin'
  await flush()
  assert.equal(hook.activeKey.value, 'announcement')
  assert.equal(hook.requestedType.value.id, 'bulletin')
  hook.clearRequestedType(hook.requestedType.value.sequence)
  ctx.user.other.tabKey = 'task'
  await flush()
  assert.equal(hook.activeKey.value, 'notification')
  assert.equal(hook.requestedType.value.id, 'task')
  assert.equal(await hook.markAllRead(), true)
  assert.deepEqual(ctx.calls.find(call => call.method === 'changeAllStatus').args, [
    '_read', ['alarm', 'task'],
  ])
  hook.selectCategory('announcement')
  assert.equal(await hook.markAllRead(), true)
  assert.deepEqual(ctx.calls.filter(call => call.method === 'changeAllStatus').at(-1).args, ['_read', ['bulletin']])
})

test('当前分类仅在来源统计完整时返回未读数，失败后保留角标但不判定为零', async t => {
  let topics = [{ topicProvider: 'alarm', count: 0 }]
  const { hook, ctx } = await mount(t, 'useStationMessage', [], {
    getUnreadSummary_api: () => {
      if (!topics) throw new Error('unavailable')
      return { topics }
    },
  })
  assert.equal(hook.activeUnreadCount.value, 0)
  hook.selectCategory('announcement')
  assert.equal(hook.activeUnreadCount.value, undefined)
  topics = [{ topicProvider: 'bulletin', count: 3 }]
  ctx.user.updateAlarm()
  await flush()
  assert.equal(hook.activeUnreadCount.value, 3)
  topics = undefined
  ctx.user.updateAlarm()
  await flush()
  assert.equal(hook.activeUnreadCount.value, undefined)
  assert.equal(hook.countFor('announcement'), 3)
})

test('没有通知通道时用真实类型目录补齐候选，筛选与表头都叫类型', async t => {
  const catalog = [
    { id: 'alarm-device', name: '设备告警', type: { id: 'alarm', name: '告警通知' } },
    { id: 'alarm-product', name: '产品告警', type: { id: 'alarm', name: '告警通知' } },
    { id: 'task-export', name: '导出任务', type: { id: 'task', name: '任务通知' } },
    { id: 'system-event', name: '系统事件', type: { id: 'system', name: '系统通知' } },
    { id: 'bulletin', name: '系统公告', type: { id: 'bulletin', name: '系统公告' } },
  ]
  const center = await mount(t, 'useStationMessage', [], {
    getAllNotice: () => [],
    getTypeList_api: () => catalog,
  })
  assert.equal(center.hook.failed.value, false)
  const notification = center.hook.tabs.value.find(tab => tab.key === 'notification')
  assert.deepEqual(notification.children.map(item => item.provider), ['alarm-device', 'alarm-product', 'task-export', 'system-event'])
  assert.deepEqual(center.hook.tabs.value.find(tab => tab.key === 'announcement').children.map(item => item.provider), ['bulletin'])
  const { hook, exports: model } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: notification.children }, () => {},
  ])
  const field = hook.filterFields.value.find(item => item.dataIndex === 'topicProvider')
  assert.equal(field.title, hook.columns.value.find(item => item.dataIndex === 'topicProvider').title)
  assert.deepEqual(field.search.options, [
    { label: '告警通知', value: 'alarm' },
    { label: '任务通知', value: 'task' },
    { label: '系统通知', value: 'system' },
  ])
  assert.deepEqual(model.buildQueryFilter([{ column: 'topicProvider', termType: 'eq', value: 'alarm' }], hook.filterFields.value).terms, [
    { column: 'topicProvider', termType: 'in', value: ['alarm-device', 'alarm-product'] },
  ])
})

test('类型目录与通道来源合并时不重复，目录失败仍保留现有来源并可重试', async t => {
  let failing = false
  const { hook } = await mount(t, 'useStationMessage', [], {
    getAllNotice: () => [row],
    getTypeList_api: () => {
      if (failing) throw new Error('catalog unavailable')
      return [{ id: 'alarm', name: '目录告警', type: row.type }]
    },
  })
  assert.equal(hook.tabs.value.find(tab => tab.key === 'notification').children.length, 1)
  assert.equal(hook.tabs.value.find(tab => tab.key === 'notification').children[0].name, row.name)
  failing = true
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.tabs.value.find(tab => tab.key === 'notification').children.map(item => item.provider), ['alarm'])
  failing = false
  await hook.load()
  assert.equal(hook.failed.value, false)
})

test('顶部查看更多的原分类参数优先定位对应消息类型', async t => {
  const task = { ...row, provider: 'task', type: { id: 'task', name: '任务' } }
  const { hook } = await mount(t, 'useStationMessage', [], {
    __params: { other: { tabKey: 'task' } },
    getAllNotice: () => [row, task],
  })
  assert.equal(hook.activeKey.value, 'notification')
  assert.equal(hook.requestedType.value.id, 'task')
})

test('系统已注册公告时，通知通道为空也保留公告页签和真实查询范围', async t => {
  const center = await mount(t, 'useStationMessage', [], { getAllNotice: () => [] })
  assert.deepEqual(center.hook.tabs.value.map(tab => tab.key), ['notification', 'announcement'])
  const announcement = center.hook.tabs.value.find(tab => tab.key === 'announcement')
  assert.deepEqual(announcement.children.map(item => item.provider), ['bulletin'])
  assert.equal(center.hook.countFor('announcement'), 0)
  center.hook.selectCategory('announcement')
  assert.equal(center.hook.activeKey.value, 'announcement')

  const items = [{ id: 'announcement-1', topicProvider: 'bulletin', state: { value: 'unread' }, message: '公告内容' }]
  const records = await mount(t, 'useNotificationRecords', [
    { category: 'announcement', children: announcement.children }, () => {},
  ], { getList_api: () => ({ data: items, total: 1 }) })
  const response = await records.hook.requestNotifications({
    pageIndex: 0, pageSize: 12,
    terms: [...records.hook.defaultParams.value.terms, ...records.hook.queryParams.value.terms],
  })
  assert.deepEqual(response.result.data, items)
  assert.deepEqual(records.ctx.calls.find(call => call.method === 'getList_api').args[0].terms[0], {
    column: 'topicProvider', termType: 'in', value: ['bulletin'],
  })
})

test('通知通道查询失败时保留已注册的公告入口并报告错误', async t => {
  const { hook } = await mount(t, 'useStationMessage', [], {
    getAllNotice: () => { throw new Error('channels unavailable') },
  })
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.tabs.value.map(tab => tab.key), ['notification', 'announcement'])
})

test('没有可访问消息来源时保留空列表，且不发出无范围查询或全部已读', async t => {
  const center = await mount(t, 'useStationMessage', [], { getAllNotice: () => [], __registeredProviders: [] })
  assert.deepEqual(center.hook.tabs.value.map(tab => tab.key), ['notification'])
  assert.equal(center.hook.hasProviders.value, false)
  assert.equal(await center.hook.markAllRead(), false)
  assert.equal(center.ctx.calls.some(call => call.method === 'changeAllStatus'), false)

  const records = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [] }, () => {},
  ])
  assert.deepEqual(records.hook.filterFields.value.find(field => field.dataIndex === 'topicProvider').search.options, [])
  const response = await records.hook.requestNotifications({ pageIndex: 0, pageSize: 12 })
  assert.deepEqual(response.result.data, [])
  assert.equal(response.result.total, 0)
  assert.equal(records.ctx.calls.some(call => call.method === 'getList_api'), false)
})

test('平台筛选默认清空，支持显式条件回填和主动清除', async t => {
  const second = { ...row, provider: 'alarm-device' }
  const saved = []
  const { hook, exports: model } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row, second] }, state => saved.push(state),
  ])
  assert.deepEqual(hook.filterFields.value.map(field => field.dataIndex), ['message', 'topicProvider', 'state', 'notifyTime'])
  const time = hook.filterFields.value.find(field => field.dataIndex === 'notifyTime')
  assert.deepEqual(time.search.options.map(item => item.value), ['today', '7', '30'])
  assert.deepEqual(hook.queryParams.value.terms, [])
  assert.deepEqual(hook.filterTerms.value, [])
  const terms = [
    { column: 'state', termType: 'eq', value: 'read' },
    { column: 'topicProvider', termType: 'eq', value: 'alarm', type: 'and' },
  ]
  const filter = model.buildQueryFilter(terms, hook.filterFields.value)
  assert.deepEqual(filter.terms, [
    { column: 'state', termType: 'eq', value: 'read' },
    { column: 'topicProvider', termType: 'in', value: ['alarm', 'alarm-device'], type: 'and' },
  ])
  hook.filterTerms.value = terms
  hook.onFilterChange({ terms, filter, where: '' })
  const snapshot = saved.at(-1)
  const restored = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row, second], savedFilter: snapshot }, () => {},
  ])
  assert.deepEqual(restored.hook.filterTerms.value, terms)
  assert.deepEqual(restored.hook.queryParams.value, filter)
  const freshCategory = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row, second] }, () => {},
  ])
  assert.deepEqual(freshCategory.hook.filterTerms.value, [])
  assert.deepEqual(freshCategory.hook.queryParams.value.terms, [])
  hook.filterTerms.value = []
  hook.onFilterChange({ terms: [], filter: { terms: [] }, where: '' })
  assert.deepEqual(hook.queryParams.value.terms, [])
})

test('原型时间选项通过平台筛选映射为自然日范围，内容包含查询保持转义和分页', async t => {
  const { hook, ctx, exports: model } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row] }, () => {},
  ])
  for (const [value, days] of [['today', 1], ['7', 7], ['30', 30]]) {
    const query = model.buildQueryFilter([{ column: 'notifyTime', termType: 'eq', value }], hook.filterFields.value)
    const today = dayjs().startOf('day')
    assert.deepEqual(query.terms, [{
      column: 'notifyTime', termType: 'btw',
      value: [today.subtract(days - 1, 'day').valueOf(), today.endOf('day').valueOf()],
    }])
  }
  const query = model.buildQueryFilter([{ column: 'message', termType: 'like', value: '50%' }], hook.filterFields.value)
  assert.deepEqual(query.terms, [
    { column: 'message', termType: 'like', value: '%50' + String.fromCharCode(92) + '%%' },
  ])
  await hook.requestNotifications({ pageIndex: 2, pageSize: 20, terms: query.terms })
  assert.equal(ctx.calls.find(call => call.method === 'getList_api').args[0].pageIndex, 2)
})

test('顶部通知分类跳转只回填来源，不附加未读条件', async t => {
  const second = { ...row, provider: 'alarm-device' }
  const saved = [], consumed = []
  const { hook } = await mount(t, 'useNotificationRecords', [
    {
      category: 'notification', children: [row, second],
      requestedType: { category: 'notification', id: 'alarm', sequence: 3 },
    },
    state => saved.push(state),
    sequence => consumed.push(sequence),
  ])
  assert.deepEqual(hook.queryParams.value.terms, [
    { column: 'topicProvider', termType: 'in', value: ['alarm', 'alarm-device'], type: 'and' },
  ])
  assert.equal(hook.filterTerms.value[0].value, 'alarm')
  assert.deepEqual(consumed, [3])
  assert.deepEqual(saved[0].params.terms, hook.queryParams.value.terms)
})

test('消息所选批量标记只提交选中 ID，失败保留选择并提示', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row] }, () => {},
  ])
  assert.equal(await hook.markSelected('_read'), false)
  assert.equal(ctx.calls.filter(call => call.method === 'changeStatus_api').length, 0)
  hook.rowSelection.value.onChange(['one', 'two'])
  const request = ctx.request
  ctx.request = async (method, args) => method === 'changeStatus_api'
    ? { success: false, status: 200 }
    : request(method, args)
  assert.equal(await hook.markSelected('_read'), false)
  assert.equal(hook.failed.value, true)
  assert.deepEqual(hook.selectedIds.value, ['one', 'two'])
  ctx.request = request
  assert.equal(await hook.markSelected('_unread'), true)
  assert.deepEqual(ctx.calls.filter(call => call.method === 'changeStatus_api').at(-1).args, ['_unread', ['one', 'two']])
  assert.deepEqual(hook.selectedIds.value, [])
  assert.equal(ctx.user.alarmUpdateCount, 1)
})

test('顶部通知定位打开真实详情，不重复更改已读状态', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row] }, () => {},
  ])
  ctx.user.messageInfo = { id: 'incoming', topicProvider: 'alarm', state: { value: 'unread' }, message: '测试消息' }
  await flush()
  assert.equal(hook.viewVisible.value, true)
  assert.equal(hook.viewItem.value.id, 'incoming')
  assert.equal(ctx.calls.some(call => call.method === 'changeStatus_api'), false)
  assert.deepEqual(ctx.user.messageInfo, {})
})

test('从顶部再次点击已关闭详情的同一条通知可以重新打开', async t => {
  const record = { id: 'incoming', topicProvider: 'alarm', state: { value: 'unread' }, message: '测试消息' }
  const { hook, ctx } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row] }, () => {},
  ], { __params: { row: record } })
  assert.equal(hook.viewVisible.value, true)
  assert.deepEqual(ctx.params.value, {})
  const initialItem = hook.viewItem.value
  ctx.user.messageInfo = { ...record }
  await flush()
  assert.equal(hook.viewItem.value, initialItem)
  assert.deepEqual(ctx.user.messageInfo, {})
  hook.viewVisible.value = false
  await flush()
  ctx.user.messageInfo = { ...record }
  await flush()
  assert.equal(hook.viewVisible.value, true)
  assert.equal(hook.viewItem.value.id, record.id)
  assert.deepEqual(ctx.user.messageInfo, {})
  assert.equal(ctx.calls.some(call => call.method === 'changeStatus_api'), false)
})

test('修改密码只在接口确认成功后清理当前会话并重新登录', async t => {
  let updated = false
  const { ctx } = await mount(t, 'EditPassword', [], { updateMepsd_api: () => updated })
  ctx.submitPassword()
  await flush()
  assert.deepEqual(ctx.messages, [['EditPassword.index.010161-17', 'error']])
  assert.equal(ctx.passwordWarnings.length, 0)
  assert.equal(ctx.calls.some(call => call.method === 'close'), false)
  assert.deepEqual(ctx.loginActions, [])
  updated = true
  ctx.submitPassword()
  await flush()
  assert.equal(ctx.messages.at(-1)[1], 'success')
  assert.equal(ctx.calls.at(-1).method, 'close')
  assert.deepEqual(ctx.loginActions, [])
  ctx.passwordWarnings[0].onOk()
  assert.deepEqual(ctx.loginActions, [['clearVerifyCache'], ['jumpLogin', { reason: 'logout' }]])
})

test('重置密码接口无需返回布尔结果，确认后沿用当前会话退出', async t => {
  const { ctx } = await mount(t, 'EditPassword', [true], { resetPassword_api: () => undefined })
  ctx.submitPassword()
  await flush()
  assert.equal(ctx.messages.at(-1)[1], 'success')
  ctx.passwordWarnings[0].onOk()
  assert.deepEqual(ctx.loginActions, [['clearVerifyCache'], ['jumpLogin', { reason: 'logout' }]])
})
test('令牌状态包含永久、临期、过期与缺失日期，不显示虚构使用记录', async t => {
  const { exports: model } = await mount(t, 'useNotificationSettings')
  const now = 1700000000000
  assert.equal(model.tokenStatus({ expires: -1 }, now).key, 'PersonalCenter.valid')
  assert.equal(model.tokenStatus({ expires: now + 86400000 }, now).key, 'PersonalCenter.expiring')
  assert.equal(model.tokenStatus({ expires: now - 1 }, now).key, 'PersonalCenter.expired')
  assert.equal(model.tokenStatus({}, now).key, 'comm.table.empty')
  assert.equal(model.tokenDate(null), '—')
})

test('令牌临期天数按自然日计算，区分今天和跨日到期', async t => {
  const { exports: model } = await mount(t, 'useNotificationSettings')
  const now = dayjs('2026-11-10T10:00:00')
  assert.equal(model.tokenExpiryDays(now.add(1, 'hour').valueOf(), now.valueOf()), 0)
  assert.equal(model.tokenExpiryDays(now.add(1, 'day').startOf('day').valueOf(), now.valueOf()), 1)
  assert.equal(model.tokenExpiryDays(String(now.add(7, 'day').valueOf()), now.valueOf()), 7)
  for (const expires of [null, undefined, '', -1, '0', 'invalid']) {
    assert.equal(model.tokenExpiryDays(expires, now.valueOf()), null)
  }
})

test('扫码绑定必须等待绑定记录读回，成功事件本身不代表绑定完成', async t => {
  let bound = false
  const { hook, ctx } = await mount(t, 'useSsoBindings', [], {
    getSsoBinds_api: () => [{ id: 'wechat', name: '微信', provider: 'wechat-official-account', bound, features: ['ssoUnsupportedRedirect'] }],
  })
  assert.equal(hook.bindings.value.length, 1)
  hook.bind(hook.bindings.value[0])
  ctx.streams[0].next({ type: 'init', result: 'https://example.test/authorization' })
  assert.equal(hook.bindingState.value, 'active')
  ctx.streams[0].next({ type: 'success', result: { bound: true } })
  await flush()
  assert.equal(hook.bindingState.value, 'failed')
  hook.bind(hook.bindings.value[0])
  bound = true
  ctx.streams[1].next({ type: 'success', result: { bound: true } })
  await flush()
  assert.equal(hook.binding.value, undefined)
  assert.equal(ctx.streams[1].observed, false)
})
test('取消扫码绑定会清理订阅，旧事件不能影响重试', async t => {
  const { hook, ctx } = await mount(t, 'useSsoBindings')
  const item = hook.bindings.value[0]
  hook.bind(item)
  const previous = ctx.streams[0]
  hook.closeBinding()
  assert.equal(previous.observed, false)
  hook.bind(item)
  previous.next({ type: 'success', result: { bound: true } })
  assert.equal(hook.bindingState.value, 'loading')
  ctx.streams[1].complete()
  assert.equal(hook.bindingState.value, 'expired')
  hook.closeBinding()
})

test('基本信息展示接口最近登录时间，不用活跃时间或空值冒充', async t => {
  const { hook, ctx, exports: model } = await mount(t, 'useBasicProfile', [() => ({ canEdit: true, items: [] })])
  ctx.user.userInfo.lastRequestTime = 1800000000000
  assert.equal(hook.fields.value.some(field => field.key === 'loginTime'), false)
  ctx.user.userInfo.loginInfo = { loginTime: 1700000000000 }
  const field = hook.fields.value.find(item => item.key === 'loginTime')
  assert.equal(field.label, 'PersonalCenter.latestLogin')
  assert.ok(field.value.startsWith(model.tokenDate(1700000000000)))
  ctx.user.userInfo.loginInfo = { loginTime: 0 }
  assert.equal(hook.fields.value.some(item => item.key === 'loginTime'), false)
  ctx.user.userInfo.loginInfo = { loginTime: NaN }
  assert.equal(hook.fields.value.some(item => item.key === 'loginTime'), false)
})

test('单点登录保留接口返回的全部绑定状态，仅允许支持的入口发起绑定', async t => {
  const getBindings = () => [
    { id: 'legacy-bound', name: '旧账号', provider: 'legacy', bound: true, features: ['ssoUnsupportedRedirect'] },
    { id: 'legacy-unbound', name: '旧入口', provider: 'legacy', bound: false, features: ['ssoUnsupportedRedirect'] },
    { id: 'wechat', name: '微信', provider: 'wechat-official-account', bound: false, features: ['ssoUnsupportedRedirect'] },
    { id: 'dingtalk', name: '钉钉', provider: 'dingtalk-ent-app', bound: false, features: ['ssoUnsupportedRedirect'] },
    { id: 'oauth', name: '标准入口', provider: 'oauth', bound: false, features: [] },
  ]
  const { hook, ctx } = await mount(t, 'useSsoBindings', [], { getSsoBinds_api: getBindings })
  assert.deepEqual(hook.bindings.value.map(item => [item.id, item.bound]), [
    ['legacy-bound', true], ['legacy-unbound', false], ['wechat', false], ['dingtalk', false], ['oauth', false],
  ])
  assert.equal(hook.boundCount.value, 1)
  const item = id => hook.bindings.value.find(binding => binding.id === id)
  assert.equal(hook.canBindSso(item('legacy-unbound')), false)
  assert.equal(hook.canBindSso(item('wechat')), true)
  assert.equal(hook.canBindSso(item('dingtalk')), true)
  assert.equal(hook.canBindSso(item('oauth')), true)
  const redirects = []
  ctx.window.open = url => { redirects.push(url) }
  hook.bind(item('legacy-unbound'))
  assert.deepEqual(redirects, [])
  hook.bind(item('oauth'))
  assert.deepEqual(redirects, ['/api/application/sso/oauth/login?autoCreateUser=false&browserHandoff=true'])
  assert.equal(ctx.calls.filter(call => call.method === 'binding.start').length, 0)
  hook.bind(item('dingtalk'))
  assert.equal(ctx.calls.filter(call => call.method === 'binding.start').length, 1)
  hook.closeBinding()
})

test('单点登录接口返回空数组时不标记为查询失败', async t => {
  const { hook } = await mount(t, 'useSsoBindings', [], { getSsoBinds_api: () => [] })
  assert.deepEqual(hook.bindings.value, [])
  assert.equal(hook.failed.value, false)
})

test('单点绑定接口失败时报告错误并可恢复，不能误报未绑定', async t => {
  let failing = false
  const rows = [{ id: 'one', name: '账号', provider: 'oauth', bound: true, features: [] }]
  const { hook } = await mount(t, 'useSsoBindings', [], {
    getSsoBinds_api: () => {
      if (failing) throw new Error('network')
      return rows
    },
  })
  assert.equal(hook.bindings.value[0].bound, true)
  failing = true
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.equal(hook.bindings.value[0].bound, true)
  failing = false
  await hook.load()
  assert.equal(hook.failed.value, false)
})

test('绑定查询返回失败或无效数据时保留已有状态并提供重试', async t => {
  const { hook, ctx } = await mount(t, 'useSsoBindings', [], {
    getSsoBinds_api: () => [{ id: 'one', name: '账号', provider: 'oauth', bound: true, features: [] }],
  })
  const request = ctx.request
  ctx.request = async (method, args) => method === 'getSsoBinds_api'
    ? { success: false, status: 200, result: [] }
    : request(method, args)
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.equal(hook.bindings.value[0].bound, true)
  ctx.request = async (method, args) => method === 'getSsoBinds_api'
    ? { success: true, status: 200, result: null }
    : request(method, args)
  await hook.load()
  assert.equal(hook.failed.value, true)
  assert.equal(hook.bindings.value[0].bound, true)
  ctx.request = request
  await hook.load()
  assert.equal(hook.failed.value, false)
})

test('单点绑定列表兼容接口直接返回的数组', async t => {
  const { hook, ctx } = await mount(t, 'useSsoBindings')
  const request = ctx.request
  ctx.request = async (method, args) => method === 'getSsoBinds_api'
    ? [{ id: 'direct', name: '直接返回', provider: 'oauth', bound: true, features: [] }]
    : request(method, args)
  await hook.load()
  assert.equal(hook.failed.value, false)
  assert.equal(hook.bindings.value[0].id, 'direct')
  assert.equal(hook.bindings.value[0].bound, true)
})


test('公共条件筛选组合状态和内容，contains 只转换一次且保留来源范围', async t => {
  const saved = []
  const { hook, exports: model } = await mount(t, 'useNotificationRecords', [
    { category: 'notification', children: [row] }, state => saved.push(state),
  ])
  const raw = [{ column: 'message', termType: 'like', value: '温度 50%' }]
  hook.filterTerms.value = raw
  const filter = model.buildQueryFilter(raw, hook.filterFields.value)
  hook.onFilterChange({ terms: filter.terms, filter, where: '' })
  const contains = hook.queryParams.value.terms[0].value
  const stateTerm = { column: 'state', termType: 'eq', value: 'unread' }
  hook.filterTerms.value = [...raw, stateTerm]
  const withState = model.buildQueryFilter(hook.filterTerms.value, hook.filterFields.value)
  hook.onFilterChange({ terms: hook.filterTerms.value, filter: withState, where: '' })
  assert.equal(hook.queryParams.value.terms[0].value, contains)
  assert.equal(hook.queryParams.value.terms[1].value, 'unread')
  assert.deepEqual(hook.defaultParams.value.terms[0].value, ['alarm'])
  hook.filterTerms.value = raw
  hook.onFilterChange({ terms: raw, filter: model.buildQueryFilter(raw, hook.filterFields.value), where: '' })
  assert.equal(hook.queryParams.value.terms.length, 1)
  assert.equal(hook.queryParams.value.terms[0].column, 'message')
  hook.filterTerms.value = []
  hook.onFilterChange({ terms: [], filter: { terms: [] }, where: '' })
  assert.deepEqual(saved.at(-1).params.terms, [])
})

test('公共矩阵只操作实际存在的接收渠道', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings')
  assert.equal(hook.providers.value[0].provider, row.provider)
  assert.deepEqual(hook.tableColumns.value.map(column => column.key), ['topic', ...hook.displayedTypes.value])
  assert.equal(hook.matrixCells(row.provider, 'inside-mail')[0].checked, true)
  assert.deepEqual(hook.matrixCells('missing', 'inside-mail'), [])
  await hook.toggleMatrixChannel('missing', channel, false)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  await hook.toggleMatrixChannel(row.provider, channel, false)
  assert.equal(hook.matrixCells(row.provider, 'inside-mail')[0].checked, false)
})

test('接收渠道摘要区分可用、未配置与未绑定，联系方式设置沿用当前账号资料', async t => {
  const phoneChannels = ['voice', 'sms'].map(type => ({
    id: type, name: type, channelProvider: 'notifier-' + type, channelConfiguration: { templateId: type + '-template' },
  }))
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [{ ...row, channels: [...row.channels, ...phoneChannels] }],
    getNotificationNotifierConfigs_api: () => {
      throw Object.assign(new Error('forbidden'), { isAxiosError: true, response: { status: 403 } })
    },
  })
  assert.equal(hook.receiverStatus('inside-mail'), 'PersonalCenter.channelEnabled')
  assert.equal(hook.insideMailEnabled.value, true)
  assert.equal(hook.receiverStatus('notifier-email'), 'test@example.test')
  assert.equal(hook.channelHeaderAction('notifier-email'), undefined)
  for (const type of ['notifier-voice', 'notifier-sms']) {
    assert.equal(hook.receiverStatus(type), 'PersonalCenter.notificationNoPhone')
    assert.equal(hook.channelHeaderAction(type), 'phone-section')
  }
  ctx.user.userInfo.telephone = '13800138000'
  for (const type of ['notifier-voice', 'notifier-sms']) {
    assert.equal(hook.receiverStatus(type), '13800138000')
    assert.equal(hook.channelHeaderAction(type), undefined)
  }
  ctx.user.userInfo.email = ''
  assert.equal(hook.receiverStatus('notifier-email'), 'PersonalCenter.notificationNoEmail')
  assert.equal(hook.channelHeaderAction('notifier-email'), 'email-section')
  assert.equal(hook.receiverStatus('notifier-dingTalk'), 'PersonalCenter.channelUnconfiguredAdmin')
  assert.equal(hook.channelHeaderAction('notifier-dingTalk'), undefined)
  const admin = await mount(t, 'useNotificationSettings', [], { __menus: ['system/MessageNotification/Templates'] })
  assert.equal(admin.hook.channelHeaderAction('notifier-dingTalk'), 'configure')
  assert.equal(admin.hook.receiverStatus('notifier-dingTalk'), 'PersonalCenter.channelUnconfigured')
  admin.hook.checkTemplate(admin.hook.providers.value[0], 'notifier-dingTalk')
  assert.deepEqual(admin.ctx.calls.at(-1), dingPage('Templates', 'alarm', { channel: 'dingTalk:dingTalkMessage' }))
})

test('密码校验区分错误原因、显式失败、异常及确认不一致', async t => {
  const { hook, ctx } = await mount(t, 'usePasswordValidation', [ref({ newPassword: 'new-secret' })])
  await hook.old({}, 'old-secret')
  const request = ctx.request
  ctx.request = async () => ({ success: true, status: 200, result: { passed: false, reason: '当前密码错误' } })
  await assert.rejects(hook.old({}, 'wrong'), /currentPasswordNotVerified: 当前密码错误/)
  ctx.request = async () => ({ success: false, status: 200, result: { passed: true } })
  await assert.rejects(hook.old({}, 'wrong'), /validationUnavailable/)
  ctx.request = async () => ({ success: true, status: 200 })
  await assert.rejects(hook.new({}, 'new-secret'), /validationUnavailable/)
  ctx.request = async () => { throw new Error('offline') }
  await assert.rejects(hook.new({}, 'new-secret'), /validationUnavailable/)
  ctx.request = request
  const before = ctx.calls.length
  await assert.rejects(hook.confirm({}, 'different'), /010161-18/)
  assert.equal(ctx.calls.length, before)
  await hook.confirm({}, 'new-secret')
  assert.deepEqual(ctx.messages, [])
})

test('五类接收方式按具体业务记录进入模板页，配置入口沿用当前菜单', async t => {
  const business = { ...row, id: 'scope-specific-business', channels: [channel] }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Templates'], getAllNotice: () => [business],
  })
  for (const type of ['email', 'dingTalk', 'weixin', 'voice', 'sms']) {
    hook.checkTemplate(hook.providers.value[0], `notifier-${type}`)
    assert.deepEqual(ctx.calls.at(-1), type === 'dingTalk'
      ? dingPage('Templates', business.id, { channel: 'dingTalk:dingTalkMessage' })
      : { method: 'openTemplate', args: [business.id, `notifier-${type}`] })
  }
  assert.equal(hook.canCheckTemplate(business, 'notifier-webhook'), false)
  const legacy = await mount(t, 'useNotificationSettings', [], { __menus: ['notice/channel'] })
  legacy.hook.checkTemplate(legacy.hook.providers.value[0], 'notifier-dingTalk')
  assert.equal(legacy.ctx.calls.some(call => ['openTemplate', 'jumpPage'].includes(call.method)), false)
  assert.equal(legacy.hook.unavailableType('notifier-dingTalk'), 'PersonalCenter.notificationChannelIncomplete')
})

test('返回模板配置后重读业务和订阅，多个资产范围按记录定位且不写入默认订阅', async t => {
  let channels = [channel]
  let subscriptions = []
  const business = id => ({ ...row, id, channels })
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Templates'],
    getAllNotice: () => [business('scope-a'), business('scope-b')], getNoticeList_api: () => subscriptions,
  })
  hook.checkTemplate(hook.providers.value[1], 'notifier-email')
  assert.deepEqual(ctx.calls.at(-1), { method: 'openTemplate', args: ['scope-b', 'notifier-email'] })
  channels = [channel, mail]
  subscriptions = [{ topicProvider: row.provider, notifyChannels: ['mail'], state: 'enabled' }]
  await ctx.refreshNotificationConfiguration()
  assert.equal(hook.matrixCells('scope-b', 'notifier-email')[0].checked, true)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  ctx.request = async () => { throw new Error('offline') }
  await hook.load()
  assert.equal(hook.canCheckTemplate(hook.providers.value[0], 'notifier-email'), false)
  await hook.toggleMatrixChannel('scope-b', mail, false)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('登录方式移除管理员配置提示，保留联系方式的通知设置链接和各行操作', () => {
  const filename = directory + 'components/LoginMethods/index.vue'
  const view = readFileSync(filename, 'utf8')
  const hook = readFileSync(directory + 'components/LoginMethods/useLoginMethods.ts', 'utf8')
  const { descriptor, errors } = parse(view, { filename })
  assert.deepEqual(errors, [])
  compileScript(descriptor, { id: filename, inlineTemplate: true })
  assert.doesNotMatch(view + hook, /login-methods__note|PersonalCenter\.(loginMethodsNote|ssoSettingsName)/)

  const template = descriptor.template.content
  const description = template.match(/<template [^>]*#description>([\s\S]*?)<\/template>/)?.[0] ?? ''
  assert.ok(description.includes("entry.kind === 'mobile' || entry.kind === 'email'"))
  assert.match(description, /<a-typography-link @click="emit\('notification-settings'\)">\s*{{\s*\$t\('PersonalCenter\.notifications'\)\s*}}/)
  assert.ok(template.includes("emit('password')"))
  assert.ok(template.includes("emit('edit', entry.kind === 'mobile' ? 'phone-section' : 'email-section')"))
  assert.ok(template.includes('@click="bind(entry.binding)"'))
  assert.ok(template.includes('@confirm="unbind(entry.binding.id)"'))
})

test('登录方式保持原型的单列表顺序与说明，不按后端登录配置拆分页面', async t => {
  const { hook, ctx } = await mount(t, 'useLoginMethods', [() => ({ contacts: {} })], {
    getIdentityProviders: () => { throw Error('not configured') },
  })
  assert.equal(hook.entries.value.find(entry => entry.kind === 'mobile').descriptionKey, 'PersonalCenter.phoneLoginHint')
  assert.equal(hook.entries.value.find(entry => entry.kind === 'email').descriptionKey, 'PersonalCenter.emailLoginHint')
  assert.deepEqual(hook.entries.value.map(entry => entry.kind), ['password', 'mobile', 'email', 'sso'])
  assert.equal(ctx.calls.some(call => call.method === 'getIdentityProviders'), false)
})

test('登录方式只将已验证身份标为绑定，第三方能力复用真实提供商', async t => {
  const profile = () => ({ contacts: { mobile: { value: '138****0000', verified: false }, email: { value: 'user@example.test', verified: true } } })
  const { hook } = await mount(t, 'useLoginMethods', [profile])
  assert.equal(hook.entries.value.find(entry => entry.kind === 'mobile').state, undefined)
  assert.equal(hook.entries.value.find(entry => entry.kind === 'email').state.bound, true)
  assert.equal(hook.entries.value.find(entry => entry.kind === 'email').state.text, 'PersonalCenter.verified')
  assert.equal(hook.entries.value.find(entry => entry.kind === 'sso').binding.id, 'wechat')
  assert.equal(hook.entries.value.filter(entry => entry.kind === 'sso').length, 1)
})

test('仅按真实密码修改时间展示原型提醒，缺失时不猜测初始密码', async t => {
  const old = await mount(t, 'useLoginMethods', [() => ({ contacts: {} })], {
    getPasswordChangeSetting_api: () => ({ content: String(dayjs().subtract(91, 'day').valueOf()) }),
  })
  const oldPassword = old.hook.entries.value.find(entry => entry.kind === 'password')
  assert.match(oldPassword.value, /PersonalCenter.passwordChangedAt/)
  assert.equal(oldPassword.state.status, 'warning')
  assert.equal(oldPassword.state.text, 'PersonalCenter.passwordChangeRecommended')
  const recent = await mount(t, 'useLoginMethods', [() => ({ contacts: {} })], {
    getPasswordChangeSetting_api: () => ({ content: String(dayjs().subtract(10, 'day').valueOf()) }),
  })
  assert.equal(recent.hook.entries.value.find(entry => entry.kind === 'password').state.text, 'PersonalCenter.configured')
  const missing = await mount(t, 'useLoginMethods', [() => ({ contacts: {} })])
  assert.equal(missing.hook.entries.value.find(entry => entry.kind === 'password').state, undefined)
  assert.equal(missing.hook.entries.value.find(entry => entry.kind === 'password').value, '')
})

test('第三方登录查询失败时不把错误展示为没有登录入口', async t => {
  const { hook } = await mount(t, 'useLoginMethods', [() => ({ contacts: {} })], { getSsoBinds_api: () => { throw Error('offline') } })
  assert.equal(hook.failed.value, true)
  assert.equal(hook.entries.value.some(entry => entry.kind === 'sso'), false)
})

test('未配置第三方登录入口时不额外创建不可操作的占位行', async t => {
  const { hook } = await mount(t, 'useLoginMethods', [() => ({ contacts: {} })], { getSsoBinds_api: () => [] })
  assert.equal(hook.failed.value, false)
  assert.equal(hook.entries.value.some(entry => entry.kind === 'sso'), false)
  assert.deepEqual(hook.entries.value.map(entry => entry.kind), ['password', 'mobile', 'email'])
})

test('第三方解绑和令牌撤销明确失败时不误报成功', async t => {
  const binding = await mount(t, 'useSsoBindings')
  const bindingRequest = binding.ctx.request
  binding.ctx.request = async (method, args) => method === 'unBind_api'
    ? { success: false, status: 200 }
    : bindingRequest(method, args)
  const before = binding.ctx.calls.filter(call => call.method === 'getSsoBinds_api').length
  await binding.hook.unbind('wechat')
  assert.equal(binding.hook.failed.value, true)
  assert.equal(binding.ctx.calls.filter(call => call.method === 'getSsoBinds_api').length, before)
  const token = { id: 'forever', expires: 0 }
  const tokens = await mount(t, 'usePersonalToken', [], { getCreatedPersonalTokens_api: () => [token] })
  const tokenRequest = tokens.ctx.request
  tokens.ctx.request = async (method, args) => method === 'deletePersonalToken_api'
    ? { success: false, status: 200 }
    : tokenRequest(method, args)
  await tokens.hook.handleDelete(token)
  assert.equal(tokens.hook.deleteError.value, true)
  assert.deepEqual(tokens.hook.tokenList.value, [token])
  assert.deepEqual(tokens.ctx.messages, [])
})

test('令牌按有效期和停用状态分区，撤销失败保留记录并可重试', async t => {
  const now = Date.now()
  let tokens = [
    { id: 'forever', expires: -1 },
    { id: 'soon', expires: now + 3600000 },
    { id: 'expired', expires: now - 1000 },
    { id: 'disabled', expires: now + 86400000, status: 'disabled' },
    { id: 'unknown', expires: null },
  ]
  let fail = true
  const { hook } = await mount(t, 'usePersonalToken', [], {
    getCreatedPersonalTokens_api: () => tokens,
    deletePersonalToken_api: id => { if (fail) throw Error('network'); tokens = tokens.filter(token => token.id !== id); return true },
  })
  assert.deepEqual(hook.tokenGroups.value.active.map(token => token.id), ['forever', 'soon'])
  assert.deepEqual(hook.tokenGroups.value.inactive.map(token => token.id), ['expired', 'disabled'])
  assert.deepEqual(hook.tokenGroups.value.unknown.map(token => token.id), ['unknown'])
  await hook.handleDelete(tokens[0])
  assert.equal(hook.deleteError.value, true)
  assert.equal(hook.tokenList.value.length, 5)
  fail = false
  await hook.handleDelete(tokens[0])
  await flush()
  assert.equal(hook.deleteError.value, false)
  assert.deepEqual(hook.tokenGroups.value.active.map(token => token.id), ['soon'])
})


test('消息中心过滤关闭的公告分类，并保留普通通知', async t => {
  const { hook, ctx } = await mount(t, 'useStationMessage', [], {
    getTypeList_api: () => [{ id: 'bulletin', name: 'Bulletin' }],
    __filterProviders: providers => providers.filter(id => id !== 'bulletin'),
  })
  assert.deepEqual(hook.tabs.value.map(group => group.key), ['notification'])
  assert.deepEqual(hook.tabs.value[0].children.map(item => item.provider), ['alarm'])
  const counts = ctx.calls.filter(call => call.method === 'getUnreadSummary_api')
  assert.ok(counts.length > 0)
  assert.ok(counts.every(call => !JSON.stringify(call.args).includes('bulletin')))
  await hook.markAllRead()
  assert.deepEqual(ctx.calls.find(call => call.method === 'changeAllStatus').args, ['_read', ['alarm']])
})

test('消息中心等待公告能力再创建分类，开启时保留公告入口', async t => {
  const probe = deferred()
  const { hook } = await mount(t, 'useStationMessage', [], {
    __filterProviders: () => probe.promise,
  })
  assert.deepEqual(hook.tabs.value, [])
  probe.resolve(['alarm', 'bulletin'])
  await flush()
  assert.deepEqual(hook.tabs.value.map(group => group.key), ['notification', 'announcement'])
})


test('原表头配置入口只在唯一业务时定位具体记录，多范围时要求目录选择', async t => {
  let records = [{ ...row, id: 'scope-a', channels: [channel] }]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Templates'], getAllNotice: () => records,
  })
  assert.equal(hook.channelHeaderAction('notifier-email'), 'configure')
  hook.openChannelSettings('notifier-email')
  assert.deepEqual(ctx.calls.at(-1), { method: 'openTemplate', args: ['scope-a', 'notifier-email', { channel: 'email:embedded' }] })
  records = [...records, { ...records[0], id: 'scope-b' }]
  await hook.load()
  hook.openChannelSettings('notifier-email')
  assert.deepEqual(ctx.calls.at(-1), { method: 'openTemplate', args: ['', 'notifier-email', { channel: 'email:embedded' }] })
})

test('有配置权限的账号可从五类未配置渠道定位各自渠道页', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Channels', 'system/MessageNotification/Templates'],
    getAllNotice: () => [{ ...row, channels: [channel] }], getNotificationNotifierConfigs_api: () => [],
  })
  for (const [type, provider] of [['email', 'embedded'], ['dingTalk', 'dingTalkMessage'], ['weixin', 'corpMessage'], ['voice', 'aliyun'], ['sms', 'aliyunSms']]) {
    assert.equal(hook.channelHeaderAction(`notifier-${type}`), 'configure')
    assert.equal(hook.receiverStatus(`notifier-${type}`), 'PersonalCenter.channelUnconfigured')
    hook.openChannelSettings(`notifier-${type}`)
    assert.deepEqual(ctx.calls.at(-1), type === 'dingTalk'
      ? dingPage('Channels', '', { channel: `${type}:${provider}` })
      : { method: 'openChannel', args: ['', `notifier-${type}`, { channel: `${type}:${provider}` }] })
  }
  assert.equal(ctx.calls.some(call => call.method === 'openTemplate' || call.method === 'save_api'), false)
})

test('五类渠道已配置但模板缺失时定位对应业务和模板渠道', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Templates'], getAllNotice: () => [{ ...row, id: 'scope-a', channels: [channel] }],
  })
  for (const [type, provider] of [['email', 'embedded'], ['dingTalk', 'dingTalkMessage'], ['weixin', 'corpMessage'], ['voice', 'aliyun'], ['sms', 'aliyunSms']]) {
    assert.equal(hook.channelHeaderAction(`notifier-${type}`), 'configure')
    hook.openChannelSettings(`notifier-${type}`)
    assert.deepEqual(ctx.calls.at(-1), type === 'dingTalk'
      ? dingPage('Templates', 'scope-a', { channel: `${type}:${provider}` })
      : { method: 'openTemplate', args: ['scope-a', `notifier-${type}`, { channel: `${type}:${provider}` }] })
  }
})

test('历史群通道不作为个人订阅或配置入口，企业微信服务号不作为工作通知', async t => {
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Channels', 'system/MessageNotification/Templates'],
    getAllNotice: () => [{ ...row, channels: [channel, { id: 'legacy-delivery', name: '钉钉群通知', channelProvider: 'notifier-dingTalk', channelConfiguration: { notifierId: 'legacy', templateId: 'legacy-template' } }] }],
    getNotificationNotifierConfigs_api: () => [
      { id: 'legacy', type: 'dingTalk', provider: 'dingTalkRobotWebHook' },
      { id: 'official', type: 'weixin', provider: 'officialMessage' },
    ],
  })
  assert.deepEqual(hook.matrixCells(row.provider, 'notifier-dingTalk'), [])
  assert.equal(hook.receiverStatus('notifier-dingTalk'), 'PersonalCenter.channelUnconfigured')
  assert.equal(hook.channelHeaderAction('notifier-dingTalk'), 'configure')
  hook.openChannelSettings('notifier-dingTalk')
  assert.deepEqual(ctx.calls.at(-1), dingPage('Channels', '', { channel: 'dingTalk:dingTalkMessage' }))
  hook.openChannelSettings('notifier-weixin')
  assert.deepEqual(ctx.calls.at(-1), { method: 'openChannel', args: ['', 'notifier-weixin', { channel: 'weixin:corpMessage' }] })
  const bound = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Templates'],
    getAllNotice: () => [{ ...row, id: 'scope-b', channels: [{ id: 'mail', channelProvider: 'notifier-email', channelConfiguration: { notifierId: 'actual' } }] }],
    getNotificationNotifierConfigs_api: () => [{ id: 'actual', type: { value: 'email' }, provider: { value: 'customSmtp' } }],
  })
  bound.hook.openChannelSettings('notifier-email')
  assert.deepEqual(bound.ctx.calls.at(-1), { method: 'openTemplate', args: ['scope-b', 'notifier-email', { channel: 'email:customSmtp' }] })
})

test('配置查询失败不误判未配置，不影响已有订阅保存，重试后恢复跳转', async t => {
  let offline = true
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Channels'],
    getNotificationNotifierConfigs_api: () => { if (offline) throw new Error('offline'); return [] },
  })
  assert.equal(hook.configsFailed.value, true)
  assert.equal(hook.failed.value, false)
  hook.openChannelSettings('notifier-dingTalk')
  assert.equal(ctx.calls.some(call => ['openChannel', 'openTemplate', 'jumpPage'].includes(call.method)), false)
  assert.equal(hook.receiverStatus('notifier-dingTalk'), 'PersonalCenter.notificationChannelInfoUnavailable')
  await hook.toggle(row, mail, false)
  assert.equal(ctx.calls.filter(call => call.method === 'save_api').length, 1)
  offline = false
  await hook.load()
  assert.equal(hook.configsFailed.value, false)
  hook.openChannelSettings('notifier-dingTalk')
  assert.deepEqual(ctx.calls.at(-1), dingPage('Channels', '', { channel: 'dingTalk:dingTalkMessage' }))
})

test('返回配置页刷新后定位模板和回显接收邮箱，不自动订阅', async t => {
  let configs = [], channels = [channel]
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    __menus: ['system/MessageNotification/Channels', 'system/MessageNotification/Templates'],
    getAllNotice: () => [{ ...row, id: 'scope-a', channels }], getNotificationNotifierConfigs_api: () => configs,
  })
  ctx.user.userInfo.email = ''
  hook.openChannelSettings('notifier-email')
  assert.equal(ctx.calls.at(-1).method, 'openChannel')
  configs = [{ id: 'smtp', type: 'email', provider: 'embedded' }]
  await ctx.refreshNotificationConfiguration()
  hook.openChannelSettings('notifier-email')
  assert.deepEqual(ctx.calls.at(-1), { method: 'openTemplate', args: ['scope-a', 'notifier-email', { channel: 'email:embedded' }] })
  channels = [channel, { ...mail, channelConfiguration: { templateId: 'mail-template', notifierId: 'smtp' } }]
  await ctx.refreshNotificationConfiguration()
  assert.equal(hook.channelHeaderAction('notifier-email'), 'email-section')
  assert.equal(hook.receiverStatus('notifier-email'), 'PersonalCenter.notificationNoEmail')
  ctx.user.userInfo.email = 'new@example.test'
  assert.equal(hook.channelHeaderAction('notifier-email'), undefined)
  assert.equal(hook.receiverStatus('notifier-email'), 'new@example.test')
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
})

test('无效渠道查询响应不能当作空配置或生成错误跳转', async t => {
  for (const response of [undefined, {}, [{ id: 'incomplete' }], [null]]) {
    const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
      __menus: ['system/MessageNotification/Channels', 'system/MessageNotification/Templates'],
      getNotificationNotifierConfigs_api: () => response,
    })
    assert.equal(hook.configsFailed.value, true)
    hook.openChannelSettings('notifier-dingTalk')
    assert.equal(ctx.calls.some(call => ['openChannel', 'openTemplate', 'jumpPage'].includes(call.method)), false)
  }
})

test('Telegram fixed Chat ID channels follow the backend explicit policy and cannot create personal subscriptions', async t => {
  const channel = { id: 'telegram-business', name: 'Telegram', channelProvider: 'notifier-telegram', channelConfiguration: { templateId: 'telegram-template', notifierId: 'telegram-bot' } }
  const row = { id: 'alarm-config', provider: 'alarm-device', name: 'Device alarm', channels: [channel] }
  const { hook, ctx } = await mount(t, 'useNotificationSettings', [], {
    getAllNotice: () => [row],
    getNotificationChannelDefinitions_api: () => [{ id: 'notifier-telegram', name: 'Telegram', receiverPolicy: 'explicit' }],
    getNotificationNotifierConfigs_api: () => [{ id: 'telegram-bot', type: 'telegram', provider: 'bot' }],
  })
  assert.equal(hook.channelTypes.value.includes('notifier-telegram'), false)
  assert.equal(hook.displayedTypes.value.includes('notifier-telegram'), false)
  assert.equal(hook.channelIcon('notifier-telegram'), '/assets/telegram.png')
  assert.equal(hook.channelUnavailable(channel), 'PersonalCenter.notificationPersonalSubscriptionUnsupported')
  await hook.toggle(row, channel, true)
  assert.equal(ctx.calls.some(call => call.method === 'save_api'), false)
  assert.equal(hook.pendingBinding.value, undefined)
})
