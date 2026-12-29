import assert from 'node:assert/strict'
import test from 'node:test'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'
import { resolve } from 'node:path'
import { sourceRoot } from './helpers/moduleRuntime.mjs'
const load = createModuleLoader()
const { mergeTrees, handleMenuOptions } = createModuleLoader({
  '@jetlinks-web-core/utils/consts': { OWNER_KEY: 'iot' },
})('views/init-home/data/index.ts')
const { mergeModuleMenuCatalog, reconcileAuthorizedMenuLayout } = load('utils/module-menu-layout.ts')
const parent = { code: 'rule-engine', id: 'stable-rule-parent', name: 'Rules and calculations', owner: 'iot', url: '/rule-engine', buttons: [{ id: 'grant' }], permissions: ['must-not-copy'] }
const leaf = { code: 'device/MetricTemplate', id: 'template', name: 'Templates', url: '/old/template', owner: 'iot', options: { routeTarget: 'rule-engine' } }
const catalog = [{ code: 'device', id: 'devices', name: 'Devices', url: '/devices', children: [leaf] }, { ...parent, children: [{ code: 'device/Metrics', id: 'metrics', name: 'Metrics', url: '/metrics' }] }]

test('仅重定位已有授权叶子，保留权限/ID，不引入catalog叶子或父权限', () => {
  const owned = { ...leaf, id: 'existing-id', name: 'Custom template title', options: {}, buttons: [{ id: 'view', permissions: ['query'] }], permissions: ['owned'] }
  const input = [{ code: 'device', name: 'Devices', url: '/devices', owner: 'iot', children: [owned] }]
  const result = reconcileAuthorizedMenuLayout(input, catalog)
  const group = result.menus.find(item => item.code === parent.code)
  assert.equal(group.id, parent.id)
  assert.deepEqual(group.buttons, [])
  assert.equal(group.permissions, undefined)
  const moved = group.children[0]
  assert.equal(moved.id, owned.id)
  assert.equal(moved.name, owned.name)
  assert.deepEqual(moved.buttons, owned.buttons)
  assert.deepEqual(moved.permissions, owned.permissions)
  assert.equal(JSON.stringify(result.menus).includes('device/Metrics'), false)
  assert.deepEqual(input[0].children, [owned])
  assert.equal(reconcileAuthorizedMenuLayout([], catalog).menus.length, 0)
})

test('同owner+code父组仅合并一次，未安装/空声明/ID碰撞不制造空壳', () => {
  const merged = mergeModuleMenuCatalog([{ ...parent, buttons: [], children: [leaf] }, { ...parent, buttons: [], children: [{ ...leaf, code: 'device/Metrics' }] }])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].children.length, 2)
  const owned = [{ ...leaf, options: {} }]
  assert.deepEqual(JSON.parse(JSON.stringify(reconcileAuthorizedMenuLayout(owned, []).menus)), owned)
  const collision = reconcileAuthorizedMenuLayout([...owned, { code: 'other', id: parent.id, name: 'Other', url: '/other' }], catalog)
  assert.equal(collision.issues[0].type, 'id-collision')
  assert.equal(collision.menus.some(item => item.code === parent.code), false)
  const wrongOwner = reconcileAuthorizedMenuLayout([{ ...leaf, owner: 'app', options: {} }], catalog)
  assert.equal(wrongOwner.menus.some(item => item.code === parent.code), false)
  const inheritedCollision = reconcileAuthorizedMenuLayout([...owned, { code: 'app', name: 'App', owner: 'app', url: '/app', children: [{ ...parent, owner: undefined, children: [] }] }], catalog)
  assert.ok(inheritedCollision.issues.some(issue => issue.type === 'id-collision'))
  assert.equal(inheritedCollision.menus.some(item => item.owner === 'iot' && item.code === parent.code), false)
})

test('循环重定位声明保持原位，不从未授权catalog构造祖先链', () => {
  const cyclic = [{ ...parent, options: { routeTarget: leaf.code }, children: [leaf] }]
  const result = reconcileAuthorizedMenuLayout(cyclic, cyclic)
  assert.ok(result.issues.some(issue => issue.type === 'circular-target'))
  assert.equal(result.menus[0].code, parent.code)
  assert.equal(result.menus[0].children[0].code, leaf.code)
})

