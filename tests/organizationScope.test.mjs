import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as pinia from 'pinia'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

const source = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
function load(text, dependencies = {}) {
  const module = { exports: {} }
  const { code } = transformSync(text, { loader: 'ts', format: 'cjs', define: { 'import.meta.env': '{}' } })
  new Function('require', 'module', 'exports', code)(name => {
    assert.ok(Object.hasOwn(dependencies, name), name)
    return dependencies[name]
  }, module, module.exports)
  return module.exports
}

const persistence = load(source('utils/organization-scope.ts'))
const { setOrganizationScope, getOrganizationScope } = persistence
const applicationScope = load(source('utils/application-scope.ts'), {
  './deployment': {}, './project-path': {}, './organization-scope': persistence,
})
const { applyApplicationScopeHeaders, PROJECT_APPLICATION_SCOPE } = applicationScope
const header = 'X-Asset-Scope'
const memoryStorage = () => {
  const values = new Map()
  return {
    get length() { return values.size },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}

function fixture(context, isCloudTenantRuntime = () => false) {
  const previous = globalThis.window
  globalThis.window = { sessionStorage: memoryStorage(), location: { pathname: '/project/' } }
  context.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous })
  const entry = { type: 'application', applicationId: 'app', kind: 'business' }
  const { useOrganizationScopeStore } = load(source('store/organizationScope.ts'), {
    vue, pinia, '../utils/organization-scope': persistence,
    '../utils/application-scope': applicationScope,
    '../utils/project-runtime': { getApplicationRuntimeEntry: () => entry, isCloudTenantRuntime },
  })
  const createStore = () => useOrganizationScopeStore(pinia.createPinia())
  return { entry, createStore, scope: createStore() }
}

test('cloud tenant entry clears only its own selection on startup, selection and sync', context => {
  const { createStore, entry } = fixture(context, () => true)
  entry.applicationId = undefined
  setOrganizationScope('keep', 'other')
  setOrganizationScope('old')
  const scope = createStore()
  assert.equal(scope.currentOrgId, undefined)
  const headers = {}
  applyApplicationScopeHeaders(headers, undefined)
  assert.deepEqual(headers, {})
  scope.setOrganization('team')
  assert.equal(getOrganizationScope(), undefined)
  assert.equal(scope.currentOrgId, undefined)
  setOrganizationScope('team')
  scope.syncAvailableOrganizations(['team'])
  assert.equal(getOrganizationScope(), undefined)
  assert.equal(scope.currentOrgId, undefined)
  assert.equal(scope.revision, 0)
  assert.equal(getOrganizationScope('other'), 'keep')
})

test('selection is isolated by browser session, pathname and application within a shared installation', () => {
  const storage = memoryStorage()
  setOrganizationScope(' 0 ', undefined, storage, '/one/')
  setOrganizationScope('org:office', 'app', storage, '/one/')
  assert.equal(getOrganizationScope(undefined, storage, '/one/'), '0')
  assert.equal(getOrganizationScope('app', storage, '/one/'), 'office')
  assert.equal(getOrganizationScope('app', storage, '/two/'), undefined)
  assert.equal(getOrganizationScope('other', storage, '/one/'), undefined)
  assert.equal(getOrganizationScope('app', memoryStorage(), '/one/'), undefined)
  setOrganizationScope(' ', 'app', storage, '/one/')
  assert.equal(getOrganizationScope('app', storage, '/one/'), undefined)
  assert.equal(getOrganizationScope(undefined, storage, '/one/'), '0')
})

test('zero, single and combined scopes follow the wire format and independent opt-outs', context => {
  const { scope } = fixture(context)
  const headers = {}
  applyApplicationScopeHeaders(headers, undefined)
  assert.deepEqual(headers, {})
  scope.setOrganization('team')
  const cases = [
    [undefined, undefined, undefined, '["business_application:app","org:team"]'],
    [false, undefined, undefined, 'org:team'],
    [PROJECT_APPLICATION_SCOPE, undefined, undefined, 'org:team'],
    [undefined, undefined, false, 'business_application:app'],
    [false, undefined, false, undefined],
    [undefined, false, undefined, undefined],
    ['business_application:other', undefined, 'org:0', '["business_application:other","org:0"]'],
  ]
  for (const [application, project, org, expected] of cases) {
    const request = {}
    applyApplicationScopeHeaders(request, application, 'app', project, org)
    assert.deepEqual(request, expected ? { [header]: expected } : {})
  }
  assert.equal(scope.currentOrgId, 'team')
})

