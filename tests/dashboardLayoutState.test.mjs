import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, walk } from './helpers/componentRuntime.mjs'

const load = createDashboardLoader()
const { useDashboardState } = load('components/DashBoardCanvas/composables/useDashboardState.ts')
const { collectDashboardSources, loadDashboardCatalog } = load('components/DashBoardCanvas/discovery/index.ts')
const initial = () => ({ canvas: {}, components: [{ id: 'resources', type: 'resources', componentProps: { gridItem: { x: 0, y: 0, w: 12, h: 17, minW: 12, minH: 17, maxH: 100 } } }] })

const widgetEntry = (type, thumbnail, icon) => async () => ({
  Widget: { name: type, component: {}, thumbnail, icon },
  WidgetConfig: [],
  WidgetConfigProps: { type, componentProps: {} }
})

test('dashboard sources without thumbnails retain the legacy group and catalog shape', async () => {
  const groupPath = '../../../../modules/example-ui/visDashboard/Common'
  const entryId = 'example-ui/visDashboard/Common/OldWidget'
  const loader = widgetEntry('old-widget')
  const sources = collectDashboardSources({
    manifests: { [`${groupPath}/manifest.json`]: { name: 'Common' } },
    entries: { [`${groupPath}/OldWidget/index.ts`]: loader }
  })
  const group = sources.get('example-ui')['visDashboard/Common']
  assert.deepEqual(Object.keys(group).sort(), ['directory', 'entries', 'name', 'sort'])
  assert.equal(group.entries[entryId], loader)
  const { catalog, errors } = await loadDashboardCatalog(sources, { modules: ['example-ui'] })
  assert.deepEqual(errors, [])
  assert.equal(catalog.components['old-widget'].thumbnail, undefined)
})

test('dashboard discovery prefers explicit thumbnail and icon sources, then only matching directory images', async () => {
  const asyncIcon = async () => '/async-icon.svg'
  const modulePath = '../../../../modules/example-ui'
  const group = `${modulePath}/visDashboard/Chart`
  const packageGroup = `${modulePath}/packages/component/Common`
  const sources = collectDashboardSources({
    manifests: {
      [`${group}/manifest.json`]: { name: 'Chart' },
      [`${packageGroup}/manifest.json`]: { name: 'Common' },
      [`${modulePath}/visDashboard/Empty/manifest.json`]: { name: 'Empty' }
    },
    entries: {
      [`${group}/Preferred/index.ts`]: widgetEntry('preferred', ''),
      [`${group}/LineChart/index.ts`]: widgetEntry('line-chart'),
      [`${group}/Explicit/index.ts`]: widgetEntry('explicit', '/declared.webp', '/ignored-icon.svg'),
      [`${group}/StringIcon/index.ts`]: widgetEntry('string-icon', ' ', '/legacy-icon.svg'),
      [`${group}/AsyncIcon/index.ts`]: widgetEntry('async-icon', undefined, asyncIcon),
      [`${packageGroup}/FirstImage/index.ts`]: widgetEntry('first-image'),
      [`${modulePath}/visDashboard/Empty/Missing/index.ts`]: widgetEntry('missing')
    },
    thumbnails: {
      [`${group}/Preferred/thumbnail.webp`]: '/preferred.webp',
      [`${group}/Preferred/Preferred.svg`]: '/ignored-folder.svg',
      [`${group}/Preferred/a.png`]: '/ignored-first.png',
      [`${group}/LineChart/linechart.svg`]: '/line.svg',
      [`${group}/LineChart/a.png`]: '/ignored.png',
      [`${group}/Explicit/thumbnail.svg`]: '/discovered.svg',
      [`${group}/StringIcon/thumbnail.svg`]: '/ignored-icon-directory.svg',
      [`${group}/AsyncIcon/thumbnail.svg`]: '/ignored-async-directory.svg',
      [`${packageGroup}/FirstImage/z.png`]: '/last.png',
      [`${packageGroup}/FirstImage/a.jpg`]: '/first.jpg',
      [`${modulePath}/visDashboard/Empty/Other/thumbnail.svg`]: '/unrelated.svg'
    }
  })
  const groups = sources.get('example-ui')
  assert.equal(groups['visDashboard/Chart'].thumbnails['example-ui/visDashboard/Chart/Preferred'], '/preferred.webp')
  assert.equal(Object.hasOwn(groups['visDashboard/Empty'], 'thumbnails'), false)
  const { catalog, errors } = await loadDashboardCatalog(sources, { modules: ['example-ui'] })
  assert.deepEqual(errors, [])
  assert.equal(catalog.components.preferred.thumbnail, '/preferred.webp')
  assert.equal(catalog.components['line-chart'].thumbnail, '/line.svg')
  assert.equal(catalog.components.explicit.thumbnail, '/declared.webp')
  assert.equal(catalog.components['string-icon'].thumbnail, '/legacy-icon.svg')
  assert.equal(catalog.components['async-icon'].thumbnail, asyncIcon)
  assert.equal(catalog.components['first-image'].thumbnail, undefined)
  assert.equal(catalog.components.missing.thumbnail, undefined)
})

