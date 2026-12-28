import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, textContent, walk } from './helpers/componentRuntime.mjs'

function harness(t, headerItems, appearance = 'card', items) {
  const profile = { id: 'archive-1', object: { type: 'space', id: 'S1' }, providerId: 'fire', profileKey: 'archive',
    name: 'Fire', available: true, record: { type: 'fire-archive', id: 'A1' } }
  const state = { contact: 'old', reads: 0, lists: 0, mounts: 0 }, opened = []
  let pageDirty
  const Page = vue.defineComponent({ props: ['profile', 'refreshKey'], emits: ['open', 'dirty-change'], setup(props, { emit }) {
    state.mounts++
    const value = vue.ref('')
    pageDirty = dirty => emit('dirty-change', dirty)
    vue.watch(() => props.refreshKey, () => { state.reads++; value.value = state.contact }, { immediate: true })
    return () => vue.h('button', { onClick: () => emit('open', props.profile.profile.record) }, value.value)
  } })
  const registry = vue.computed(() => new Map([['fire.archive', { id: 'fire.archive', name: () => 'Fire', component: Page,
    headerItems, businessProfile: { providerId: 'fire', profileKeys: ['archive'] } }]]))
  const stubs = {
    '../../api/object-business-profiles': { objectBusinessProfilesApi: {} },
    '../../entity-form/EntityFormExtensions.vue': { default: passthrough('form'), __esModule: true },
    '../../object-capability/useObjectPageRegistry': { useObjectPageRegistry: () => registry },
    '../ContentPanel/index.vue': { default: passthrough('panel'), __esModule: true },
    '../Form/locale': { useFormLocale: () => ({ t: key => key }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
  }
  const load = createDashboardLoader(stubs)
  stubs['../ContentPanel/index.vue'] = { default: load('components/ContentPanel/index.vue').default, __esModule: true }
  stubs['./ObjectPageHeader.vue'] = { default: load('components/ObjectPage/ObjectPageHeader.vue').default, __esModule: true }
  // Keep all three real SFCs; the loader otherwise substitutes imported Vue files.
  stubs['./ObjectPageHost.vue'] = { default: load('components/ObjectPage/ObjectPageHost.vue').default, __esModule: true }
  stubs['./ObjectBusinessProfileSection.vue'] = { default: load('components/ObjectPage/ObjectBusinessProfileSection.vue').default, __esModule: true }
  const Profiles = load('components/ObjectPage/ObjectBusinessProfiles.vue').default
  const root = vue.ref(), view = createComponentRenderer()
  const app = view.renderer.createApp({ render: () => vue.h(Profiles, { ref: root, object: profile.object, appearance,
    source: { list: async () => { state.lists++; return items ? structuredClone(items) : [structuredClone(profile)] },
      patch: async () => { throw new Error('Independent pages use domain actions') } },
    onOpen: object => opened.push(object) }) })
  for (const tag of ['a-spin', 'a-alert', 'a-button', 'a-space', 'a-empty', 'a-skeleton', 'a-flex']) app.component(tag, passthrough(tag))
  app.mount(view.root); t.after(() => app.unmount())
  return { ...view, host: root, state, opened, profile, dirty: value => pageDirty(value) }
}

test('public refresh reloads a clean independent page without changing its descriptor or remounting it', async t => {
  const h = harness(t); await flush()
  assert.match(textContent(h.root), /old/)
  h.state.contact = 'new'
  await h.host.value.refresh(); await flush()
  assert.equal(h.state.lists, 2)
  assert.equal(h.state.reads, 2)
  assert.equal(h.state.mounts, 1)
  assert.match(textContent(h.root), /new/)
})

test('explicit refresh preserves a dirty page and resumes content reload after it becomes clean', async t => {
  const h = harness(t); await flush()
  h.dirty(true); await flush()
  h.state.contact = 'new'
  await h.host.value.refresh(); await flush()
  assert.equal(h.state.lists, 2)
  assert.equal(h.state.reads, 1)
  assert.match(textContent(h.root), /old/)
  h.dirty(false); await flush()
  await h.host.value.refresh(); await flush()
  assert.equal(h.state.reads, 2)
  assert.match(textContent(h.root), /new/)
})

test('a domain page opens its original record through both profile wrappers', async t => {
  const h = harness(t); await flush()
  walk(h.root, node => node.type === 'button')[0].props.onClick()
  assert.deepEqual(h.opened, [h.profile.record])
})

test('declared navigation occupies the shared section title once and opens real object context', async t => {
  const h = harness(t, [{ id: 'open', kind: 'navigation', label: () => 'Open original', target: context => context.profile.profile.record }])
  await flush()
  const headings = walk(h.root, node => node.props.class === 'content-panel__header')
  assert.equal(headings.length, 1)
  assert.match(textContent(headings[0]), /FireOpen original/)
  assert.equal(walk(h.root, node => node.type === 'a-button' && textContent(node) === 'Open original').length, 1)
  walk(headings[0], node => node.type === 'a-button')[0].props.onClick()
  assert.deepEqual(h.opened, [h.profile.record])
})

test('continuous sections reuse the same page without an additional card surface', async t => {
  const h = harness(t, undefined, 'sections'); await flush()
  const section = walk(h.root, node => node.type === 'section' && String(node.props.class).includes('object-business-profile'))[0]
  assert.match(section.props.class, /content-panel--no-background/)
  assert.doesNotMatch(section.props.class, /content-panel--bordered/)
  assert.match(textContent(section), /old/)
  h.state.contact = 'new'; await h.host.value.refresh(); await flush()
  assert.equal(h.state.mounts, 1); assert.match(textContent(section), /new/)
})

test('renders nothing when no profiles, error, loading or applications slot exist', async t => {
  const h = harness(t, undefined, 'sections', [])
  assert.equal(walk(h.root, node => node.type === 'a-spin').length, 0)
  await flush()
  assert.equal(walk(h.root, node => node.type === 'a-empty').length, 0)
  assert.equal(walk(h.root, node => node.type === 'a-spin').length, 0)
  assert.equal(walk(h.root, node => String(node.props?.class || '').includes('object-business-profiles')).length, 0)
  assert.equal(textContent(h.root).trim(), '')
})