test('继承owner与显式owner合并；本轮合成父壳也参与ID碰撞检测', () => {
  const merged = mergeModuleMenuCatalog([{ ...parent, children: [{ ...leaf, owner: undefined }] }, { ...parent, children: [leaf] }])
  assert.equal(merged[0].children.length, 1)
  const other = { ...parent, code: 'other-parent', children: [{ ...leaf, code: 'other-leaf', options: { routeTarget: 'other-parent' } }] }
  const result = reconcileAuthorizedMenuLayout([{ ...leaf, options: {} }, { ...other.children[0], options: {} }], [...catalog, other])
  assert.equal(result.menus.filter(item => item.id === parent.id).length, 1)
  assert.ok(result.issues.some(issue => issue.type === 'id-collision' && issue.sourceCode === 'other-leaf'))
})

test('保留后端返回的菜单名称、图标、层级和排序，隔离跨owner同code节点', () => {
  const declaration = {
    ...parent,
    icon: 'NewIcon',
    sortIndex: 1,
    options: { previousNames: ['规则引擎', 'Rule Engine'], previousIcons: ['OldIcon'], previousSortIndex: 99 },
    children: [{ ...leaf, options: { previousParent: 'legacy-group', previousSortIndex: 20 } }],
  }
  const server = [{ ...declaration, name: '规则引擎', icon: 'OldIcon', sortIndex: 99, options: {} }]
  const preserved = reconcileAuthorizedMenuLayout(server, [declaration])
  assert.equal(preserved.menus[0].name, '规则引擎')
  assert.equal(preserved.menus[0].icon, 'OldIcon')
  assert.equal(preserved.menus[0].sortIndex, 99)
  const result = reconcileAuthorizedMenuLayout([{ ...leaf, options: {} }, { ...parent, id: 'app-parent', owner: 'app', children: [] }], catalog)
  assert.equal((result.menus.find(item => item.owner === 'app').children || []).length, 0)
  assert.equal(result.menus.find(item => item.owner === 'iot').children[0].id, leaf.id)
})

test('初始化将未声明 owner 的认证菜单合入 iot，保留独立的隐藏 cloud 系统菜单', () => {
  const auth = { code: 'system', id: 'auth-system', children: [{ code: 'system/Basis' }] }
  const iot = { code: 'system', owner: 'iot', children: [{ code: 'system-monitor' }] }
  const cloud = {
    code: 'system', id: 'system', owner: 'cloud', options: { show: false },
    children: [{ code: 'system/ProjectConfig' }],
  }

  for (const menus of [[auth, iot, cloud], [cloud, iot, auth]]) {
    const merged = mergeTrees([], menus)
    assert.equal(merged.length, 2)
    const operation = merged.find(item => item.owner === 'iot')
    const project = merged.find(item => item.owner === 'cloud')
    assert.equal(operation.id, auth.id)
    assert.notEqual(operation.options?.show, false)
    assert.deepEqual(operation.children.map(item => item.code).sort(), ['system-monitor', 'system/Basis'])
    assert.ok(operation.children.every(item => item.owner === 'iot'))
    assert.equal(project.id, cloud.id)
    assert.equal(project.options.show, false)
    assert.deepEqual(project.children.map(item => item.code), ['system/ProjectConfig'])
    assert.equal(project.children[0].owner, 'cloud')
  }
})

test('微应用菜单递归合并继承和显式 owner 的子树，隔离同编码的 app 节点', () => {
  const base = [{ code: 'system', owner: 'cloud', children: [
    { code: 'settings', children: [{ code: 'first' }] },
  ] }]
  const remote = handleMenuOptions([{ code: 'system', owner: 'cloud', children: [
    { code: 'settings', owner: 'cloud', children: [{ code: 'second' }] },
    { code: 'settings', owner: 'app', children: [{ code: 'third' }] },
  ] }], { id: 'project-side-ui' })
  const [system] = mergeTrees(base, remote)
  assert.deepEqual(system.children.map(item => item.owner), ['cloud', 'app'])
  assert.deepEqual(system.children[0].children.map(item => item.code), ['first', 'second'])
  assert.equal(system.children[0].options.appName, 'project-side-ui')
  assert.equal(system.children[1].children[0].owner, 'app')
  assert.equal(base[0].children[0].owner, undefined)
})