test('explicit headers override defaults, later scopes win and retry never duplicates a type', context => {
  fixture(context).scope.setOrganization('stored')
  const headers = {
    'x-asset-scope': 'org:earlier',
    'X-ASSET-SCOPE': '["device:1","business_application:business_application:b","org:new","device:2",null,"","org:"]',
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    applyApplicationScopeHeaders(headers, undefined, 'app')
    assert.deepEqual(headers, { [header]: '["business_application:b","org:new","device:2"]' })
  }
  applyApplicationScopeHeaders(headers, 'explicit', 'app', undefined, 'target')
  assert.equal(headers[header], '["business_application:explicit","org:target","device:2"]')
  applyApplicationScopeHeaders(headers, 'explicit', 'app', false)
  assert.equal(headers[header], '["org:target","device:2"]')
  applyApplicationScopeHeaders(headers, undefined, 'app', false, false)
  assert.deepEqual(headers, { [header]: 'device:2' })
  const invalid = { [header]: '[malformed' }
  applyApplicationScopeHeaders(invalid, undefined, 'app', false)
  assert.deepEqual(invalid, {})
})

test('restoration, membership validation and logout change revision only for effective selection changes', context => {
  const { scope, createStore, entry } = fixture(context)
  scope.setOrganization('team')
  scope.setOrganization(' org:team ')
  scope.syncAvailableOrganizations(['team'])
  assert.equal(scope.revision, 1)
  const restored = createStore()
  assert.equal(restored.currentOrgId, 'team')
  restored.syncAvailableOrganizations(['other'])
  restored.syncAvailableOrganizations([])
  assert.equal(restored.currentOrgId, undefined)
  assert.equal(restored.revision, 1)
  assert.equal(getOrganizationScope('app'), undefined)
  setOrganizationScope('branch', 'resolved-app')
  entry.applicationId = 'resolved-app'
  restored.syncAvailableOrganizations(['branch'])
  assert.equal(restored.currentOrgId, 'branch')
  restored.reset()
  restored.reset()
  assert.equal(restored.revision, 3)
  assert.equal(createStore().currentOrgId, undefined)
})

test('removing membership clears only the current entry; logout after losing application identity clears all entries', context => {
  const { scope, entry, createStore } = fixture(context)
  const storage = window.sessionStorage
  storage.setItem('jetlinks-web:organization-scope-other', 'keep')
  applicationScope.setApplicationScope('app')
  scope.setOrganization('team')
  setOrganizationScope('other', 'app-b')
  setOrganizationScope('project-team', undefined, storage, '/second/')
  scope.syncAvailableOrganizations([])
  assert.equal(getOrganizationScope('app'), undefined)
  assert.equal(getOrganizationScope('app-b'), 'other')
  assert.equal(getOrganizationScope(undefined, storage, '/second/'), 'project-team')
  scope.setOrganization('team')
  applicationScope.setApplicationScope()
  entry.applicationId = undefined
  scope.reset()
  assert.equal(scope.currentOrgId, undefined)
  assert.equal(scope.revision, 4)
  entry.applicationId = 'app'
  assert.equal(createStore().currentOrgId, undefined)
  assert.equal(storage.length, 1)
  assert.equal(storage.getItem('jetlinks-web:organization-scope-other'), 'keep')
})

test('profile updates keep application scope while authorization and settings ignore both scopes', async context => {
  fixture(context).scope.setOrganization('team')
  const calls = []
  const send = (url, data, config = {}) => {
    const headers = {}
    applyApplicationScopeHeaders(headers, config.applicationScope, 'app', config.projectContext, config.orgScope)
    calls.push({ url, data, config, scope: headers[header] })
  }
  const http = { '@jetlinks-web/core': { request: { get: send, put: send, post: send } } }
  const auth = load(source('api/auth.ts'), http)
  const theme = load(source('api/account/theme.ts'), http)
  const basis = load(source('api/system/basis.ts'), http)
  const account = load(source('api/account/center.ts'), {
    ...http, '../auth': auth, './theme': theme, '@jetlinks-web/utils': {},
    '@jetlinks-web-core/store/auth': {}, '@jetlinks-web-core/store/user': {},
    '@jetlinks-web-core/layout/components/noticeListHandler': {},
  })
  const profile = { name: 'Office' }
  await account.updateMeInfo_api(profile)
  assert.deepEqual(calls.pop(), { url: '/user/detail', data: profile, config: { orgScope: false }, scope: 'business_application:app' })
  await account.getMe_api()
  await theme.getThemeStyle_api()
  await basis.getDetails_api(['front'])
  await basis.preprocessorExists()
  assert.equal(calls.length, 4)
  assert.equal(calls[0].url, '/authorize/me')
  for (const { url, config, scope } of calls) {
    assert.equal(scope, undefined, url)
    assert.equal(config.orgScope, false, url)
    assert.equal(config.applicationScope, false, url)
  }
})

