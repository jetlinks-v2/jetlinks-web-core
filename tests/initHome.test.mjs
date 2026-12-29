import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { compileScript, compileStyleAsync, parse } from 'vue/compiler-sfc'

const root = resolve(import.meta.dirname, '../src')

const loadTs = (file, imports = {}) => {
  const module = { exports: {} }
  const require = name => {
    if (name === 'vue') return vue
    if (name in imports) return imports[name]
    throw new Error(`Unmocked import ${name}`)
  }
  const { code } = transformSync(readFileSync(resolve(root, file), 'utf8'), {
    loader: 'ts',
    format: 'cjs',
    define: { 'import.meta.glob': 'glob' },
  })
  new Function('require', 'module', 'exports', 'glob', code)(require, module, module.exports, () => ({}))
  return module.exports
}

const loadSfc = (file, imports = {}) => {
  const filename = resolve(root, file)
  const source = readFileSync(filename, 'utf8')
  const { descriptor, errors } = parse(source, { filename })
  assert.deepEqual(errors, [], `${file} SFC parse errors`)
  const compiled = compileScript(descriptor, { id: file, inlineTemplate: true })
  const module = { exports: {} }
  const require = name => {
    if (name === 'vue') return vue
    if (name in imports) return imports[name]
    throw new Error(`Unmocked SFC import ${name}`)
  }
  const { code } = transformSync(compiled.content, { loader: 'ts', format: 'cjs' })
  new Function('require', 'module', 'exports', code)(require, module, module.exports)
  return module.exports.default
}

const createTreeRenderer = () => {
  const createNode = (type, props = {}, text = '') => ({ type, props, text, children: [], parent: null })
  const insert = (child, parent, anchor) => {
    child.parent = parent
    if (anchor) {
      const idx = parent.children.indexOf(anchor)
      if (idx >= 0) { parent.children.splice(idx, 0, child); return }
    }
    parent.children.push(child)
  }
  const remove = child => {
    if (!child.parent) return
    const idx = child.parent.children.indexOf(child)
    if (idx >= 0) child.parent.children.splice(idx, 1)
    child.parent = null
  }
  const renderer = vue.createRenderer({
    createElement: type => createNode(type),
    createText: text => createNode('#text', {}, text),
    createComment: text => createNode('#comment', {}, text),
    insert,
    remove,
    setText: (node, text) => { node.text = text },
    setElementText: (node, text) => { node.children = [createNode('#text', {}, text)] },
    patchProp: (node, key, _prev, next) => { node.props[key] = next },
    parentNode: node => node.parent,
    nextSibling: node => {
      if (!node.parent) return null
      const idx = node.parent.children.indexOf(node)
      return idx >= 0 ? node.parent.children[idx + 1] || null : null
    },
  })
  return { renderer, createRoot: () => createNode('#root') }
}

const collectText = node => (
  node.type === '#text' ? node.text : (node.children || []).map(collectText).join('')
)

const findNodes = (node, predicate, acc = []) => {
  if (predicate(node)) acc.push(node)
  for (const child of node.children || []) findNodes(child, predicate, acc)
  return acc
}

const tick = async () => {
  await new Promise(resolve => setImmediate(resolve))
  await vue.nextTick()
  await new Promise(resolve => setImmediate(resolve))
  await vue.nextTick()
}

const useInitialization = loadTs('views/init-home/useInitialization.ts')
const menuUtils = loadTs('views/init-home/Menu/utils.ts')