test('现有初始化入口读取已安装模块合并菜单，既有更新API才显式写入新授权叶子', async () => {
  const patches = []
  const pipeline = createModuleLoader({
    '@jetlinks-web-core/utils/consts': { OWNER_KEY: 'iot' },
    __moduleGlob: pattern => pattern.endsWith('/index.ts') ? {
      '../../../modules/metrics/index.ts': { default: { priority: 1, filter: false } },
      '../../../modules/rules/index.ts': { default: { priority: 2, filter: false } },
    } : {
      '../../../modules/metrics/baseMenu.ts': { default: [{ ...parent, children: [{ ...leaf, owner: undefined }] }] },
      '../../../modules/rules/baseMenu.ts': { default: () => ({ ...parent, children: [{ ...leaf, owner: 'iot' }, { ...leaf, code: 'device/Metrics' }] }) },
    },
    [resolve(sourceRoot, 'views/init-home/data/baseMenu.ts')]: { __esModule: true, default: [] },
    '@jetlinks-web/core': { request: { patch: async (...args) => patches.push(args) } },
  })
  const { getModulesMenu } = pipeline('utils/modules.ts')
  assert.equal(getModulesMenu().length, 1)
  assert.equal(getModulesMenu()[0].children.length, 2)
  const baseMenu = pipeline('views/init-home/data/index.ts').default()
  assert.equal(baseMenu.length, 1)
  assert.equal(baseMenu[0].children.length, 2)
  const { updateMenus } = pipeline('api/initHome.ts')
  await updateMenus(baseMenu, 'iot')
  assert.equal(patches[0][0], '/menu/iot/_all')
  assert.equal(patches[0][1][0].children.length, 2)
  assert.equal(reconcileAuthorizedMenuLayout([], getModulesMenu()).menus.length, 0)
})

test('初始化保留运行时和业务应用的系统设置，同归属的补充菜单按有效 owner 合并', () => {
  const systemGroup = { code: 'system', url: '/system' }
  const organization = { code: 'Org-And-Users', url: '/system/ou' }
  const personnel = { code: 'system/Personnel', url: '/system/ou/personnel' }
  const project = {
    ...systemGroup, id: 'project-system', owner: 'iot', children: [
      { ...organization, children: [{ ...personnel, id: 'project-personnel' }] },
      { code: 'system/Menu', id: 'project-menu' },
    ],
  }
  const application = {
    ...systemGroup, id: 'app-system', owner: 'app', children: [
      { ...organization, children: [{ ...personnel, id: 'app-personnel' }] },
    ],
  }
  const pipeline = createModuleLoader({
    [resolve(sourceRoot, 'views/init-home/data/baseMenu.ts')]: { __esModule: true, default: [project] },
    '@jetlinks-web-core/utils/modules': { getModulesMenu: () => [application] },
  })
  const { default: getInitializationMenus, mergeTrees } = pipeline('views/init-home/data/index.ts')
  const menus = getInitializationMenus('iot')
  assert.deepEqual(menus.map(menu => [menu.owner, menu.id]), [
    ['iot', 'project-system'], ['app', 'app-system'],
  ])
  assert.equal(menus[0].children[0].children[0].id, 'project-personnel')
  assert.equal(menus[0].children[1].id, 'project-menu')
  assert.equal(menus[1].children.length, 1)
  assert.equal(menus[1].children[0].children[0].id, 'app-personnel')

  const merged = mergeTrees(menus, [{
    ...systemGroup, children: [{ ...organization, owner: 'iot', children: [{ code: 'system/User' }] }],
  }], 'iot')
  assert.equal(merged.length, 2)
  assert.deepEqual(merged[0].children[0].children.map(menu => menu.code), ['system/Personnel', 'system/User'])
  assert.deepEqual(merged[1], menus[1])
})

