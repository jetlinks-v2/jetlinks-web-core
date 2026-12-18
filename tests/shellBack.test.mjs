import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { computed, effectScope, h, KeepAlive, nextTick, reactive, ref, shallowRef } from 'vue'
import { createComponentRenderer, walk } from './helpers/componentRuntime.mjs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const icon = { render: () => h('i') }
const stubs = {
  'vue-router': { useRouter: () => ({ back: () => assert.fail('unexpected router fallback') }) },
  'vue-i18n': { useI18n: () => ({ t: key => key, locale: ref('zh') }) },
  '@jetlinks-web/components': { AIcon: icon },
}
const load = createDashboardLoader(stubs)
const { provideShellBack, useShellBackDelegation } = load('layout/hooks/useShellBack.ts')
const PageBack = load('components/PageBack/index.vue').default
const { providePageChromeTarget } = load('layout/hooks/usePageChromeTarget.ts')
const PageChrome = load('components/PageChrome/index.vue').default

function mount(t, render, active) {
  const { renderer, root } = createComponentRenderer()
  let shell
  const app = renderer.createApp({
    setup() {
      if (active) shell = provideShellBack(computed(() => active.value))
      return render
    },
  })
  app.component('AButton', { setup: (_, { slots }) => () => h('button', slots.default?.()) })
  app.component('AIcon', icon)
  app.component('ATooltip', { setup: (_, { slots }) => () => h('tooltip', slots.default?.()) })
  app.component('ADropdown', { render: () => null })
  app.component('AMenu', { render: () => null })
  app.component('AMenuItem', { render: () => null })
  app.component('APopover', { render: () => null })
  app.component('ASpace', { render: () => null })
  app.mount(root)
  t.after(() => app.unmount())
  return { root, shell, find: type => walk(root, node => node.type === type) }
}

test('late disposal only removes the owning registration and labels track the current entry', () => {
  const shell = provideShellBack(computed(() => true))
  const calls = []
  const fallback = () => calls.push('fallback')
  const label = ref('  返回设备列表  ')
  const old = shell.register({ label: 'old', onBack: () => calls.push('old') })
  const current = shell.register({ label, onBack: () => calls.push('current') })
  old()
  old()
  assert.equal(shell.label.value, '返回设备列表')
  shell.triggerBack(fallback)
  const removeOverlay = shell.register({ label: '  ' })
  assert.equal(shell.label.value, undefined)
  shell.triggerBack(fallback)
  removeOverlay()
  label.value = 'Back to devices'
  assert.equal(shell.label.value, label.value)
  current()
  assert.equal(shell.label.value, undefined)
  shell.triggerBack(fallback)
  assert.deepEqual(calls, ['current', 'fallback', 'fallback'])
})

test('a standalone effect scope needs no layout or component instance', () => {
  const scope = effectScope()
  const delegated = scope.run(() => useShellBackDelegation({ onBack: assert.fail }))
  assert.equal(delegated.value, false)
  scope.stop()
})

test('PageBack works without a provider', t => {
  let calls = 0
  const { find } = mount(t, () => h(PageBack, { label: '返回', onBack: () => calls++ }))
  const [button] = find('button')
  assert.equal(button.props.class, 'page-back')
  button.props.onClick()
  assert.equal(calls, 1)
})

test('delegation empties only the back row and keeps other chrome content and attributes', async t => {
  const active = ref(false)
  const label = ref('返回列表')
  let calls = 0
  const target = shallowRef(null)
  const Surface = {
    setup() {
      providePageChromeTarget(target)
      return () => [
        h('section', { ref: target }),
        h(PageChrome, { class: 'toolbar' }, () => h(PageBack, { label: label.value, onBack: () => calls++ })),
        h(PageChrome, { flush: true }, () => h('nav', '页签')),
      ]
    },
  }
  const { find, shell } = mount(t, () => h(Surface), active)
  await nextTick()
  assert.equal(find('button')[0].props.class, 'page-back')
  find('button')[0].props.onClick()
  active.value = true
  await nextTick()
  const [toolbar, tabs] = find('div')
  assert.equal(toolbar.parent, target.value)
  assert.equal(tabs.parent, target.value)
  assert.match(toolbar.props.class, /toolbar/)
  assert.ok(toolbar.children.every(node => node.type === '#comment' || (node.type === '#text' && !node.text)))
  assert.match(tabs.props.class, /page-chrome--flush/)
  assert.equal(find('nav').length, 1)
  assert.equal(shell.label.value, label.value)
  label.value = '返回产品列表'
  await nextTick()
  assert.equal(shell.label.value, label.value)
  shell.triggerBack(assert.fail)
  assert.equal(calls, 2)
  active.value = false
  await nextTick()
  assert.equal(find('button').length, 1)
})

test('KeepAlive releases inactive handlers, restores them on activation and cleans up on unmount', async t => {
  const visible = ref(true)
  const live = ref(true)
  const calls = []
  const { shell } = mount(t, () => live.value && h(KeepAlive, null, () => visible.value
    ? h(PageBack, { label: 'cached', onBack: () => calls.push('cached') })
    : h('div')), ref(true))
  assert.equal(shell.label.value, 'cached')
  visible.value = false
  await nextTick()
  assert.equal(shell.label.value, undefined)
  shell.triggerBack(() => calls.push('fallback'))
  visible.value = true
  await nextTick()
  shell.triggerBack(assert.fail)
  live.value = false
  await nextTick()
  assert.equal(shell.label.value, undefined)
  assert.deepEqual(calls, ['fallback', 'cached'])
})

