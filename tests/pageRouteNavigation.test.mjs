import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { transformSync } from 'esbuild'
import { parse, compileScript } from 'vue/compiler-sfc'
import * as Vue from 'vue'
import { createRouter, createMemoryHistory, RouterView, useRoute, useRouter, viewDepthKey } from 'vue-router'

const element = (type, text = '') => ({ type, text, children: [], parent: null })
const detach = child => {
  const items = child.parent?.children
  if (items) { const index = items.indexOf(child); if (index >= 0) items.splice(index, 1) }
  child.parent = null
}
const renderer = Vue.createRenderer({
  createElement: type => element(type), createText: text => element('text', text), createComment: text => element('comment', text),
  setText: (node, text) => { node.text = text },
  setElementText: (node, text) => { node.text = text; node.children = [] },
  patchProp(node, key, previous, value) { if (key === 'class') node.className = value },
  insert(child, parent, anchor) { detach(child); const index = anchor ? parent.children.indexOf(anchor) : -1; parent.children.splice(index < 0 ? parent.children.length : index, 0, child); child.parent = parent },
  remove: detach, parentNode: node => node.parent, nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
})
const text = root => root.type === 'comment' ? '' : root.text + root.children.map(text).join('')
const flush = async () => { for (let i = 0; i < 5; i++) { await Vue.nextTick(); await setImmediate() } }
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { resolve, promise } }
const page = title => Vue.defineComponent({ setup: () => () => Vue.h('div', title) })
const fixture = async (t, { delayedLayout = false, fullShell = false, surfaceOnly = false, variant = 'tenant', hotLayout = false, rootVariant = 'content', loadingMeta } = {}) => {
  const state = Vue.reactive({ visible: false, overlay: false, loadingComponent: undefined })
  const organizationScope = Vue.reactive({ revision: 0 })
  const sfc = readFileSync(new URL('../src/components/PageRouteView/index.vue', import.meta.url), 'utf8')
  const script = compileScript(parse(sfc).descriptor, { id: 'navigation', inlineTemplate: true }).content
  const { code } = transformSync(script, { loader: 'ts', format: 'cjs' })
  const dependencies = {
    // 内存渲染器没有 CSS 过渡，保留 out-in 的异步离场顺序。
    vue: { ...Vue, Transition: (props, { slots }) => Vue.h(Vue.BaseTransition, {
      ...props, onLeave: (_element, done) => queueMicrotask(done),
    }, slots) },
    'vue-router': { viewDepthKey },
    '../PageRouteSkeleton/index.vue': { __esModule: true, default: page('Loading') },
    '@jetlinks-web-core/store/route-loading': { useRouteLoadingStore: () => state },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', 'useRoute', 'computed', code)(name => {
    assert.ok(Object.hasOwn(dependencies, name), name)
    return dependencies[name]
  }, module, module.exports, useRoute, Vue.computed)
  const PageRouteView = module.exports.default
  const layoutGate = deferred(), childGate = deferred()
  const loadSource = (source, dependencies, sfc = false) => {
    const script = sfc ? compileScript(parse(source).descriptor, { id: 'real-shell', inlineTemplate: true }).content : source
    const { code } = transformSync(script, { loader: 'ts', format: 'cjs' })
    const module = { exports: {} }
    new Function('require', 'module', 'exports', code)(name => {
      assert.ok(Object.hasOwn(dependencies, name), name)
      return dependencies[name]
    }, module, module.exports)
    return module.exports
  }
  const coreSource = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const asDefault = value => ({ __esModule: true, default: value })
  let Layout = Vue.defineComponent({ setup: () => () => Vue.h('section', [Vue.h(PageRouteView)]) })
  if (fullShell || surfaceOnly) {
    const panel = loadSource(coreSource('layout/hooks/useRouteContentPanel.ts'), {
      vue: Vue, 'vue-router': { useRoute },
      '../runtime/contentPanelOverrides': { resolveContentPanelOverride: keys => keys.includes('/console/panel') ? true : false },
      './useBasicLayoutVariant': { useBasicLayoutVariant: () => Vue.computed(() => variant) },
    })
    const chrome = loadSource(coreSource('layout/hooks/usePageChromeTarget.ts'), { vue: Vue })
    const contentPanel = loadSource(coreSource('components/ContentPanel/index.vue'), { vue: Vue }, true).default
    Layout = loadSource(coreSource('layout/components/RouteContentSurface/index.vue'), {
      '@jetlinks-web-core/store': { useOrganizationScopeStore: () => organizationScope },
      vue: Vue, '@jetlinks-web-core/components/ContentPanel/index.vue': asDefault(contentPanel),
      '@jetlinks-web-core/components/PageRouteView/index.vue': asDefault(PageRouteView),
      '../../hooks/useRouteContentPanel': panel, '../../hooks/usePageChromeTarget': chrome,
    }, true).default
  }
  if (fullShell) {
    const shellSource = readFileSync(new URL('../../modules/saas-manager-ui/views/workspace/SaasWorkspaceLayout.vue', import.meta.url), 'utf8')
    const dependencies = {
      vue: Vue, 'vue-router': { useRoute, useRouter },
      'vue-i18n': { useI18n: () => ({ t: key => key }) },
      './organizations/useOrganizationContext': { useOrganizationContext: () => Vue.reactive({ activeId: 'org-a', activeOrganization: { id: 'org-a' } }) },
      './console-home/ConsoleProjectLogo.vue': asDefault(page('')),
      './console-home/ConsoleQrCode.vue': asDefault(page('')),
      './console-home/useConsoleProjectBrand': { useConsoleProjectBrandStore: () => ({}) },
      '../../composables/useAccountManagerConfig': { useAccountManagerConfig: () => ({}) },
      './useWorkspaceNavigation': { useWorkspaceNavigation: () => ({ searchEntries: Vue.ref([]) }) },
      '@jetlinks-web-core/store/menu': { useMenuStore: () => Vue.reactive({ siderMenus: [] }) },
      '@jetlinks-web-core/layout/components/AiChat/useGlobalHomeAgent': { useGlobalHomeAgent() {} },
      '../../assets/workspace/brand.svg': asDefault('brand.svg'),
      '@jetlinks-web-core/layout/components/RouteContentSurface/index.vue': asDefault(Layout),
    }
    for (const item of ['./WorkspaceAllFunctions.vue', './organizations/WorkspaceOrganizationSwitcher.vue', '@jetlinks-web-core/layout/components/AiChat/index.vue', '@jetlinks-web-core/layout/components/Language.vue', '@jetlinks-web-core/layout/components/LayoutSidebarUser.vue', '@jetlinks-web-core/layout/components/Notice.vue']) dependencies[item] = asDefault(page(''))
    Layout = loadSource(shellSource, dependencies, true).default
  }
  const hmrId = hotLayout ? `navigation-shell-${Math.random()}` : undefined
  if (hmrId) { Layout.__hmrId = hmrId; globalThis.__VUE_HMR_RUNTIME__.createRecord(hmrId, Layout) }
  const Shell = Vue.defineAsyncComponent(() => delayedLayout ? layoutGate.promise : Promise.resolve(Layout))
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/console', component: Shell, children: [
      { path: 'index', name: 'console-index', meta: loadingMeta || {}, component: Vue.defineAsyncComponent(() => Promise.resolve(page('Workbench'))) },
      { path: 'settings', component: () => Promise.resolve(page('Settings')) },
      { path: 'slow', component: Vue.defineAsyncComponent(() => childGate.promise) },
      { path: 'panel', component: page('Panel') },
      { path: 'organization/settings', component: page('Organization settings') },
    ] },
    { path: '/application/ability/device', component: page('Catalog') },
    { path: '/other', component: () => Promise.resolve(page('Other')) },
  ] })
  const root = element('root')
  const app = renderer.createApp({ setup: () => () => Vue.h(PageRouteView, { skeletonVariant: rootVariant }) })
  app.use(router)
  app.component('AIcon', page(''))
  for (const name of ['AConfigProvider', 'APopover', 'AButton', 'AAutoComplete', 'AInput', 'ADropdown', 'AMenu', 'AFlex']) app.component(name, Vue.defineComponent({ setup: (_props, { slots }) => () => Vue.h('div', slots.default?.()) }))
  await router.push('/console/index')
  app.mount(root)
  await flush()
  t.after(() => app.unmount())
  return { router, root, layoutGate, childGate, Layout, state, hmrId, organizationScope }
}