test('shared library card responds to thumbnail changes, broken images and native add events', async t => {
  const Card = createDashboardLoader({
    '@ant-design/icons-vue': { AppstoreOutlined: passthrough('fallback-icon') },
  })('components/ComponentLibrary/ComponentLibraryCard.vue').default
  let resolvePrevious
  const thumbnail = vue.shallowRef(() => new Promise(resolve => { resolvePrevious = resolve }))
  const picked = [], dragged = []
  const view = createComponentRenderer()
  const name = 'A full component name that remains available when the card title wraps'
  const app = view.renderer.createApp({
    setup: () => () => vue.h(Card, {
      name, thumbnail: thumbnail.value, clickable: true,
      onPick: event => picked.push(event),
      onDragstart: event => dragged.push(event)
    })
  })
  app.mount(view.root)
  t.after(() => app.unmount())
  const find = type => walk(view.root, node => node.type === type)[0]
  const button = find('button')
  assert.equal(button.props.title, name)
  assert.equal(button.props['aria-label'], name)
  assert.equal(button.props.type, 'button')
  const event = {}
  button.props.onClick(event)
  button.props.onDragstart(event)
  assert.deepEqual(picked, [event])
  assert.deepEqual(dragged, [event])

  thumbnail.value = async () => '/current.svg'
  await flush()
  resolvePrevious('/stale.svg')
  await flush()
  assert.equal(find('img').props.src, '/current.svg')
  find('img').props.onError({ currentTarget: { getAttribute: () => '/current.svg' } })
  await flush()
  assert.equal(find('img'), undefined)
  assert.ok(find('fallback-icon'))

  thumbnail.value = async () => { throw new Error('failed thumbnail') }
  await flush()
  assert.equal(find('img'), undefined)
  assert.ok(find('fallback-icon'))
})

test('canvas settings are shown by default and can be omitted without disabling widget editing', async t => {
  const Grid = vue.defineComponent({ props: ['widgets'], setup: (props, { slots }) => () => vue.h('grid', props.widgets.map(widget => slots.default({ id: widget.id }))) })
  const asModule = component => ({ __esModule: true, default: component })
  const Canvas = createDashboardLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'ant-design-vue': { Button: passthrough('button'), Dropdown: passthrough('dropdown'), Menu: passthrough('menu'), MenuItem: passthrough('menuitem') },
    '@ant-design/icons-vue': {},
    './components/GridCanvas.vue': asModule(Grid),
    './components/WidgetFrame.vue': asModule(passthrough('frame')),
    './components/WidgetRenderer.vue': asModule(passthrough('widget'))
  })('components/DashBoardCanvas/DashBoardCanvas.vue').default
  const documentBefore = globalThis.document
  globalThis.document = { addEventListener() {}, removeEventListener() {} }
  const view = createComponentRenderer(), show = vue.ref(undefined)
  const app = view.renderer.createApp({ setup: () => () => vue.h(Canvas, { modelValue: initial(), catalog: { groups: [], components: { resources: { configs: [] } } }, editable: true, layoutEditable: true, showSettings: show.value }) })
  app.mount(view.root)
  t.after(() => { app.unmount(); globalThis.document = documentBefore })
  const dock = () => walk(view.root, node => String(node.props.class || '').includes('dashboard-setting-dock'))
  assert.equal(dock().length, 1)
  show.value = false; await flush()
  assert.equal(dock().length, 0)
  assert.equal(walk(view.root, node => node.type === 'frame')[0].props.editable, true)
  assert.equal(walk(view.root, node => node.type === 'grid')[0].props['layout-editable'], true)
})

