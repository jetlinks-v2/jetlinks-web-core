import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'

const src = fileURLToPath(new URL('../src/', import.meta.url))

function loadTsModule(relPath) {
  const filename = resolve(src, relPath)
  const exports = {}
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText
  new Function('exports', code)(exports)
  return exports
}

const menuApp = loadTsModule('utils/menuApp.ts')
const menuAppCache = loadTsModule('utils/menuAppCache.ts')

function loadAppIconsModule() {
  const filename = resolve(src, 'assets/app-icons/index.js')
  const rawSource = readFileSync(filename, 'utf8').replace(
    /import\.meta\.glob\([^)]*\)/g,
    '({})',
  )
  const exports = {}
  const code = ts.transpileModule(rawSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText
  new Function('exports', code)(exports)
  return exports
}

const appIcons = loadAppIconsModule()

const sampleMenus = [
  {
    path: '/overview',
    name: 'project/Overview',
    meta: { title: '概览' },
  },
  {
    path: '/resources',
    name: 'resources',
    meta: {
      title: '资源中心',
      menuApp: {
        code: 'res-app',
        name: '资源管理',
        describe: '设备与空间资源',
        icon: 'https://cdn.example.com/res-logo.png',
        color: '#1677ff',
        sortIndex: 10,
        categories: [
          'resources',
          {
            code: 'iot-core',
            name: '物联基础',
            i18nMessages: { zh_CN: '物联基础', en_US: 'IoT Core', ja_JP: 'IoT 基盤' },
          },
        ],
        i18nMessages: {
          name: { zh_CN: '资源管理', en_US: 'Resource Hub', ja_JP: 'リソース管理' },
          describe: { zh_CN: '设备与空间资源', en_US: 'Devices and spaces', ja_JP: 'デバイスと空間' },
        },
      },
    },
    children: [
      { path: '/resources/devices', name: 'resources/devices', meta: { title: '设备列表' } },
      {
        path: '/resources/video',
        name: 'resources/video',
        meta: {
          title: '视频监控',
          menuApp: {
            code: 'video-app',
            name: '视频中心',
            category: 'monitoring',
            sortIndex: 20,
          },
        },
      },
    ],
  },
  {
    path: '/system',
    name: 'system',
    meta: { title: '系统设置' },
    children: [
      { path: '/system/users', name: 'system/users', meta: { title: '用户管理' } },
    ],
  },
  {
    path: '/alarms',
    name: 'alarms',
    meta: { title: '告警中心' },
    children: [
      { path: '/alarms/list', name: 'alarms/list', meta: { title: '告警列表' } },
    ],
  },
]

const categoryDict = {
  zh: { resources: '资源与运行', monitoring: '监控与处置', general: '默认分类' },
  en: { resources: 'Resources & Runtime', monitoring: 'Monitoring & Response', general: 'General' },
  ja: { resources: 'リソース・稼働', monitoring: '監視・対応', general: '一般' },
}

test('aggregateMenusToApps 按 options.app.code 分组、拆分子级覆盖并合并未配置菜单为默认应用', () => {
  const apps = menuApp.aggregateMenusToApps(sampleMenus, {
    locale: 'zh_CN',
    defaultAppName: '默认应用',
    defaultAppDescribe: '未归类菜单',
    translateCategory: code => categoryDict.zh[code],
  })

  assert.deepEqual(apps.map(a => a.code), ['res-app', 'video-app', 'default'])

  const res = apps[0]
  assert.equal(res.name, '资源管理')
  assert.equal(res.describe, '设备与空间资源')
  assert.equal(res.logoUrl, 'https://cdn.example.com/res-logo.png')
  assert.equal(res.entryPath, '/resources/devices')
  assert.deepEqual(res.categories.map(c => c.name), ['资源与运行', '物联基础'])
  assert.equal(res.menus[0].children.length, 1)

  const video = apps[1]
  assert.equal(video.name, '视频中心')
  assert.equal(video.entryPath, '/resources/video')
  assert.deepEqual(video.categories.map(c => c.name), ['监控与处置'])

  const def = apps[2]
  assert.equal(def.isDefault, true)
  assert.equal(def.name, '默认应用')
  assert.equal(def.menus.length, 2)
  assert.equal(def.entryPath, '/system/users')
  assert.equal(def.routeKeys.includes('/overview'), false)
})

test('aggregateMenusToApps 支持英文与日文国际化解析', () => {
  const enApps = menuApp.aggregateMenusToApps(sampleMenus, {
    locale: 'en-US',
    defaultAppName: 'Default App',
    translateCategory: code => categoryDict.en[code],
  })
  assert.equal(enApps[0].name, 'Resource Hub')
  assert.equal(enApps[0].describe, 'Devices and spaces')
  assert.deepEqual(enApps[0].categories.map(c => c.name), ['Resources & Runtime', 'IoT Core'])
  assert.equal(enApps[2].name, 'Default App')

  const jaApps = menuApp.aggregateMenusToApps(sampleMenus, {
    locale: 'ja_JP',
    defaultAppName: 'デフォルトアプリ',
    translateCategory: code => categoryDict.ja[code],
  })
  assert.equal(jaApps[0].name, 'リソース管理')
  assert.deepEqual(jaApps[0].categories.map(c => c.name), ['リソース・稼働', 'IoT 基盤'])
})