test('OAuth and the account home view explicitly request unscoped authorization', () => {
  for (const path of ['views/oauth/index.vue', 'views/account/center/components/HomeView/index.vue']) {
    const { descriptor } = parse(source(path), { filename: path })
    const script = compileScript(descriptor, { id: path }).content
    assert.match(script, /getMe_api\(\{\s*applicationScope: false,\s*orgScope: false\s*,?\s*\}\)/, path)
  }
})

test('account, login, application entry and menu calls opt out while ordinary queries retain the selection', async context => {
  fixture(context).scope.setOrganization('team')
  const calls = []
  const send = async (url, data, config = {}) => {
    const headers = { ...config.headers }
    applyApplicationScopeHeaders(headers, config.applicationScope, 'app', config.projectContext, config.orgScope)
    calls.push({ url, config, value: headers[header] })
    return { success: true, result: { dimensions: [] } }
  }
  const request = { get: send, post: send }
  const http = { '@jetlinks-web/core': { request, ndJson: request, Request: class {} } }
  const login = load(source('api/login.ts'), {
    ...http, '@jetlinks-web/utils': { getToken: () => 'token' }, './system/bind': {},
    '@jetlinks-web-core/router/login-transition': { beginLogoutRequest: () => () => {} },
  })
  const user = load(source('api/system/user.ts'), {
    ...http, '@jetlinks-web-core/utils/project-runtime': { getLegacyApplicationPathCode: () => '' },
    '@jetlinks-web-core/utils/project-storage': {},
  })
  const application = load(source('api/application.ts'), http)
  const menu = load(source('api/system/menu.ts'), { ...http, '@jetlinks-web-core/utils/application-scope': applicationScope })
  const auth = load(source('store/auth.ts'), {
    pinia, vue, 'lodash-es': { isArray: Array.isArray }, '@jetlinks-web-core/api/auth': load(source('api/auth.ts'), http),
  }).useAuthStore(pinia.createPinia())
  await Promise.all([
    login.login({}), login.logout(), login.scanLoginAsync('app'), user.detail(), auth.hasOnlyApplicationRoles(),
    application.getMyBusinessApplications(), application.getBusinessApplicationEntry('app'), application.bindMyBusinessApplication('app'),
    menu.getOwnMenuThree({}, 'other'), menu.getOwnMenuThree({}, false), menu.getMenuGrantDetail('role', 'member'),
  ])
  assert.equal(calls.length, 11)
  assert.deepEqual(calls.filter(call => call.url === '/menu/user-own/tree').map(call => call.value), ['business_application:other', undefined])
  for (const { url, config, value } of calls) {
    assert.equal(config.orgScope, false, url)
    assert.ok(!value?.includes('org:'), url)
  }
  await user.queryUserListNoPaging()
  assert.equal(calls.at(-1).value, '["business_application:app","org:team"]')
})

test('all three compiled shells place the organization switch immediately before language', () => {
  for (const path of ['components/project-shell/ProjectShellHeader.vue', 'shells/BasicLayoutShell.vue', 'shells/ApplicationLayoutPage.vue']) {
    const text = source(`layout/${path}`)
    assert.match(text, /<Org key="org" \/>\s*<Language key="Language" \/>/)
    assert.ok(text.trimEnd().split('\n').length <= 300)
    compileScript(parse(text, { filename: path }).descriptor, { id: path, inlineTemplate: true })
  }
})

test('organization popover selects, filters full names above eight choices and restores all organizations', async context => {
  const { scope } = fixture(context)
  const text = source('layout/components/Org.vue')
  assert.match(text, /<a-popover\s+v-if="organizations.length"[^>]*:arrow="false"[^>]*placement="bottomRight"[^>]*trigger="click"/)
  const script = compileScript(parse(text).descriptor, { id: 'org' })
  const user = vue.reactive({ availableOrganizations: [] })
  const translations = JSON.parse(source('locales/lang/zh.json'))
  const component = load(script.content, {
    vue, 'vue-i18n': { useI18n: () => ({ t: (key, args) => translations[key].replace('{name}', args?.name) }) },
    '@jetlinks-web-core/store': { useUserStore: () => user, useOrganizationScopeStore: () => scope },
  }).default
  const effects = vue.effectScope()
  context.after(() => effects.stop())
  const view = effects.run(() => vue.proxyRefs(component.setup({}, { expose() {} })))
  assert.equal(view.organizations.length, 0)
  user.availableOrganizations = Array.from({ length: 8 }, (_, index) => ({ id: `${index}`, name: `Team ${index}` }))
  assert.equal(view.searchable, false)
  user.availableOrganizations.push({ id: '9', name: 'Office', fullName: 'Region / Office' })
  assert.equal(view.searchable, true)
  view.open = true
  await vue.nextTick()
  view.keyword = ' region '
  assert.deepEqual(view.options.map(item => item.id), [undefined, '9'])
  view.select('9')
  await vue.nextTick()
  assert.equal(view.open, false)
  assert.equal(view.keyword, '')
  assert.equal(view.title, '组织范围：Office')
  assert.equal(scope.currentOrgId, '9')
  view.select(view.options[0].id)
  assert.equal(scope.currentOrgId, undefined)
  assert.equal(view.title, '组织范围：全部组织')
})

