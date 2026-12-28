import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as vue from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentLoader, createComponentRenderer, flush, walk, textContent } from './helpers/componentRuntime.mjs'

const core = resolve(import.meta.dirname, '..')

test('preview registrations merge and conflicting owners are disabled independently', () => {
  const { objectPresentationRegistry, objectPresentation } = createDashboardLoader()('object-capability/presentations.ts')
  const first = { component: { name: 'first' } }
  const second = { component: { name: 'second' } }
  const merged = objectPresentation('device', objectPresentationRegistry([
    { typeId: 'device', fields: [], preview: first },
    { typeId: 'device', fields: [{ key: 'status' }], preview: undefined },
  ]))
  assert.equal(merged.preview, first)
  for (const entries of [
    [{ typeId: 'device', fields: [], preview: first }, { typeId: 'device', fields: [], preview: second }],
    [{ typeId: 'device', fields: [], preview: second }, { typeId: 'device', fields: [], preview: first }],
  ]) {
    assert.equal(objectPresentation('device', objectPresentationRegistry(entries))?.preview, undefined)
  }
  const scoped = objectPresentation('device', objectPresentationRegistry([
    { typeId: 'device', fields: [], preview: first },
    { typeId: 'device', businessTypes: ['facility-fire'], fields: [], preview: second },
  ], 'facility-fire'))
  assert.equal(scoped.preview, second)
})

test('ObjectPreview resolves a registered component and aborts the previous object lifecycle', async t => {
  const modules = new Map()
  const listeners = new Set()
  const moduleRegistry = {
    getAllModules: () => modules,
    onChange(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../utils/module-registry-state': { moduleRegistry },
  })
  const Preview = load('components/ObjectPreview/ObjectPreview.vue').default
  const signals = []
  const child = vue.defineComponent({
    props: { object: Object, signal: Object, projectId: String },
    setup(props) {
      signals.push(props.signal)
      return () => vue.h('p', { class: 'preview-probe' }, `resolved:${props.object.id}`)
    },
  })
  modules.set('probe', { objectPresentations: { device: { typeId: 'device', fields: [], preview: { component: child } } } })
  const view = createComponentRenderer()
  const props = vue.reactive({ object: { type: 'device', id: 'one', name: 'One' }, projectId: 'project' })
  const app = view.renderer.createApp({ setup: () => () => vue.h(Preview, props) })
  app.mount(view.root)
  t.after(() => app.unmount())
  await flush(); await flush()
  assert.match(textContent(view.root), /resolved:one/)
  assert.equal(signals.length, 1)
  const previous = signals[0]
  props.object = { type: 'device', id: 'two', name: 'Two' }
  await flush(); await flush()
  assert.equal(previous.aborted, true)
  assert.equal(signals.at(-1).aborted, false)
  assert.match(textContent(view.root), /resolved:two/)
  app.unmount()
  assert.equal(signals.at(-1).aborted, true)
})

test('ObjectPreview renders the basic fallback and invokes an explicit open handler', async t => {
  const modules = new Map()
  const openCalls = []
  const moduleRegistry = { getAllModules: () => modules, onChange: () => () => {} }
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../utils/module-registry-state': { moduleRegistry },
  })
  const Preview = load('components/ObjectPreview/ObjectPreview.vue').default
  modules.set('probe', { objectPresentations: { facility: { typeId: 'facility', fields: [], open: object => openCalls.push(object) } } })
  const view = createComponentRenderer()
  const app = view.renderer.createApp({ setup: () => () => vue.h(Preview, { object: { type: 'facility', id: 'F-1' } }) })
  app.mount(view.root)
  t.after(() => app.unmount())
  await flush()
  assert.match(textContent(view.root), /F-1/)
  assert.match(textContent(view.root), /type/)
  const open = walk(view.root, node => node.type === 'button' && node.props?.onClick)[0]
  assert.ok(open)
  open.props.onClick()
  assert.deepEqual(openCalls, [{ type: 'facility', id: 'F-1' }])
})