test('init-home SFCs compile cleanly, stay within 300 lines, keep Role files intact, and cover zh/en/ja keys', async () => {
  const files = ['views/init-home/index.vue', 'views/init-home/Menu/index.vue']
  const locales = ['zh', 'en', 'ja'].map(lang => ({
    lang,
    messages: JSON.parse(readFileSync(resolve(root, `locales/lang/${lang}.json`), 'utf8')),
  }))

  for (const file of files) {
    const filename = resolve(root, file)
    const source = readFileSync(filename, 'utf8')
    assert.ok(source.split('\n').length <= 300, `${file} exceeds 300 lines`)
    const { descriptor, errors } = parse(source, { filename })
    assert.deepEqual(errors, [])
    const script = compileScript(descriptor, { id: file, inlineTemplate: true })
    assert.doesNotThrow(() => transformSync(script.content, { loader: 'ts' }))
    for (const style of descriptor.styles) {
      const result = await compileStyleAsync({
        source: style.content,
        filename,
        id: file,
        scoped: style.scoped,
        preprocessLang: style.lang,
      })
      assert.deepEqual(result.errors, [])
    }
    const keys = [...source.matchAll(/['"]((?:PlatformSettings|InitMenu|init-home\.index|Menu\.index)\.[^'"]+)['"]/g)].map(match => match[1])
    assert.ok(keys.length > 0, `${file} should reference locale keys`)
    for (const key of keys) {
      for (const { lang, messages } of locales) {
        assert.ok(messages[key], `Missing ${lang} locale key ${key} used in ${file}`)
      }
    }
  }

  const initPageSource = readFileSync(resolve(root, 'views/init-home/index.vue'), 'utf8')
  assert.doesNotMatch(initPageSource, /\.\/Role\/index\.vue/)
  assert.doesNotMatch(initPageSource, /<Role\b/)
  assert.doesNotMatch(initPageSource, /submitRole/)
  assert.equal(existsSync(resolve(root, 'views/init-home/Role/index.vue')), true)
  assert.equal(existsSync(resolve(root, 'views/init-home/Role/useInitializationRoles.ts')), true)
  assert.equal(existsSync(resolve(root, 'views/init-home/data/RoleData.ts')), true)
  for (const { lang, messages } of locales) {
    assert.ok(messages['data.RoleData.950813-34'], `Preserved Resource locale key missing in ${lang}`)
  }
})

test('createInitializationSteps omits role steps and only includes initial data in private deployments', () => {
  const handlers = {
    basic: async () => true,
    menu: async () => true,
    data: async () => true,
    finish: async () => true,
  }
  assert.deepEqual(useInitialization.createInitializationSteps(handlers, true).map(step => step.key), ['basic', 'menu', 'data', 'finish'])
  assert.deepEqual(useInitialization.createInitializationSteps(handlers, false).map(step => step.key), ['basic', 'menu', 'finish'])
})

for (const privateDeployment of [true, false]) {
  test(`init-home page (${privateDeployment ? 'private' : 'non-private'}) controls InitData mount, hint copy, and submission chain`, async t => {
    const calls = []
    let initDataMounted = false
    let redirectTo = ''
    globalThis.window = { location: { set href(value) { redirectTo = value }, get href() { return redirectTo } } }

    const stubComponent = (tag, exposed, onMount) => vue.defineComponent({
      setup(_, { expose }) {
        if (onMount) vue.onMounted(onMount)
        expose(exposed)
        return () => vue.h(tag)
      },
    })

    const InitPage = loadSfc('views/init-home/index.vue', {
      'vue-i18n': { useI18n: () => ({ t: (key, params) => (params?.step ? `${key}:${params.step}` : key) }) },
      '../../components/ContentPanel/index.vue': vue.defineComponent({
        props: { title: String },
        setup(props, { slots }) {
          return () => vue.h('section', { 'data-panel': props.title }, slots.default?.())
        },
      }),
      './Basic/index.vue': stubComponent('stub-basic', { submitBasic: async () => { calls.push('basic'); return true } }),
      './Menu/index.vue': stubComponent('stub-menu', { updateMenu: async () => { calls.push('menu'); return true } }),
      './initData/index.vue': stubComponent(
        'stub-init-data',
        { save: async () => { calls.push('data'); return true } },
        () => { initDataMounted = true },
      ),
      '@jetlinks-web-core/api/initHome': { saveInit: async () => { calls.push('finish'); return { success: true } } },
      '@jetlinks-web-core/utils/deployment': { isPrivateDeployment: () => privateDeployment },
      './useInitialization': useInitialization,
    })

    const { renderer, createRoot } = createTreeRenderer()
    const container = createRoot()
    const app = renderer.createApp(InitPage)
    app.component('a-alert', vue.defineComponent({
      props: { message: String },
      setup(props) { return () => vue.h('stub-alert', { message: props.message }) },
    }))
    app.component('a-button', vue.defineComponent({
      emits: ['click'],
      setup(_, { emit, slots }) { return () => vue.h('stub-button', { onClick: () => emit('click') }, slots.default?.()) },
    }))
    app.mount(container)
    t.after(() => app.unmount())
    await tick()

    assert.equal(initDataMounted, privateDeployment)
    assert.equal(findNodes(container, node => node.type === 'stub-init-data').length, privateDeployment ? 1 : 0)
    const text = collectText(container)
    assert.ok(text.includes(privateDeployment ? 'PlatformSettings.initHint' : 'PlatformSettings.initHintWithoutData'))

    const [submitButton] = findNodes(container, node => node.type === 'stub-button')
    await submitButton.props.onClick()
    await tick()

    assert.deepEqual(calls, privateDeployment ? ['basic', 'menu', 'data', 'finish'] : ['basic', 'menu', 'finish'])
    assert.equal(redirectTo, '/')
  })
}