function harness(t, appendMissingLayoutIds) {
  const saved = new Map(), input = vue.ref(initial()), changes = []
  const oldStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) }
  const scope = vue.effectScope()
  const state = scope.run(() => useDashboardState({ value: () => input.value, catalog: () => ({ components: {}, groups: [] }), editable: () => false, layoutEditable: () => true, storageKey: () => 'node:regular', appendMissingLayoutIds: () => appendMissingLayoutIds, onChange: value => changes.push(value) }))
  t.after(() => { scope.stop(); if (oldStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldStorage })
  return { saved, input, state, changes }
}

test('personal layout stores only coordinates without changing source configuration or emitting business updates', t => {
  const { saved, input, state, changes } = harness(t)
  state.updateLayout([{ i: 'resources', x: 0, y: 5, w: 12, h: 20 }])
  assert.equal(input.value.components[0].componentProps.gridItem.y, 0)
  assert.equal(state.value.value.components[0].componentProps.gridItem.y, 5)
  assert.deepEqual(JSON.parse(saved.get('node:regular')), [{ i: 'resources', x: 0, y: 5, w: 12, h: 20 }])
  assert.deepEqual(changes, [])
})

test('expanded content respects new minimum size while collapse restores the saved personal size', async t => {
  const { input, state } = harness(t)
  state.updateLayout([{ i: 'resources', x: 0, y: 5, w: 12, h: 20 }])
  input.value = { ...initial(), components: [{ ...initial().components[0], componentProps: { gridItem: { x: 0, y: 0, w: 12, h: 48, minW: 12, minH: 48, maxH: 100 } } }] }
  await vue.nextTick()
  assert.equal(state.value.value.components[0].componentProps.gridItem.h, 48)
  assert.equal(state.value.value.components[0].componentProps.gridItem.y, 5)
  input.value = initial()
  await vue.nextTick()
  assert.equal(state.value.value.components[0].componentProps.gridItem.h, 20)
})

test('an explicitly appendable widget preserves saved coordinates, lands below them and can save its own position', async t => {
  const { saved, input, state, changes } = harness(t, ['metrics'])
  const key = 'node:regular'
  const original = { i: 'resources', x: 0, y: 19, w: 12, h: 22 }
  const small = { i: 'small', x: 6, y: 1, w: 4, h: 6 }
  const metrics = { id: 'metrics', type: 'metrics', componentProps: { gridItem: { x: 0, y: 25, w: 12, h: 10 } } }
  saved.set(key, JSON.stringify([original, small]))
  input.value = { ...initial(), components: [...initial().components,
    { id: 'small', type: 'small', componentProps: { gridItem: { x: 3, y: 0, w: 6, h: 5 } } }, metrics] }
  await vue.nextTick()
  const coordinates = () => state.value.value.components.map(({ id, componentProps: { gridItem: { x, y, w, h } } }) => ({ i: id, x, y, w, h }))
  assert.deepEqual(coordinates(), [original, small, { i: 'metrics', x: 0, y: 41, w: 12, h: 10 }])
  assert.deepEqual(JSON.parse(saved.get(key)), [original, small], 'mounting the revised dashboard does not overwrite storage')

  const moved = { i: 'metrics', x: 1, y: 9, w: 8, h: 9 }
  state.updateLayout([original, small, moved])
  assert.deepEqual(JSON.parse(saved.get(key)), [original, small, moved])
  input.value = { ...input.value, canvas: { backgroundColor: 'transparent' } }
  await vue.nextTick()
  assert.deepEqual(coordinates(), [original, small, moved], 'a saved metric is not appended again')
  assert.deepEqual(changes, [], 'personal coordinates do not edit the underlying dashboard')
})

test('any unapproved layout mismatch still follows the existing invalidation rule', async t => {
  const { saved, input, state } = harness(t, ['metrics'])
  saved.set('node:regular', JSON.stringify([{ i: 'resources', x: 0, y: 4, w: 12, h: 17 }]))
  input.value = { ...initial(), components: [...initial().components, { id: 'other', type: 'other', componentProps: {} }] }
  await vue.nextTick()
  assert.equal(saved.has('node:regular'), false)
  assert.equal(state.value.value.components[0].componentProps.gridItem.y, 0)
})