test('ObjectPreview resolves facility previews for classified managed objects only when a business type is present', async t => {
  const modules = new Map()
  const moduleRegistry = { getAllModules: () => modules, onChange: () => () => {} }
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../utils/module-registry-state': { moduleRegistry },
  })
  const Preview = load('components/ObjectPreview/ObjectPreview.vue').default
  const seen = []
  const child = vue.defineComponent({
    props: { object: Object, signal: Object, projectId: String },
    setup(props) {
      seen.push(props.object.type)
      return () => vue.h('p', { class: 'preview-probe' }, 'facility-preview')
    },
  })
  modules.set('facility', { objectPresentations: { facility: { typeId: 'facility', fields: [], preview: { component: child } } } })
  const view = createComponentRenderer()
  const props = vue.reactive({ object: { type: 'managed-object', id: 'M-1', name: 'Archive' }, businessTypeId: 'facility-fire' })
  const app = view.renderer.createApp({ setup: () => () => vue.h(Preview, props) })
  app.mount(view.root)
  t.after(() => app.unmount())
  await flush(); await flush()
  assert.match(textContent(view.root), /facility-preview/)
  assert.deepEqual(seen, ['managed-object'])

  props.businessTypeId = undefined
  await flush(); await flush()
  assert.doesNotMatch(textContent(view.root), /facility-preview/)
})

test('preview popover placement flips and clamps within the host bounds', () => {
  const { resolveObjectPreviewPosition, resolveObjectPreviewPlacement } = createDashboardLoader()('components/ObjectPreview/position.ts')
  assert.deepEqual(resolveObjectPreviewPosition({ x: 100, y: 100 }, { width: 120, height: 80 }, { width: 500, height: 400 }), { x: 112, y: 112 })
  assert.deepEqual(resolveObjectPreviewPosition({ x: 490, y: 390 }, { width: 120, height: 80 }, { width: 500, height: 400 }), { x: 358, y: 298 })
  assert.deepEqual(resolveObjectPreviewPosition({ x: 4, y: 4 }, { width: 300, height: 240 }, { width: 320, height: 260 }), { x: 12, y: 12 })

  // Lower-half anchor with a short loading card reserves full preview height so it opens above immediately instead of flipping after load.
  const initial = resolveObjectPreviewPlacement(
    { x: 240, y: 630 },
    { width: 320, height: 90 },
    { width: 1000, height: 760 },
    12,
    12,
    { reserveHeight: 320 },
  )
  assert.equal(initial.vertical, 'above')
  assert.equal(initial.y, 630 - 12 - 90)
  const loaded = resolveObjectPreviewPlacement(
    { x: 240, y: 630 },
    { width: 320, height: 220 },
    { width: 1000, height: 760 },
    12,
    12,
    { preferredVertical: initial.vertical, reserveHeight: 320 },
  )
  assert.equal(loaded.vertical, 'above')
  assert.equal(loaded.y, 630 - 12 - 220)

  // Mid-screen anchor that opened below stays below and gently clamps rather than jumping over the marker when tall content loads.
  const midInitial = resolveObjectPreviewPlacement(
    { x: 240, y: 380 },
    { width: 320, height: 90 },
    { width: 1000, height: 760 },
    12,
    12,
    { reserveHeight: 320 },
  )
  assert.equal(midInitial.vertical, 'below')
  const midTall = resolveObjectPreviewPlacement(
    { x: 240, y: 380 },
    { width: 320, height: 380 },
    { width: 1000, height: 760 },
    12,
    12,
    { preferredVertical: midInitial.vertical, reserveHeight: 320 },
  )
  assert.equal(midTall.vertical, 'below')
  assert.equal(midTall.y, 760 - 380 - 12)
})

test('preview popover owns dismissal and canvas propagation boundaries', () => {
  const source = readFileSync(resolve(core, 'src/components/ObjectPreview/ObjectPreviewPopover.vue'), 'utf8')
  assert.match(source, /document\.addEventListener\('keydown', closeOnEscape\)/)
  assert.match(source, /document\.addEventListener\('pointerdown', onOutsidePointerDown, true\)/)
  assert.match(source, /document\.addEventListener\('click', closeOnOutside\)/)
  assert.match(source, /justify-content:space-between/)
  assert.match(source, /@pointerdown\.stop/)
  assert.match(source, /@mousedown\.stop/)
  assert.match(source, /@wheel\.stop/)
  assert.match(source, /@click\.stop/)
  assert.match(source, /display:flex; flex-direction:column/)
  assert.match(source, /min-height:0; flex:1 1 auto; padding:12px; overflow:auto/)
})
