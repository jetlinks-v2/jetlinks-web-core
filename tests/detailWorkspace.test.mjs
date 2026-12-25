import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { buildSync } from 'esbuild'
import { compileScript, compileTemplate, parse } from 'vue/compiler-sfc'
import { createSSRApp, defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { scan } from '../scripts/components/graph.mjs'
import { boundaries } from '../scripts/components/boundaries.mjs'
import { createComponentLoader, createComponentRenderer, flush, textContent, walk } from './helpers/componentRuntime.mjs'

const root = path.resolve(import.meta.dirname, '..')
const require = createRequire(import.meta.url)

function loadTs(relPath, mocks = {}) {
  const output = buildSync({
    entryPoints: [path.resolve(root, relPath)],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    external: ['vue', 'vue-i18n', 'vue-router', 'ant-design-vue', 'lodash-es', ...Object.keys(mocks)],
  })
  const mod = { exports: {} }
  const customRequire = (id) => {
    if (id in mocks) return mocks[id]
    return require(id)
  }
  new Function('module', 'exports', 'require', output.outputFiles[0].text)(mod, mod.exports, customRequire)
  return mod.exports
}

test('DetailWorkspace, DetailWorkspaceSkeleton, DetailActionMenu & DetailTabErrorFallback compile cleanly as SFCs and pass layer boundaries', () => {
  const files = [
    'src/components/PageRouteSkeleton/DetailSkeleton.vue',
    'src/components/PageRouteSkeleton/index.vue',
    'src/components/business/DetailWorkspace/DetailWorkspace.vue',
    'src/components/business/DetailWorkspace/DetailActionMenu.vue',
    'src/components/business/DetailWorkspace/DetailTabErrorFallback.vue',
  ]
  for (const rel of files) {
    const full = path.resolve(root, rel)
    const source = readFileSync(full, 'utf8')
    const lineCount = source.split('\n').length
    assert.ok(lineCount <= 300, `${rel} exceeds 300 lines (${lineCount})`)
    const { descriptor, errors } = parse(source, { filename: full })
    assert.deepEqual(errors, [], `SFC parse errors in ${rel}`)
    if (descriptor.script || descriptor.scriptSetup) {
      compileScript(descriptor, { id: rel })
    }
    if (descriptor.template) {
      const tpl = compileTemplate({ source: descriptor.template.content, filename: full, id: rel })
      assert.deepEqual(tpl.errors, [], `Template compile errors in ${rel}`)
    }
  }

  const state = scan('jetlinks-web-core')
  boundaries(state)
  const detailIssues = state.issues.filter(issue => /DetailWorkspace|DetailSkeleton|DetailActionMenu|DetailTabErrorFallback|PageRouteSkeleton/.test(issue))
  assert.deepEqual(detailIssues, [], `Layer boundary issues: ${detailIssues.join('; ')}`)
})

test('useDetailLeaveGuard registers guards, halts on false, and auto-unregisters on scope dispose', async () => {
  const { provideDetailLeaveGuard, useRegisterDetailLeaveGuard } = loadTs(
    'src/components/business/DetailWorkspace/useDetailLeaveGuard.ts',
  )

  let providedCtx = null
  const calls = []
  let allowFirst = false

  const Child = defineComponent({
    setup() {
      useRegisterDetailLeaveGuard(async () => {
        calls.push('child-1')
        return allowFirst
      })
      return () => h('div', 'child')
    },
  })

  const showChild = ref(true)
  const Parent = defineComponent({
    setup() {
      providedCtx = provideDetailLeaveGuard()
      return () => (showChild.value ? h(Child) : h('div', 'empty'))
    },
  })

  const html = await renderToString(createSSRApp(Parent))
  assert.match(html, /child/)
  assert.ok(providedCtx)
  assert.equal(await providedCtx.confirmLeave(), false)
  assert.deepEqual(calls, ['child-1'])

  allowFirst = true
  assert.equal(await providedCtx.confirmLeave(), true)

  const scope = effectScope()
  const manualCalls = []
  const unregister = providedCtx.register(() => {
    manualCalls.push('manual')
    return false
  })
  assert.equal(await providedCtx.confirmLeave(), false)
  assert.deepEqual(manualCalls, ['manual'])
  unregister()
  assert.equal(await providedCtx.confirmLeave(), true)

  // 前序异步守卫等待期间若后序守卫已注销，不应再调用已注销守卫。
  const asyncCalls = []
  let unregisterSecond = () => {}
  const firstPending = Promise.withResolvers()
  const unregisterFirst = providedCtx.register(async () => {
    asyncCalls.push('first')
    await firstPending.promise
    return true
  })
  unregisterSecond = providedCtx.register(() => {
    asyncCalls.push('second')
    return false
  })
  const pendingLeave = providedCtx.confirmLeave()
  unregisterSecond()
  firstPending.resolve()
  assert.equal(await pendingLeave, true)
  assert.deepEqual(asyncCalls, ['first'])
  unregisterFirst()
  scope.stop()
})

test('createDetailAsyncTab renders error fallback on initial failure and recovers after retry', async (t) => {
  const StubSkeleton = defineComponent({ name: 'StubSkeleton', render: () => h('div', { class: 'stub-skeleton' }, 'loading') })
  const retryFns = []
  const StubError = defineComponent({
    name: 'StubError',
    props: { message: String, onRetry: Function },
    setup(props) {
      if (props.onRetry) retryFns.push(props.onRetry)
      return () => h('div', { class: 'stub-error' }, props.message || 'err')
    },
  })

  const { createDetailAsyncTab } = loadTs(
    'src/components/business/DetailWorkspace/createDetailAsyncTab.ts',
    {
      '../../PageRouteSkeleton/DetailSkeleton.vue': StubSkeleton,
      './DetailTabErrorFallback.vue': StubError,
    },
  )

  let attempt = 0
  const AsyncHost = createDetailAsyncTab(async () => {
    attempt += 1
    if (attempt === 1) throw new Error('chunk failed')
    return defineComponent({ render: () => h('div', { class: 'recovered-tab' }, 'recovered-tab') })
  }, { errorMessage: 'custom-error' })

  const view = createComponentRenderer()
  const app = view.renderer.createApp(AsyncHost)
  app.mount(view.root)
  t.after(() => app.unmount())

  await flush()
  assert.equal(attempt, 1)
  assert.equal(retryFns.length, 1)
  assert.match(textContent(view.root), /custom-error/)

  retryFns[0]()
  await flush()
  assert.equal(attempt, 2)
  assert.match(textContent(view.root), /recovered-tab/)
})

test('DetailWorkspace fires leave guard once for route-driven tab/back navigation and blocks re-entry', async (t) => {
  const routeLeaveGuards = []
  const routeUpdateGuards = []
  const SlantedTabsStub = defineComponent({
    props: { activeKey: String, options: Array },
    emits: ['change'],
    setup(props, { emit }) {
      return () => h('div', { class: 'tabs' }, (props.options || []).map(option =>
        h('button', { 'data-tab': option.key, onClick: () => emit('change', option.key) }, option.label),
      ))
    },
  })
  const PageBackStub = defineComponent({
    props: { label: String },
    emits: ['back'],
    setup(props, { emit }) {
      return () => h('button', { 'data-back': 'true', onClick: () => emit('back') }, props.label)
    },
  })
  const PassStub = defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) })

  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'vue-router': {
      onBeforeRouteLeave: fn => routeLeaveGuards.push(fn),
      onBeforeRouteUpdate: fn => routeUpdateGuards.push(fn),
    },
    '../../../layout/FullPage.vue': { __esModule: true, default: PassStub },
    '../../base/Icon': { __esModule: true, default: defineComponent({ render: () => h('i') }) },
    '../../CloudEmpty/index.vue': { __esModule: true, default: PassStub },
    '../../PageBack/index.vue': { __esModule: true, default: PageBackStub },
    '../../PageChrome/index.vue': { __esModule: true, default: PassStub },
    '../../PageRouteSkeleton/DetailSkeleton.vue': { __esModule: true, default: PassStub },
    '../../SlantedTabs/index.vue': { __esModule: true, default: SlantedTabsStub },
  })

  const DetailWorkspace = load('components/business/DetailWorkspace/DetailWorkspace.vue').default
  const { useRegisterDetailLeaveGuard } = load('components/business/DetailWorkspace/useDetailLeaveGuard.ts')

  const pendingConfirm = ref(null)
  let confirmCalls = 0
  const activeTab = ref('overview')
  const tabEvents = []
  const backEvents = []

  const allowLeave = ref(true)
  const routeUpdateKeys = ref(['tab', 'sub', 'section'])
  const guardRouteLeave = ref(true)

  const DirtyChild = defineComponent({
    setup() {
      useRegisterDetailLeaveGuard(() => {
        confirmCalls += 1
        if (pendingConfirm.value) return pendingConfirm.value.promise
        return allowLeave.value
      })
      return () => h('div', 'dirty-child')
    },
  })

  const Host = defineComponent({
    setup() {
      return () => h(DetailWorkspace, {
        status: 'ready',
        backLabel: 'Back',
        activeTab: activeTab.value,
        guardRouteLeave: guardRouteLeave.value,
        routeUpdateKeys: routeUpdateKeys.value,
        tabs: [
          { key: 'overview', label: 'Overview' },
          { key: 'access', label: 'Access' },
        ],
        onTabChange: async (key) => {
          tabEvents.push(key)
          if (!guardRouteLeave.value) {
            activeTab.value = key
            return
          }
          // 模拟异步预检后再执行路由切换，确认不会双弹窗。
          await new Promise(resolve => setTimeout(resolve, 10))
          const allowed = await routeUpdateGuards[0]({ path: '/d/1', query: { tab: key } }, { path: '/d/1', query: { tab: activeTab.value } })
          if (allowed) activeTab.value = key
        },
        onBack: async () => {
          backEvents.push('back')
          if (!guardRouteLeave.value) return
          const allowed = await routeLeaveGuards[0]()
          if (allowed) return
        },
      }, {
        default: () => h(DirtyChild),
      })
    },
  })

  const view = createComponentRenderer()
  const app = view.renderer.createApp(Host)
  app.component('a-button', defineComponent({ setup: (_, { slots }) => () => h('button', slots.default?.()) }))
  app.component('a-alert', defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) }))
  app.mount(view.root)
  t.after(() => app.unmount())
  await flush()

  // Route-driven async tab switch triggers confirmLeave exactly once via onBeforeRouteUpdate.
  const accessBtn = walk(view.root, n => n.props?.['data-tab'] === 'access')[0]
  accessBtn.props.onClick()
  await new Promise(resolve => setTimeout(resolve, 20))
  await flush()
  assert.equal(confirmCalls, 1)
  assert.deepEqual(tabEvents, ['access'])

  // Concurrent rapid click while confirmation modal is open is ignored (no stacked dialogs).
  pendingConfirm.value = Promise.withResolvers()
  const firstUpdate = routeUpdateGuards[0]({ path: '/d/1', query: { tab: 'overview' } }, { path: '/d/1', query: { tab: 'access' } })
  const secondUpdate = routeUpdateGuards[0]({ path: '/d/1', query: { tab: 'overview' } }, { path: '/d/1', query: { tab: 'access' } })
  assert.equal(confirmCalls, 2)
  assert.equal(await secondUpdate, false)
  pendingConfirm.value.resolve(true)
  assert.equal(await firstUpdate, true)
  pendingConfirm.value = null
  activeTab.value = 'overview'
  await flush()

  // Unrelated same-tick leave after tab/back click is never bypassed when guard turns dirty.
  allowLeave.value = false
  const backBtn = walk(view.root, n => n.props?.['data-back'] === 'true')[0]
  backBtn.props.onClick()
  const unrelatedLeave = await routeLeaveGuards[0]()
  assert.equal(unrelatedLeave, false)
  assert.equal(confirmCalls, 3)

  // Custom routeUpdateKeys triggers guard when matching query key changes.
  const customQueryUpdate = await routeUpdateGuards[0]({ path: '/d/1', query: { tab: 'overview', section: 'b' } }, { path: '/d/1', query: { tab: 'overview', section: 'a' } })
  assert.equal(customQueryUpdate, false)
  assert.equal(confirmCalls, 4)

  // Local-state mode (guardRouteLeave=false) guards inside handleTabChange before emitting.
  guardRouteLeave.value = false
  await nextTick()
  const blockedLocalEvents = tabEvents.length
  const blockedAccessBtn = walk(view.root, n => n.props?.['data-tab'] === 'access')[0]
  blockedAccessBtn.props.onClick()
  await flush()
  assert.equal(tabEvents.length, blockedLocalEvents)
  assert.equal(confirmCalls, 5)
  allowLeave.value = true
  blockedAccessBtn.props.onClick()
  await flush()
  assert.equal(tabEvents.length, blockedLocalEvents + 1)
  assert.equal(confirmCalls, 6)
  assert.equal(backEvents.length, 1)
})