test('groupMenusByOwner orders iot then app then extra owners, computes leaf counts, and resolves active tab', () => {
  const menus = [
    { id: 'c1', code: 'cloud/a', owner: 'cloud' },
    { id: 'a1', code: 'app/dash', owner: 'app', children: [{ id: 'a1-1', code: 'app/dash/1', owner: 'app' }, { id: 'a1-2', code: 'app/dash/2', owner: 'app' }] },
    { id: 'i1', code: 'device', owner: 'iot', children: [{ id: 'i1-1', code: 'device/product', owner: 'iot' }] },
    { id: 'i2', code: 'default-root' },
  ]
  const groups = menuUtils.groupMenusByOwner(menus, 'iot')
  assert.deepEqual(groups.map(group => [group.owner, group.count]), [['iot', 2], ['app', 2], ['cloud', 1]])
  assert.equal(groups.reduce((sum, group) => sum + group.count, 0), menuUtils.countLeafMenus(menus))
  assert.equal(menuUtils.resolveActiveMenuOwner(groups, ''), 'iot')
  assert.equal(menuUtils.resolveActiveMenuOwner(groups, 'app'), 'app')
  assert.equal(menuUtils.resolveActiveMenuOwner(groups, 'missing'), 'iot')

  const iotOnly = menuUtils.groupMenusByOwner([{ id: 'i1', code: 'device', owner: 'iot' }], 'iot')
  assert.deepEqual(iotOnly.map(group => group.owner), ['iot'])
  assert.deepEqual(menuUtils.groupMenusByOwner([], 'iot'), [])
})

test('resolveMenuDisplayName supports zh/en/ja messages and falls back safely', () => {
  const menu = {
    code: 'device',
    name: '设备管理',
    i18nMessages: { name: { zh_CN: '设备管理', en_US: 'Devices', ja_JP: 'デバイス管理' } },
  }
  assert.equal(menuUtils.resolveMenuDisplayName(menu, 'zh'), '设备管理')
  assert.equal(menuUtils.resolveMenuDisplayName(menu, 'en'), 'Devices')
  assert.equal(menuUtils.resolveMenuDisplayName(menu, 'ja'), 'デバイス管理')
  assert.equal(menuUtils.resolveMenuDisplayName({ code: 'fallback-code' }, 'en'), 'fallback-code')
})