test('findActiveAppByPath 在工作台与数据概览返回 null，在应用子路径正确匹配应用', () => {
  const apps = menuApp.aggregateMenusToApps(sampleMenus, {
    locale: 'zh',
    defaultAppName: '默认应用',
  })

  assert.equal(menuApp.findActiveAppByPath(apps, '/workbench'), null)
  assert.equal(menuApp.findActiveAppByPath(apps, '/overview'), null)
  assert.equal(menuApp.findActiveAppByPath(apps, '/resources/devices/detail/123')?.code, 'res-app')
  assert.equal(menuApp.findActiveAppByPath(apps, '/resources/video')?.code, 'video-app')
  assert.equal(menuApp.findActiveAppByPath(apps, '/system/users')?.code, 'default')
})

test('filterMenuApps 支持收藏、分类、自建标签与关键词搜索且收藏置顶', () => {
  const apps = menuApp.aggregateMenusToApps(sampleMenus, {
    locale: 'zh',
    defaultAppName: '默认应用',
    translateCategory: code => categoryDict.zh[code],
  })
  const customTags = [{ id: 't1', name: '值班常用', appCodes: ['video-app'] }]
  const favorites = ['default']

  assert.deepEqual(
    menuApp.filterMenuApps(apps, 'all', '', favorites, customTags).map(a => a.code),
    ['default', 'res-app', 'video-app'],
  )
  assert.deepEqual(
    menuApp.filterMenuApps(apps, 'fav', '', favorites, customTags).map(a => a.code),
    ['default'],
  )
  assert.deepEqual(
    menuApp.filterMenuApps(apps, 'cat:iot-core', '', favorites, customTags).map(a => a.code),
    ['res-app'],
  )
  assert.deepEqual(
    menuApp.filterMenuApps(apps, 'my:t1', '', favorites, customTags).map(a => a.code),
    ['video-app'],
  )
  assert.deepEqual(
    menuApp.filterMenuApps(apps, 'all', '值班', favorites, customTags).map(a => a.code),
    ['video-app'],
  )
})

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => { store.set(key, String(val)) },
    removeItem: key => { store.delete(key) },
  }
}

test('menuAppCache 双层缓存（标签页 sessionStorage + 跨会话 localStorage）记录与恢复应用路由', () => {
  const session = createMemoryStorage()
  const local = createMemoryStorage()
  const scope = 'p_demo.u_1'

  menuAppCache.writeMenuAppTabCache(scope, {
    activeAppCode: 'res-app',
    activeAppMeta: { code: 'res-app', name: '资源管理', icon: '', logoUrl: 'https://cdn/a.png', color: '#1677ff' },
  }, session)

  const tab = menuAppCache.readMenuAppTabCache(scope, session)
  assert.equal(tab.activeAppCode, 'res-app')
  assert.equal(tab.activeAppMeta?.name, '资源管理')

  const next = menuAppCache.recordAppRouteVisit(
    menuAppCache.readMenuAppPersistentCache(scope, local),
    'res-app',
    '/resources/devices?page=2',
  )
  menuAppCache.writeMenuAppPersistentCache(scope, next, local)

  const persisted = menuAppCache.readMenuAppPersistentCache(scope, local)
  assert.equal(persisted.lastAppCode, 'res-app')
  assert.equal(persisted.lastRouteByApp['res-app'], '/resources/devices?page=2')
  assert.deepEqual(persisted.recentAppCodes, ['res-app'])

  assert.equal(
    menuAppCache.resolveAppRestoreTarget('/resources/devices?page=2', ['/resources', '/resources/devices'], '/resources'),
    '/resources/devices?page=2',
  )
  assert.equal(
    menuAppCache.resolveAppRestoreTarget('/removed/page', ['/resources', '/resources/devices'], '/resources/devices'),
    '/resources/devices',
  )

  menuAppCache.clearMenuAppCache(scope, session, local)
  assert.equal(menuAppCache.readMenuAppTabCache(scope, session).activeAppCode, null)
  assert.equal(menuAppCache.readMenuAppPersistentCache(scope, local).lastAppCode, null)
})