test('DetailWorkspace leaves activeTab undefined by default so SlantedTabs supports uncontrolled mode and avoids local drift', async () => {
  const SlantedTabs = loadTs('src/components/SlantedTabs/useSlantedTabs.ts')
  const props = {
    activeKey: undefined,
    options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
    state: { loading: false },
    preserveDisabledActive: false,
    keyboard: true,
  }
  const emitted = []
  const uncontrolled = SlantedTabs.useSlantedTabs(props, (event, key) => emitted.push([event, key]))
  uncontrolled.select('b')
  assert.equal(uncontrolled.selectedKey.value, 'b')
  assert.deepEqual(emitted, [['update:activeKey', 'b'], ['change', 'b']])

  const controlledProps = { ...props, activeKey: 'a' }
  const controlled = SlantedTabs.useSlantedTabs(controlledProps, () => {})
  controlled.select('b')
  assert.equal(controlled.selectedKey.value, 'a')
  controlledProps.activeKey = undefined
  assert.equal(controlled.selectedKey.value, 'a')

  const detailSource = readFileSync(path.resolve(root, 'src/components/business/DetailWorkspace/DetailWorkspace.vue'), 'utf8')
  assert.match(detailSource, /activeTab:\s*undefined/)
  assert.match(detailSource, /activeSubTab:\s*undefined/)
})