test('storage helpers tolerate missing window, SecurityError getter or restricted sessionStorage', context => {
  const broken = {
    get length() { throw new Error('blocked') },
    key() { throw new Error('blocked') },
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('blocked') },
    removeItem() { throw new Error('blocked') },
  }
  assert.doesNotThrow(() => persistence.clearOrganizationScopes(undefined))
  assert.doesNotThrow(() => persistence.setOrganizationScope('team', 'app', undefined))
  assert.equal(persistence.getOrganizationScope('app', undefined), undefined)
  assert.doesNotThrow(() => persistence.clearOrganizationScopes(broken))
  assert.doesNotThrow(() => persistence.setOrganizationScope('team', 'app', broken, '/p/'))
  assert.equal(persistence.getOrganizationScope('app', broken, '/p/'), undefined)

  const previous = globalThis.window
  const restricted = { location: { pathname: '/restricted/' } }
  Object.defineProperty(restricted, 'sessionStorage', {
    get() { throw new DOMException('Access denied', 'SecurityError') },
  })
  globalThis.window = restricted
  context.after(() => {
    persistence.clearOrganizationScopes()
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  assert.doesNotThrow(() => persistence.setOrganizationScope('team', 'app'))
  assert.equal(persistence.getOrganizationScope('app'), 'team')
  assert.doesNotThrow(() => persistence.clearOrganizationScopes())
  assert.equal(persistence.getOrganizationScope('app'), undefined)
})

test('command support, theme save, user view and document help calls opt out of organization scope', async context => {
  fixture(context).scope.setOrganization('team')
  const calls = []
  const send = async (url, data, config = {}) => {
    const headers = { ...config.headers }
    applyApplicationScopeHeaders(headers, config.applicationScope, 'app', config.projectContext, config.orgScope)
    calls.push({ url, config, scope: headers[header] })
    return { success: true, result: [] }
  }
  const request = { get: send, post: send, patch: send, put: send, remove: send }
  const http = { '@jetlinks-web/core': { request } }
  const commandSupports = load(source('api/commandSupports.ts'), http)
  const theme = load(source('api/account/theme.ts'), http)
  const auth = load(source('api/auth.ts'), http)
  const account = load(source('api/account/center.ts'), {
    ...http, '../auth': auth, './theme': theme, '@jetlinks-web/utils': {},
    '@jetlinks-web-core/store/auth': {}, '@jetlinks-web-core/store/user': {},
    '@jetlinks-web-core/layout/components/noticeListHandler': {},
  })
  const comm = load(source('api/comm.ts'), {
    ...http, '../services/file-address': { FileStatic: '/file/static' }, './share-authorization': {},
  })
  const doc = load(source('api/document.ts'), http)
  await Promise.all([
    commandSupports.hasCommandSupport('demo'),
    commandSupports.hasCommandService('demo'),
    theme.saveThemeStyle_api({ name: 'dark', content: '{}' }),
    account.getView_api(),
    account.setView_api({ content: 'comprehensive' }),
    account.getPasswordChangeSetting_api(),
    comm.existsAiAgentSupport(),
    comm.lowCodeUrl(),
    comm.saveSearchHistory({}, 'device'),
    comm.getSearchHistory('device'),
    comm.deleteSearchHistory('device', '1'),
    doc.getDocumentHelpSettings(),
    doc.getDocumentHelpContent({ code: 'p', key: 'k' }, new AbortController().signal),
  ])
  assert.equal(calls.length, 13)
  for (const { url, config, scope } of calls) {
    assert.equal(config.orgScope, false, url)
    assert.ok(!scope?.includes('org:'), url)
  }
  const themeSave = calls.find(item => item.url === '/user/settings/theme/style')
  assert.equal(themeSave.scope, undefined)
})

test('module application runtime uses project org scope and omits business_application header', context => {
  const { createStore, entry } = fixture(context)
  entry.type = 'application'
  entry.applicationId = 'fire-control'
  entry.kind = 'module'
  const scope = createStore()
  scope.setOrganization('team-a')
  assert.equal(getOrganizationScope(undefined), 'team-a')
  assert.equal(getOrganizationScope('fire-control'), undefined)

  const headers = {}
  applyApplicationScopeHeaders(headers, undefined, undefined)
  assert.equal(headers[header], 'org:team-a')
})