test('organization changes remount only the route view with and without the content panel', async t => {
  const { router, root, organizationScope } = await fixture(t, { surfaceOnly: true, variant: 'project' })
  const findNode = (node, matches) => matches(node) ? node : node.children.map(child => findNode(child, matches)).find(Boolean)
  const findChrome = () => findNode(root, node => node.className === 'route-content-surface__chrome')
  for (const [path, title] of [['/console/index', 'Workbench'], ['/console/panel', 'Panel']]) {
    await router.push(path); await flush()
    const before = findNode(root, node => node.text === title)
    const chrome = findChrome()
    assert.ok(before)
    assert.ok(chrome)
    organizationScope.revision++
    await flush()
    const after = findNode(root, node => node.text === title)
    assert.ok(after)
    assert.notEqual(after, before)
    assert.equal(findChrome(), chrome)
    assert.equal(router.currentRoute.value.path, path)
  }
})

test('resolved nested route switches between dashboard and settings', async t => {
  const f = await fixture(t)
  assert.equal(text(f.root), 'Workbench')
  await f.router.push('/console/settings'); await flush()
  assert.equal(text(f.root), 'Settings')
  await f.router.push('/console/index'); await flush()
  assert.equal(text(f.root), 'Workbench')
})

test('navigation while the shared asynchronous layout is still loading renders the final child', async t => {
  const f = await fixture(t, { delayedLayout: true })
  await f.router.push('/console/settings')
  f.layoutGate.resolve(f.Layout); await flush()
  assert.equal(f.router.currentRoute.value.path, '/console/settings')
  assert.equal(text(f.root), 'Settings')
})