test('DetailActionMenu closes popover before popConfirm, closes on custom slot click, and preserves disabled styling', async (t) => {
  const source = readFileSync(path.resolve(root, 'src/components/business/DetailWorkspace/DetailActionMenu.vue'), 'utf8')
  assert.match(source, /:pop-confirm-before="item\.popConfirm \? closeMenu : undefined"/)
  assert.match(source, /\.detail-action-menu__item--danger:not\(:disabled\)/)
  assert.match(source, /&:disabled\s*\{\s*color:\s*var\(--text-color-disabled\)/)

  let popoverOpen = false
  let beforeOrder = []
  const PopoverStub = defineComponent({
    props: { open: Boolean },
    emits: ['update:open'],
    setup(props, { slots, emit }) {
      return () => {
        popoverOpen = Boolean(props.open)
        return h('div', { class: 'popover-stub' }, [
          h('button', { 'data-open-popover': 'true', onClick: () => emit('update:open', true) }, 'trigger'),
          slots.content?.(),
        ])
      }
    },
  })
  const PermissionButtonStub = defineComponent({
    inheritAttrs: false,
    props: ['disabled', 'popConfirm', 'popConfirmBefore'],
    setup(props, { slots }) {
      return () => h('button', {
        'data-perm-item': 'true',
        disabled: props.disabled,
        onClick: async () => {
          if (props.disabled) return
          if (props.popConfirm) {
            await props.popConfirmBefore?.()
            await nextTick()
            beforeOrder.push(`after-before:open=${popoverOpen}`)
            await props.popConfirm.onConfirm?.()
          }
        },
      }, slots.default?.())
    },
  })

  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../../base/Icon': { __esModule: true, default: defineComponent({ render: () => h('i') }) },
    '../../PermissionButton': { __esModule: true, default: PermissionButtonStub },
  })
  const DetailActionMenu = load('components/business/DetailWorkspace/DetailActionMenu.vue').default

  let confirmed = 0
  let customClicked = 0
  const Host = defineComponent({
    setup() {
      return () => h(DetailActionMenu, {
        items: [
          {
            key: 'delete',
            label: 'Delete',
            danger: true,
            popConfirm: { title: 'Confirm?', onConfirm: () => { confirmed += 1 } },
          },
        ],
      }, {
        'before-items': () => h('button', { 'data-custom-btn': 'true', onClick: () => { customClicked += 1 } }, 'Open web'),
      })
    },
  })

  const view = createComponentRenderer()
  const app = view.renderer.createApp(Host)
  app.component('a-popover', PopoverStub)
  app.component('a-button', defineComponent({ setup: (_, { slots }) => () => h('button', slots.default?.()) }))
  app.mount(view.root)
  t.after(() => app.unmount())
  await flush()

  // Open popover, then click popConfirm item -> popover must close BEFORE confirm dialog runs.
  walk(view.root, n => n.props?.['data-open-popover'] === 'true')[0].props.onClick()
  await nextTick()
  assert.equal(popoverOpen, true)

  const deleteBtn = walk(view.root, n => n.props?.['data-perm-item'] === 'true')[0]
  await deleteBtn.props.onClick()
  await nextTick()
  assert.equal(popoverOpen, false)
  assert.equal(confirmed, 1)
  assert.deepEqual(beforeOrder, ['after-before:open=false'])

  // Re-open popover, then click custom #before-items button -> custom wrapper closes popover automatically.
  walk(view.root, n => n.props?.['data-open-popover'] === 'true')[0].props.onClick()
  await nextTick()
  assert.equal(popoverOpen, true)
  const customContainer = walk(view.root, n => n.props?.class === 'detail-action-menu__custom')[0]
  const fakeButton = {
    closest: () => ({ hasAttribute: () => false, getAttribute: () => null }),
  }
  customContainer.props.onClick({ target: fakeButton })
  await nextTick()
  assert.equal(popoverOpen, false)
  assert.equal(customClicked, 0)
})

