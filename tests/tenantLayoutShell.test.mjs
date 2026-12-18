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
      const base = id.startsWith('.') ? resolve(dirname(filename), id) : resolve(src, id.slice('@jetlinks-web-core/'.length))
      return load(existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'))
    }, exports)
    return exports
  }
  return load
}

test('TenantLayoutPage uses mix mode, BasicLayoutShell links brand to the current menu entry, and controller provides 56px header + full mix tree', (t) => {
  const tenantSource = readFileSync(resolve(src, 'layout/shells/TenantLayoutPage.vue'), 'utf8')
  assert.match(tenantSource, /layout="mix"/)

  const shellSource = readFileSync(resolve(src, 'layout/shells/BasicLayoutShell.vue'), 'utf8')
  assert.match(shellSource, /RouterLink/)
  assert.match(shellSource, /:to="brandHomePath"/)
  assert.match(shellSource, /menu\.defaultEntryPath/)
  assert.doesNotMatch(shellSource, /to="\/console\/index"/)

  const scope = vue.effectScope()
  t.after(() => { scope.stop(); delete globalThis.window })
  globalThis.window = {}

  const route = vue.reactive({ path: '/operation/base/Region', meta: {}, query: {}, matched: [] })
  const menus = [{
    path: '/operation',
    name: 'operation',
    children: [{
      path: '/operation/base',
      name: 'operation/base',
      children: [{ path: '/operation/base/Region', name: 'operation/base/Region' }],
    }],
  }]
  const store = vue.reactive({ siderMenus: menus })
  const system = vue.reactive({ theme: 'light', layout: { layout: 'mix' }, systemInfo: {}, themeStyleToken: {} })

  const load = createLoader({
    './project-storage': {},
    './request-context': {},
    './deployment': {},
    '@jetlinks-web-core/locales': { default: { global: { t: (k) => k } }, __esModule: true },
    'vue-router': { useRoute: () => route, useRouter: () => ({ push: () => Promise.resolve() }) },
    '@vueuse/core': { useMediaQuery: () => vue.ref(false), useWindowScroll: () => ({ y: vue.ref(0) }) },
    pinia: { storeToRefs: vue.toRefs },
    '@jetlinks-web-core/hooks': { useResponsiveLayoutDimensions: () => ({ layoutConfig: vue.ref({}) }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => store },
    '@jetlinks-web-core/store/system': { useSystemStore: () => system },
    '@jetlinks-web-core/utils': { getHideHeaderRightConfig: () => false, routerFallback: () => {} },
    '@jetlinks-web-core/utils/business-application-runtime': { isBusinessApplicationRuntime: () => false },
    '@jetlinks-web-core/utils/consts': { isSubApp: false },
    '@jetlinks-web-core/layout/components/AiChat/useGlobalHomeAgent': { useGlobalHomeAgent() {} },
    './useProjectSecondaryMenu': { provideProjectSecondaryMenu: () => ({ items: vue.ref([]), selectedKey: vue.ref(''), grouped: vue.ref(false) }) },
    './useProjectSecondaryMenuExtensions': { useProjectSecondaryMenuExtensions: () => ({ active: vue.ref(false), visible: vue.ref(false), items: vue.ref([]) }) },
  })

  const override = vue.ref()
  const controller = scope.run(() => load(resolve(src, 'layout/hooks/useBasicLayoutController.ts'))
    .useBasicLayoutController(vue.computed(() => 'tenant'), () => override.value))
  controller.layoutModeOverride.value = 'mix'

  assert.equal(controller.config.value.headerHeight, 56)
  assert.equal(controller.config.value.layout, 'mix')
  assert.equal(controller.config.value.splitMenus, true)
  assert.equal(controller.config.value.menuData[0].children[0].children[0].path, '/operation/base/Region')
  assert.deepEqual(controller.layoutSelectedKeys.value, ['/operation', '/operation/base/Region'])
  assert.deepEqual(controller.visibleSecondaryItems.value, [])

  override.value = []
  assert.deepEqual(controller.config.value.menuData, [])
  assert.deepEqual(controller.navigationMenus.value, [])
  assert.equal(store.siderMenus[0].path, '/operation')
  override.value = undefined
  assert.equal(controller.config.value.menuData[0].path, '/operation')
})

test('search follows the layout grants and excludes disabled or revoked entries', async () => {
  const navigationMenus = vue.ref([
    { name: 'order', path: '/order', meta: { title: 'Order' } },
    { name: 'disabled', path: '/disabled', meta: { title: 'Order D', disabled: true } },
    { name: 'soon', path: '/soon', meta: { title: 'Order S', menuBadge: { type: 'comingSoon' } } },
  ])
  const load = createLoader({
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({ navigationMenus }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ siderMenus: [] }) },
    '@jetlinks-web-core/utils/project-runtime': {},
  })
  const { useMenuSearch } = load(resolve(src, 'layout/hooks/useMenuSearch.ts'))
  const { renderToString } = await import('vue/server-renderer')
  await renderToString(vue.createSSRApp({
    setup() {
      const search = useMenuSearch()
      search.keyword.value = 'Order'
      assert.deepEqual(search.flatNavigableItems.value.map(item => item.name), ['order'])
      navigationMenus.value = []
      assert.deepEqual(search.flatNavigableItems.value, [])
      return () => null
    },
  }))
})