test('init-home Menu groups preview tabs by owner, handles load failure/retry, and submits payloads by owner without mutating user center', async t => {
  let permissionResponse = { success: false, result: [] }
  const updateCalls = []
  const agentCalls = []
  const userCenter = {
    id: 'user-center',
    code: 'account-center',
    name: '个人中心',
    owner: 'iot',
    buttons: [{ id: 'view', name: '查看', permissions: [] }],
  }
  const agentButton = { id: 'access-ai-agent-code', name: '访问智能体', permissions: [] }
  const sourceMenus = [
    {
      id: 'app-root',
      code: 'app/home',
      name: '应用首页',
      owner: 'app',
      showPage: ['app-perm'],
      i18nMessages: { name: { zh_CN: '应用首页', en_US: 'App Home', ja: 'アプリホーム' } },
    },
    {
      id: 'base-root',
      code: 'system',
      name: '系统管理',
      owner: 'iot',
      children: [
        { id: 'base-menu', code: 'system/Menu', name: '菜单管理', showPage: ['menu'] },
        { id: 'base-role', code: 'system/Role', name: '角色管理', showPage: ['role'] },
      ],
    },
  ]

  const MenuView = loadSfc('views/init-home/Menu/index.vue', {
    'vue-i18n': { useI18n: () => ({ t: (key, args) => (args ? `${key}:${args.join(',')}` : key), locale: vue.ref('en') }) },
    '../data/baseMenu': { ACCESS_AI_AGENT_CODE_DATA: agentButton, USER_CENTER_MENU_DATA: userCenter },
    '../data': {
      __esModule: true,
      default: async () => structuredClone(sourceMenus),
      mergeTrees: (a, b) => [...a, ...b],
      handleMenuOptions: value => value,
    },
    '@jetlinks-web-core/api/initHome': {
      updateMenus: async (menus, owner) => { updateCalls.push({ owner, menus: JSON.parse(JSON.stringify(menus)) }); return { success: true } },
      systemVersion: async () => ({ success: true, result: { edition: 'enterprise' } }),
      queryModule: async () => ({ success: true, result: ['mqtt'] }),
      getSystemPermission: async () => permissionResponse,
    },
    '@jetlinks-web-core/utils/consts': { OpenMicroApp: false, OWNER_KEY: 'iot' },
    '@jetlinks-web/constants': { BASE_API: '/api' },
    '@jetlinks-web-core/store': { useApplication: () => ({ appList: [] }) },
    '@jetlinks-web-core/api/comm': { saveAgentList: async list => { agentCalls.push(list); return { success: true } } },
    '@jetlinks-web-core/utils/agent-page-points': { getAgentPagePointDeclarations: () => [{ clientId: 'pt-1' }] },
    '@jetlinks-web-core/layout/runtime/subscribedModules': {
      listSubscribedAppMetas: () => [
        { meta: { appId: 'fire-control' } },
        { meta: { appId: 'smart-park' } },
      ],
      resolveModuleAppDisplayName: (appId, t) => t(`SubscribedApps.${appId}`),
    },
    '@jetlinks-web-core/assets/init-home': { Menu: '/menu.png' },
    './utils': menuUtils,
  })

  const { renderer, createRoot } = createTreeRenderer()
  const container = createRoot()
  let exposed
  const Host = vue.defineComponent({
    setup() {
      const refComp = vue.ref()
      vue.watch(refComp, value => { exposed = value })
      return () => vue.h(MenuView, { ref: refComp })
    },
  })
  const app = renderer.createApp(Host)
  app.component('a-alert', vue.defineComponent({
    props: { message: String },
    setup(props, { slots }) { return () => vue.h('stub-alert', { message: props.message }, slots.action?.()) },
  }))
  app.component('a-button', vue.defineComponent({
    emits: ['click'],
    setup(_, { emit, slots }) { return () => vue.h('stub-retry', { onClick: () => emit('click') }, slots.default?.()) },
  }))
  app.component('a-spin', vue.defineComponent({
    props: { spinning: Boolean },
    setup(props, { slots }) { return () => vue.h('stub-spin', { spinning: props.spinning }, slots.default?.()) },
  }))
  app.component('a-tabs', vue.defineComponent({
    props: { activeKey: String },
    emits: ['update:activeKey'],
    setup(props, { emit, slots }) {
      return () => vue.h('stub-tabs', { activeKey: props.activeKey, onChange: key => emit('update:activeKey', key) }, slots.default?.())
    },
  }))
  app.component('a-tab-pane', vue.defineComponent({
    setup(_, { slots }) { return () => vue.h('stub-tab-pane', {}, slots.tab?.()) },
  }))
  app.component('a-table', vue.defineComponent({
    props: { dataSource: Array, columns: Array },
    setup(props, { slots }) {
      return () => vue.h(
        'stub-table',
        { dataSource: props.dataSource, columns: props.columns },
        (props.dataSource || []).flatMap(record => (
          slots.bodyCell ? slots.bodyCell({ column: { dataIndex: 'name' }, record }) : []
        )),
      )
    },
  }))
  app.component('CloudEmpty', vue.defineComponent({
    props: { description: String },
    setup(props) { return () => vue.h('stub-empty', { description: props.description }) },
  }))
  app.mount(container)
  t.after(() => app.unmount())
  await tick()

  // Initial failure prevents submitting empty menus and offers retry
  assert.equal(findNodes(container, node => node.type === 'stub-alert').length, 1)
  assert.equal(await exposed.updateMenu(), false)
  assert.equal(updateCalls.length, 0)

  // Retry succeeds with both iot and app permissions
  permissionResponse = {
    success: true,
    result: [JSON.stringify({ id: 'menu' }), JSON.stringify({ id: 'role' }), JSON.stringify({ id: 'app-perm' }), JSON.stringify({ id: 'ai-agent-deploy' })],
  }
  const [retryBtn] = findNodes(container, node => node.type === 'stub-retry')
  await retryBtn.props.onClick()
  await tick()

  assert.equal(findNodes(container, node => node.type === 'stub-alert').length, 0)
  const tabPanes = findNodes(container, node => node.type === 'stub-tab-pane')
  assert.equal(tabPanes.length, 2)
  assert.equal(collectText(tabPanes[0]), 'InitMenu.owner.iot2')
  assert.equal(collectText(tabPanes[1]), 'InitMenu.owner.app1')

  const [tabs] = findNodes(container, node => node.type === 'stub-tabs')
  assert.equal(tabs.props.activeKey, 'iot')
  let [table] = findNodes(container, node => node.type === 'stub-table')
  assert.deepEqual(table.props.dataSource.map(item => item.id), ['base-root'])
  assert.deepEqual(table.props.columns.map(col => col.title), [
    'InitMenu.column.code', 'InitMenu.column.name', 'InitMenu.column.url', 'InitMenu.column.sortIndex',
  ])

  // Switch tab to app and verify localized menu name & active list
  tabs.props.onChange('app')
  await tick()
  ;[table] = findNodes(container, node => node.type === 'stub-table')
  assert.deepEqual(table.props.dataSource.map(item => item.id), ['app-root'])
  assert.equal(collectText(table).trim(), 'App Home')

  // Submit twice and verify per-owner batching & non-mutated userCenter buttons
  assert.equal(await exposed.updateMenu(), true)
  assert.equal(await exposed.updateMenu(), true)
  assert.equal(userCenter.buttons.length, 1)
  assert.deepEqual(updateCalls.slice(0, 2).map(call => call.owner).sort(), ['app', 'iot'])
  const iotPayload = updateCalls.find(call => call.owner === 'iot').menus
  assert.deepEqual(iotPayload.map(item => item.code), ['system', 'account-center'])
  assert.equal(iotPayload[1].buttons.filter(button => button.id === agentButton.id).length, 1)
  assert.equal(agentCalls.length, 2)
})

