import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import { createRenderer, createSSRApp, h } from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'
import * as router from 'vue-router'
import { createPinia, defineStore } from 'pinia'
import { createI18n } from 'vue-i18n'
import { Button, Result, Tag } from 'ant-design-vue'

const root = resolve(import.meta.dirname, '..')
const require = createRequire(import.meta.url)
const useUserStore = defineStore('user', { state: () => ({ userInfo: {} }) })
const useMenuStore = defineStore('menu', { state: () => ({ hasNoAccessibleMenu: false, tenantNavigation: [{ path: '/console/index' }], defaultEntryPath: '/console/index' }) })
const shell = { setup: (_, { slots }) => () => slots.default?.() }
const deps = {
  '@jetlinks-web-core/utils/project-runtime': { isProjectRuntime: () => false },
  '@jetlinks-web-core/layout/FullPage.vue': shell,
  '@jetlinks-web-core/components/ContentPanel/index.vue': shell,
  '@jetlinks-web-core/components/CloudEmpty/index.vue': {
    props: ['description'],
    setup: (props, { slots }) => () => h('section', [props.description, slots.default?.()]),
  },
  'vue-router': router, '@jetlinks-web-core/store/user': { useUserStore }, '@jetlinks-web-core/store/menu': { useMenuStore } }

async function loadSfc(relativePath, id) {
  const filename = resolve(root, relativePath)
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
  const { content } = compileScript(descriptor, { id, inlineTemplate: true })
  const { outputFiles } = await build({
    stdin: { contents: content, loader: 'ts', resolveDir: root },
    tsconfig: resolve(root, 'tsconfig.json'), bundle: true, platform: 'node', format: 'cjs', write: false,
    define: { 'import.meta.env': '{}' },
    external: [...Object.keys(deps), 'vue', 'vue-router', 'vue-i18n', 'pinia', '@jetlinks-web-core/store/*'],
  })
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', outputFiles[0].text)(id => deps[id] || require(id), mod, mod.exports)
  return mod.exports.default
}

const Error403 = await loadSfc('src/views/Error/403.vue', 'error-403-result')
const Error404 = await loadSfc('src/views/Error/404.vue', 'error-404-result')
const messages = Object.fromEntries(['zh', 'en', 'ja'].map(lang => [lang, JSON.parse(readFileSync(resolve(root, `src/locales/lang/${lang}.json`), 'utf8'))]))

async function render403(userInfo, { locale = 'zh', reason = 'no-menu', empty = true } = {}) {
  const pinia = createPinia(), app = createSSRApp(Error403)
  app.use(pinia).use(createI18n({ legacy: false, locale, messages })).use(Button).use(Result).use(Tag)
  app.provide(router.routeLocationKey, { query: { reason } })
  useUserStore(pinia).userInfo = userInfo
  useMenuStore(pinia).hasNoAccessibleMenu = empty
  return renderToString(app)
}

async function render404({ locale = 'zh' } = {}) {
  const app = createSSRApp(Error404)
  app.use(createPinia())
  app.provide(router.routeLocationKey, { fullPath: '/missing' })
  app.provide(router.routerKey, {})
  app.use(createI18n({ legacy: false, locale, messages })).use(Button).use(Result)
  return renderToString(app)
}

function mountAndClickBackHome(component, { reason = '', empty = false } = {}) {
  const clickHandlers = []
  const navigations = []
  const detach = child => {
    if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1)
  }
  const renderer = createRenderer({
    createElement: tag => ({ tag, props: {}, children: [] }),
    createText: text => ({ text }),
    createComment: text => ({ text }),
    insert(child, parent, anchor) {
      detach(child)
      child.parent = parent
      const index = anchor ? parent.children.indexOf(anchor) : -1
      parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
    },
    remove: detach,
    setText: (node, text) => { node.text = text },
    setElementText: (node, text) => { node.text = text },
    patchProp(el, key, _prev, next) {
      el.props[key] = next
      if (key === 'onClick' && typeof next === 'function') clickHandlers.push(next)
    },
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
  })
  const pinia = createPinia()
  const app = renderer.createApp(component)
  app.provide(router.routerKey, { push: async path => { navigations.push(path) } })
  app.use(pinia).use(createI18n({ legacy: false, locale: 'zh', messages }))
  app.component('AResult', {
    props: ['status', 'title', 'subTitle'],
    setup(_props, { slots }) {
      return () => slots.extra?.()
    },
  })
  app.component('AButton', {
    props: ['type'],
    setup(_props, { attrs, slots }) {
      return () => h('button', attrs, slots.default?.())
    },
  })
  app.component('ATag', {
    setup(_props, { slots }) {
      return () => h('span', slots.default?.())
    },
  })
  app.provide(router.routeLocationKey, { query: { reason } })
  useMenuStore(pinia).hasNoAccessibleMenu = empty
  const host = { tag: 'root', props: {}, children: [] }
  app.mount(host)
  try {
    assert.equal(clickHandlers.length, component === Error404 ? 2 : 1)
    clickHandlers[0]()
    return navigations
  } finally {
    app.unmount()
  }
}