test('同父级下同 code 但不同 id 和 url 的叶子菜单在目录合并、初始化合并与路由生成时均独立保留', async () => {
  const { createMemoryHistory, createRouter } = await import('vue-router')
  const { handleMenus } = createModuleLoader({
    __moduleGlob: () => ({}),
    '@jetlinks-web-core/router': {},
    '@jetlinks-web-core/locales': { global: { t: key => key, locale: { value: 'zh' } } },
    '@jetlinks-web-core/utils/consts': { USER_CENTER_MENU_CODE: 'account-center', OpenMicroApp: false, isSubApp: false },
    '../layout/BasicLayoutPage.vue': { default: { render() {} } },
    '../layout/BlankLayoutPage.vue': { default: { render() {} } },
  })('utils/menu.ts')
  const listLeaf = {
    id: 'resources-space-situation',
    code: 'space/Situation',
    name: '空间列表',
    owner: 'iot',
    url: '/resources/space/situation',
    options: { meta: { spaceManagement: true } },
    buttons: [{ id: 'view' }, { id: 'add' }],
  }
  const situationLeaf = {
    id: 'app-resources-space-situation',
    code: 'space/Situation',
    name: '空间态势',
    owner: 'iot',
    url: '/space/situation',
    buttons: [{ id: 'view' }, { id: 'action' }],
  }
  const wkLeaf = {
    id: 'resources-space-wk-situation',
    code: 'space/WK-Situation',
    name: '空间驾驶舱',
    owner: 'iot',
    url: '/resources/space/wk-situation',
    buttons: [{ id: 'view' }],
  }
  const spaceTree = [{ code: 'space-management', id: 'space-management', name: '空间管理', owner: 'iot', url: '/space-management', children: [listLeaf, situationLeaf] }]
  const runtimeTree = [{ code: 'space-management', id: 'space-management', name: '空间管理', owner: 'iot', url: '/space-management', children: [wkLeaf] }]

  const catalogMerged = mergeModuleMenuCatalog([...spaceTree, ...runtimeTree])
  assert.equal(catalogMerged.length, 1)
  assert.deepEqual(catalogMerged[0].children.map(item => [item.id, item.url]), [
    ['resources-space-situation', '/resources/space/situation'],
    ['app-resources-space-situation', '/space/situation'],
    ['resources-space-wk-situation', '/resources/space/wk-situation'],
  ])

  const initMerged = mergeTrees(spaceTree, runtimeTree, 'iot')
  assert.equal(initMerged.length, 1)
  assert.deepEqual(initMerged[0].children.map(item => [item.id, item.url]), [
    ['resources-space-situation', '/resources/space/situation'],
    ['app-resources-space-situation', '/space/situation'],
    ['resources-space-wk-situation', '/resources/space/wk-situation'],
  ])

  // 不注入 options.routeName 时 handleMenus 仍自动消歧，Vue Router 4 两条路由均不互相覆盖。
  const page = label => async () => ({ name: label, render() {} })
  const handled = handleMenus(initMerged, {}, { 'space/Situation': page('Situation'), 'space/WK-Situation': page('Wk') })
  assert.deepEqual(handled.menus[0].children.map(item => [item.name, item.path]), [
    ['space/Situation', '/resources/space/situation'],
    ['app-resources-space-situation', '/space/situation'],
    ['space/WK-Situation', '/resources/space/wk-situation'],
  ])
  assert.deepEqual(handled.authButtons['space/Situation'], ['view', 'add', 'action'])
  const router = createRouter({ history: createMemoryHistory(), routes: handled.menuRoutes })
  await router.push('/space-management')
  assert.equal(router.currentRoute.value.path, '/resources/space/situation')
  assert.equal(router.currentRoute.value.name, 'space/Situation')
  await router.push('/space/situation')
  assert.equal(router.currentRoute.value.path, '/space/situation')
  assert.equal(router.currentRoute.value.name, 'app-resources-space-situation')
  assert.equal(handled.menuMap.get('app-resources-space-situation')?.path, '/space/situation')
})

test('隐藏同码菜单不向可见入口泄漏按钮，仅全部隐藏时保留隐藏域按钮权限', () => {
  const { handleMenus } = createModuleLoader({
    __moduleGlob: () => ({}),
    '@jetlinks-web-core/router': {},
    '@jetlinks-web-core/locales': { global: { t: key => key, locale: { value: 'zh' } } },
    '@jetlinks-web-core/utils/consts': { USER_CENTER_MENU_CODE: 'account-center', OpenMicroApp: false, isSubApp: false },
    '../layout/BasicLayoutPage.vue': { default: { render() {} } },
    '../layout/BlankLayoutPage.vue': { default: { render() {} } },
  })('utils/menu.ts')
  // 同级不同 URL：一显一隐
  const siblingMixed = handleMenus([{
    id: 'space-management', code: 'space-management', name: '空间管理', owner: 'iot', url: '/space-management',
    children: [
      { id: 'list', code: 'space/Situation', name: '空间列表', owner: 'iot', url: '/resources/space/situation', buttons: [{ id: 'view' }] },
      { id: 'sit', code: 'space/Situation', name: '空间态势', owner: 'iot', url: '/space/situation', options: { show: false }, buttons: [{ id: 'delete' }, { id: 'action' }] },
    ],
  }], {}, {})
  assert.deepEqual(siblingMixed.authButtons['space/Situation'], ['view'])

  // 跨层级一显（空按钮）一隐（高危按钮），及纯隐藏路由域保留按钮
  const crossLevel = handleMenus([
    {
      id: 'old-group', code: 'resources', name: '资源中心', owner: 'iot', url: '/resources',
      children: [
        { id: 'old-sit', code: 'space/Situation', name: '旧态势', owner: 'iot', url: '/resources/old-sit', options: { show: false }, buttons: [{ id: 'delete' }] },
        { id: 'hidden-only', code: 'ontology/relations', name: '关联配置', owner: 'iot', url: '/ontology/relations', meta: { hideInMenu: true }, buttons: [{ id: 'save' }] },
      ],
    },
    {
      id: 'space-management', code: 'space-management', name: '空间管理', owner: 'iot', url: '/space-management',
      children: [
        { id: 'new-sit', code: 'space/Situation', name: '空间列表', owner: 'iot', url: '/resources/space/situation', buttons: [] },
      ],
    },
  ], {}, {})
  assert.deepEqual(crossLevel.authButtons['space/Situation'], [])
  assert.deepEqual(crossLevel.authButtons['ontology/relations'], ['save'])
})