test('init-home Menu hides empty owner groups when only base menus match and shows CloudEmpty when none match', async t => {
  let permissionIds = ['menu']
  const MenuView = loadSfc('views/init-home/Menu/index.vue', {
    'vue-i18n': { useI18n: () => ({ t: (key, args) => (args ? `${key}:${args.join(',')}` : key), locale: vue.ref('zh') }) },
    '../data/baseMenu': { ACCESS_AI_AGENT_CODE_DATA: { id: 'ai', permissions: [] }, USER_CENTER_MENU_DATA: { id: 'uc', code: 'account-center', owner: 'iot', buttons: [] } },
    '../data': {
      __esModule: true,
      default: async () => [
        { id: 'base-1', code: 'system/Menu', name: '菜单管理', owner: 'iot', showPage: ['menu'] },
        { id: 'app-1', code: 'app/Home', name: '应用首页', owner: 'app', showPage: ['app-only'] },
      ],
      mergeTrees: (a, b) => [...a, ...b],
      handleMenuOptions: value => value,
    },
    '@jetlinks-web-core/api/initHome': {
      updateMenus: async () => ({ success: true }),
      systemVersion: async () => ({ success: true, result: { edition: 'enterprise' } }),
      queryModule: async () => ({ success: true, result: [] }),
      getSystemPermission: async () => ({ success: true, result: permissionIds.map(id => JSON.stringify({ id })) }),
    },
    '@jetlinks-web-core/utils/consts': { OpenMicroApp: false, OWNER_KEY: 'iot' },
    '@jetlinks-web/constants': { BASE_API: '/api' },
    '@jetlinks-web-core/store': { useApplication: () => ({ appList: [] }) },
    '@jetlinks-web-core/api/comm': { saveAgentList: async () => ({ success: true }) },
    '@jetlinks-web-core/utils/agent-page-points': { getAgentPagePointDeclarations: () => [] },
    '@jetlinks-web-core/layout/runtime/subscribedModules': {
      listSubscribedAppMetas: () => [],
      resolveModuleAppDisplayName: appId => appId,
    },
    '@jetlinks-web-core/assets/init-home': { Menu: '/menu.png' },
    './utils': menuUtils,
  })

  const mountWithPermissions = async ids => {
    permissionIds = ids
    const { renderer, createRoot } = createTreeRenderer()
    const container = createRoot()
    const app = renderer.createApp(MenuView)
    app.component('a-alert', vue.defineComponent({ setup() { return () => vue.h('stub-alert') } }))
    app.component('a-button', vue.defineComponent({ setup(_, { slots }) { return () => vue.h('stub-button', {}, slots.default?.()) } }))
    app.component('a-spin', vue.defineComponent({ props: { spinning: Boolean }, setup(_, { slots }) { return () => vue.h('stub-spin', {}, slots.default?.()) } }))
    app.component('a-tabs', vue.defineComponent({ props: { activeKey: String }, setup(props, { slots }) { return () => vue.h('stub-tabs', { activeKey: props.activeKey }, slots.default?.()) } }))
    app.component('a-tab-pane', vue.defineComponent({ setup(_, { slots }) { return () => vue.h('stub-tab-pane', {}, slots.tab?.()) } }))
    app.component('a-table', vue.defineComponent({ props: { dataSource: Array }, setup(props) { return () => vue.h('stub-table', { dataSource: props.dataSource }) } }))
    app.component('CloudEmpty', vue.defineComponent({ props: { description: String }, setup(props) { return () => vue.h('stub-empty', { description: props.description }) } }))
    app.mount(container)
    t.after(() => app.unmount())
    await tick()
    return container
  }

  const singleOwner = await mountWithPermissions(['menu'])
  const panes = findNodes(singleOwner, node => node.type === 'stub-tab-pane')
  assert.equal(panes.length, 1)
  assert.equal(collectText(panes[0]), 'InitMenu.owner.iot1')

  const noMenus = await mountWithPermissions([])
  assert.equal(findNodes(noMenus, node => node.type === 'stub-tab-pane').length, 0)
  assert.equal(findNodes(noMenus, node => node.type === 'stub-empty').length, 1)
})