test('app-icons JS 配置表覆盖 UI 设计图 12 个应用底色与本地 SVG 解析', () => {
  const mockSvgModules = {
    './device-ops.svg': '/assets/device-ops.svg',
    './store-ops.svg': '/assets/store-ops.svg',
    './resources.svg': '/assets/resources.svg',
    './video.svg': '/assets/video.svg',
    './alarm.svg': '/assets/alarm.svg',
    './inspection.svg': '/assets/inspection.svg',
    './ai.svg': '/assets/ai.svg',
    './rule-engine.svg': '/assets/rule-engine.svg',
    './ops.svg': '/assets/ops.svg',
    './open-integration.svg': '/assets/open-integration.svg',
    './algorithm.svg': '/assets/algorithm.svg',
    './system.svg': '/assets/system.svg',
    './default.svg': '/assets/default.svg',
    '../custom-top.svg': '/assets/custom-top.svg',
  }

  const expectedByAppName = [
    ['设备运维', '#48BA61', '/assets/device-ops.svg'],
    ['门店运营', '#E5813B', '/assets/store-ops.svg'],
    ['资源', '#317CE7', '/assets/resources.svg'],
    ['视频', '#32ADE2', '/assets/video.svg'],
    ['告警', '#E5813B', '/assets/alarm.svg'],
    ['巡检', '#48BA61', '/assets/inspection.svg'],
    ['AI', '#317CE7', '/assets/ai.svg'],
    ['规则引擎', '#32ADE2', '/assets/rule-engine.svg'],
    ['运维', '#6F67E1', '/assets/ops.svg'],
    ['开放与集成', '#317CE7', '/assets/open-integration.svg'],
    ['算法', '#32ADE2', '/assets/algorithm.svg'],
    ['系统设置', '#317CE7', '/assets/system.svg'],
  ]

  for (const [name, expectedColor, expectedSvg] of expectedByAppName) {
    const preset = appIcons.resolveAppIconPreset({ code: 'unknown-code', name }, appIcons.APP_ICON_CONFIG, mockSvgModules)
    assert.ok(preset, `应能通过应用名称「${name}」命中配置`)
    assert.equal(preset.color, expectedColor, `「${name}」底色应匹配 UI 设计图`)
    assert.equal(preset.svgUrl, expectedSvg, `「${name}」SVG 应解析到本地资源`)
  }

  // 支持不带 .svg 后缀、src/assets 根目录以及直接传入已导入的 URL
  assert.equal(appIcons.resolveAppSvgUrl('device-ops', mockSvgModules), '/assets/device-ops.svg')
  assert.equal(appIcons.resolveAppSvgUrl('custom-top.svg', mockSvgModules), '/assets/custom-top.svg')
  assert.equal(appIcons.resolveAppSvgUrl('data:image/svg+xml;base64,PHN2Zz4=', mockSvgModules), 'data:image/svg+xml;base64,PHN2Zz4=')

  // aggregateMenusToApps 接入 resolvePreset 时，本地 JS 配置覆盖后端旧颜色与旧图片
  const apps = menuApp.aggregateMenusToApps(sampleMenus, {
    locale: 'zh_CN',
    defaultAppName: '默认应用',
    resolvePreset: target => appIcons.resolveAppIconPreset(target, appIcons.APP_ICON_CONFIG, mockSvgModules),
  })

  const resApp = apps.find(a => a.code === 'res-app')
  assert.equal(resApp.color, '#317CE7')
  assert.equal(resApp.svgUrl, '/assets/resources.svg')
  assert.equal(resApp.logoUrl, undefined)

  const videoApp = apps.find(a => a.code === 'video-app')
  assert.equal(videoApp.color, '#32ADE2')
  assert.equal(videoApp.svgUrl, '/assets/video.svg')
})

test('仅配置 options.app.code（或字符串简写）时自动解析中文/多语言名称', () => {
  const minimalMenus = [
    {
      path: '/system',
      name: 'system',
      meta: { title: '系统设置', menuApp: { code: 'system' } },
      children: [{ path: '/system/users', name: 'system/users', meta: { title: '用户管理' } }],
    },
    {
      path: '/device',
      name: 'device',
      meta: { title: '设备管理', menuApp: 'device-ops' },
    },
    {
      path: '/custom',
      name: 'custom-module',
      meta: { title: '自定义业务', menuApp: { code: 'custom-module' } },
    },
  ]

  const apps = menuApp.aggregateMenusToApps(minimalMenus, {
    locale: 'zh_CN',
    defaultAppName: '默认应用',
    translateAppName: code => ({ system: '系统设置', 'device-ops': '设备运维' }[code]),
    resolvePreset: target => appIcons.resolveAppIconPreset(target, appIcons.APP_ICON_CONFIG, {}),
  })

  assert.equal(apps.find(a => a.code === 'system')?.name, '系统设置')
  assert.equal(apps.find(a => a.code === 'device-ops')?.name, '设备运维')
  assert.equal(apps.find(a => a.code === 'custom-module')?.name, '自定义业务')

  // 无 translateAppName 时，优先回退到菜单标题或 preset.name，不直接裸露 code
  const fallbackApps = menuApp.aggregateMenusToApps(minimalMenus, {
    locale: 'zh_CN',
    defaultAppName: '默认应用',
    resolvePreset: target => appIcons.resolveAppIconPreset(target, appIcons.APP_ICON_CONFIG, {}),
  })
  assert.equal(fallbackApps.find(a => a.code === 'system')?.name, '系统设置')
  assert.equal(fallbackApps.find(a => a.code === 'device-ops')?.name, '设备管理')
})