test('局部补丁缺 url、无 id 叶子更新与非规范化 URL 均不产生错位覆盖或重复菜单', () => {
  const leafA = { id: 'leaf-a', code: 'space/Situation', name: '空间列表', owner: 'iot', url: '/resources/space/situation' }
  const leafB = { id: 'leaf-b', code: 'space/Situation', name: '空间态势', owner: 'iot', url: '/space/situation' }
  const base = [{ id: 'space-management', code: 'space-management', owner: 'iot', url: '/space-management', children: [leafA, leafB] }]
  const patchB = [{ id: 'space-management', code: 'space-management', owner: 'iot', url: '/space-management', children: [{ id: 'leaf-b', code: 'space/Situation', name: '空间态势(更新)' }] }]
  const patched = mergeTrees(base, patchB, 'iot')
  assert.deepEqual(patched[0].children.map(item => [item.id, item.name, item.url]), [
    ['leaf-a', '空间列表', '/resources/space/situation'],
    ['leaf-b', '空间态势(更新)', '/space/situation'],
  ])

  // 无 id 叶子更新 URL 不拆分成双叶子
  const noId = mergeTrees(
    [{ code: 'demo/leaf', owner: 'iot', url: '/old' }],
    [{ code: 'demo/leaf', owner: 'iot', url: '/new' }],
    'iot',
  )
  assert.equal(noId.length, 1)
  assert.equal(noId[0].url, '/new')

  // 尾部斜杠与大小写差异按同一路径去重
  const normalized = mergeModuleMenuCatalog([
    { id: 'dup-1', code: 'demo/dup', owner: 'iot', url: '/foo/bar' },
    { id: 'dup-2', code: 'demo/dup', owner: 'iot', url: ' /Foo/Bar/ ' },
  ])
  assert.equal(normalized.length, 1)
})

test('reconcileAuthorizedMenuLayout 在同码多叶子下隔离 routeTarget 且全量检测 id-collision', () => {
  const targetA = { id: 'target-a', code: 'target-a', name: 'Target A', owner: 'iot', url: '/target-a', children: [{ id: 'seed-a', code: 'seed-a', url: '/seed-a' }] }
  const targetB = { id: 'leaf-1', code: 'target-b', name: 'Target B', owner: 'iot', url: '/target-b', children: [{ id: 'seed-b', code: 'seed-b', url: '/seed-b' }] }
  const decl1 = { id: 'leaf-1', code: 'shared/page', name: 'Leaf 1', owner: 'iot', url: '/shared/one', options: { routeTarget: 'target-a' } }
  const decl2 = { id: 'leaf-2', code: 'shared/page', name: 'Leaf 2', owner: 'iot', url: '/shared/two' }
  const decl3 = { id: 'leaf-3', code: 'other/page', name: 'Leaf 3', owner: 'iot', url: '/other', options: { routeTarget: 'target-b' } }
  const declCatalog = [
    { id: 'origin', code: 'origin', name: 'Origin', owner: 'iot', url: '/origin', children: [decl1, decl2, decl3] },
    targetA,
    targetB,
  ]
  const authorized = [{
    id: 'origin', code: 'origin', name: 'Origin', owner: 'iot', url: '/origin',
    children: [
      { id: 'leaf-1', code: 'shared/page', name: 'Leaf 1', owner: 'iot', url: '/shared/one', options: {} },
      { id: 'leaf-2', code: 'shared/page', name: 'Leaf 2', owner: 'iot', url: '/shared/two', options: {} },
      { id: 'leaf-3', code: 'other/page', name: 'Leaf 3', owner: 'iot', url: '/other', options: {} },
    ],
  }]
  const reconciled = reconcileAuthorizedMenuLayout(authorized, declCatalog)
  assert.deepEqual(reconciled.menus.find(item => item.code === 'target-a')?.children.map(item => item.id), ['leaf-1'])
  assert.deepEqual(reconciled.menus.find(item => item.code === 'origin')?.children.map(item => item.id), ['leaf-2', 'leaf-3'])
  assert.ok(reconciled.issues.some(issue => issue.type === 'id-collision' && issue.sourceCode === 'other/page' && issue.target === 'target-b'))
})