test('leaving an unresolved child does not retain or later restore that page', async t => {
  const f = await fixture(t)
  await f.router.push('/console/slow'); await flush()
  await f.router.push('/console/settings'); await flush()
  assert.equal(text(f.root), 'Settings')
  f.childGate.resolve(page('Slow')); await flush()
  assert.equal(text(f.root), 'Settings')
})

test('rapid navigation through unresolved nested and external routes renders the final page', async t => {
  const f = await fixture(t)
  await f.router.push('/console/slow'); await flush()
  const first = f.router.push('/other')
  const last = f.router.push('/console/settings')
  await Promise.all([first, last]); await flush()
  f.childGate.resolve(page('Slow')); await flush()
  assert.equal(f.router.currentRoute.value.path, '/console/settings')
  assert.equal(text(f.root), 'Settings')
})


test('loading component temporarily replaces and then restores the final nested route', async t => {
  const f = await fixture(t)
  f.state.loadingComponent = Vue.markRaw(page('Pending navigation'))
  f.state.visible = true
  await flush()
  assert.equal(text(f.root), 'Pending navigation')
  await f.router.push('/console/settings')
  f.state.visible = false
  f.state.loadingComponent = undefined
  await flush()
  assert.equal(text(f.root), 'Settings')
})

test('content loading stays inside the mounted layout instead of replacing it at the app root', async t => {
  const f = await fixture(t, { rootVariant: 'layout' })
  f.state.loadingComponent = Vue.markRaw(page('Catalog loading'))
  f.state.visible = true
  await flush()
  assert.equal(text(f.root), 'Catalog loading')
  assert.ok(f.root.children.some(child => child.type === 'section'), 'the layout must remain around the catalog skeleton')
  f.state.visible = false
  await flush()
  assert.equal(text(f.root), 'Workbench')
})