test('DetailActionMenu reacts to dynamic #before-items slot availability without stale cache or empty dividers', async (t) => {
  const PopoverStub = defineComponent({
    props: { open: Boolean },
    setup(_, { slots }) {
      return () => h('div', { class: 'popover-stub' }, [slots.default?.(), slots.content?.()])
    },
  })
  const PermissionButtonStub = defineComponent({
    inheritAttrs: false,
    props: ['disabled'],
    setup(_, { slots }) {
      return () => h('button', slots.default?.())
    },
  })

  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../../base/Icon': { __esModule: true, default: defineComponent({ render: () => h('i') }) },
    '../../PermissionButton': { __esModule: true, default: PermissionButtonStub },
  })
  const DetailActionMenu = load('components/business/DetailWorkspace/DetailActionMenu.vue').default

  const showCustom = ref(false)
  const Host = defineComponent({
    setup() {
      return () => h(DetailActionMenu, {
        items: [{ key: 'toggle', label: 'Disable' }],
      }, showCustom.value
        ? { 'before-items': () => h('button', { 'data-web': 'true' }, 'Open web') }
        : {})
    },
  })

  const view = createComponentRenderer()
  const app = view.renderer.createApp(Host)
  app.component('a-popover', PopoverStub)
  app.component('a-button', defineComponent({ setup: (_, { slots }) => () => h('button', slots.default?.()) }))
  app.mount(view.root)
  t.after(() => app.unmount())
  await flush()

  // Initially false: no custom container or leading divider
  assert.equal(walk(view.root, n => n.props?.class === 'detail-action-menu__custom').length, 0)
  assert.equal(walk(view.root, n => n.props?.role === 'separator').length, 0)

  // Async capability becomes true: custom slot & divider appear immediately
  showCustom.value = true
  await flush()
  assert.equal(walk(view.root, n => n.props?.class === 'detail-action-menu__custom').length, 1)
  assert.equal(walk(view.root, n => n.props?.['data-web'] === 'true').length, 1)
  assert.equal(walk(view.root, n => n.props?.role === 'separator').length, 1)

  // Capability reverts to false: custom slot & divider disappear cleanly
  showCustom.value = false
  await flush()
  assert.equal(walk(view.root, n => n.props?.class === 'detail-action-menu__custom').length, 0)
  assert.equal(walk(view.root, n => n.props?.role === 'separator').length, 0)
})

test('core locale files contain complete zh/en/ja keys for DetailWorkspace and DetailActionMenu', () => {
  const required = [
    'components.DetailWorkspace.loading',
    'components.DetailWorkspace.notFoundTitle',
    'components.DetailWorkspace.notFoundDescription',
    'components.DetailWorkspace.loadFailed',
    'components.DetailWorkspace.tabLoadFailed',
    'components.DetailWorkspace.retry',
    'components.DetailWorkspace.backToList',
    'components.DetailActionMenu.manage',
  ]
  for (const lang of ['zh', 'en', 'ja']) {
    const dict = JSON.parse(readFileSync(path.resolve(root, `src/locales/lang/${lang}.json`), 'utf8'))
    for (const key of required) {
      assert.equal(typeof dict[key], 'string', `Missing ${key} in ${lang}.json`)
      assert.ok(dict[key].trim().length > 0, `Empty ${key} in ${lang}.json`)
    }
  }
})