test('groupMenusForInitTabs and mergeTrees isolate app modules by appId, render localized multi-tabs, and submit unified owner=app payload', async t => {
  const menuIdentity = loadTs('utils/menuIdentity.ts', {})
  const dataIndex = loadTs('views/init-home/data/index.ts', {
    './baseMenu': { default: [] },
    '@jetlinks-web-core/utils/modules': { getModulesMenu: () => [] },
    '@jetlinks-web-core/utils/menuIdentity': menuIdentity,
    '../Menu/utils': menuUtils,
  })

  // mergeTrees must NOT collide menus that share the same code across different appIds
  const merged = dataIndex.mergeTrees(
    [{ id: 'fire-wb', code: 'workbench', name: '消防工作台', owner: 'app', appId: 'fire-control', children: [{ id: 'fire-wb-1', code: 'overview', name: '消防概览', owner: 'app' }] }],
    [{ id: 'park-wb', code: 'workbench', name: '园区工作台', owner: 'app', appId: 'smart-park', children: [{ id: 'park-wb-1', code: 'overview', name: '园区概览', owner: 'app' }] }],
    'iot',
  )
  assert.equal(merged.length, 2)
  assert.deepEqual(merged.map(item => [item.appId, item.children?.[0]?.appId]), [
    ['fire-control', 'fire-control'],
    ['smart-park', 'smart-park'],
  ])

  const tabGroups = menuUtils.groupMenusForInitTabs(
    [
      { id: 'p-1', code: 'prop', owner: 'app', appId: 'property-base' },
      { id: 'u-1', code: 'legacy-app', owner: 'app' },
      { id: 'f-1', code: 'fire', owner: 'app', appId: 'fire-control', children: [{ id: 'f-1a', code: 'a', owner: 'app', appId: 'fire-control' }, { id: 'f-1b', code: 'b', owner: 'app', appId: 'fire-control' }] },
      { id: 'i-1', code: 'device', owner: 'iot' },
      { id: 's-1', code: 'park', owner: 'app', appId: 'smart-park' },
    ],
    'iot',
    ['fire-control', 'smart-park', 'eldercare', 'property-base'],
  )
  assert.deepEqual(
    tabGroups.map(g => [g.key, g.appId || null, g.count]),
    [
      ['iot', null, 1],
      ['app:fire-control', 'fire-control', 2],
      ['app:smart-park', 'smart-park', 1],
      ['app:property-base', 'property-base', 1],
      ['app', null, 1],
    ],
  )

  // Verify core trilingual SubscribedApps.* keys exist for all 4 modules
  for (const lang of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(readFileSync(resolve(root, `locales/lang/${lang}.json`), 'utf8'))
    for (const appId of ['fire-control', 'smart-park', 'eldercare', 'property-base']) {
      assert.ok(messages[`SubscribedApps.${appId}`], `Missing SubscribedApps.${appId} in ${lang}.json`)
    }
  }

  // Mount Menu/index.vue with multiple appId modules + legacy app + iot
  const zhMessages = JSON.parse(readFileSync(resolve(root, 'locales/lang/zh.json'), 'utf8'))
  const enMessages = JSON.parse(readFileSync(resolve(root, 'locales/lang/en.json'), 'utf8'))
  const localeRef = vue.ref('zh')
  const updateCalls = []
  const MenuView = loadSfc('views/init-home/Menu/index.vue', {
    'vue-i18n': {
      useI18n: () => ({
        locale: localeRef,
        t: key => (localeRef.value === 'en' ? enMessages[key] : zhMessages[key]) || key,
        te: key => Boolean((localeRef.value === 'en' ? enMessages : zhMessages)[key]),
      }),
    },
    '../data/baseMenu': { ACCESS_AI_AGENT_CODE_DATA: { id: 'ai', permissions: [] }, USER_CENTER_MENU_DATA: { id: 'uc', code: 'account-center', owner: 'iot', buttons: [] } },
    '../data': {
      __esModule: true,
      default: async () => [
        { id: 'iot-1', code: 'device', name: '设备管理', owner: 'iot', showPage: ['device'] },
        { id: 'park-1', code: 'park/home', name: '园区首页', owner: 'app', appId: 'smart-park', showPage: ['park'] },
        { id: 'fire-1', code: 'fire/home', name: '消防首页', owner: 'app', appId: 'fire-control', showPage: ['fire'], children: [{ id: 'fire-1a', code: 'fire/a', name: '消控室', owner: 'app', showPage: ['fire'] }] },
      ],
      mergeTrees: dataIndex.mergeTrees,
      handleMenuOptions: value => value,
    },
    '@jetlinks-web-core/api/initHome': {
      updateMenus: async (menus, owner) => { updateCalls.push({ owner, menus: JSON.parse(JSON.stringify(menus)) }); return { success: true } },
      systemVersion: async () => ({ success: true, result: { edition: 'enterprise' } }),
      queryModule: async () => ({ success: true, result: [] }),
      getSystemPermission: async () => ({ success: true, result: ['device', 'park', 'fire'].map(id => JSON.stringify({ id })) }),
    },
    '@jetlinks-web-core/utils/consts': { OpenMicroApp: false, OWNER_KEY: 'iot' },
    '@jetlinks-web/constants': { BASE_API: '/api' },
    '@jetlinks-web-core/store': { useApplication: () => ({ appList: [] }) },
    '@jetlinks-web-core/api/comm': { saveAgentList: async () => ({ success: true }) },
    '@jetlinks-web-core/utils/agent-page-points': { getAgentPagePointDeclarations: () => [] },
    '@jetlinks-web-core/layout/runtime/subscribedModules': {
      listSubscribedAppMetas: () => [{ meta: { appId: 'fire-control' } }, { meta: { appId: 'smart-park' } }],
      resolveModuleAppDisplayName: (appId, tFn, teFn) => (teFn?.(`SubscribedApps.${appId}`) ? tFn(`SubscribedApps.${appId}`) : appId),
    },
    '@jetlinks-web-core/assets/init-home': { Menu: '/menu.png' },
    './utils': menuUtils,
  })

  const { renderer, createRoot } = createTreeRenderer()
  const container = createRoot()
  let exposed
  const Host = vue.defineComponent({
    setup() {
      const refComp = vue.ref()
      vue.watch(refComp, value => { exposed = value })
      return () => vue.h(MenuView, { ref: refComp })
    },
  })
  const app = renderer.createApp(Host)
  app.component('a-alert', vue.defineComponent({ setup() { return () => vue.h('stub-alert') } }))
  app.component('a-button', vue.defineComponent({ setup(_, { slots }) { return () => vue.h('stub-button', {}, slots.default?.()) } }))
  app.component('a-spin', vue.defineComponent({ setup(_, { slots }) { return () => vue.h('stub-spin', {}, slots.default?.()) } }))
  app.component('a-tabs', vue.defineComponent({
    props: { activeKey: String },
    emits: ['update:activeKey'],
    setup(props, { emit, slots }) {
      return () => vue.h('stub-tabs', { activeKey: props.activeKey, onChange: key => emit('update:activeKey', key) }, slots.default?.())
    },
  }))
  app.component('a-tab-pane', vue.defineComponent({ setup(_, { slots }) { return () => vue.h('stub-tab-pane', {}, slots.tab?.()) } }))
  app.component('a-table', vue.defineComponent({ props: { dataSource: Array }, setup(props) { return () => vue.h('stub-table', { dataSource: props.dataSource }) } }))
  app.component('CloudEmpty', vue.defineComponent({ setup() { return () => vue.h('stub-empty') } }))
  app.mount(container)
  t.after(() => app.unmount())
  await tick()

  let panes = findNodes(container, node => node.type === 'stub-tab-pane')
  assert.deepEqual(panes.map(collectText), ['基础菜单1', '智慧消防1', '智慧园区1'])

  // Switching locale updates tab names dynamically
  localeRef.value = 'en'
  await tick()
  panes = findNodes(container, node => node.type === 'stub-tab-pane')
  assert.deepEqual(panes.map(collectText), ['Base menus1', 'Fire Safety1', 'Smart Park1'])

  // Switching tab shows only that module's menus
  const [tabs] = findNodes(container, node => node.type === 'stub-tabs')
  tabs.props.onChange('app:fire-control')
  await tick()
  const [table] = findNodes(container, node => node.type === 'stub-table')
  assert.deepEqual(table.props.dataSource.map(item => item.id), ['fire-1'])

  // Submitting sends ONE owner='app' payload containing both modules with inherited appIds intact
  assert.equal(await exposed.updateMenu(), true)
  const appCall = updateCalls.find(call => call.owner === 'app')
  assert.ok(appCall)
  assert.deepEqual(appCall.menus.map(m => [m.id, m.appId]), [['park-1', 'smart-park'], ['fire-1', 'fire-control']])
  assert.equal(appCall.menus[1].children[0].appId, 'fire-control')
})
