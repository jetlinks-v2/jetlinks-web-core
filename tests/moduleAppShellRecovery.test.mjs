import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import { createRenderer, createSSRApp, defineComponent, h, nextTick, reactive, ref } from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'
import * as router from 'vue-router'
import { createPinia, defineStore } from 'pinia'
import { createI18n } from 'vue-i18n'
import { Button, Result, Tag } from 'ant-design-vue'

const root = resolve(import.meta.dirname, '..')
const workspaceRoot = resolve(root, '..')
const require = createRequire(import.meta.url)

const messages = Object.fromEntries(
  ['zh', 'en', 'ja'].map(lang => [
    lang,
    {
      ...JSON.parse(readFileSync(resolve(root, `src/locales/lang/${lang}.json`), 'utf8')),
      ...JSON.parse(readFileSync(resolve(workspaceRoot, `modules/fire-control-saas-ui/locales/lang/${lang}.json`), 'utf8')),
      ...JSON.parse(readFileSync(resolve(workspaceRoot, `modules/jetlinks-smart-park-ui/locales/lang/${lang}.json`), 'utf8')),
    },
  ]),
)

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
    removeItem: key => { store.delete(key) },
    clear: () => { store.clear() },
    get size() { return store.size },
  }
}

function createTestRenderer() {
  const detach = child => {
    if (child.parent) {
      const idx = child.parent.children.indexOf(child)
      if (idx >= 0) child.parent.children.splice(idx, 1)
      child.parent = undefined
    }
  }
  const renderer = createRenderer({
    createElement: tag => ({ tag, props: {}, children: [], text: '' }),
    createText: text => ({ tag: '#text', text: String(text), props: {}, children: [] }),
    createComment: text => ({ tag: '#comment', text: String(text), props: {}, children: [] }),
    insert(child, parent, anchor) {
      detach(child)
      child.parent = parent
      const index = anchor ? parent.children.indexOf(anchor) : -1
      parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
    },
    remove: detach,
    setText: (node, text) => { node.text = String(text) },
    setElementText: (node, text) => {
      node.children = []
      node.text = String(text)
    },
    patchProp(el, key, _prev, next) {
      el.props[key] = next
    },
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
  })
  return renderer
}

function collectNodes(node, predicate, out = []) {
  if (!node) return out
  if (predicate(node)) out.push(node)
  for (const child of node.children || []) {
    collectNodes(child, predicate, out)
  }
  return out
}

function textContent(node) {
  if (!node) return ''
  if (node.tag === '#text') return node.text || ''
  if (node.tag === '#comment') return ''
  return `${node.text || ''}${(node.children || []).map(textContent).join('')}`.trim()
}

