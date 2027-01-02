import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, compileStyleAsync, parse } from 'vue/compiler-sfc'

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
    path: '/space-management',
    name: 'space-management',
    meta: { title: '空间管理', icon: 'ApartmentOutlined' },
    children: [
      {
        path: '/resources/space',
        name: 'resources-space',
        meta: { title: '空间管理' },
        children: [
          { path: '/resources/space/situation', name: 'space/Situation', meta: { title: '空间列表' } },
          { path: '/resources/space/facilities', name: 'space/Facility', meta: { title: '设施列表' } },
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

function setupNav(t, { path = '/resources/devices/list', meta = {}, menus = sampleMenus(), previous = null, hasWorkbench = true } = {}) {
  const scope = vue.effectScope()
  t.after(() => {
    scope.stop()
    delete globalThis.window
  })
  globalThis.window = {}
  const route = vue.reactive({ path, meta, query: {}, matched: [] })
  const pushes = []
  const router = {
    hasRoute: name => hasWorkbench && name === 'project/Workbench',
    options: { history: { state: { back: previous } } },
    push: target => { pushes.push(target); return Promise.resolve() },
  }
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

test('a lone visible area stays selectable under its group and supplies the topbar title', async t => {
  const menus = [{
    path: '/resources', name: 'resources', meta: { title: '资源中心' },
    children: [{ path: '/resources/regions', name: 'system/Region', meta: { title: '地区管理' } }],
  }]
  const { nav, route, pushes } = setupNav(t, { menus, path: '/resources/regions' })
  const [group] = nav.mainSiderGroups.value
  assert.equal(group.kind, 'group')
  assert.equal(group.label, '资源中心')
  assert.deepEqual(group.areas.map(area => area.label), ['地区管理'])
  assert.equal(nav.openGroupKey.value, '/resources')
  assert.equal(nav.activeAreaKey.value, '/resources/regions')
  assert.equal(nav.topbarContext.value.mode, 'title')
  assert.equal(nav.topbarContext.value.title, '地区管理')
  assert.equal(nav.topbarContext.value.areaLabel, '地区管理')

  nav.navigateGroup(group)
  assert.equal(nav.openGroupKey.value, '')
  route.path = '/workbench'
  await vue.nextTick()
  nav.navigateGroup(group)
  assert.equal(nav.openGroupKey.value, '/resources')
  assert.deepEqual(pushes, [])
  nav.navigateArea(group.areas[0])
  assert.deepEqual(pushes, ['/resources/regions'])
})

test('a lone area with the same label as its group keeps its own row and L3 tabs', t => {
  const { nav } = setupNav(t, { path: '/resources/space/situation' })
  const group = nav.mainSiderGroups.value.find(item => item.key === '/space-management')
  assert.equal(group.kind, 'group')
  assert.equal(group.label, '空间管理')
  assert.deepEqual(group.areas.map(area => area.label), ['空间管理'])
  assert.equal(nav.openGroupKey.value, '/space-management')
  assert.equal(nav.activeAreaKey.value, '/resources/space')
  assert.equal(nav.topbarContext.value.mode, 'tabs')
  assert.deepEqual(nav.topbarContext.value.tabs.map(tab => tab.label), ['空间列表', '设施列表'])
  assert.equal(nav.topbarContext.value.activeTabKey, '/resources/space/situation')
})

test('the pinned workbench opens directly and projects its synthetic area into topbar tabs', t => {
  const menus = [{
    path: '/project-workbench', name: 'workbench-group', meta: { title: '工作台' },
    children: [{
      path: '/project-workbench/pages', name: 'workbench-pages',
      children: [
        { path: '/workbench', meta: { title: '工作台' } },
        { path: '/overview', meta: { title: '数据概览' } },
        { path: '/rule-engine/business-goals', meta: { title: '业务目标' } },
      ],
    }],
  }]
  const { nav, route, pushes } = setupNav(t, { menus, path: '/resources/regions' })
  const [group] = nav.pinnedTopGroups.value
  assert.equal(group.kind, 'single')
  nav.navigateGroup(group)
  assert.deepEqual(pushes, ['/workbench'])
  route.path = '/workbench'
  assert.equal(nav.activeAreaKey.value, '/project-workbench/pages')
  assert.equal(nav.topbarContext.value.mode, 'tabs')
  assert.deepEqual(nav.topbarContext.value.tabs.map(tab => tab.label), ['工作台', '数据概览', '业务目标'])
  assert.equal(nav.topbarContext.value.activeTabKey, '/workbench')
})

test('top-level pages with no children or only hidden details remain direct rows', t => {
  const menus = [
    { path: '/overview', meta: { title: '数据概览' } },
    {
      path: '/org', meta: { title: '组织架构' },
      children: [{ path: '/org/detail/:id', meta: { hideInMenu: true } }],
    },
  ]
  const { nav, route } = setupNav(t, { menus, path: '/org' })
  assert.deepEqual(nav.siderGroups.value.map(group => group.kind), ['single', 'single'])
  assert.equal(nav.pinnedBottomGroups.value[0].areas.length, 0)
  assert.equal(nav.openGroupKey.value, '')
  assert.equal(nav.topbarContext.value.title, '组织架构')

  route.path = '/overview'
  assert.equal(nav.topbarContext.value.mode, 'title')
  assert.equal(nav.topbarContext.value.title, '数据概览')
})

test('same-title groups expose distinct areas without renaming the pinned workbench', t => {
  const menus = sampleMenus()
  const parent = menus.find(item => item.name === 'space-management')
  const dashboard = { path: '/monitor', name: 'monitor', meta: { title: parent.meta.title },
    children: [{ path: '/monitor/board', name: 'board', meta: { title: '监控看板' } }] }
  const direct = { path: '/project-workbench', name: 'workbench-group', meta: { title: parent.meta.title },
    children: [{ path: '/project-workbench/pages', name: 'workbench-pages', meta: { title: '内部页签' } }] }
  const { nav } = setupNav(t, { menus: [...menus, dashboard, direct] })
  const group = key => nav.siderGroups.value.find(item => item.key === key)
  assert.equal(group(parent.path).label, parent.meta.title)
  assert.equal(group(parent.path).areas[0].entryPath, '/resources/space/situation')
  assert.equal(group('/monitor').kind, 'group')
  assert.equal(group('/monitor').label, parent.meta.title)
  assert.equal(group('/monitor').areas[0].label, '监控看板')
  assert.equal(group('/monitor').areas[0].entryPath, '/monitor/board')
  assert.equal(group(direct.path).kind, 'single')
  assert.equal(group(direct.path).label, parent.meta.title)
  assert.equal(group(direct.path).entryPath, '/project-workbench/pages')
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

test('detail breadcrumbs retain the parent selection and its last list filters', (t) => {
  const { nav, pushes } = setupNav(t, {
    previous: '/resources/devices/list?page=3#top',
    path: '/resources/devices/list/detail/dev-01',
    meta: {
      title: '徐家汇 前门门禁',
      hideInMenu: true,
      breadcrumbCache: [{ path: '/resources/devices/list' }],
    },
  })

  assert.equal(nav.activeGroupKey.value, '/resources')
  assert.equal(nav.activeAreaKey.value, '/resources/devices')
  assert.equal(nav.topbarContext.value.mode, 'breadcrumb')
  const crumbs = nav.topbarContext.value.breadcrumbs
  assert.deepEqual(crumbs.map(item => item.label), ['设备列表', '徐家汇 前门门禁'])
  assert.equal(crumbs.at(-1).current, true)
  nav.navigateTab(crumbs[0].tab)
  assert.deepEqual(pushes, ['/resources/devices/list?page=3#top'])
  assert.equal(nav.topbarContext.value.activeTabKey, '/resources/devices/list')
  assert.equal(nav.topbarContext.value.isDetail, true)
  assert.equal(nav.topbarContext.value.canGoBack, true)
  assert.equal(nav.topbarContext.value.detailTitle, '徐家汇 前门门禁')
})

test('detail breadcrumbs keep distinct destinations and deduplicate titles from the nearest level', t => {
  const { nav, route, menuRef, pushes } = setupNav(t, {
    path: '/resources/space/facilities/detail/1', meta: { title: '设施详情' },
    previous: '/unrelated?foo=bar',
  })
  const labels = () => nav.topbarContext.value.breadcrumbs.map(item => item.label)
  assert.deepEqual(labels(), ['空间管理', '设施列表', '设施详情'])
  nav.topbarContext.value.breadcrumbs.slice(0, -1).forEach(item => nav.navigateTab(item.tab))
  assert.deepEqual(pushes, ['/resources/space/situation', '/resources/space/facilities'])
  menuRef.value[2].children[0].meta.title = '设施列表'
  assert.deepEqual(labels(), ['设施列表', '设施详情'])
  assert.equal(nav.topbarContext.value.breadcrumbs[0].tab.entryPath, '/resources/space/facilities')
  route.meta.title = '设施列表'
  assert.deepEqual(labels(), ['设施列表'])
  assert.equal(nav.topbarContext.value.breadcrumbs[0].current, true)
  route.path = '/overview/item'
  route.meta.title = '概览详情'
  assert.deepEqual(labels(), ['数据概览', '概览详情'])
  route.path = '/overview'
  assert.equal(nav.topbarContext.value.mode, 'title')
  assert.equal(nav.topbarContext.value.breadcrumbs, undefined)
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

test('project shell WQ1 porcelain theme tokens apply in light mode and yield in dark mode', () => {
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
  assert.equal(lightTheme.token.colorPrimary, '#111113')
  assert.equal(lightTheme.token.colorPrimaryHover, '#27272A')
  assert.equal(lightTheme.token.colorPrimaryActive, '#09090B')
  assert.equal(lightTheme.token.colorPrimaryBg, '#F2F2F2')
  assert.equal(lightTheme.token.colorLink, '#2563EB')
  assert.equal(lightTheme.token.colorInfo, '#2563EB')
  assert.equal(lightTheme.token.colorInfoBg, '#EFF6FF')
  assert.equal(lightTheme.token.colorBgLayout, '#F7F7F7')
  assert.equal(lightTheme.token.colorBgContainer, '#FFFFFF')
  assert.equal(lightTheme.token.colorText, '#0D0D0D')
  assert.equal(lightTheme.token.colorTextSecondary, '#5D5D5D')
  assert.equal(lightTheme.token.colorTextTertiary, '#8F8F8F')
  assert.equal(lightTheme.token.colorSuccess, '#067647')
  assert.equal(lightTheme.token.colorWarning, '#B54708')
  assert.equal(lightTheme.token.colorError, '#B91C1C')
  assert.equal(lightTheme.token.colorBorder, '#E2E2E2')
  assert.equal(lightTheme.token.controlItemBgActive, '#EBEBEB')
  const containers = {
    colorWarningBg: '#FFF7ED', colorWarningBorder: '#FEDF89',
    colorSuccessBg: '#ECFDF3', colorSuccessBorder: '#A6F4C5',
    colorErrorBg: '#FEF2F2', colorErrorBorder: '#FECACA',
    colorInfoBg: '#EFF6FF', colorInfoBorder: '#BFDBFE',
  }
  for (const [name, color] of Object.entries(containers)) assert.equal(lightTheme.token[name], color)
  assert.equal(lightTheme.token.colorWarningBgHover, '#FFEDD5')
  assert.equal(lightTheme.token.colorWarningBorderHover, '#FDBA74')
  assert.equal(lightTheme.token.colorWarningText, '#B54708')
  assert.deepEqual(lightTheme.components.Alert, {
    ...containers, colorWarning: '#F79009', colorSuccess: '#12B76A', colorError: '#EF4444', colorInfo: '#2563EB',
  })
  assert.deepEqual(lightTheme.components.Button, {
    colorPrimary: '#111113', colorPrimaryHover: '#27272A', colorPrimaryActive: '#09090B',
    colorLink: '#2563EB', colorLinkHover: '#1D4ED8', colorLinkActive: '#1E40AF',
    borderRadius: 999, borderRadiusSM: 999, borderRadiusLG: 999,
  })
  assert.deepEqual(lightTheme.components.Table, {
    colorBgContainer: '#FFFFFF', colorFillAlter: '#FAFAFA',
    controlItemBgActive: '#EFF6FF', controlItemBgActiveHover: '#DBEAFE',
    colorBorderSecondary: '#ECECEC', colorTextHeading: '#8F8F8F',
  })
  assert.deepEqual(lightTheme.components.Tree, {
    controlItemBgActive: '#EBEBEB', controlItemBgHover: '#F7F7F7',
    colorPrimary: '#2563EB', colorPrimaryHover: '#1D4ED8',
  })
  assert.deepEqual(lightTheme.components.Tabs, {
    colorPrimary: '#0D0D0D', colorPrimaryHover: '#27272A', colorPrimaryActive: '#09090B',
    colorTextHeading: '#0D0D0D', colorTextDescription: '#5D5D5D',
  })
  assert.deepEqual(lightTheme.components.Radio, {
    colorPrimary: '#111113', colorPrimaryHover: '#27272A', colorPrimaryActive: '#09090B',
    colorTextLightSolid: '#FFFFFF', colorBgContainer: '#FFFFFF',
  })
  assert.deepEqual(lightTheme.components.Segmented, {
    colorBgLayout: '#F2F2F2', colorBgElevated: '#FFFFFF',
    colorTextLabel: '#5D5D5D', colorText: '#0D0D0D',
  })
  assert.deepEqual(lightTheme.components.Checkbox, {
    colorPrimary: '#2563EB', colorPrimaryHover: '#1D4ED8',
  })
  assert.deepEqual(lightTheme.components.Switch, {
    colorPrimary: '#111113', colorPrimaryHover: '#27272A',
  })
  assert.deepEqual(lightTheme.components.Menu, {
    colorItemText: '#0D0D0D', colorItemTextHover: '#0D0D0D', colorItemTextSelected: '#0D0D0D',
    colorItemTextHoverHorizontal: '#0D0D0D', colorItemTextSelectedHorizontal: '#0D0D0D',
    colorItemTextDisabled: '#C4C4C4', colorItemBgSelected: '#EBEBEB', colorItemBgHover: '#EFEFEF',
  })
  assert.deepEqual(lightTheme.components.Pagination, {
    colorPrimary: '#111113', colorPrimaryHover: '#27272A',
  })
  assert.equal(PROJECT_WQ1_PALETTE.primary, '#111113')
  assert.equal(PROJECT_WQ1_PALETTE.link, '#2563EB')
  assert.equal(PROJECT_WQ1_PALETTE.navActiveBg, '#EBEBEB')
  assert.equal(PROJECT_WQ1_PALETTE.navActiveInk, '#0D0D0D')
  assert.equal(PROJECT_WQ1_PALETTE.actionBg, '#111113')
  assert.equal(PROJECT_WQ1_PALETTE.actionHover, '#27272A')
  assert.equal(PROJECT_WQ1_PALETTE.actionActive, '#09090B')
  assert.equal(PROJECT_WQ1_PALETTE.actionInk, '#FFFFFF')

  assert.equal(buildProjectShellAntdTheme(true), undefined)
})

test('small and large buttons use the shell radius in both themes except for circle buttons', async () => {
  const filename = resolve(src, 'style/controls-floating.less')
  const { errors, rawResult } = await compileStyleAsync({
    filename, source: readFileSync(filename, 'utf8'), id: 'data-v-controls', scoped: false, preprocessLang: 'less',
  })
  assert.deepEqual(errors, [])
  const compact = rawResult.root.nodes.find(node => node.selectors?.includes('.ant-btn.ant-btn-sm.shell-compact-action'))
  const compactStyle = Object.fromEntries(compact.nodes.map(node => [node.prop, node.value]))
  assert.equal(compactStyle.height, '28px')
  assert.equal(compactStyle['font-size'], '12px')
  assert.equal(compactStyle['--shell-action-padding'], '10px')
  for (const size of ['sm', 'lg']) {
    const selector = '.ant-btn.ant-btn-' + size + ':not(.ant-btn-circle)'
    const rule = rawResult.root.nodes.find(node => node.selectors?.includes(selector))
    assert.equal(rule?.nodes.find(node => node.prop === 'border-radius')?.value, 'var(--shell-radius-control)', selector)
  }
  const segmentedGroup = rawResult.root.nodes.find(node => node.selectors?.includes('.ant-segmented .ant-segmented-group'))
  assert.equal(segmentedGroup?.nodes.find(node => node.prop === 'isolation')?.value, 'isolate')
  const segmentedItem = rawResult.root.nodes.find(node => node.selectors?.includes('.ant-segmented .ant-segmented-item'))
  assert.equal(segmentedItem?.nodes.find(node => node.prop === 'isolation'), undefined)
  const segmentedItemAfter = rawResult.root.nodes.find(node => node.selectors?.includes('.ant-segmented .ant-segmented-item::after'))
  assert.equal(segmentedItemAfter?.nodes.find(node => node.prop === 'z-index')?.value, '0')
  const segmentedThumb = rawResult.root.nodes.find(node => node.selectors?.includes('.ant-segmented .ant-segmented-thumb') && node.nodes.some(prop => prop.prop === 'z-index'))
  assert.equal(segmentedThumb?.nodes.find(node => node.prop === 'z-index')?.value, '1')
  const segmentedLabel = rawResult.root.nodes.find(node => node.selectors?.includes('.ant-segmented .ant-segmented-item-label'))
  assert.equal(segmentedLabel?.nodes.find(node => node.prop === 'position')?.value, 'relative')
  assert.equal(segmentedLabel?.nodes.find(node => node.prop === 'z-index')?.value, '2')
  const segmentedHoverOverlay = rawResult.root.nodes.find(node =>
    node.selectors?.includes('.ant-segmented:not(.ant-segmented-disabled) .ant-segmented-item:hover:not(.ant-segmented-item-selected):not(.ant-segmented-item-disabled)::after'),
  )
  assert.ok(segmentedHoverOverlay, 'segmented hover overlay rule should exist')
  const hoverBgValues = segmentedHoverOverlay.nodes
    .filter(node => node.prop === 'background' || node.prop === 'background-color')
    .map(node => node.value)
  assert.ok(hoverBgValues.length > 0 && hoverBgValues.every(value => !value.includes('--shell-surface-hover')), 'segmented hover overlay must stay translucent')
  const segmentedMotionReset = rawResult.root.nodes.find(node =>
    node.selectors?.includes('.ant-segmented:not(.ant-segmented-disabled) .ant-segmented-thumb ~ .ant-segmented-item:hover:not(.ant-segmented-item-selected):not(.ant-segmented-item-disabled)::after'),
  )
  assert.equal(segmentedMotionReset?.nodes.find(node => node.prop === 'background-color')?.value, 'transparent')
  const searchStart = rawResult.root.nodes.find(node =>
    node.selectors?.includes('.ant-input-group-wrapper.ant-input-search:not(.ant-input-compact-item) > .ant-input-group > .ant-input-affix-wrapper:first-child'),
  )
  assert.equal(searchStart?.nodes.find(node => node.prop === 'border-start-start-radius')?.value, 'var(--shell-field-radius, var(--shell-radius-control))')
  assert.equal(searchStart?.nodes.find(node => node.prop === 'border-end-start-radius')?.value, 'var(--shell-field-radius, var(--shell-radius-control))')
  const searchEnd = rawResult.root.nodes.find(node =>
    node.selectors?.includes('.ant-input-group-wrapper.ant-input-search:not(.ant-input-compact-item) > .ant-input-group > .ant-input-group-addon:last-child .ant-input-search-button'),
  )
  assert.equal(searchEnd?.nodes.find(node => node.prop === 'border-start-end-radius')?.value, 'var(--shell-field-radius, var(--shell-radius-control))')
  assert.equal(searchEnd?.nodes.find(node => node.prop === 'border-end-end-radius')?.value, 'var(--shell-field-radius, var(--shell-radius-control))')
})

test('floating headers keep the active organization colors on hover in every theme', async () => {
  const filename = resolve(src, 'style/layout-floating-shell.less')
  const { errors, rawResult } = await compileStyleAsync({
    filename, source: readFileSync(filename, 'utf8'), id: 'data-v-shell', scoped: false, preprocessLang: 'less',
  })
  assert.deepEqual(errors, [])
  const header = '.basic-layout-page .ant-pro-basicLayout.cloud-project .ant-pro-top-nav-header .right-content '
  const button = header + '.org-switch.ant-btn'
  const rules = []
  rawResult.root.walkRules(rule => { rules.push(rule) })
  const findRule = selector => rules.find(rule => rule.selectors.includes(selector))
  assert.ok(findRule(header + '.language-switch.ant-btn').selectors.includes(button))
  const label = findRule(button + ' .org-switch__label')
  assert.equal(label.nodes.find(node => node.prop === 'display')?.value, 'none')
  const active = findRule(button + '.is-active')
  assert.equal(active.nodes.find(node => node.prop === 'background')?.value, 'var(--shell-active-bg)')
  assert.equal(active.nodes.find(node => node.prop === 'color')?.value, 'var(--shell-active-ink)')
  assert.ok(findRule(header + '.language-switch.ant-btn:hover').selectors.includes(button + ':not(.is-active):hover'))
  assert.equal(findRule(button + ':hover'), undefined)
})

test('status pill text and active organization icon meet AA on light and dark surfaces across layered token sheets', () => {
  const coreCss = readFileSync(resolve(src, 'styles/tokens-core.css'), 'utf8')
  const layoutCss = readFileSync(resolve(src, 'styles/tokens-layout.css'), 'utf8')
  const compatCss = readFileSync(resolve(src, 'styles/tokens-compat.css'), 'utf8')
  const parseBlock = (css, selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`))
    return match ? Object.fromEntries([...match[1].matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()])) : {}
  }
  const resolveHex = (tokens, name, seen = new Set()) => {
    if (seen.has(name)) throw new Error(`Circular var: ${name}`)
    seen.add(name)
    const raw = tokens[name]
    assert.ok(raw, `Missing token ${name}`)
    const ref = raw.match(/^var\((--[a-zA-Z0-9_-]+)\)$/)
    return ref ? resolveHex(tokens, ref[1], seen) : raw
  }
  function luminance(hex) {
    assert.match(hex, /^#[0-9a-f]{6}$/i)
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
      const c = parseInt(pair, 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (fg, bg) => {
    const l1 = luminance(fg), l2 = luminance(bg)
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
  }

  const lightTokens = { ...parseBlock(coreCss, ':root'), ...parseBlock(layoutCss, ':root'), ...parseBlock(compatCss, ':root') }
  const darkTokens = {
    ...lightTokens,
    ...parseBlock(coreCss, ':root[data-theme-style="dark"]'),
    ...parseBlock(layoutCss, ':root[data-theme-style="dark"]'),
  }

  for (const [mode, tokens] of [['light', lightTokens], ['dark', darkTokens]]) {
    const pairs = [
      ['organization switch', '--shell-active-ink', '--shell-active-bg'],
      ['primary button', '--shell-btn-primary-ink', '--shell-btn-primary-bg'],
      ['sider active', '--shell-sider-active-ink', '--shell-sider-active-bg'],
      ['primary text on bg', '--text-color', '--bg'],
      ['secondary text on bg', '--text-color-secondary', '--bg'],
      ['link on bg', '--color-link', '--bg'],
    ]
    for (const [label, fgVar, bgVar] of pairs) {
      const ratio = contrast(resolveHex(tokens, fgVar), resolveHex(tokens, bgVar))
      assert.ok(ratio >= 4.5, `${mode} ${label} contrast ${ratio}`)
    }
    for (const tone of ['success', 'warning', 'error', 'disabled', 'info']) {
      const fgVar = tone === 'info' ? '--shell-status-info-text' : `--shell-status-${tone}-ink`
      const bgVar = `--shell-status-${tone}-bg`
      const ratio = contrast(resolveHex(tokens, fgVar), resolveHex(tokens, bgVar))
      assert.ok(ratio >= 4.5, `${mode} ${tone} status pill contrast ${ratio}`)
    }
  }
})

test('legacy badges and StatusTag compile the same borderless semantic pills', async () => {
  for (const [path, prefix] of [['style/components.less', '.j-badge-status.'], ['components/StatusTag/index.vue', '.status-tag--']]) {
    const filename = resolve(src, path)
    const file = readFileSync(filename, 'utf8')
    const scoped = path.endsWith('.vue')
    const source = scoped ? parse(file, { filename }).descriptor.styles[0].content : file
    const { code, errors } = await compileStyleAsync({ filename, source, id: 'data-v-pill', scoped, preprocessLang: 'less' })
    assert.deepEqual(errors, [])
    for (const tone of ['success', 'warning', 'error', 'info', 'processing']) {
      const rule = code.split(prefix + tone)[1]?.split('}')[0]
      const token = tone === 'processing' ? 'info' : tone
      assert.ok(rule?.includes('--shell-status-' + token + '-bg'), path + ' ' + tone)
      assert.ok(rule.includes('--shell-status-' + token + (token === 'info' ? '-text' : '-ink')))
    }
    assert.match(code, /--shell-status-disabled-bg[^}]*min-height: 1.5rem;[^}]*border: 0;[^}]*border-radius: var\(--r-pill, 999px\)/)
  }
})

test('project shell provides ProLayout RouteContext with card layoutType and back handler', () => {
  const provided = []
  let backed = false
  const load = createLoader({
    ...runtimeStubs,
    '@jetlinks-web-core/components/base/ProLayout/RouteContext': {
      defaultRouteContext: { getPrefixCls: () => 'ant-pro', locale: t => t, contentWidth: 'Fluid', hasFooterToolbar: false },
      provideRouteContext: ctx => provided.push(ctx),
    },
    '@jetlinks-web-core/components/base/ProLayout/defaultSettings': {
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

test('sider pins shortcuts and administration without reordering the original navigation', (t) => {
  const menus = [
    { path: '/ai-search-hub' },
    ...sampleMenus(),
    { path: '/workbench' },
    { path: '/org' },
    { path: '/other', name: 'template-center' },
    { path: '/automation' },
  ]
  const { nav, menuRef } = setupNav(t, { menus })
  const keys = groups => groups.value.map(group => group.key)
  assert.deepEqual(keys(nav.siderGroups), menus.map(menu => menu.path))
  assert.deepEqual(keys(nav.pinnedTopGroups), ['/ai-search-hub', '/workbench'])
  assert.deepEqual(keys(nav.mainSiderGroups), ['/overview', '/resources', '/space-management', '/automation'])
  assert.deepEqual(keys(nav.pinnedBottomGroups), ['/system', '/org', '/other'])
  assert.equal(nav.hasWorkbenchInMenus.value, true)
  assert.equal(nav.mainSiderGroups.value[1], nav.siderGroups.value[2])

  menuRef.value = [{ path: '/search', name: 'ai-search-hub' }, { path: '/admin', name: 'system' }]
  assert.deepEqual(keys(nav.pinnedTopGroups), ['/search'])
  assert.deepEqual(keys(nav.pinnedBottomGroups), ['/admin'])
  assert.deepEqual(keys(nav.mainSiderGroups), [])
  assert.equal(nav.hasWorkbenchInMenus.value, false)
})

test('underlined tabs reserve 28px gaps and 84px for overflow, retaining the active page', () => {
  const { partitionHeaderContextTabs } = createLoader(runtimeStubs)(resolve(src, 'layout/hooks/useHeaderContextTabs.ts'))
  const tabs = ['a', 'b', 'c', 'd'].map(key => ({ key }))
  const widths = new Map(tabs.map(tab => [tab.key, 80]))
  const options = { gap: 28, padding: 0, moreWidth: 84 }
  const partition = width => partitionHeaderContextTabs(tabs, 'd', widths, width, options)
  assert.deepEqual(partition(404).visibleTabs, tabs)
  assert.deepEqual(partition(403).overflowTabs, [tabs[1], tabs[2]])
  assert.deepEqual(partition(300).visibleTabs, [tabs[0], tabs[3]])
  assert.deepEqual(partition(299).visibleTabs, [tabs[3]])
  assert.deepEqual(partition(40).overflowTabs, tabs.slice(0, 3))
  widths.set('d', 145)
  assert.deepEqual(partition(300).visibleTabs, [tabs[3]])
})

function aiHarness() {
  const allowed = vue.ref(false)
  const ai = vue.reactive({
    showAiButton: true, showAiDrawer: false, bubbleConfig: {}, bubbleUnreadCount: 4,
    agentList: vue.computed(() => allowed.value ? [{ id: 'authorized' }] : []),
    parameters: {}, activeClientId: '', pendingClientId: '',
    clearBubbleUnread() { this.bubbleUnreadCount = 0 },
    setDrawer(open) {
      this.showAiDrawer = open
      if (open) this.clearBubbleUnread()
    },
  })
  const local = vue.reactive({ view: undefined, close() { this.view = undefined } })
  const moves = []
  const load = createLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'vue-router': { useRoute: () => ({}) },
    pinia: { storeToRefs: vue.toRefs },
    '@jetlinks-web-core/store': { useAIStore: () => ai },
    './useLocalAgentChat': { useLocalAgentChatStore: () => local },
    './useFloatingBubble': {
      useFloatingBubble: () => ({
        bubbleAnchorRect: vue.ref({ x: 900, y: 600, width: 70, height: 70 }),
        moveBubbleBy: delta => moves.push(delta),
      }),
    },
  })
  return { ai, local, allowed, moves, load }
}

test('header AI action shares permissions, unread state and local-to-global switching', () => {
  const { ai, local, allowed, load } = aiHarness()
  const { useProjectHeaderAiAction } = load(resolve(src, 'layout/hooks/useProjectHeaderAiAction.ts'))
  const action = useProjectHeaderAiAction()
  assert.equal(action.visible.value, false)
  action.toggle()
  assert.equal(ai.showAiDrawer, false)
  allowed.value = true
  assert.equal(action.visible.value, true)
  assert.equal(action.unreadCount.value, 4)
  assert.equal(action.tooltipText.value, 'projectShell.aiAssistant')
  ai.bubbleConfig.tooltip = 'Ask'
  assert.equal(action.tooltipText.value, 'Ask')
  action.toggle()
  assert.equal(action.active.value, true)
  assert.equal(action.unreadCount.value, 0)
  action.toggle()
  assert.equal(action.active.value, false)
  ai.showAiButton = false
  assert.equal(action.visible.value, false)
  local.view = { id: 1 }
  assert.equal(action.visible.value, true)
  assert.equal(action.active.value, true)
  allowed.value = false
  assert.equal(action.visible.value, false)
  allowed.value = true
  action.toggle()
  assert.equal(local.view, undefined)
  assert.equal(ai.showAiDrawer, true)
  assert.equal(action.active.value, false)
  ai.showAiButton = true
  assert.equal(action.active.value, true)
})

test('AI drawer snapshots the header synchronously on each open and ignores scroll and resize', async (t) => {
  const { ai, allowed, moves, load } = aiHarness()
  const scope = vue.effectScope()
  const previous = globalThis.window
  globalThis.window = new EventTarget()
  t.after(() => {
    scope.stop()
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  allowed.value = true
  const { useAiChatLauncher } = load(resolve(src, 'layout/components/AiChat/useAiChatLauncher.ts'))
  const rect = { left: 880, top: 26, width: 36, height: 36 }
  const button = { getBoundingClientRect: t.mock.fn(() => rect) }
  const props = vue.shallowReactive({ hideFloatingLauncher: true, externalAnchorEl: button })
  const launcher = scope.run(() => useAiChatLauncher(props))
  assert.equal(button.getBoundingClientRect.mock.callCount(), 0)
  ai.setDrawer(true)
  const firstAnchor = launcher.resolvedAnchorRect.value
  assert.deepEqual(firstAnchor, { x: 880, y: 26, width: 36, height: 36 })
  await vue.nextTick()
  assert.equal(launcher.drawerMounted.value, true)
  const delta = { x: 10, y: 5 }
  launcher.handlePanelAnchorDrag(delta)
  assert.deepEqual(moves, [])
  rect.top = 14
  window.dispatchEvent(new Event('scroll'))
  window.dispatchEvent(new Event('resize'))
  await vue.nextTick()
  assert.equal(launcher.resolvedAnchorRect.value, firstAnchor)
  assert.equal(firstAnchor.y, 26)
  assert.equal(button.getBoundingClientRect.mock.callCount(), 1)

  ai.setDrawer(false)
  await vue.nextTick()
  assert.equal(launcher.resolvedAnchorRect.value, undefined)
  rect.left = 800
  window.dispatchEvent(new Event('scroll'))
  assert.equal(button.getBoundingClientRect.mock.callCount(), 1)
  ai.setDrawer(true)
  assert.deepEqual(launcher.resolvedAnchorRect.value, { x: 800, y: 14, width: 36, height: 36 })
  assert.equal(button.getBoundingClientRect.mock.callCount(), 2)
})

test('local AI chat accepts a late header anchor and floating mode remains draggable', (t) => {
  const { allowed, local, moves, load } = aiHarness()
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  allowed.value = true
  const { useAiChatLauncher } = load(resolve(src, 'layout/components/AiChat/useAiChatLauncher.ts'))
  const props = vue.shallowReactive({ hideFloatingLauncher: true, externalAnchorEl: null })
  const launcher = scope.run(() => useAiChatLauncher(props))
  local.view = { id: 1 }
  assert.equal(launcher.resolvedAnchorRect.value, undefined)
  props.externalAnchorEl = { getBoundingClientRect: () => ({ left: 800, top: 14, width: 36, height: 36 }) }
  const anchor = launcher.resolvedAnchorRect.value
  assert.deepEqual(anchor, { x: 800, y: 14, width: 36, height: 36 })
  local.view = { id: 2 }
  assert.equal(launcher.resolvedAnchorRect.value, anchor)
  props.hideFloatingLauncher = false
  assert.equal(launcher.resolvedAnchorRect.value.y, 600)
  const delta = { x: 10, y: 5 }
  launcher.handlePanelAnchorDrag(delta)
  assert.deepEqual(moves, [delta])
})

test('language switch popover explicitly disables its arrow', () => {
  const source = readFileSync(resolve(src, 'layout/components/Language.vue'), 'utf8')
  assert.match(source, /<a-popover\b[^>]*\s:arrow="false"/)
})

test('organization popover separates search from choices within the viewport', async () => {
  const filename = resolve(src, 'layout/components/Org.vue')
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
  const { errors, rawResult } = await compileStyleAsync({
    filename, source: descriptor.styles[0].content, id: 'data-v-org', scoped: false, preprocessLang: 'less',
  })
  assert.deepEqual(errors, [])
  const menu = rawResult.root.nodes.find(rule => rule.selectors?.includes('.org-switch__menu'))
  const style = Object.fromEntries(menu.nodes.map(node => [node.prop, node.value]))
  assert.equal(style.display, 'flex')
  assert.equal(style['flex-direction'], 'column')
  assert.equal(style.gap, 'var(--space-1)')
  assert.equal(style['max-width'], 'calc(100vw - 2rem)')
})

test('default application shell reuses ProjectLayoutPage and keys its route view by the organization revision', () => {
  const hostFilename = resolve(src, 'layout/shells/ApplicationHostPage.vue')
  const hostDescriptor = parse(readFileSync(hostFilename, 'utf8'), { filename: hostFilename }).descriptor
  assert.match(hostDescriptor.template.content, /<ProjectLayoutPage\s+v-else\s+:app-logo="moduleMeta\?\.logoUrl"\s*\/>/)

  const surfaceFilename = resolve(src, 'layout/components/RouteContentSurface/index.vue')
  const { descriptor } = parse(readFileSync(surfaceFilename, 'utf8'), { filename: surfaceFilename })
  assert.match(descriptor.template.content, /<PageRouteView\b[^>]*:key="organizationScope\.revision"[^>]*\btransition\b/)
  assert.match(descriptor.scriptSetup.content, /const organizationScope = useOrganizationScopeStore\(\)/)
})

test('project shell SFCs compile with TypeScript and stay within 300 lines', async () => {
  for (const path of [
    'shells/ApplicationHostPage.vue',
    'shells/ProjectLayoutPage.vue',
    'components/project-shell/ProjectShellHeader.vue',
    'components/project-shell/ProjectShellSider.vue',
    'components/project-shell/HeaderContextTabs.vue',
    'components/project-shell/ProjectHeaderAiAction.vue',
    'components/LayoutSidebarUser.vue',
    'components/Language.vue',
    'components/Org.vue',
    'components/AiChat/index.vue',
  ]) {
    const filename = resolve(src, 'layout', path)
    const source = readFileSync(filename, 'utf8')
    assert.ok(source.trimEnd().split(/\r?\n/).length <= 300, path)
    const { descriptor, errors } = parse(source, { filename })
    assert.deepEqual(errors, [], path)
    assert.equal(descriptor.scriptSetup.lang, 'ts', path)
    const id = 'project-shell-test'
    assert.doesNotThrow(() => compileScript(descriptor, { id, inlineTemplate: true }), path)
    for (const style of descriptor.styles) {
      const file = style.src ? resolve(dirname(filename), style.src) : filename
      const compiled = await compileStyleAsync({
        filename: file, id, scoped: style.scoped, preprocessLang: style.lang,
        source: style.src ? readFileSync(file, 'utf8') : style.content,
      })
      assert.deepEqual(compiled.errors, [], file)
    }
  }
})

test('only the project scroll host drives the header and changing path restores the top', async t => {
  const route = vue.reactive({ path: '/workbench', query: {} })
  const load = createLoader({
    vue: { ...vue, onMounted: () => {} },
    'vue-router': { useRoute: () => route, useRouter: () => ({}) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ siderMenus: [], standaloneBusinessAppMenus: {}, $onAction() {} }) },
    '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => '', createModuleAppRuntimeHref: () => '' },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => undefined },
    '../runtime/subscribedModules': { getSubscribedAppMeta: () => undefined, resolveModuleAppDisplayName: code => code },
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({
      narrow: vue.ref(false), state: {}, systemInfo: vue.ref({}), headerScrolled: vue.ref(true),
    }) },
    './useProjectShellNavigation': { useProjectShellNavigation: () => ({}) },
    './useProjectShellTheme': { useProjectShellTheme: () => ({}) },
    './useRouteContentPanel': { useRouteContentPanel: () => vue.ref({ enabled: false }) },
  })
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const view = scope.run(() => load(resolve(src, 'layout/hooks/useProjectLayoutPage.ts')).useProjectLayoutPage())
  let panel = null
  const main = vue.markRaw({ scrollTop: 120, querySelector: () => panel })
  view.mainElement.value = main
  assert.equal(view.headerState.value.scrolled, false)
  view.onMainScroll({ target: main })
  assert.equal(view.headerState.value.scrolled, true)
  view.onMainScroll({ target: { scrollTop: 0, matches: () => false } })
  assert.equal(view.headerState.value.scrolled, true)
  route.query = { filter: 'open' }
  await vue.nextTick()
  assert.equal(main.scrollTop, 120)
  route.path = '/overview'
  await vue.nextTick()
  assert.equal(main.scrollTop, 0)
  assert.equal(view.headerState.value.scrolled, false)
  panel = { scrollTop: 10, matches: selector => selector.includes('.route-content-surface__panel') }
  view.onMainScroll({ target: panel })
  assert.equal(view.headerState.value.scrolled, true)
  route.path = '/settings'
  await vue.nextTick()
  assert.equal(panel.scrollTop, 0)
  assert.equal(view.headerState.value.scrolled, false)
})

test('the project brand opens the registered workbench or falls back to the project root', t => {
  for (const hasWorkbench of [true, false]) {
    const { nav, pushes } = setupNav(t, { hasWorkbench })
    nav.navigateWorkbench()
    assert.deepEqual(pushes, [hasWorkbench ? '/workbench' : '/'])
  }
})

test('an account-only project hides the static workbench and the brand opens project home instead', t => {
  const route = vue.reactive({ path: '/account/center', query: {} })
  const menu = vue.reactive({ isProjectAccountHome: true, $onAction() {} })
  const targets = []
  const empty = vue.ref([])
  const load = createLoader({
    vue: { ...vue, onMounted: () => {} },
    'vue-router': { useRoute: () => route, useRouter: () => ({ hasRoute: name => name === 'project/Workbench' }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => menu },
    '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => '', createModuleAppRuntimeHref: () => '' },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => undefined },
    '../runtime/subscribedModules': { getSubscribedAppMeta: () => undefined, resolveModuleAppDisplayName: code => code },
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({ narrow: vue.ref(false), state: {} }) },
    './useProjectShellNavigation': { useProjectShellNavigation: () => ({
      pinnedTopGroups: empty, mainSiderGroups: empty, mainSiderSections: empty, pinnedBottomGroups: empty,
      activeGroupKey: vue.ref(''), activeAreaKey: vue.ref(''), openGroupKey: vue.ref(''),
      hasWorkbenchInMenus: vue.ref(false), isWorkbenchActive: vue.ref(false),
      navigateWorkbench: () => targets.push('/workbench'), navigateToTarget: path => targets.push(path),
    }) },
    './useProjectShellTheme': { useProjectShellTheme: () => ({}) },
    './useRouteContentPanel': { useRouteContentPanel: () => vue.ref({ enabled: false }) },
  })
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const view = scope.run(() => load(resolve(src, 'layout/hooks/useProjectLayoutPage.ts')).useProjectLayoutPage())
  assert.equal(view.siderNavigation.value.showWorkbench, false)
  view.navigateWorkbench()
  assert.deepEqual(targets, ['/'])

  menu.isProjectAccountHome = false
  assert.equal(view.siderNavigation.value.showWorkbench, true)
  view.navigateWorkbench()
  assert.deepEqual(targets, ['/', '/workbench'])
})

test('the project workspace clips both islands at matching insets and keeps the responsive route skeleton', () => {
  const shell = readFileSync(resolve(src, 'layout/shells/ProjectLayoutPage.less'), 'utf8')
  assert.match(shell, /height: 100vh;\s*height: 100dvh;/)
  assert.match(shell, /\.project-shell__workspace\s*\{[^}]*margin: var\(--project-sider-inset\);[^}]*overflow: hidden;[^}]*border-radius: var\(--project-radius-shell\);/)
  assert.doesNotMatch(shell, /\.is-scrolled\s*\{[^}]*border-radius|position: sticky/)
  const skeleton = readFileSync(resolve(src, 'components/PageRouteSkeleton/style.less'), 'utf8')
  assert.match(skeleton, /clamp\(360px, 26%, 440px\)/)
  assert.match(skeleton, /@media \(max-width: 1160px\)/)
})

test('flat page secondary menus project into project shell topbar tabs without duplicating content navigation', (t) => {
  const route = vue.reactive({ path: '/account/center', query: { tab: 'BasicInfo' }, meta: { title: '个人中心' } })
  const pageSecondaryMenuActive = vue.ref(true)
  const visibleSecondaryGrouped = vue.ref(false)
  const visibleSecondaryItems = vue.ref([
    { key: 'BasicInfo', label: '基本信息' },
    { key: 'PersonalToken', label: '个人令牌' },
    { key: 'StationMessage', label: '消息中心', menuBadge: { text: '3' } },
    { key: 'Subscribe', label: '通知设置' },
  ])
  const visibleSecondarySelectedKey = vue.ref('BasicInfo')
  const baseTopbar = vue.ref({
    mode: 'title', areaLabel: '个人中心', title: '个人中心', tabs: [], activeTabKey: '', isDetail: false, detailTitle: '', canGoBack: false,
  })
  const selectedSecondary = []
  const navigatedTabs = []

  const load = createLoader({
    vue: { ...vue, onMounted: () => {} },
    'vue-router': { useRoute: () => route, useRouter: () => ({ hasRoute: () => false }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ siderMenus: [], standaloneBusinessAppMenus: {}, loading: false, $onAction() {} }) },
    '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => '', createModuleAppRuntimeHref: () => '' },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => undefined },
    '../runtime/subscribedModules': { getSubscribedAppMeta: () => undefined, resolveModuleAppDisplayName: code => code },
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({
      goBack: () => {}, hideHeaderRight: false, layout: vue.ref({}), narrow: vue.ref(false), onClick: () => {},
      routeLayoutClassName: vue.ref(''), secondaryTabPosition: vue.ref('top'),
      selectVisibleSecondaryItem: key => { selectedSecondary.push(key); visibleSecondarySelectedKey.value = key },
      settingsActive: vue.ref(false), state: vue.reactive({ collapsed: false, pure: false }),
      systemInfo: vue.ref({}), pageSecondaryMenuActive, visibleSecondaryGrouped,
      visibleSecondaryItems, visibleSecondarySelectedKey,
    }) },
    './useProjectShellNavigation': { useProjectShellNavigation: () => ({
      pinnedTopGroups: vue.ref([]), mainSiderGroups: vue.ref([]), mainSiderSections: vue.ref([]), pinnedBottomGroups: vue.ref([]),
      hasWorkbenchInMenus: vue.ref(false), isWorkbenchActive: vue.ref(false),
      activeGroupKey: vue.ref(''), activeAreaKey: vue.ref(''), openGroupKey: vue.ref(''),
      topbarContext: baseTopbar, fourthLevelItems: vue.ref([]), fourthLevelSelectedKey: vue.ref(''),
      navigateWorkbench: () => {}, navigateGroup: () => {}, navigateArea: () => {},
      navigateTab: tab => navigatedTabs.push(tab.key), navigateToTarget: () => {},
    }) },
    './useProjectShellTheme': { useProjectShellTheme: () => ({ antdThemeConfig: vue.ref(undefined) }) },
    './useRouteContentPanel': { useRouteContentPanel: () => vue.ref({ enabled: true }) },
  })

  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const view = scope.run(() => load(resolve(src, 'layout/hooks/useProjectLayoutPage.ts')).useProjectLayoutPage())

  assert.equal(view.topbarContext.value.mode, 'tabs')
  assert.deepEqual(view.topbarContext.value.tabs.map(tab => [tab.key, tab.label, tab.badgeText]), [
    ['BasicInfo', '基本信息', undefined],
    ['PersonalToken', '个人令牌', undefined],
    ['StationMessage', '消息中心', '3'],
    ['Subscribe', '通知设置', undefined],
  ])
  assert.equal(view.topbarContext.value.activeTabKey, 'BasicInfo')
  assert.equal(view.topbarContext.value.title, '基本信息')
  assert.deepEqual(view.effectiveSecondaryItems.value, [])

  view.navigateTab(view.topbarContext.value.tabs[2])
  assert.deepEqual(selectedSecondary, ['StationMessage'])
  assert.deepEqual(navigatedTabs, [])
  assert.equal(view.topbarContext.value.activeTabKey, 'StationMessage')

  // 单项时顶栏退化为纯标题，不渲染孤立页签。
  visibleSecondaryItems.value = [{ key: 'BasicInfo', label: '基本信息' }]
  visibleSecondarySelectedKey.value = 'BasicInfo'
  assert.equal(view.topbarContext.value.mode, 'title')
  assert.equal(view.topbarContext.value.title, '基本信息')
  assert.deepEqual(view.effectiveSecondaryItems.value, [])

  // 路由树已有顶栏页签或详情面包屑时不抢占顶栏。
  visibleSecondaryItems.value = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]
  baseTopbar.value = { ...baseTopbar.value, mode: 'tabs', tabs: [{ key: '/x', label: 'X' }, { key: '/y', label: 'Y' }], activeTabKey: '/x' }
  assert.deepEqual(view.topbarContext.value.tabs.map(tab => tab.key), ['/x', '/y'])
  assert.deepEqual(view.effectiveSecondaryItems.value.map(item => item.key), ['a', 'b'])
  view.navigateTab({ key: '/y' })
  assert.deepEqual(navigatedTabs, ['/y'])

  baseTopbar.value = { ...baseTopbar.value, mode: 'breadcrumb', tabs: [], isDetail: false }
  assert.equal(view.topbarContext.value.mode, 'breadcrumb')
  assert.deepEqual(view.effectiveSecondaryItems.value.map(item => item.key), ['a', 'b'])
})

test('switching page topbar tabs resets project scroll host and headerScrolled state', async (t) => {
  const route = vue.reactive({ path: '/account/center', query: { tab: 'BasicInfo' }, meta: { title: '个人中心' } })
  const visibleSecondarySelectedKey = vue.ref('BasicInfo')
  const load = createLoader({
    vue: { ...vue, onMounted: () => {} },
    'vue-router': { useRoute: () => route, useRouter: () => ({ hasRoute: () => false }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ siderMenus: [], standaloneBusinessAppMenus: {}, loading: false, $onAction() {} }) },
    '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => '', createModuleAppRuntimeHref: () => '' },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => undefined },
    '../runtime/subscribedModules': { getSubscribedAppMeta: () => undefined, resolveModuleAppDisplayName: code => code },
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({
      goBack: () => {}, hideHeaderRight: false, layout: vue.ref({}), narrow: vue.ref(false), onClick: () => {},
      routeLayoutClassName: vue.ref(''), secondaryTabPosition: vue.ref('top'),
      selectVisibleSecondaryItem: key => { visibleSecondarySelectedKey.value = key },
      settingsActive: vue.ref(false), state: vue.reactive({ collapsed: false, pure: false }),
      systemInfo: vue.ref({}), pageSecondaryMenuActive: vue.ref(true), visibleSecondaryGrouped: vue.ref(false),
      visibleSecondaryItems: vue.ref([{ key: 'BasicInfo', label: '基本信息' }, { key: 'StationMessage', label: '消息中心' }]),
      visibleSecondarySelectedKey,
    }) },
    './useProjectShellNavigation': { useProjectShellNavigation: () => ({
      pinnedTopGroups: vue.ref([]), mainSiderGroups: vue.ref([]), mainSiderSections: vue.ref([]), pinnedBottomGroups: vue.ref([]),
      hasWorkbenchInMenus: vue.ref(false), isWorkbenchActive: vue.ref(false),
      activeGroupKey: vue.ref(''), activeAreaKey: vue.ref(''), openGroupKey: vue.ref(''),
      topbarContext: vue.ref({ mode: 'title', areaLabel: '个人中心', title: '个人中心', tabs: [], activeTabKey: '', isDetail: false, detailTitle: '', canGoBack: false }),
      fourthLevelItems: vue.ref([]), fourthLevelSelectedKey: vue.ref(''),
      navigateWorkbench: () => {}, navigateGroup: () => {}, navigateArea: () => {},
      navigateTab: () => {}, navigateToTarget: () => {},
    }) },
    './useProjectShellTheme': { useProjectShellTheme: () => ({ antdThemeConfig: vue.ref(undefined) }) },
    './useRouteContentPanel': { useRouteContentPanel: () => vue.ref({ enabled: true }) },
  })
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const view = scope.run(() => load(resolve(src, 'layout/hooks/useProjectLayoutPage.ts')).useProjectLayoutPage())
  const panel = { scrollTop: 180, matches: selector => selector.includes('.route-content-surface__panel') }
  view.mainElement.value = vue.markRaw({ scrollTop: 90, querySelector: () => panel })
  view.onMainScroll({ target: panel })
  assert.equal(view.headerState.value.scrolled, true)
  visibleSecondarySelectedKey.value = 'StationMessage'
  await vue.nextTick()
  assert.equal(panel.scrollTop, 0)
  assert.equal(view.headerState.value.scrolled, false)
})

test('sliding pill indicator rebinds ResizeObserver on late container mount and tracks dynamic badge width changes', async (t) => {
  const observed = []
  const disconnected = []
  const prevRO = globalThis.ResizeObserver
  const prevWin = globalThis.window
  globalThis.ResizeObserver = class {
    constructor(cb) { this.cb = cb }
    observe(el) { observed.push(el) }
    disconnect() { disconnected.push(true) }
  }
  globalThis.window = {
    requestAnimationFrame: cb => { cb(); return 1 },
    cancelAnimationFrame: () => {},
  }
  t.after(() => {
    if (prevRO === undefined) delete globalThis.ResizeObserver
    else globalThis.ResizeObserver = prevRO
    if (prevWin === undefined) delete globalThis.window
    else globalThis.window = prevWin
  })

  const load = createLoader({ vue: { ...vue, onMounted: () => {}, onBeforeUnmount: () => {} } })
  const { useSlidingPillIndicator } = load(resolve(src, 'layout/hooks/useSlidingPillIndicator.ts'))
  const containerRef = vue.ref(undefined)
  const badgeText = vue.ref('3')
  let activeWidth = 104
  let activeLeft = 200
  const makeContainer = () => ({
    scrollLeft: 0,
    scrollTop: 0,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ left: activeLeft, top: 0, width: activeWidth, height: 64 }) }),
  })

  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const indicator = scope.run(() => useSlidingPillIndicator(containerRef, {
    deps: () => [`StationMessage:消息中心:${badgeText.value}`],
  }))

  assert.equal(indicator.visible.value, false)
  assert.equal(observed.length, 0)

  // 从单页 title 模式切入 tabs 模式后延迟挂载 nav 容器，必须自动挂载观察者并测量。
  const navEl = makeContainer()
  containerRef.value = navEl
  await vue.nextTick()
  await vue.nextTick()
  assert.equal(observed.length, 1)
  assert.equal(indicator.visible.value, true)
  assert.equal(indicator.thumbStyle.value.width, '104px')
  assert.equal(indicator.thumbStyle.value.transform, 'translate3d(200px, 0px, 0)')

  // 未读角标清零后按钮变窄，指示器宽度同步收紧。
  activeWidth = 80
  badgeText.value = ''
  await vue.nextTick()
  await vue.nextTick()
  assert.equal(indicator.thumbStyle.value.width, '80px')

  // 容器卸载后重置动画态与尺寸，重新挂载时不残留旧位置。
  containerRef.value = undefined
  await vue.nextTick()
  assert.equal(indicator.visible.value, false)
  assert.equal(indicator.animated.value, false)
  assert.ok(disconnected.length >= 1)

  const headerTabsSource = readFileSync(resolve(src, 'layout/components/project-shell/HeaderContextTabs.vue'), 'utf8')
  assert.match(headerTabsSource, /item\.badgeText/)
})

test('useLayoutSidebarUser normalizes project runtime paths and excludes public bind routes from account center active state', (t) => {
  const currentRoute = vue.ref({ name: 'account/center', path: '/account/center', matched: [{ name: 'account/center' }] })
  const load = createLoader({
    ...runtimeStubs,
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'vue-router': { useRouter: () => ({ currentRoute, hasRoute: () => false }) },
    '@jetlinks-web-core/services/file-address': { getFileReadUrl: v => v || '' },
    '@jetlinks-web-core/utils/shared/storage': { getToken: () => '' },
    '@jetlinks-web-core/api/login': { logout: async () => ({ success: true }) },
    '@jetlinks-web-core/package': { clearVerifyCache: () => {} },
    '@jetlinks-web-core/router': { jumpLogin: () => {} },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ isTenantWorkspace: false, routerPush: () => {} }) },
    '@jetlinks-web-core/store/user': { useUserStore: () => ({ userInfo: { name: '张三', username: 'zhangsan' }, unreadNoticeCount: 0, messageInfo: {}, other: { tabKey: '' } }) },
    '@jetlinks-web-core/utils/user-avatar': { getUserAvatarToneClass: () => 'tone', resolveUserAvatarInitial: () => '张' },
  })
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const sidebarUser = scope.run(() => load(resolve(src, 'layout/components/useLayoutSidebarUser.ts')).useLayoutSidebarUser())

  assert.equal(sidebarUser.isAccountCenterActive.value, true)
  currentRoute.value = { name: 'custom-account', path: '/project/demo/account/center/', matched: [] }
  assert.equal(sidebarUser.isAccountCenterActive.value, true)
  currentRoute.value = { name: 'AccountCenterBind', path: '/account/center/bind', matched: [] }
  assert.equal(sidebarUser.isAccountCenterActive.value, false)
  currentRoute.value = { name: 'AccountCenterBind', path: '/project/demo/account/center/bind', matched: [] }
  assert.equal(sidebarUser.isAccountCenterActive.value, false)
  currentRoute.value = { name: 'device/Product', path: '/project/demo/device/Product', matched: [] }
  assert.equal(sidebarUser.isAccountCenterActive.value, false)
})

test('overflow tab badges, standalone secondary menu badges, and tenant flat top secondary menus compile with pill styles', async () => {
  const tabsLess = resolve(src, 'layout/components/project-shell/HeaderContextTabs.less')
  const tabsCompiled = await compileStyleAsync({
    filename: tabsLess, source: readFileSync(tabsLess, 'utf8'), id: 'data-v-header-tabs', scoped: true, preprocessLang: 'less',
  })
  assert.deepEqual(tabsCompiled.errors, [])
  assert.match(tabsCompiled.code, /\.header-context-tabs-overflow-overlay\s+\.header-context-tabs__badge\s*\{[^}]*border-radius:\s*var\(--r-pill\)[^}]*font-variant-numeric:\s*tabular-nums/)
  assert.match(tabsCompiled.code, /\.header-context-tabs__thumb\[data-v-header-tabs\]::after\s*\{[^}]*height:\s*3px;[^}]*background:\s*var\(--shell-tab-indicator\)/)

  const floatingLess = resolve(src, 'style/layout-floating-shell.less')
  const floatingCompiled = await compileStyleAsync({
    filename: floatingLess, source: readFileSync(floatingLess, 'utf8'), id: 'data-v-floating', scoped: false, preprocessLang: 'less',
  })
  assert.deepEqual(floatingCompiled.errors, [])
  const tenantTopSecondary = []
  floatingCompiled.rawResult.root.walkRules((rule) => {
    if (rule.selectors?.some(selector => selector.endsWith('.project-layout__content:not(.project-layout__content--grouped-page-navigation) > .project-secondary-menu'))) {
      tenantTopSecondary.push(rule)
    }
  })
  assert.equal(tenantTopSecondary.length, 1)
  assert.equal(tenantTopSecondary[0].nodes.find(node => node.prop === 'padding')?.value, 'var(--space-3) var(--space-4)')

  const secondaryVue = resolve(src, 'layout/components/ProjectSecondaryMenu.vue')
  const { descriptor, errors } = parse(readFileSync(secondaryVue, 'utf8'), { filename: secondaryVue })
  assert.deepEqual(errors, [])
  const secondaryStyle = await compileStyleAsync({
    filename: secondaryVue, source: descriptor.styles[0].content, id: 'data-v-secondary', scoped: true, preprocessLang: descriptor.styles[0].lang,
  })
  assert.deepEqual(secondaryStyle.errors, [])
  assert.match(secondaryStyle.code, /\.layout-menu-badge\[data-v-secondary\]\s*\{[^}]*border-radius:\s*var\(--r-pill\)[^}]*font-variant-numeric:\s*tabular-nums/)
})

test('default application mode reuses ProjectLayoutPage with module brand, no workbench, and no duplicate level-2 menu', (t) => {
  const route = vue.reactive({ path: '/eldercare/Elderly/Profile', query: {}, meta: { title: '老人档案' } })
  const pageSecondaryMenuActive = vue.ref(false)
  const visibleSecondaryItems = vue.ref([
    { key: '/eldercare/Elderly/Behavior', label: '行为监测' },
    { key: '/eldercare/Elderly/Profile', label: '老人档案' },
  ])
  const visibleSecondarySelectedKey = vue.ref('/eldercare/Elderly/Profile')
  const fourthLevelItems = vue.ref([{ key: '/eldercare/Elderly/Profile/detail', label: '档案明细' }])
  const targets = []
  const selectedSecondary = []

  const load = createLoader({
    vue: { ...vue, onMounted: () => {} },
    'vue-router': { useRoute: () => route, useRouter: () => ({ hasRoute: name => name === 'project/Workbench' }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ siderMenus: [], standaloneBusinessAppMenus: {}, loading: false, isProjectAccountHome: false, $onAction() {} }) },
    '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => 'demo', createModuleAppRuntimeHref: () => '' },
    '@jetlinks-web-core/utils/project-storage': { getProjectStorage: () => ({ projectName: '示范项目' }) },
    '../runtime/subscribedModules': { getSubscribedAppMeta: () => undefined, resolveModuleAppDisplayName: code => code },
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({
      layoutVariant: vue.ref('application'),
      goBack: () => {}, hideHeaderRight: false,
      layout: vue.ref({ title: '智慧养老', logo: '/project-logo.png' }),
      narrow: vue.ref(false), onClick: () => {},
      routeLayoutClassName: vue.ref(''), secondaryTabPosition: vue.ref('top'),
      selectVisibleSecondaryItem: key => { selectedSecondary.push(key) },
      settingsActive: vue.ref(false), state: vue.reactive({ collapsed: false, pure: false }),
      systemInfo: vue.ref({}), pageSecondaryMenuActive, visibleSecondaryGrouped: vue.ref(false),
      visibleSecondaryItems, visibleSecondarySelectedKey,
    }) },
    './useProjectShellNavigation': { useProjectShellNavigation: () => ({
      pinnedTopGroups: vue.ref([]), mainSiderGroups: vue.ref([]), mainSiderSections: vue.ref([]), pinnedBottomGroups: vue.ref([]),
      hasWorkbenchInMenus: vue.ref(false), isWorkbenchActive: vue.ref(false),
      activeGroupKey: vue.ref(''), activeAreaKey: vue.ref(''), openGroupKey: vue.ref(''),
      topbarContext: vue.ref({ mode: 'title', areaLabel: '老人行为分析', title: '老人档案', tabs: [], activeTabKey: '', isDetail: false, detailTitle: '', canGoBack: false }),
      fourthLevelItems, fourthLevelSelectedKey: vue.ref('/eldercare/Elderly/Profile/detail'),
      navigateWorkbench: () => targets.push('/workbench'), navigateGroup: () => {}, navigateArea: () => {},
      navigateTab: () => {}, navigateToTarget: path => targets.push(path),
    }) },
    './useProjectShellTheme': { useProjectShellTheme: () => ({ antdThemeConfig: vue.ref(undefined) }) },
    './useRouteContentPanel': { useRouteContentPanel: () => vue.ref({ enabled: true }) },
  })

  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const view = scope.run(() => load(resolve(src, 'layout/hooks/useProjectLayoutPage.ts')).useProjectLayoutPage({
    appLogo: () => '/assets/eldercare.svg',
  }))

  assert.equal(view.layoutVariant.value, 'application')
  assert.deepEqual(view.brandInfo.value, { logo: '/assets/eldercare.svg', title: '智慧养老' })
  assert.equal(view.siderNavigation.value.showWorkbench, false)
  view.navigateWorkbench()
  assert.deepEqual(targets, ['/'])

  // 菜单来源的二级列表不重复渲染到内容区，仍保留四级菜单兜底。
  assert.deepEqual(view.effectiveSecondaryItems.value.map(item => item.key), ['/eldercare/Elderly/Profile/detail'])
  view.handleSecondarySelect('/eldercare/Elderly/Profile/detail')
  assert.deepEqual(targets, ['/', '/eldercare/Elderly/Profile/detail'])

  // 页面级平铺导航（如个人中心）仍可提升至顶栏上下文页签。
  pageSecondaryMenuActive.value = true
  visibleSecondaryItems.value = [{ key: 'BasicInfo', label: '基本信息' }, { key: 'Subscribe', label: '通知设置' }]
  visibleSecondarySelectedKey.value = 'BasicInfo'
  assert.equal(view.topbarContext.value.mode, 'tabs')
  assert.deepEqual(view.topbarContext.value.tabs.map(tab => tab.key), ['BasicInfo', 'Subscribe'])
  assert.deepEqual(view.effectiveSecondaryItems.value, [])
  view.navigateTab(view.topbarContext.value.tabs[1])
  assert.deepEqual(selectedSecondary, ['Subscribe'])
})

test('useRouteContentPanel enables panel inside ProjectLayoutPage for application mode without affecting custom shells', (t) => {
  const variant = vue.ref('application')
  const route = vue.reactive({ name: 'eldercare/Dashboard', path: '/eldercare/Dashboard', matched: [] })
  const overrides = { 'eldercare/Custom': { padding: 0 }, 'eldercare/Off': false }
  let provided = new Map()
  const load = createLoader({
    vue: {
      ...vue,
      provide: (key, value) => { provided.set(key, value) },
      inject: (key, fallback) => (provided.has(key) ? provided.get(key) : fallback),
    },
    'vue-router': { useRoute: () => route },
    '../runtime/contentPanelOverrides': {
      resolveContentPanelOverride: keys => keys.map(key => overrides[key]).find(value => value !== undefined),
    },
    './useBasicLayoutVariant': { useBasicLayoutVariant: () => variant },
  })
  const mod = load(resolve(src, 'layout/hooks/useRouteContentPanel.ts'))
  const scope = vue.effectScope()
  t.after(() => scope.stop())

  scope.run(() => {
    // 自定义应用外壳（如 SmartParkLayout）未声明 provideContentPanelShell，默认不包裹面板。
    const customAppPanel = mod.useRouteContentPanel()
    assert.equal(customAppPanel.value.enabled, false)

    // ProjectLayoutPage 自身调用 shellEnabled: true，并向子级 RouteContentSurface provide 同一开关。
    const hostPanel = mod.useRouteContentPanel({ shellEnabled: true })
    assert.equal(hostPanel.value.enabled, true)

    mod.provideContentPanelShell(true)
    const childPanel = mod.useRouteContentPanel()
    assert.equal(childPanel.value.enabled, true)

    route.name = 'eldercare/Custom'
    assert.equal(childPanel.value.enabled, true)
    assert.equal(childPanel.value.padding, 0)

    route.name = 'eldercare/Off'
    assert.equal(childPanel.value.enabled, false)

    // 租户端未声明壳层面板时仍关闭。
    provided = new Map()
    variant.value = 'tenant'
    route.name = 'eldercare/Dashboard'
    const tenantPanel = mod.useRouteContentPanel()
    assert.equal(tenantPanel.value.enabled, false)
  })
})

test('headerContextTabs helper builds tabs or title context from navigation items', () => {
  const load = createLoader(runtimeStubs)
  const { buildHeaderContextFromNavigationItems } = load(resolve(src, 'layout/utils/headerContextTabs.ts'))
  const multi = buildHeaderContextFromNavigationItems(
    [
      { key: '/oa/home', label: '办公工作台', icon: 'HomeOutlined' },
      { key: '/oa/center', label: '审批中心', menuBadge: { text: '3' } },
      { key: '/oa/soon', label: '即将上线', menuBadge: { type: 'comingSoon' } },
    ],
    '/oa/home',
    key => `t:${key}`,
    '协同办公',
  )
  assert.equal(multi.mode, 'tabs')
  assert.equal(multi.areaLabel, '协同办公')
  assert.equal(multi.activeTabKey, '/oa/home')
  assert.deepEqual(multi.tabs.map(tab => [tab.key, tab.label, tab.badgeText, tab.disabled]), [
    ['/oa/home', '办公工作台', undefined, false],
    ['/oa/center', '审批中心', '3', false],
    ['/oa/soon', '即将上线', 't:layout.menuBadge.comingSoon', true],
  ])

  const single = buildHeaderContextFromNavigationItems(
    [{ key: '/oa/home', label: '办公工作台' }],
    '/oa/home',
    key => key,
    '协同办公',
  )
  assert.equal(single.mode, 'title')
  assert.equal(single.title, '办公工作台')
})

test('sider places business application sections ahead of IoT platform with S3 sorting and keeps app settings inside the app section', (t) => {
  const scope = vue.effectScope()
  t.after(() => {
    scope.stop()
    delete globalThis.window
  })
  globalThis.window = {}
  const route = vue.reactive({ path: '/cockpit', meta: {}, query: {}, matched: [] })
  const pushes = []
  const router = {
    hasRoute: () => true,
    options: { history: { state: {} } },
    push: target => { pushes.push(target); return Promise.resolve() },
  }
  const load = createLoader(runtimeStubs)
  const { useProjectShellNavigation } = load(resolve(src, 'layout/hooks/useProjectShellNavigation.ts'))
  const menuRef = vue.ref([
    { path: '/workbench', name: 'workbench', meta: { title: '工作台', menuSortIndex: 0 } },
    { path: '/resources', name: 'resources', meta: { title: '设备管理', menuSortIndex: 20 } },
    { path: '/overview', name: 'project/Overview', meta: { title: '数据概览', menuSortIndex: 10 } },
    { path: '/system', name: 'system', meta: { title: '系统设置', menuSortIndex: 80 } },
    {
      path: '/basic',
      name: 'basic',
      meta: { title: '基础配置', businessAppCode: 'smart-park', menuSortIndex: 80 },
      children: [{ path: '/basic/config', name: 'basic/config', meta: { title: '园区参数', businessAppCode: 'smart-park' } }],
    },
    {
      path: '/cockpit',
      name: 'cockpit',
      meta: { title: '综合驾驶舱', businessAppCode: 'smart-park', menuSortIndex: 10 },
    },
  ])
  const nav = scope.run(() => useProjectShellNavigation({
    menus: vue.computed(() => menuRef.value),
    route,
    router,
    workbenchLabel: vue.computed(() => '工作台'),
    platformSectionLabel: vue.computed(() => '物联网平台'),
    resolveAppLabel: code => (code === 'smart-park' ? '智慧园区' : code),
  }))

  assert.deepEqual(nav.pinnedTopGroups.value.map(item => item.key), ['/workbench'])
  // 应用自身基础配置保留在业务应用分组内，不落入底部平台管理区
  assert.deepEqual(nav.pinnedBottomGroups.value.map(item => item.key), ['/system'])
  assert.equal(nav.mainSiderSections.value.length, 2)
  assert.deepEqual(
    nav.mainSiderSections.value.map(section => ({
      key: section.key,
      kind: section.kind,
      label: section.label,
      showHeading: section.showHeading,
      dividerBefore: section.dividerBefore,
      items: section.groups.map(group => group.key),
    })),
    [
      {
        key: 'business:smart-park',
        kind: 'business',
        label: '智慧园区',
        showHeading: true,
        dividerBefore: false,
        items: ['/cockpit', '/basic'],
      },
      {
        key: 'platform',
        kind: 'platform',
        label: '物联网平台',
        showHeading: true,
        dividerBefore: true,
        items: ['/overview', '/resources'],
      },
    ],
  )

  // 纯 IoT 项目不渲染多余的「物联网平台」分组标题
  menuRef.value = [
    { path: '/overview', name: 'project/Overview', meta: { title: '数据概览', menuSortIndex: 10 } },
    { path: '/resources', name: 'resources', meta: { title: '设备管理', menuSortIndex: 20 } },
  ]
  assert.equal(nav.mainSiderSections.value.length, 1)
  assert.equal(nav.mainSiderSections.value[0].kind, 'platform')
  assert.equal(nav.mainSiderSections.value[0].showHeading, false)
  assert.equal(nav.mainSiderSections.value[0].dividerBefore, false)
})

test('fire-control standalone menus collapse into a single top-level new-tab entry under 业务应用 section', (t) => {
  const scope = vue.effectScope()
  const opened = []
  t.after(() => {
    scope.stop()
    delete globalThis.window
  })
  globalThis.window = {
    open: (...args) => { opened.push(args); return null },
  }
  const route = vue.reactive({ path: '/workbench', meta: {}, query: {}, matched: [] })
  const router = {
    hasRoute: () => true,
    options: { history: { state: {} } },
    push: () => Promise.resolve(),
  }
  const load = createLoader(runtimeStubs)
  const { useProjectShellNavigation } = load(resolve(src, 'layout/hooks/useProjectShellNavigation.ts'))
  const standaloneRef = vue.ref({
    'fire-control': [
      {
        id: 'fire-sys',
        code: 'system',
        name: '系统管理',
        url: '/system',
        sortIndex: 240,
        options: { meta: { businessAppCode: 'fire-control' } },
        children: [
          { id: 'fire-dict', code: 'system/Dictionary', name: '数据字典', url: '/system/Dictionary', sortIndex: 10, options: { meta: { businessAppCode: 'fire-control' } } },
        ],
      },
      {
        id: 'fire-room',
        code: 'controlRoom',
        name: '消控室',
        url: '/controlRoom',
        sortIndex: 10,
        options: { meta: { businessAppCode: 'fire-control' } },
      },
    ],
  })
  const nav = scope.run(() => useProjectShellNavigation({
    menus: vue.computed(() => [
      { path: '/overview', name: 'project/Overview', meta: { title: '数据概览', menuSortIndex: 10 } },
    ]),
    standaloneBusinessAppMenus: vue.computed(() => standaloneRef.value),
    route,
    router,
    workbenchLabel: vue.computed(() => '工作台'),
    businessAppSectionLabel: vue.computed(() => '业务应用'),
    platformSectionLabel: vue.computed(() => '物联网平台'),
    resolveAppLabel: code => (code === 'fire-control' ? '智慧消防' : code),
    resolveAppIcon: code => (code === 'fire-control' ? 'FireOutlined' : undefined),
    createStandaloneHref: (appCode, hashPath) => `/app/xinghe-park/${appCode}/#${hashPath}`,
  }))

  assert.equal(nav.mainSiderSections.value.length, 2)
  const [fireSection, platformSection] = nav.mainSiderSections.value
  assert.equal(fireSection.key, 'business:fire-control')
  assert.equal(fireSection.label, '业务应用')
  assert.equal(fireSection.showHeading, true)
  assert.equal(platformSection.key, 'platform')
  assert.equal(platformSection.showHeading, true)
  assert.equal(platformSection.dividerBefore, true)

  // 消防无论有多少授权子菜单，项目侧栏只展示单个「智慧消防」总入口，点击新开独立消防外壳首页
  assert.deepEqual(
    fireSection.groups.map(item => ({
      key: item.key,
      label: item.label,
      icon: item.icon,
      kind: item.kind,
      external: item.external,
      target: item.target,
      entryPath: item.entryPath,
    })),
    [
      {
        key: 'standalone:fire-control',
        label: '智慧消防',
        icon: 'FireOutlined',
        kind: 'single',
        external: true,
        target: '_blank',
        entryPath: '/app/xinghe-park/fire-control/#/',
      },
    ],
  )

  nav.navigateGroup(fireSection.groups[0])
  assert.deepEqual(opened, [['/app/xinghe-park/fire-control/#/', '_blank', 'noopener,noreferrer']])

  // 全部消防菜单隐藏时不生成总入口，且物联网平台不再渲染多余分组标题
  standaloneRef.value = {
    'fire-control': [
      {
        id: 'fire-hidden',
        code: 'hiddenPage',
        name: '隐藏菜单',
        url: '/hidden',
        options: { show: false, meta: { businessAppCode: 'fire-control' } },
      },
    ],
  }
  assert.equal(nav.mainSiderSections.value.length, 1)
  assert.equal(nav.mainSiderSections.value[0].key, 'platform')
  assert.equal(nav.mainSiderSections.value[0].showHeading, false)
})