for (const name of ['DetailHeader', 'PageHeader']) {
  test(`${name} delegates only while showBack is enabled`, async t => {
    const Header = load(`components/${name}/index.vue`).default
    const showBack = ref(false)
    let calls = 0
    const { find, shell } = mount(t, () => h(Header, {
      title: '设备', showBack: showBack.value, onBack: () => calls++,
      ...(name === 'DetailHeader' ? { backTitle: '返回设备' } : {}),
    }), ref(true))
    let fallback = 0
    shell.triggerBack(() => fallback++)
    showBack.value = true
    await nextTick()
    assert.equal(find('button').length, 0)
    assert.equal(find('h1').length, 1)
    assert.equal(shell.label.value, name === 'DetailHeader' ? '返回设备' : undefined)
    shell.triggerBack(assert.fail)
    showBack.value = false
    await nextTick()
    shell.triggerBack(() => fallback++)
    assert.equal(fallback, 2)
    assert.equal(calls, 1)
  })
}

test('detail topbar renders only the breadcrumb and separates list selection from delegated back', t => {
  const Tabs = load('layout/components/project-shell/HeaderContextTabs.vue').default
  const tab = { key: '/devices', label: '设备列表' }
  const context = {
    mode: 'breadcrumb', canGoBack: true, title: '设备列表', activeTabKey: tab.key,
    tabs: [tab, { key: '/products', label: '产品列表' }],
    breadcrumbs: [
      { key: tab.key, label: tab.label, tab, current: false },
      { key: '/detail', label: '设备详情', current: true },
    ],
  }
  const calls = []
  const { find } = mount(t, () => h(Tabs, { context, onSelect: item => calls.push(item), onBack: () => calls.push('back') }))
  assert.deepEqual(find('nav').map(node => node.props['aria-label']), ['Breadcrumb'])
  assert.equal(find('li').length, 2)
  assert.equal(find('h1').length, 0)
  assert.equal(find('span').find(node => node.props['aria-current'] === 'page').props.title, '设备详情')
  const buttons = find('button')
  assert.equal(buttons.length, 2)
  assert.equal(buttons[1].props.title, tab.label)
  buttons[1].props.onClick()
  buttons[0].props.onClick()
  assert.deepEqual(calls, [tab, 'back'])
})

test('project topbar uses the delegated label and action, respects pure mode and restores its default', async t => {
  const state = reactive({ pure: false })
  const context = ref({ mode: 'title', title: '设备', tabs: [], canGoBack: true })
  const calls = []
  const project = createDashboardLoader({
    ...stubs,
    'vue-router': { ...stubs['vue-router'], useRoute: () => ({ path: '/detail' }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ $onAction() {} }) },
    '@jetlinks-web-core/utils/project-runtime': {},
    '@jetlinks-web-core/utils/project-storage': {},
    './basicLayoutContext': { useBasicLayoutControllerContext: () => ({
      state, narrow: ref(false), goBack: () => calls.push('default'),
    }) },
    './useProjectShellNavigation': { useProjectShellNavigation: () => ({ topbarContext: context }) },
    './useProjectShellTheme': { useProjectShellTheme: () => ({}) },
    './useRouteContentPanel': { useRouteContentPanel: () => ref({ enabled: false }) },
  })
  const { useProjectLayoutPage } = project('layout/hooks/useProjectLayoutPage.ts')
  const Tabs = project('layout/components/project-shell/HeaderContextTabs.vue').default
  const visible = ref(true)
  const { find } = mount(t, () => h({
    setup() {
      const page = useProjectLayoutPage()
      return () => [
        !state.pure && h(Tabs, { context: page.topbarContext.value, onBack: page.goBack }),
        visible.value && h(PageBack, { label: '返回列表', onBack: () => calls.push('custom') }),
      ]
    },
  }))
  const checkTopbar = label => {
    assert.equal(find('button').length, 1)
    assert.equal(find('button')[0].props['aria-label'], label)
    assert.equal(find('tooltip')[0].props.title, label)
    find('button')[0].props.onClick()
  }
  await nextTick()
  checkTopbar('返回列表')
  state.pure = true
  await nextTick()
  assert.equal(find('button')[0].props.class, 'page-back')
  state.pure = false
  context.value.canGoBack = false
  await nextTick()
  assert.equal(find('button')[0].props.class, 'page-back')
  context.value.canGoBack = true
  visible.value = false
  await nextTick()
  checkTopbar('projectShell.back')
  assert.deepEqual(calls, ['custom', 'default'])
})

test('chrome spacing and legacy header suppression require visible content and a project back button', () => {
  const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
  const layout = read('layout/shells/ProjectLayoutPage.less')
  assert.match(read('components/PageChrome/index.vue'), /\.page-chrome\s*\{[^}]*&:empty\s*\{\s*display: none;/)
  assert.match(read('layout/components/RouteContentSurface/index.vue'), /\.route-content-surface__chrome\s*\{[^}]*&:not\(:has\(> :not\(:empty\)\)\)\s*\{\s*display: none;/)
  assert.ok(layout.includes('.route-content-surface__chrome:has(> :not(:empty)):not(:has(> .page-chrome--flush))'))
  assert.match(read('layout/shells/ProjectLayoutPage.vue'), /'project-shell--has-topbar-back': topbarContext.canGoBack/)
  assert.match(layout, /\.project-shell--has-topbar-back :deep\(.ant-pro-page-container-wrap > .ant-page-header\)\s*\{\s*\.ant-page-header-back\s*\{\s*display: none;/)
  assert.match(layout, /&:not\(:has\(\s*\.ant-page-header-heading-title,[^)]*\.ant-page-header-footer\s*\)\)\s*\{\s*display: none;/)
})