test('initial asynchronous layout uses the layout fallback before mounting the content skeleton', async t => {
  const f = await fixture(t, { rootVariant: 'layout', delayedLayout: true, loadingMeta: { routeLoadingComponent: Vue.markRaw(page('Catalog loading')) } })
  assert.equal(text(f.root), 'Loading')
  f.layoutGate.resolve(f.Layout)
  await flush()
  assert.equal(text(f.root), 'Workbench')
})

test('explicit full-screen loading still works at the layout root', async t => {
  const f = await fixture(t, { rootVariant: 'layout' })
  f.state.loadingComponent = Vue.markRaw(page('Full-screen loading'))
  f.state.overlay = true
  f.state.visible = true
  await flush()
  assert.ok(text(f.root).includes('Full-screen loading'))
  f.state.visible = false
  await flush()
  assert.equal(text(f.root), 'Workbench')
})

test('loading overlay does not preserve an old route after navigation', async t => {
  const f = await fixture(t)
  f.state.loadingComponent = Vue.markRaw(page('Pending navigation'))
  f.state.visible = true
  f.state.overlay = true
  await f.router.push('/console/settings')
  f.state.visible = false
  await flush()
  assert.equal(text(f.root), 'Settings')
})

test('same-route query changes reuse the page and update its visible query', async t => {
  const f = await fixture(t)
  f.router.addRoute({ path: '/query', component: Vue.defineComponent({ setup() {
    const route = useRoute()
    return () => Vue.h('div', route.query.view || 'home')
  } }) })
  await f.router.push('/query?view=projects'); await flush()
  assert.equal(text(f.root), 'projects')
  await f.router.push('/query?view=gateways'); await flush()
  assert.equal(text(f.root), 'gateways')
})


test('production SaaS shell and route surface navigate between delayed pages', async t => {
  const f = await fixture(t, { fullShell: true })
  assert.ok(text(f.root).includes('Workbench'))
  await f.router.push('/console/slow'); await flush()
  await f.router.push('/console/settings'); await flush()
  f.childGate.resolve(page('Slow')); await flush()
  assert.equal(f.router.currentRoute.value.path, '/console/settings')
  assert.ok(text(f.root).includes('Settings'))
  assert.ok(!text(f.root).includes('Workbench'))
  assert.ok(!text(f.root).includes('Slow'))
})

test('production content panel switching preserves the current page through fast navigation', async t => {
  const f = await fixture(t, { fullShell: true, variant: 'project' })
  await f.router.push('/console/panel'); await flush()
  assert.ok(text(f.root).includes('Panel'))
  await f.router.push('/console/slow'); await flush()
  await f.router.push('/console/settings'); await flush()
  f.childGate.resolve(page('Slow')); await flush()
  assert.ok(text(f.root).includes('Settings'))
  assert.ok(!text(f.root).includes('Panel'))
  assert.ok(!text(f.root).includes('Slow'))
})

test('replacing the current route registration still renders the next route', async t => {
  const f = await fixture(t, { fullShell: true })
  f.router.addRoute({ path: '/console/index', name: 'console-index', component: page('Replacement') })
  await f.router.push('/console/settings'); await flush()
  assert.ok(text(f.root).includes('Settings'))
  await f.router.push('/console/index'); await flush()
  assert.equal(text(f.root), 'Replacement')
})


test('Vue hot reload of the production shell still renders the selected child', async t => {
  const f = await fixture(t, { fullShell: true, hotLayout: true })
  globalThis.__VUE_HMR_RUNTIME__.reload(f.hmrId, { ...f.Layout })
  await flush()
  await f.router.push('/console/settings'); await flush()
  assert.equal(f.router.currentRoute.value.path, '/console/settings')
  assert.ok(text(f.root).includes('Settings'))
  assert.ok(!text(f.root).includes('Workbench'))
})
