import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const require = createRequire(import.meta.url)

function createLoader(stubs = {}) {
  const cache = new Map()
  const load = (filename) => {
    if (cache.has(filename)) return cache.get(filename)
    const exports = {}
    cache.set(filename, exports)
    const code = ts.transpileModule(readFileSync(filename, 'utf8').replaceAll('import.meta.env', '({})'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText
    new Function('require', 'exports', code)((id) => {
      if (Object.hasOwn(stubs, id)) return stubs[id]
      if (!id.startsWith('.') && !id.startsWith('@jetlinks-web-core/')) return require(id)
      const base = id.startsWith('.')
        ? resolve(dirname(filename), id)
        : resolve(src, id.slice('@jetlinks-web-core/'.length))
      return load(existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'))
    }, exports)
    return exports
  }
  return load
}

const runtimeStubs = {
  './project-storage': {},
  './request-context': {},
  './deployment': {},
  './consts': { isSubApp: false },
  '@jetlinks-web-core/locales': { default: { global: { t: key => key } }, __esModule: true },
}

const sampleMenus = () => [
  {
    path: '/overview',
    name: 'project/Overview',
    meta: { title: '数据概览', icon: 'DashboardOutlined' },
  },
  {
    path: '/resources',
    name: 'resources',
    meta: { title: '设备管理', icon: 'HddOutlined' },
    children: [
      {
        path: '/resources/devices',
        name: 'resources-devices',
        meta: { title: '设备与产品' },
        children: [
          { path: '/resources/devices/list', name: 'iot-user-device-list', meta: { title: '设备列表' } },
          { path: '/resources/devices/products', name: 'device/Product', meta: { title: '产品列表' } },
          { path: '/resources/devices/dashboard', name: 'resources/Dashboard', meta: { title: '资源总览' } },
        ],
      },
      {
        path: '/resources/visualization',
        name: 'visualization',
        meta: { title: '可视化' },
        children: [
          { path: '/resources/visualization/boards', name: 'viz/boards', meta: { title: '数据看板' } },
          {
            path: '/resources/visualization/assets',
            name: 'viz/assets',
            meta: { title: '素材库' },
            children: [
              { path: '/resources/visualization/assets/image', name: 'viz/image', meta: { title: '图片' } },
              { path: '/resources/visualization/assets/model', name: 'viz/model', meta: { title: '模型' } },
            ],
          },
        ],
      },
    ],
  },
  {
    path: '/space',
    name: 'space',
    meta: { title: '空间管理', icon: 'ApartmentOutlined' },
    children: [
      {
        path: '/space/area-group',
        name: 'space-area-group',
        meta: { title: '空间与设施' },
        children: [
          { path: '/space/area', name: 'space/AreaManagement', meta: { title: '空间配置' } },
          { path: '/space/situation', name: 'space/Situation', meta: { title: '空间态势' } },
        ],
      },
    ],
  },
  {
    path: '/system',
    name: 'system',
    meta: { title: '系统设置', icon: 'SettingOutlined' },
    children: [
      { path: '/system/basis', name: 'system/Basis', meta: { title: '基础配置' } },
      {
        path: '/system/org',
        name: 'Org-And-Users',
        meta: { title: '组织与用户' },
        children: [
          { path: '/system/role', name: 'system/Role', meta: { title: '角色管理' } },
          { path: '/system/user', name: 'system/User', meta: { title: '用户管理' } },
        ],
      },
    ],
  },
]

function setupNav(t, { path = '/resources/devices/list', meta = {}, menus = sampleMenus() } = {}) {
  const scope = vue.effectScope()
  t.after(() => {
    scope.stop()
    delete globalThis.window
  })
  globalThis.window = {}
  const route = vue.reactive({ path, meta, query: {}, matched: [] })
  const pushes = []
  const router = { push: target => { pushes.push(target); return Promise.resolve() } }
  const load = createLoader(runtimeStubs)
  const { useProjectShellNavigation } = load(resolve(src, 'layout/hooks/useProjectShellNavigation.ts'))
  const menuRef = vue.ref(menus)
  const nav = scope.run(() => useProjectShellNavigation({
    menus: vue.computed(() => menuRef.value),
    route,
    router,
    workbenchLabel: vue.computed(() => '工作台'),
  }))
  return { nav, route, pushes, menuRef }
}

test('single-area groups flatten into direct sider rows while keeping topbar L3 tabs', (t) => {
  const { nav, route } = setupNav(t, { path: '/space/area' })

  const spaceGroup = nav.siderGroups.value.find(group => group.key === '/space')
  assert.equal(spaceGroup.kind, 'single')
  assert.deepEqual(spaceGroup.tabs.map(tab => tab.label), ['空间配置', '空间态势'])
  assert.equal(nav.topbarContext.value.mode, 'tabs')
  assert.equal(nav.topbarContext.value.activeTabKey, '/space/area')
  assert.equal(nav.openGroupKey.value, '')

  // 单页叶节点不显示胶囊，只显示纯文本标题
  route.path = '/overview'
  assert.equal(nav.topbarContext.value.mode, 'title')
  assert.equal(nav.topbarContext.value.title, '数据概览')
})

test('accordion enforces single-open mutex and preserves manual collapse within same group', async (t) => {
  const { nav, route, pushes } = setupNav(t, { path: '/resources/devices/list' })

  assert.equal(nav.openGroupKey.value, '/resources')
  assert.equal(nav.topbarContext.value.mode, 'tabs')
  assert.deepEqual(nav.topbarContext.value.tabs.map(tab => tab.label), ['设备列表', '产品列表', '资源总览'])
  assert.equal(nav.topbarContext.value.activeTabKey, '/resources/devices/list')

  // 手动收起当前组，切到同组内另一三级页不应强行重新展开
  nav.toggleGroup('/resources')
  assert.equal(nav.openGroupKey.value, '')
  route.path = '/resources/devices/products'
  await vue.nextTick()
  assert.equal(nav.openGroupKey.value, '')

  // 展开另一分组时互斥收起前一组
  nav.toggleGroup('/system')
  assert.equal(nav.openGroupKey.value, '/system')
  nav.toggleGroup('/resources')
  assert.equal(nav.openGroupKey.value, '/resources')

  // 路由切换到系统设置组时自动展开系统设置
  const systemBasis = nav.siderGroups.value.find(g => g.key === '/system').areas[0]
  nav.navigateArea(systemBasis)
  assert.deepEqual(pushes, ['/system/basis'])
  route.path = '/system/basis'
  await vue.nextTick()
  assert.equal(nav.openGroupKey.value, '/system')
  assert.equal(nav.topbarContext.value.mode, 'title')
  assert.equal(nav.topbarContext.value.title, '基础配置')
})

test('detail sub-route keeps parent list tab highlighted with back button and detail tail', (t) => {
  const { nav } = setupNav(t, {
    path: '/resources/devices/list/detail/dev-01',
    meta: {
      title: '徐家汇 前门门禁',
      hideInMenu: true,
      breadcrumbCache: [{ path: '/resources/devices/list' }],
    },
  })

  assert.equal(nav.activeGroupKey.value, '/resources')
  assert.equal(nav.activeAreaKey.value, '/resources/devices')
  assert.equal(nav.topbarContext.value.mode, 'tabs')
  assert.equal(nav.topbarContext.value.activeTabKey, '/resources/devices/list')
  assert.equal(nav.topbarContext.value.isDetail, true)
  assert.equal(nav.topbarContext.value.canGoBack, true)
  assert.equal(nav.topbarContext.value.detailTitle, '徐家汇 前门门禁')
})

test('fourth-level routes expose level-3 topbar tabs and level-4 content secondary items', (t) => {
  const { nav } = setupNav(t, { path: '/resources/visualization/assets/model' })

  assert.equal(nav.topbarContext.value.mode, 'tabs')
  assert.deepEqual(nav.topbarContext.value.tabs.map(tab => tab.label), ['数据看板', '素材库'])
  assert.equal(nav.topbarContext.value.activeTabKey, '/resources/visualization/assets')
  assert.deepEqual(nav.fourthLevelItems.value.map(item => item.label), ['图片', '模型'])
  assert.equal(nav.fourthLevelSelectedKey.value, '/resources/visualization/assets/model')
})

test('workbench route activates pinned shortcut when absent from sider menus', (t) => {
  const { nav } = setupNav(t, { path: '/workbench', meta: { title: '工作台' } })
  assert.equal(nav.hasWorkbenchInMenus.value, false)
  assert.equal(nav.isWorkbenchActive.value, true)
  assert.equal(nav.topbarContext.value.mode, 'title')
  assert.equal(nav.topbarContext.value.title, '工作台')
})

test('partitionHeaderContextTabs overflows excess sibling pages while keeping active tab visible', () => {
  const load = createLoader(runtimeStubs)
  const { partitionHeaderContextTabs } = load(resolve(src, 'layout/hooks/useHeaderContextTabs.ts'))

  const tabs = Array.from({ length: 8 }, (_, i) => ({
    key: `/t/${i + 1}`,
    label: `功能页签 ${i + 1}`,
    path: `/t/${i + 1}`,
    entryPath: `/t/${i + 1}`,
    disabled: false,
    comingSoon: false,
  }))
  const widths = new Map(tabs.map(tab => [tab.key, 96]))

  // 宽屏全部放下
  const wide = partitionHeaderContextTabs(tabs, '/t/1', widths, 900)
  assert.equal(wide.visibleTabs.length, 8)
  assert.equal(wide.overflowTabs.length, 0)

  // 窄空间溢出到更多，且第 8 项激活时强制保留在可见区
  const narrow = partitionHeaderContextTabs(tabs, '/t/8', widths, 420)
  assert.ok(narrow.overflowTabs.length > 0)
  assert.ok(narrow.visibleTabs.some(tab => tab.key === '/t/8'))
  assert.equal(narrow.visibleTabs.length + narrow.overflowTabs.length, 8)
})

test('project shell WQ1 Morandi theme tokens apply in light mode and yield in dark mode', () => {
  const load = createLoader({
    ...runtimeStubs,
    '@jetlinks-web-core/store': { useSystemStore: () => ({ themeStyle: 'light' }) },
  })
  const {
    PROJECT_WQ1_PALETTE,
    buildProjectShellAntdTheme,
  } = load(resolve(src, 'layout/hooks/useProjectShellTheme.ts'))

  const lightTheme = buildProjectShellAntdTheme(false)
  assert.ok(lightTheme)
  assert.equal(lightTheme.token.colorPrimary, '#1677FF')
  assert.equal(lightTheme.token.colorLink, '#1677FF')
  assert.equal(lightTheme.token.colorBgLayout, '#F6F5FA')
  assert.equal(lightTheme.token.colorBgContainer, '#FFFFFF')
  assert.equal(lightTheme.token.colorText, '#292544')
  assert.equal(lightTheme.token.colorSuccess, '#579C80')
  assert.equal(lightTheme.token.colorError, '#CF1322')
  assert.equal(lightTheme.components.Table.headerBg, '#EEF0F2')
  assert.equal(lightTheme.components.Tree.nodeSelectedBg, '#E6F4FF')
  assert.equal(PROJECT_WQ1_PALETTE.navActiveBg, '#282342')
  assert.equal(PROJECT_WQ1_PALETTE.actionBg, '#E6F4FF')
  assert.equal(PROJECT_WQ1_PALETTE.actionInk, '#1677FF')

  assert.equal(buildProjectShellAntdTheme(true), undefined)
})

test('project shell provides ProLayout RouteContext with card layoutType and back handler', () => {
  const provided = []
  let backed = false
  const load = createLoader({
    ...runtimeStubs,
    '@jetlinks-web/components/es/ProLayout/RouteContext': {
      defaultRouteContext: { getPrefixCls: () => 'ant-pro', locale: t => t, contentWidth: 'Fluid', hasFooterToolbar: false },
      provideRouteContext: ctx => provided.push(ctx),
    },
    '@jetlinks-web/components/es/ProLayout/defaultSettings': {
      LayoutType: { CARD: 'card', PAD: 'pad', LIST: 'list' },
    },
  })
  const { createProjectProLayoutContext, useProjectProLayoutContext } = load(
    resolve(src, 'layout/hooks/useProjectProLayoutContext.ts'),
  )

  const ctx = createProjectProLayoutContext({ back: () => { backed = true } })
  assert.equal(ctx.layoutType, 'card')
  assert.deepEqual(ctx.breadcrumb, { routes: [] })
  assert.equal(ctx.headerHeight, 60)
  ctx.back()
  assert.equal(backed, true)

  useProjectProLayoutContext({ headerHeight: 64 })
  assert.equal(provided.length, 1)
  assert.equal(provided[0].layoutType, 'card')
  assert.equal(provided[0].headerHeight, 64)
})