async function flushPromises(ticks = 4) {
  for (let i = 0; i < ticks; i += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

async function compileSfcToCjs(relativePath, id, { external = [], define = {} } = {}) {
  const filename = resolve(root, relativePath)
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
  const { content } = compileScript(descriptor, { id, inlineTemplate: true })
  const { outputFiles } = await build({
    stdin: { contents: content, loader: 'ts', resolveDir: resolve(filename, '..') },
    tsconfig: resolve(root, 'tsconfig.json'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    define: {
      'import.meta.env.BASE_URL': JSON.stringify('/'),
      'import.meta.env.VITE_APP_ENVIRONMENT': JSON.stringify('saas'),
      'import.meta.env.VITE_APP_RUNTIME_SCOPE': JSON.stringify('auto'),
      'import.meta.env.VITE_APP_PROJECT_CODE': JSON.stringify(''),
      ...define,
    },
    external,
  })
  return outputFiles[0].text
}

function evaluateCjs(code, deps) {
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', code)(
    id => (Object.prototype.hasOwnProperty.call(deps, id) ? deps[id] : require(id)),
    mod,
    mod.exports,
  )
  return mod.exports.default
}

// ---------- 1. Error 403 module-app recovery tests ----------

const error403CodeSaas = await compileSfcToCjs('src/views/Error/403.vue', 'error-403-module-saas', {
  external: ['vue', 'vue-router', 'vue-i18n', 'pinia', '@jetlinks-web-core/store/*'],
})
const error403CodePrivate = await compileSfcToCjs('src/views/Error/403.vue', 'error-403-module-private', {
  external: ['vue', 'vue-router', 'vue-i18n', 'pinia', '@jetlinks-web-core/store/*'],
  define: {
    'import.meta.env.VITE_APP_ENVIRONMENT': JSON.stringify(''),
  },
})

function instantiateError403(code, { hasProjectMenuAccessImpl } = {}) {
  const useUserStore = defineStore('user', { state: () => ({ userInfo: {} }) })
  const useMenuStore = defineStore('menu', () => {
    const hasNoAccessibleMenu = ref(false)
    const isProjectAccountHome = ref(false)
    const hasProjectMenuAccess = async (menuCode, cfg) => (
      hasProjectMenuAccessImpl ? hasProjectMenuAccessImpl(menuCode, cfg) : false
    )
    return { hasNoAccessibleMenu, isProjectAccountHome, hasProjectMenuAccess }
  })
  const component = evaluateCjs(code, {
    'vue-router': router,
    '@jetlinks-web-core/store/user': { useUserStore },
    '@jetlinks-web-core/store/menu': { useMenuStore },
  })
  return { component, useUserStore, useMenuStore }
}

test('403.vue preserves ordinary no-menu and ordinary 403 behavior', async () => {
  const { component, useUserStore, useMenuStore } = instantiateError403(error403CodeSaas)

  const piniaNoMenu = createPinia()
  const appNoMenu = createSSRApp(component)
  appNoMenu.use(piniaNoMenu).use(createI18n({ legacy: false, locale: 'zh', messages })).use(Button).use(Result).use(Tag)
  appNoMenu.provide(router.routeLocationKey, { query: { reason: 'no-menu' } })
  useUserStore(piniaNoMenu).userInfo = { name: '林悦', username: 'lin.yue', roleList: [{ name: '运维' }] }
  useMenuStore(piniaNoMenu).hasNoAccessibleMenu = true
  const noMenuHtml = await renderToString(appNoMenu)
  assert.match(noMenuHtml, /ant-result-403/)
  assert.ok(noMenuHtml.includes(messages.zh['Error403.noMenus']))
  assert.doesNotMatch(noMenuHtml, /<button/)

  const piniaPlain = createPinia()
  const appPlain = createSSRApp(component)
  appPlain.use(piniaPlain).use(createI18n({ legacy: false, locale: 'zh', messages })).use(Button).use(Result).use(Tag)
  appPlain.provide(router.routeLocationKey, { query: {} })
  useMenuStore(piniaPlain).hasNoAccessibleMenu = false
  const plainHtml = await renderToString(appPlain)
  assert.ok(plainHtml.includes(messages.zh['Error.backHome']))
})

test('403.vue renders localized account-center action for SaaS project account home and navigates to BasicInfo', async () => {
  const { component, useUserStore, useMenuStore } = instantiateError403(error403CodeSaas)
  for (const locale of ['zh', 'en', 'ja']) {
    const pinia = createPinia()
    const app = createSSRApp(component)
    app.use(pinia).use(createI18n({ legacy: false, locale, messages })).use(Button).use(Result).use(Tag)
    app.provide(router.routeLocationKey, { query: { reason: 'no-menu' } })
    useUserStore(pinia).userInfo = { name: '林悦', username: 'lin.yue', roleList: [] }
    useMenuStore(pinia).hasNoAccessibleMenu = true
    useMenuStore(pinia).isProjectAccountHome = true
    const html = await renderToString(app)
    assert.match(html, /ant-result-403/)
    assert.match(html, /<button[^>]*ant-btn-primary/)
    assert.ok(html.includes(messages[locale]['components.LayoutSidebarUser.accountCenter']))
  }

  const pushed = []
  const renderer = createTestRenderer()
  const pinia = createPinia()
  const app = renderer.createApp(component)
  app.use(pinia).use(createI18n({ legacy: false, locale: 'zh', messages }))
  app.component('AResult', {
    props: ['status', 'title', 'subTitle'],
    setup(_props, { slots }) { return () => slots.extra?.() },
  })
  app.component('AButton', {
    props: ['type'],
    setup(_props, { attrs, slots }) { return () => h('button', attrs, slots.default?.()) },
  })
  app.component('ATag', {
    setup(_props, { slots }) { return () => h('span', slots.default?.()) },
  })
  app.provide(router.routeLocationKey, { query: { reason: 'no-menu' } })
  app.provide(router.routerKey, { push: target => { pushed.push(target); return Promise.resolve() } })
  useMenuStore(pinia).hasNoAccessibleMenu = true
  useMenuStore(pinia).isProjectAccountHome = true
  const host = { tag: 'root', props: {}, children: [] }
  app.mount(host)
  try {
    const findButtons = node => [
      ...(node.tag === 'button' ? [node] : []),
      ...(node.children || []).flatMap(findButtons),
    ]
    const buttons = findButtons(host)
    assert.equal(buttons.length, 1)
    buttons[0].props.onClick()
    assert.deepEqual(pushed, [{ name: 'account/center', query: { tab: 'BasicInfo' } }])
  } finally {
    app.unmount()
  }
})

for (const locale of ['zh', 'en', 'ja']) {
  test(`403.vue module app mode renders localized subtitle and fail-closed actions (${locale})`, async () => {
    const originalWindow = globalThis.window
    globalThis.window = {
      location: {
        origin: 'https://saas.example.com',
        pathname: '/app/p_demo/fire-control/',
        search: '',
        hash: '#/403?reason=no-menu',
        href: 'https://saas.example.com/app/p_demo/fire-control/#/403?reason=no-menu',
      },
    }
    try {
      let resolveProbe
      const probeCalls = []
      const { component, useMenuStore } = instantiateError403(error403CodeSaas, {
        hasProjectMenuAccessImpl: (code, cfg) => {
          probeCalls.push({ code, signal: cfg?.signal })
          return new Promise(resolve => { resolveProbe = resolve })
        },
      })

      const renderer = createTestRenderer()
      const pinia = createPinia()
      const app = renderer.createApp(component)
      app.use(pinia).use(createI18n({ legacy: false, locale, messages }))
      app.component('AResult', {
        props: ['status', 'title', 'subTitle'],
        setup(props, { slots }) {
          return () => h('div', { class: 'mock-result', 'data-subtitle': props.subTitle }, [slots.extra?.()])
        },
      })
      app.component('AButton', {
        props: ['type'],
        setup(props, { attrs, slots }) {
          return () => h('button', { ...attrs, 'data-type': props.type || 'default' }, slots.default?.())
        },
      })
      app.component('ATag', { setup: (_p, { slots }) => () => h('span', slots.default?.()) })
      app.provide(router.routeLocationKey, reactive({ query: { reason: 'no-menu' } }))
      useMenuStore(pinia).hasNoAccessibleMenu = true

      const host = { tag: 'root', props: {}, children: [] }
      app.mount(host)
      await flushPromises()

      const resultNode = collectNodes(host, n => n.props?.class === 'mock-result')[0]
      assert.equal(resultNode.props['data-subtitle'], messages[locale]['Error403.moduleUnavailable'])

      // While pending, secondary role button MUST stay hidden (fail-closed)
      let buttons = collectNodes(host, n => n.tag === 'button')
      assert.equal(buttons.length, 1)
      assert.equal(textContent(buttons[0]), messages[locale]['Error403.backToWorkbench'])
      assert.equal(probeCalls.length, 1)
      assert.equal(probeCalls[0].code, 'system/Role')

      // Grant system/Role -> secondary button appears
      resolveProbe(true)
      await flushPromises()

      buttons = collectNodes(host, n => n.tag === 'button')
      assert.equal(buttons.length, 2)
      assert.equal(textContent(buttons[1]), messages[locale]['Error403.goToRoleManagement'])

      app.unmount()
    } finally {
      if (originalWindow === undefined) delete globalThis.window
      else globalThis.window = originalWindow
    }
  })
}

test('403.vue module app mode keeps role button hidden when unauthorized or errored, and navigates from /app/{projectCode}/{appId} back to project workbench or role management', async () => {
  const originalWindow = globalThis.window
  const originalSessionStorage = globalThis.sessionStorage
  try {
    const session = createMemoryStorage()
    const assignedSaas = []
    globalThis.sessionStorage = session
    globalThis.window = {
      sessionStorage: session,
      location: {
        origin: 'https://saas.example.com',
        pathname: '/app/p_demo/fire-control/',
        search: '',
        hash: '#/403?reason=no-menu',
        href: 'https://saas.example.com/app/p_demo/fire-control/#/403?reason=no-menu',
        assign(url) { assignedSaas.push(url) },
      },
      history: {
        replaceState() {},
      },
    }

    // 1) Error during probe -> fail-closed (no secondary button)
    {
      const { component } = instantiateError403(error403CodeSaas, {
        hasProjectMenuAccessImpl: async () => { throw new Error('network error') },
      })
      const renderer = createTestRenderer()
      const app = renderer.createApp(component)
      app.use(createPinia()).use(createI18n({ legacy: false, locale: 'zh', messages }))
      app.component('AResult', { props: ['status', 'title', 'subTitle'], setup: (_p, { slots }) => () => h('div', slots.extra?.()) })
      app.component('AButton', { props: ['type'], setup: (_p, { attrs, slots }) => () => h('button', attrs, slots.default?.()) })
      app.component('ATag', { setup: (_p, { slots }) => () => h('span', slots.default?.()) })
      app.provide(router.routeLocationKey, reactive({ query: { reason: 'no-menu' } }))
      const host = { tag: 'root', props: {}, children: [] }
      app.mount(host)
      await flushPromises()

      const buttons = collectNodes(host, n => n.tag === 'button')
      assert.equal(buttons.length, 1)

      // Clicking "返回项目工作台" navigates from /app/p_demo/fire-control/ to /p_demo/#/workbench
      buttons[0].props.onClick()
      assert.deepEqual(assignedSaas, ['https://saas.example.com/p_demo/#/workbench'])
      app.unmount()
    }

    // 2) Private mode (/app/default/smart-park/) with role access -> clicking "前往角色管理" navigates to /#/system/Role
    {
      const assigned = []
      globalThis.window = {
        sessionStorage: session,
        location: {
          origin: 'https://private.example.com',
          pathname: '/app/default/smart-park/',
          search: '',
          hash: '#/403?reason=no-menu',
          href: 'https://private.example.com/app/default/smart-park/#/403?reason=no-menu',
          assign(url) { assigned.push(url) },
        },
        history: { replaceState() {} },
      }
      const { component } = instantiateError403(error403CodePrivate, {
        hasProjectMenuAccessImpl: async () => true,
      })
      const renderer = createTestRenderer()
      const app = renderer.createApp(component)
      app.use(createPinia()).use(createI18n({ legacy: false, locale: 'zh', messages }))
      app.component('AResult', { props: ['status', 'title', 'subTitle'], setup: (_p, { slots }) => () => h('div', slots.extra?.()) })
      app.component('AButton', { props: ['type'], setup: (_p, { attrs, slots }) => () => h('button', attrs, slots.default?.()) })
      app.component('ATag', { setup: (_p, { slots }) => () => h('span', slots.default?.()) })
      app.provide(router.routeLocationKey, reactive({ query: { reason: 'no-menu' } }))
      const host = { tag: 'root', props: {}, children: [] }
      app.mount(host)
      await flushPromises()

      const buttons = collectNodes(host, n => n.tag === 'button')
      assert.equal(buttons.length, 2)
      buttons[1].props.onClick()
      assert.deepEqual(assigned, ['https://private.example.com/#/system/Role'])
      app.unmount()
    }
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
    if (originalSessionStorage === undefined) delete globalThis.sessionStorage
    else globalThis.sessionStorage = originalSessionStorage
  }
})

// ---------- 2. AppProjectSwitcher behavior tests ----------

const switcherCode = await compileSfcToCjs('src/layout/components/AppProjectSwitcher.vue', 'app-project-switcher', {
  external: [
    '@jetlinks-web-core/utils/consts',
    'vue',
    'vue-i18n',
    'pinia',
    '@jetlinks-web-core/components',
    '@jetlinks-web-core/api/system/menu',
    '@jetlinks-web-core/store/system',
    '@jetlinks-web-core/utils/project-runtime',
    '../runtime/subscribedModules',
  ],
})

test('AppProjectSwitcher renders only in module mode, lazy-loads authorized modules, hides redundant list for 1 app, handles error/retry and unmount abort', async () => {
  let runtimeEntry = { type: 'project' }
  const navigateCalls = []
  const menuApiCalls = []
  let menuApiBehavior = async () => ({
    success: true,
    result: [{ code: 'fire-root', owner: 'app', appId: 'fire-control', url: '/fire' }],
  })

  const useSystemStore = defineStore('system', () => ({
    systemInfo: ref({ front: { title: '华东智造园项目' } }),
  }))

  const Switcher = evaluateCjs(switcherCode, {
    '@jetlinks-web-core/utils/consts': { OWNER_KEY: 'iot' },
    '@jetlinks-web-core/components': {
      AIcon: defineComponent({ props: ['type'], setup: p => () => h('i', { 'data-icon': p.type }) }),
    },
    '@jetlinks-web-core/api/system/menu': {
      getOwnMenuThree: (params, scope, cfg) => {
        menuApiCalls.push({ params, scope, signal: cfg?.signal })
        return menuApiBehavior(params, scope, cfg)
      },
      readOwnMenuTree: res => {
        if (!res?.success || !Array.isArray(res.result)) throw new Error('load failed')
        return res.result
      },
    },
    '@jetlinks-web-core/store/system': { useSystemStore },
    '@jetlinks-web-core/utils/project-runtime': {
      createModuleAppRuntimeHref: appId => `/app/p_east/${appId}/#/`,
      createProjectRuntimeHref: (_code, path) => `/p_east/#${path}`,
      getApplicationRuntimeEntry: () => runtimeEntry,
      getProjectCodeFromLocation: () => 'p_east',
      getProjectIdFromLocation: () => 'p_east',
      navigateToProjectRuntime: path => navigateCalls.push(path),
    },
    '../runtime/subscribedModules': {
      collectAuthorizedModuleAppIds: menus => new Set(menus.map(m => m.appId).filter(Boolean)),
      collectModuleFallbackNames: menus => new Map(menus.filter(m => m.appId && m.name).map(m => [m.appId, m.name])),
      listSubscribedAppMetas: () => [
        { moduleName: 'fire', meta: { appId: 'fire-control', nameKey: 'fireControlSubscribedApp.name', descKey: '', fallbackName: '智慧消防', accent: 'danger', sortIndex: 10, iconSvg: { viewBox: '0 0 24 24', paths: [] } } },
        { moduleName: 'park', meta: { appId: 'smart-park', nameKey: 'SmartParkSubscribedApp.name', descKey: '', fallbackName: '智慧园区', accent: 'primary', sortIndex: 20, iconSvg: { viewBox: '0 0 24 24', paths: [] } } },
      ],
      resolveProjectDisplayName: (title, fallback) => title || fallback,
      resolveSubscribedAppName: (meta, t, te) => (te(meta.nameKey) ? t(meta.nameKey) : meta.fallbackName),
    },
  })

  const mountSwitcher = () => {
    let triggerOpenChange
    const renderer = createTestRenderer()
    const app = renderer.createApp(Switcher)
    app.use(createPinia()).use(createI18n({ legacy: false, locale: 'zh', messages }))
    app.component('ADropdown', {
      props: ['open'],
      emits: ['openChange'],
      setup(props, { slots, emit }) {
        triggerOpenChange = next => emit('openChange', next)
        return () => h('div', { class: 'mock-dropdown' }, [
          slots.default?.(),
          props.open ? slots.overlay?.() : null,
        ])
      },
    })
    app.component('ASpin', { setup: () => () => h('span', { class: 'mock-spin' }) })
    const host = { tag: 'root', props: {}, children: [] }
    app.mount(host)
    return { app, host, setOpen: next => triggerOpenChange?.(next) }
  }

  // 1) Project mode -> hidden
  runtimeEntry = { type: 'project' }
  {
    const { app, host } = mountSwitcher()
    assert.equal(collectNodes(host, n => n.tag === 'button').length, 0)
    app.unmount()
  }

  // 2) Legacy business_application mode -> hidden
  runtimeEntry = { type: 'application', applicationId: 'biz-1', kind: 'business' }
  {
    const { app, host } = mountSwitcher()
    assert.equal(collectNodes(host, n => n.tag === 'button').length, 0)
    app.unmount()
  }

  // 3) Module mode with only 1 authorized module -> no redundant module list; return link works
  runtimeEntry = { type: 'application', applicationId: 'fire-control', kind: 'module' }
  {
    const { app, host, setOpen } = mountSwitcher()
    const triggerBtn = collectNodes(host, n => n.tag === 'button')[0]
    assert.ok(triggerBtn)
    assert.ok(textContent(triggerBtn).includes('华东智造园项目'))
    assert.equal(menuApiCalls.length, 0) // lazy: not fetched until opened

    setOpen(true)
    await flushPromises()

    assert.equal(menuApiCalls.length, 1)
    assert.deepEqual(menuApiCalls[0].params.terms, [{ column: 'owner', value: 'iot' }])
    assert.equal(menuApiCalls[0].scope, false)

    const links = collectNodes(host, n => n.tag === 'a')
    assert.equal(links.length, 1) // ONLY "返回项目工作台"
    assert.equal(links[0].props.href, '/p_east/#/workbench')
    assert.equal(collectNodes(host, n => n.props?.class === 'app-project-switcher__section-title').length, 0)

    let prevented = false
    links[0].props.onClick({
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault() { prevented = true },
    })
    assert.equal(prevented, true)
    assert.deepEqual(navigateCalls, ['/workbench'])
    app.unmount()
  }

  // 4) Retry from smart-park exposes the standalone fire-control link in the same project.
  runtimeEntry = { type: 'application', applicationId: 'smart-park', kind: 'module' }
  {
    let attempt = 0
    menuApiBehavior = async () => {
      attempt += 1
      if (attempt === 1) throw new Error('timeout')
      return {
        success: true,
        result: [
          { code: 'fire-root', owner: 'app', appId: 'fire-control', url: '/fire' },
          { code: 'park-root', owner: 'app', appId: 'smart-park', url: '/park' },
        ],
      }
    }
    const { app, host, setOpen } = mountSwitcher()
    setOpen(true)
    await flushPromises()

    const retryBtn = collectNodes(host, n => n.props?.class === 'app-project-switcher__retry')[0]
    assert.ok(retryBtn, 'expected retry button on load error')

    retryBtn.props.onClick({ stopPropagation() {} })
    await flushPromises()

    const extLinks = collectNodes(host, n => n.tag === 'a' && n.props.target === '_blank')
    assert.equal(extLinks.length, 1)
    assert.equal(extLinks[0].props.href, '/app/p_east/fire-control/#/')
    assert.equal(extLinks[0].props.rel, 'noopener noreferrer')
    const currentBadges = collectNodes(host, n => n.props?.class === 'app-project-switcher__badge')
    assert.equal(currentBadges.length, 1)
    app.unmount()
  }

  // 5) Unmount aborts in-flight fetch
  {
    let capturedSignal
    menuApiBehavior = (_p, _s, cfg) => {
      capturedSignal = cfg?.signal
      return new Promise(() => {})
    }
    const { app, setOpen } = mountSwitcher()
    setOpen(true)
    await flushPromises()
    assert.equal(capturedSignal?.aborted, false)
    app.unmount()
    assert.equal(capturedSignal?.aborted, true)
  }
})

// ---------- 3. ApplicationHostPage document.title & layout.title sync ----------

const hostPageCode = await compileSfcToCjs('src/layout/shells/ApplicationHostPage.vue', 'application-host-page', {
  external: [
    'vue',
    'vue-i18n',
    'pinia',
    '@jetlinks-web-core/utils/project-runtime',
    '@jetlinks-web-core/store/menu',
    '@jetlinks-web-core/store/system',
    '../runtime/applicationShell',
    '../runtime/subscribedModules',
    './ProjectLayoutPage.vue',
  ],
})

test('ApplicationHostPage keeps the module title and local logo across system refreshes and locale switches', async () => {
  const titleChanges = []
  const useMenuStore = defineStore('menu', () => ({ hasMenu: () => false, menuResultCache: ref([]) }))
  const useSystemStore = defineStore('system', () => {
    const layout = reactive({ title: '物联网平台', logo: '/project.png' })
    const systemInfo = ref({ front: { title: '示范项目' } })
    const changeTitle = value => { titleChanges.push(value) }
    return { layout, systemInfo, changeTitle }
  })

  const HostPage = evaluateCjs(hostPageCode, {
    '@jetlinks-web-core/utils/project-runtime': {
      getApplicationRuntimeEntry: () => ({ type: 'application', applicationId: 'fire-control', kind: 'module' }),
    },
    '@jetlinks-web-core/store/menu': { useMenuStore },
    '@jetlinks-web-core/store/system': { useSystemStore },
    '../runtime/applicationShell': { resolveApplicationShell: () => undefined },
    '../runtime/subscribedModules': {
      collectModuleFallbackNames: () => new Map(),
      getSubscribedAppMeta: appId => appId === 'fire-control'
        ? { moduleName: 'fire', meta: { appId: 'fire-control', nameKey: 'fireControlSubscribedApp.name', fallbackName: '智慧消防', logoUrl: '/assets/fire.svg' } }
        : undefined,
      resolveSubscribedAppName: (meta, t, te) => (te(meta.nameKey) ? t(meta.nameKey) : meta.fallbackName),
      resolveProjectDisplayName: frontTitle => String(frontTitle || '').trim(),
      formatModuleDocumentTitle: (mod, proj) => (mod && proj && mod !== proj ? `${mod} - ${proj}` : mod || proj),
    },
    './ProjectLayoutPage.vue': defineComponent({
      props: ['appLogo'],
      setup: props => () => h('img', { src: props.appLogo }),
    }),
  })

  const renderer = createTestRenderer()
  const pinia = createPinia()
  const i18n = createI18n({ legacy: false, locale: 'zh', messages })
  const app = renderer.createApp(HostPage)
  app.use(pinia).use(i18n)
  const host = { tag: 'root', props: {}, children: [] }
  app.mount(host)
  await flushPromises()

  const systemStore = useSystemStore(pinia)
  assert.equal(host.children[0].props.src, '/assets/fire.svg')
  assert.equal(systemStore.layout.logo, '/project.png')
  assert.equal(systemStore.layout.title, '智慧消防')
  assert.equal(titleChanges.at(-1), '智慧消防 - 示范项目')

  // Simulate secondary platform.queryInfo() overwriting front & layout.title with bare project name
  systemStore.systemInfo.front = { title: '示范项目' }
  systemStore.layout.title = '示范项目'
  systemStore.layout.logo = '/refreshed-project.png'
  systemStore.changeTitle('示范项目')
  await flushPromises()

  assert.equal(systemStore.layout.title, '智慧消防')
  assert.equal(titleChanges.at(-1), '智慧消防 - 示范项目')

  // Locale change updates module title & document title
  i18n.global.locale.value = 'en'
  await flushPromises()
  assert.equal(systemStore.layout.title, messages.en.fireControlSubscribedApp.name)
  assert.equal(host.children[0].props.src, '/assets/fire.svg')
  assert.equal(systemStore.layout.logo, '/refreshed-project.png')
  assert.equal(titleChanges.at(-1), `${messages.en.fireControlSubscribedApp.name} - 示范项目`)

  app.unmount()
})

// ---------- 4. Shell wiring contract checks ----------

test('ProjectShellHeader, ApplicationHostPage, FireLayout, and SmartParkLayout wire AppProjectSwitcher without breaking duty/cockpit/pure boundaries', () => {
  const hostSrc = readFileSync(resolve(root, 'src/layout/shells/ApplicationHostPage.vue'), 'utf8')
  assert.match(hostSrc, /<ProjectLayoutPage\s+v-else\s+:app-logo="moduleMeta\?\.logoUrl"\s*\/>/)

  const projectHeaderSrc = readFileSync(resolve(root, 'src/layout/components/project-shell/ProjectShellHeader.vue'), 'utf8')
  assert.match(projectHeaderSrc, /<RegistryComponent pageCode="layout" code="headerRight">[\s\S]*?<AppProjectSwitcher key="project-switcher" \/>/)

  const fireLayoutSrc = readFileSync(resolve(workspaceRoot, 'modules/fire-control-saas-ui/runtime/layout/FireLayout.vue'), 'utf8')
  assert.match(fireLayoutSrc, /<template v-if="!user\.isDuty" #rightContentRender>[\s\S]*?<AppProjectSwitcher \/>[\s\S]*?<RuntimeFeatures \/>/)
  assert.match(fireLayoutSrc, /:pure="isCockpit \|\| route\.query\.layout === 'false'"/)

  const smartParkLayoutSrc = readFileSync(resolve(workspaceRoot, 'modules/jetlinks-smart-park-ui/runtime/layout/SmartParkLayout.vue'), 'utf8')
  assert.match(smartParkLayoutSrc, /<ParkSelector \/>[\s\S]*?<RegistryComponent pageCode="layout" code="headerRight">[\s\S]*?<AppProjectSwitcher key="project-switcher" \/>[\s\S]*?<User/)
})
