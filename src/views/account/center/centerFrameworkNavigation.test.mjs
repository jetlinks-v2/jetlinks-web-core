import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire, Module } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createRenderer, h, reactive, ref, nextTick } from 'vue'
import { parse, compileScript } from 'vue/compiler-sfc'

const require = createRequire(import.meta.url)
const directory = fileURLToPath(new URL('.', import.meta.url))
const registrationPath = fileURLToPath(new URL('../../../layout/hooks/useProjectSecondaryMenu.ts', import.meta.url))
const noticeUtilsPath = fileURLToPath(new URL('../../../layout/components/noticeUtils.ts', import.meta.url))
const key = '__centerFrameworkFixture'
const stubs = {
  '@jetlinks-web-core/layout/FullPage.vue': "import {h} from 'vue';export default {setup(_, {slots}){ctx.fullPageMounts++;return ()=>h('div',slots.default?.())}}",
  '@jetlinks-web-core/layout/components/ProjectSecondaryMenu.vue': 'export default {setup(){ctx.menuMounts++;return ()=>null}}',
  '@jetlinks-web-core/components/PageChrome/index.vue': "import {h} from 'vue';export default {setup(_, {slots}){ctx.chromeMounts++;return ()=>h('div',slots.default?.())}}",
  '@jetlinks-web-core/components/SlantedTabs': 'export default {setup(){ctx.tabsMounts++;return ()=>null}}',
  './useStationMessage': "export const useStationMessage=()=>({tabs:[{key:'notify'}],tabOptions:[{key:'notify',label:'通知'}]})",
  'vue-router': 'export const useRoute=()=>ctx.route;export const useRouter=()=>ctx.router',
  '@jetlinks-web/hooks': 'export const useRouterParams=()=>({params:ctx.params})',
  '@jetlinks-web-core/store/menu': 'export const useMenuStore=()=>({isTenantWorkspace:false})',
  '@jetlinks-web-core/store/user': 'export const useUserStore=()=>ctx.user',
  '@jetlinks-web-core/locales': 'export default {global:{t:key=>key}}',
  '@jetlinks-web-core/utils': 'export const isNoCommunity=true',
  '@jetlinks-web-core/utils/project-runtime': 'export const normalizeProjectRuntimePath=value=>value',
  '@jetlinks-web-core/utils/menuBadge': 'export const isComingSoonMenuMeta=()=>false',
  '@jetlinks-web-core/api/login': 'export const queryModal=async()=>({result:false})',
  '@jetlinks-web-core/api/auth': 'export const getMe_api=async()=>({success:true,result:{dimensions:[]}})',
  '@jetlinks-web-core/api/account/center': 'export const getSsoBinds_api=async()=>({result:[]});export const getSelfIdentities_api=async()=>({result:[]});export const getIdentityProviders_api=async()=>({result:[]})',
}
const bundle = await build({
  stdin: {
    contents: "export {default as Center} from './index.vue';export {useCenter} from './useCenter';export {provideProjectSecondaryMenu,useOptionalProjectSecondaryMenu} from '@jetlinks-web-core/layout/hooks/useProjectSecondaryMenu';",
    resolveDir: directory, loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', external: ['vue'],
  plugins: [{ name: 'framework-boundaries', setup(builder) {
    builder.onResolve({ filter: /^@jetlinks-web-core\/layout\/hooks\/useProjectSecondaryMenu$/ }, () => ({ path: registrationPath }))
    builder.onResolve({ filter: /^@jetlinks-web-core\/layout\/components\/noticeUtils$/ }, () => ({ path: noticeUtilsPath }))
    builder.onResolve({ filter: /^(?:@jetlinks-web|vue-router)/ }, ({ path }) => stubs[path] ? { path, namespace: 'fixture' } : undefined)
    builder.onResolve({ filter: /^\.\/useStationMessage$/ }, ({ path }) => ({ path, namespace: 'fixture' }))
    builder.onResolve({ filter: /^\.\/components\/StationMessage\/index\.vue$/ }, () => ({ path: fileURLToPath(new URL('./components/StationMessage/index.vue', import.meta.url)) }))
    builder.onResolve({ filter: /^\.\/components\/.*\.vue$/ }, () => ({ path: 'page', namespace: 'fixture' }))
    builder.onLoad({ filter: /^page$/, namespace: 'fixture' }, () => ({ contents: 'module.exports = {render(){return null}}' }))
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: 'const ctx=globalThis.'+key+';\n'+stubs[path] }))
    builder.onLoad({ filter: /\.vue$/ }, ({ path }) => {
      const { descriptor, errors } = parse(readFileSync(path, 'utf8'), { filename: path })
      assert.deepEqual(errors, [])
      const script = compileScript(descriptor, { id: path, inlineTemplate: true }).content
      const contents = path.endsWith('/StationMessage/index.vue') ? script.replace('export default ', 'module.exports = ') : script
      return { contents, loader: 'ts' }
    })
  }}],
})
const node = () => ({ children: [], parent: null })
const detach = target => {
  if (!target.parent) return
  target.parent.children.splice(target.parent.children.indexOf(target), 1)
  target.parent = null
}
const renderer = createRenderer({
  createElement: node, createText: node, createComment: node,
  insert(target, parent, anchor = null) {
    detach(target)
    parent.children.splice(anchor ? parent.children.indexOf(anchor) : parent.children.length, 0, target)
    target.parent = parent
  },
  remove: detach, setText() {}, setElementText() {}, patchProp() {},
  parentNode: target => target.parent,
  nextSibling: target => target?.parent?.children[target.parent.children.indexOf(target) + 1] || null,
})
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
async function mount(t, options = {}) {
  const ctx = {
    menuMounts: 0,
    fullPageMounts: 0,
    chromeMounts: 0,
    tabsMounts: 0,
    route: reactive({ name: 'account/center', path: '/account/center', query: options.query || {}, hash: '' }),
    params: ref(options.params || {}),
    user: reactive({ userInfo: { name: '测试', username: 'test' }, tabKey: 'BindThirdAccount', other: { tabKey: '' }, messageInfo: {}, unreadNoticeCount: options.unreadNoticeCount ?? 0, isApplicationUser: false, getUserInfo: async () => {} }),
  }
  ctx.router = { replace: async ({ query }) => { ctx.route.query = query } }
  globalThis[key] = ctx
  const mod = new Module(directory+'framework.cjs')
  mod.paths = require.resolve.paths('vue')
  mod._compile(bundle.outputFiles[0].text, directory+'framework.cjs')
  // 生产由自动导入提供；测试使用同一个路由边界。
  globalThis.useRoute = () => ctx.route
  globalThis.useRouter = () => ctx.router
  let host, center
  const visible = ref(true)
  const Child = { setup() {
    center = options.flat
      ? mod.exports.useOptionalProjectSecondaryMenu({ items: [{ key: 'search', label: '文搜图' }, { key: 'track', label: '轨迹' }], defaultActiveKey: 'search' })
      : mod.exports.useCenter()
    return () => h('div')
  } }
  const app = renderer.createApp({ setup() {
    if (options.viewProps) return () => h(mod.exports.Center, options.viewProps)
    host = mod.exports.provideProjectSecondaryMenu()
    return () => visible.value ? h(Child) : h('span')
  } })
  app.config.globalProperties.$t = value => value
  app.component('j-page-container', {
    props: { pure: Boolean },
    setup(props, { slots }) {
      ctx.pureContainer = props.pure
      return () => h('div', slots.default?.())
    },
  })
  for (const name of ['PageHeader', 'a-alert', 'a-button', 'a-spin', 'a-modal', 'CloudEmpty', 'AIcon', 'j-permission-button']) {
    app.component(name, { render() { return null } })
  }
  app.mount(node())
  t.after(() => { app.unmount(); delete globalThis[key]; delete globalThis.useRoute; delete globalThis.useRouter })
  await flush()
  return { ctx, host, center, visible }
}
test('运营端嵌入个人中心时四个页签均不挂载页内分组菜单', async t => {
  const { ctx } = await mount(t, { query: { tab: 'BasicInfo' }, viewProps: { 'hide-navigation': '' } })
  for (const tab of ['BasicInfo', 'PersonalToken', 'StationMessage', 'Subscribe']) {
    ctx.route.query = { tab }
    await flush()
    assert.equal(ctx.user.tabKey, tab)
    assert.equal(ctx.menuMounts, 0, tab)
  }
})
test('直接打开共享个人中心且没有框架菜单时仍有页内导航', async t => {
  const { ctx } = await mount(t, { query: { tab: 'BasicInfo' }, viewProps: {} })
  assert.equal(ctx.menuMounts, 1)
})
test('嵌入的消息中心在内容中渲染页签，且不保留空标题栏或视口高度', async t => {
  const { ctx } = await mount(t, { query: { tab: 'StationMessage' }, viewProps: { embedded: '', 'hide-navigation': '' } })
  assert.equal(ctx.pureContainer, true)
  assert.equal(ctx.fullPageMounts, 0)
  assert.equal(ctx.chromeMounts, 0)
  assert.equal(ctx.tabsMounts, 1)
})
test('独立的消息中心继续使用壳层页签与 FullPage', async t => {
  const { ctx } = await mount(t, { query: { tab: 'StationMessage' }, viewProps: {} })
  assert.equal(ctx.pureContainer, false)
  assert.equal(ctx.fullPageMounts, 1)
  assert.equal(ctx.chromeMounts, 1)
  assert.equal(ctx.tabsMounts, 1)
})
test('个人中心注册平铺菜单，框架点击与页面页签双向同步且同步未读角标', async t => {
  const { ctx, host, center } = await mount(t, { params: { tabKey: 'PersonalToken' }, unreadNoticeCount: 4 })
  assert.equal(center.hasFrameworkNavigation, true)
  assert.equal(host.grouped.value, false)
  assert.deepEqual(host.items.value.map(item => item.key), ['BasicInfo', 'PersonalToken', 'StationMessage', 'Subscribe'])
  assert.ok(host.items.value.every(item => !item.children))
  assert.equal(host.items.value.find(item => item.key === 'StationMessage')?.menuBadge?.text, '4')
  assert.equal(center.activeKey.value, 'PersonalToken')
  assert.equal(host.selectedKey.value, 'PersonalToken')
  host.select('Subscribe')
  await flush()
  assert.equal(ctx.route.query.tab, 'Subscribe')
  assert.equal(center.activeKey.value, 'Subscribe')
  center.selectContent('Security')
  await flush()
  assert.equal(host.selectedKey.value, 'BasicInfo')
})
test('离开个人中心或卸载后，不向其他页面遗留分组菜单', async t => {
  const { ctx, host, visible } = await mount(t)
  ctx.route.name = 'system/Basis'
  ctx.route.path = '/system/Basis'
  await flush()
  assert.equal(host.grouped.value, false)
  assert.deepEqual(host.items.value, [])
  visible.value = false
  await flush()
  assert.deepEqual(host.items.value, [])
})
test('现有平铺注册调用保持默认模式、原 query key 和选中行为', async t => {
  const { ctx, host, center } = await mount(t, { flat: true })
  assert.equal(host.grouped.value, false)
  assert.equal(center.activeKey.value, 'search')
  host.select('track')
  await flush()
  assert.equal(ctx.route.query.active, 'track')
  assert.equal(center.activeKey.value, 'track')
  assert.equal(ctx.route.query.tab, undefined)
})

test('四页均可从 URL 恢复，旧安全和单点登录链接不会产生隐藏选中项', async t => {
  for (const tab of ['BasicInfo', 'PersonalToken', 'StationMessage', 'Subscribe', 'Security', 'Sso']) {
    const { ctx, host, center, visible } = await mount(t, { query: { tab } })
    const expected = ['Security', 'Sso'].includes(tab) ? 'BasicInfo' : tab
    assert.equal(center.activeKey.value, expected)
    assert.equal(host.selectedKey.value, expected)
    assert.equal(ctx.route.query.tab, expected)
    visible.value = false
    await flush()
  }
})