test('a saved render-only widget stays in the layout and cannot be added by click or drop', t => {
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const changes = []
  const state = scope.run(() => useDashboardState({
    value: initial,
    catalog: () => ({
      groups: [],
      components: { resources: { addable: false, defaultConfig: { type: 'resources', componentProps: {} } } },
    }),
    editable: () => true,
    layoutEditable: () => true,
    onChange: value => changes.push(value),
  }))
  state.addWidget('resources')
  state.addWidget('resources', { x: 0, y: 0 }, [{ i: 'resources', x: 0, y: 5, w: 12, h: 17 }])
  assert.deepEqual(state.value.value, initial())
  assert.deepEqual(changes, [])
})

for (const direct of [false, true]) test(`the configuration drawer supplies saved values to ${direct ? 'direct' : 'collapsed'} business forms`, async t => {
  const received = []
  const form = vue.defineComponent({
    props: ['configData'],
    emits: ['change'],
    setup(props, { emit }) {
      return () => {
        const title = props.configData.componentProps.resources.title
        received.push(title)
        return vue.h('legacy-form', { onClick: () => emit('change', { title: 'Edited' }, 'resources') })
      }
    }
  })
  const Drawer = createDashboardLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../styles/config.less': {},
    'ant-design-vue': {
      Alert: passthrough('alert'), Button: passthrough('button'), Collapse: passthrough('collapse'),
      CollapsePanel: passthrough('collapse-panel'), Tabs: passthrough('tabs'), TabPane: passthrough('tab')
    }
  })('components/DashBoardCanvas/components/ConfigDrawer.vue').default
  const { root, renderer } = createComponentRenderer()
  const widget = { ...initial().components[0], componentProps: { resources: { title: 'Saved' } } }
  const definition = { defaultConfig: {}, configs: [{ name: 'resources', component: form, direct }] }
  const app = renderer.createApp({ render: () => vue.h(Drawer, { widget, definition }) })
  app.mount(root)
  t.after(() => app.unmount())
  assert.deepEqual(received, ['Saved'])
  walk(root, node => node.type === 'legacy-form')[0].props.onClick()
  await flush()
  assert.equal(received.at(-1), 'Edited')
  assert.equal(widget.componentProps.resources.title, 'Saved')
})

test('canvas keeps the default renderer and custom slot alive when only layout changes', async () => {
  for (const custom of [false, true]) {
    const counts = { mounts: 0, disposals: 0 }
    const Consumer = vue.defineComponent({ setup() { counts.mounts++; vue.onScopeDispose(() => counts.disposals++); return () => vue.h('live-widget') } })
    const Grid = vue.defineComponent({ props: ['widgets'], setup: (props, { slots }) => () => vue.h('grid', props.widgets.map(widget => slots.default({ id: widget.id }))) })
    const asModule = component => ({ default: component, __esModule: true })
    const Canvas = createDashboardLoader({
      'vue-i18n': { useI18n: () => ({ t: key => key }) },
      'ant-design-vue': {}, '@ant-design/icons-vue': {},
      './components/GridCanvas.vue': asModule(Grid),
      './components/WidgetFrame.vue': asModule(passthrough('frame')),
      './components/WidgetRenderer.vue': asModule(Consumer),
    })('components/DashBoardCanvas/DashBoardCanvas.vue').default
    const documentBefore = globalThis.document
    globalThis.document = { addEventListener() {}, removeEventListener() {} }
    const renderer = vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
    const model = vue.ref(initial()), catalog = { groups: [], components: { resources: { component: Consumer, configs: [], defaultConfig: {} } } }
    const app = renderer.createApp({ setup: () => () => vue.h(Canvas, { modelValue: model.value, catalog, editable: false, layoutEditable: true }, custom ? { widget: () => vue.h(Consumer) } : {}) })
    try {
      app.mount({})
      assert.equal(counts.mounts, 1)
      model.value.components[0].componentProps.gridItem.y = 5
      await vue.nextTick()
      assert.equal(counts.mounts, 1)
      assert.equal(counts.disposals, 0)
    } finally { app.unmount(); if (documentBefore === undefined) delete globalThis.document; else globalThis.document = documentBefore }
    assert.equal(counts.disposals, 1)
  }
})