for (const locale of Object.keys(messages)) {
  test(`renders the built-in 403 illustration, localized identity and no actions (${locale})`, async () => {
    const html = await render403({ name: '林悦', username: 'lin.yue', roleList: [{ name: '运维' }, { name: '巡检' }] }, { locale })
    assert.match(html, /ant-result-403/)
    assert.match(html, /<svg/)
    for (const key of ['Error403.noMenus', 'PersonalCenter.nameLabel', 'EditInfo.index.557023-5', 'EditInfo.index.557023-7']) {
      assert.ok(messages[locale][key] && html.includes(messages[locale][key]), key)
    }
    for (const value of ['林悦', 'lin.yue', '运维', '巡检']) assert.ok(html.includes(value))
    assert.doesNotMatch(html, /<button/)
  })

  test(`ordinary 403 and 404 render localized back-home button (${locale})`, async () => {
    const backHomeLabel = messages[locale]['Error.backHome']
    assert.ok(backHomeLabel)

    const html403 = await render403({ username: 'private-account' }, { locale, reason: '', empty: false })
    assert.match(html403, /ant-result-403/)
    assert.match(html403, /<button[^>]*ant-btn-primary/)
    assert.ok(html403.includes(backHomeLabel))

    const html404 = await render404({ locale })
    assert.ok(html404.includes(messages[locale]['Error404.description']))
    assert.match(html404, /<button[^>]*ant-btn-primary/)
    assert.ok(html404.includes(messages[locale]['Error404.backToWorkbench']))
    assert.ok(html404.includes(messages[locale]['Error404.goBack']))
  })
}

test('only a confirmed empty role list means unassigned; missing fields use a dash', async () => {
  assert.match(await render403({ roleList: [] }), /未分配角色/)
  for (const info of [{}, { roleList: [{}] }]) {
    const html = await render403(info)
    assert.equal(html.match(/—/g)?.length, 3)
    assert.doesNotMatch(html, /未分配角色/)
  }
})

test('neither an unverified URL reason nor an unrelated 403 displays no-menu details and both show back-home button', async () => {
  for (const options of [{ empty: false }, { reason: '' }]) {
    const html = await render403({ username: 'private-account' }, options)
    assert.match(html, /ant-result-403/)
    assert.doesNotMatch(html, /private-account|分配菜单权限|<dl/)
    assert.match(html, /<button[^>]*ant-btn-primary/)
    assert.ok(html.includes(messages.zh['Error.backHome']))
  }
})

test('404 returns to the tenant workspace and ordinary 403 resets the document home', () => {
  assert.equal(parse(readFileSync(resolve(root, 'src/views/Error/404.vue'), 'utf8')).descriptor.scriptSetup.attrs.name, '404Page')
  const originalWindow = globalThis.window
  try {
    assert.deepEqual(mountAndClickBackHome(Error404), ['/console/index'])
    const assigned = []
    globalThis.window = {
      location: {
        pathname: '/p_demo/',
        href: 'https://example.com/p_demo/#/403?applicationScope=app_1',
        assign(url) {
          assigned.push(url)
        },
      },
    }
    mountAndClickBackHome(Error403)
    assert.deepEqual(assigned, ['/#/'])

    const hrefOnlyLocation = { pathname: '/p_demo/', href: 'https://example.com/p_demo/#/404' }
    globalThis.window = { location: hrefOnlyLocation }
    mountAndClickBackHome(Error403)
    assert.equal(hrefOnlyLocation.href, '/#/')
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})
