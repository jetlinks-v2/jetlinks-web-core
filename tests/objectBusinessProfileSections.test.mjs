import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, walk, textContent } from './helpers/componentRuntime.mjs'

const profile = () => ({ id: 'application', object: { type: 'space', id: 'community' }, providerId: 'object-type-bindings', profileKey: 'property', name: 'Property', available: true,
  typeBinding: { businessTypeId: 'property', revision: 1, modelRevision: 1, properties: [{ id: 'customFields.contact.name', name: 'Contact', valueType: { type: 'string' } }],
  values: {}, writeFields: ['customFields.contact.name'] } })

function harness(t, initial = profile()) {
  const registry = vue.ref(new Map()), entry = vue.ref(initial), dirty = [], calls = []
  let form, modulePage
  const Form = vue.defineComponent({ props: { showActions: Boolean, hideSingleSectionTitle: Boolean, fieldLayout: String, submit: Function }, setup(props, { expose, emit }) {
    form = { props, dirty: value => emit('dirty-change', value) }
    expose({ saving: false, save: () => calls.push('save'), restore: () => { calls.push('restore'); emit('dirty-change', false) } })
    return () => vue.h('p', 'Fields')
  } })
  const Page = vue.defineComponent({ props: ['pageRef', 'profile', 'active'], setup(props, { expose, emit }) {
    modulePage = { props, dirty: value => emit('dirty-change', value), allow: true }
    expose({ beforeLeave: () => modulePage.allow })
    return () => vue.h('p', 'Module content')
  } })
  const Section = createDashboardLoader({
    '../../entity-form/EntityFormExtensions.vue': { default: Form, __esModule: true }, './ObjectPageHost.vue': { default: Page, __esModule: true },
    '../../object-capability/useObjectPageRegistry': { useObjectPageRegistry: () => vue.computed(() => registry.value) },
    '../ContentPanel/index.vue': { default: passthrough('panel'), __esModule: true },
    '../Form/locale': { useFormLocale: () => ({ t: key => key }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
  })('components/ObjectPage/ObjectBusinessProfileSection.vue').default
  const view = createComponentRenderer(), section = vue.ref()
  const app = view.renderer.createApp({ render: () => vue.h(Section, { ref: section, profile: entry.value,
    submit: async (owner, patch) => { calls.push([owner, patch]); return { revision: owner.typeBinding.revision + 1, values: patch } },
    onDirty: value => dirty.push(value) }) })
  for (const name of ['a-alert', 'a-button', 'a-space']) app.component(name, passthrough(name))
  app.mount(view.root); t.after(() => app.unmount())
  return { ...view, registry, entry, dirty, calls, section, form: () => form, page: () => modulePage }
}

test('one business heading and local dirty actions use the shared form session', async t => {
  const h = harness(t)
  assert.equal(walk(h.root, node => node.type === 'h3').length, 1)
  assert.equal(h.form().props.showActions, false)
  assert.equal(h.form().props.hideSingleSectionTitle, true)
  assert.equal(h.form().props.fieldLayout, 'inline')
  assert.equal(walk(h.root, node => node.type === 'a-button').length, 0)
  h.form().dirty(true); await flush()
  const buttons = walk(h.root, node => node.type === 'a-button')
  assert.equal(buttons.length, 2)
  buttons.find(button => textContent(button) === 'save').props.onClick(); assert.deepEqual(h.calls, ['save'])
  buttons.find(button => textContent(button) === 'cancel').props.onClick(); await flush()
  assert.equal(walk(h.root, node => node.type === 'a-button').length, 0)
  assert.deepEqual(h.dirty, [true, false])
})

test('empty schemas do not create empty panels; unavailable sources remain visible', async t => {
  const h = harness(t, { ...profile(), typeBinding: { ...profile().typeBinding, properties: [], writeFields: [] } })
  assert.equal(walk(h.root, node => node.type === 'panel').length, 0)
  h.entry.value = { ...h.entry.value, available: false }; await flush()
  assert.equal(walk(h.root, node => node.type === 'a-alert').length, 1)
})

test('module content preserves the application identity, save boundary and leave veto', async t => {
  const h = harness(t)
  h.registry.value = new Map([['property.profile', { id: 'property.profile', name: () => 'Property', businessProfile: { providerId: 'object-type-bindings', profileKeys: ['property'] },
    businessTypes: ['property'], component: {} }]])
  await flush()
  assert.equal(h.page().props.pageRef, 'property.profile')
  assert.equal(h.page().props.profile.profile.id, 'application')
  await h.page().props.profile.save({ customFields: { contact: { name: 'Owner' } } })
  assert.equal(h.calls[0][0].id, 'application')
  h.page().dirty(true); h.page().allow = false; await flush()
  assert.deepEqual(h.dirty, [true])
  assert.equal(await h.section.value.beforeLeave(), false)
  h.registry.value = new Map(); await flush()
  assert.equal(h.page().props.pageRef, 'property.profile')
})

test('late module registration does not replace a generic form draft', async t => {
  const h = harness(t); h.form().dirty(true); await flush()
  h.registry.value = new Map([['property.profile', { id: 'property.profile', businessProfile: { providerId: 'object-type-bindings', profileKeys: ['property'] }, businessTypes: ['property'] }]])
  await flush()
  assert.equal(h.page(), undefined)
  assert.match(textContent(h.root), /Fields/)
  h.form().dirty(false); await flush()
  assert.equal(h.page().props.pageRef, 'property.profile')
})

test('late matching pages report conflict instead of retaining the first registration', async t => {
  const h = harness(t)
  const page = id => ({ id, name: () => id, businessProfile: { providerId: 'object-type-bindings', profileKeys: ['property'] }, businessTypes: ['property'], component: {} })
  h.registry.value = new Map([['first', page('first')]]); await flush()
  assert.equal(h.page().props.pageRef, 'first')
  h.registry.value = new Map([['first', page('first')], ['second', page('second')]]); await flush()
  assert.equal(walk(h.root, node => node.type === 'a-alert').length, 1)
  assert.match(textContent(h.root), /Fields/)
})

test('a conflicting registration preserves an active draft and blocks its save callback', async t => {
  const h = harness(t)
  const page = id => ({ id, name: () => id, businessProfile: { providerId: 'object-type-bindings', profileKeys: ['property'] }, businessTypes: ['property'], component: {} })
  h.registry.value = new Map([['first', page('first')]]); await flush()
  h.page().dirty(true); await flush()
  const active = h.page()
  h.registry.value = new Map([['first', page('first')], ['second', page('second')]]); await flush()
  assert.equal(h.page(), active)
  assert.equal(active.props.active, false)
  assert.equal(walk(h.root, node => node.type === 'a-alert').length, 1)
  await assert.rejects(active.props.profile.save({}), /conflict/)
  assert.deepEqual(h.calls, [])
  active.dirty(false); await flush()
  assert.match(textContent(h.root), /Fields/)
})

test('independent records require a matching page and expose no type application save', async t => {
  const h = harness(t, { id: 'record', object: profile().object, providerId: 'fire', profileKey: 'archive',
    name: 'Fire archive', available: true, record: { type: 'fire-archive', id: 'record' } })
  assert.equal(h.form(), undefined)
  assert.equal(walk(h.root, node => node.type === 'a-alert').length, 1)
  h.registry.value = new Map([['fire.archive', { id: 'fire.archive',
    businessProfile: { providerId: 'fire', profileKeys: ['archive'] }, component: {} }]])
  await flush()
  assert.equal(h.page().props.profile.profile.record.id, 'record')
  assert.equal(h.page().props.profile.save, undefined)
  assert.deepEqual(h.calls, [])
})

test('accepted entity values map back to the original opaque form keys', async t => {
  const h = harness(t)
  const result = await h.form().props.submit({ customFields: { contact: { name: 'canonical' } } })
  assert.deepEqual(result.values, { [JSON.stringify([JSON.stringify(['space', 'community', 'object-type-bindings', 'application']), 'customFields.contact.name'])]: 'canonical' })
})
