import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { buildSync } from 'esbuild'
import * as vue from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
const require = createRequire(import.meta.url)
function load(path) {
  const output = buildSync({ entryPoints: [resolve(import.meta.dirname, path)], bundle: true, platform: 'node', format: 'cjs',
    external: ['vue', '@jetlinks-web/vite/*'], write: false }).outputFiles[0].text
  const module = { exports: {} }
  new Function('require', 'module', 'exports', output)(require, module, module.exports)
  return module.exports
}
const { createEntityForm, bindEntityProperties, entityFieldPath, entityFormContributions } = load('../src/entity-form/model.ts')
const { fieldRendererRegistry, resolveFieldRenderer } = load('../src/field-renderers/registry.ts')
const { createMetadataForm } = load('../src/components/Form/metadata.ts')
const property = (id, type = 'string', expands = {}) => ({ id, name: id, valueType: { type }, expands })
const properties = [property('name'), property('customFields.a.shared'), property('customFields.b.shared'), property('customFields.online.limit.high', 'number', { numericRepresentation: 'decimal' })]
const bindings = bindEntityProperties(properties, 'organization')
const modules = [{ moduleId: 'first', entityFormExtensions: { profile: { point: 'entity:org:information', contractVersion: 1, source: { extensionKey: 'a' }, label: () => 'First', order: 20 } } },
  { moduleId: 'second', entityFormExtensions: { profile: { point: 'entity:org:information', contractVersion: 1, source: { extensionKey: 'b' }, label: () => 'Second', order: 10 } } }]
const options = (overrides = {}) => ({ point: 'entity:org:information', mode: 'update', bindings,
  values: { name: 'Organization', customFields: { a: { shared: 'A' }, b: { shared: 'B' }, online: { 'limit.high': '9007199254740992.123456789' } } },
  access: Object.fromEntries(bindings.map(binding => [binding.key, 'write'])), contributions: entityFormContributions(modules),
  basicLabel: 'Basic', extensionLabel: 'Additional', conflictMessage: 'conflict', message: issue => issue, ...overrides })

function host(t, mode, submit) {
  const locale = { useFormLocale: () => ({ t: key => key, text: field => field.label, label: field => field.label }) }
  const { useFormRenderer } = createDashboardLoader({ './locale': locale,
    '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => vue.computed(() => new Map()) },
  })('components/Form/useFormRenderer.ts')
  let form, renderer
  // Replace only the visual shell; use the actual Form hook and entity host for both submission paths.
  const Form = vue.defineComponent({ props: ['fields', 'layout', 'values', 'access', 'validate', 'readonly', 'submission', 'submit'],
    setup(props, { expose, emit }) {
      renderer = useFormRenderer(props, {}, { change: values => emit('change', values), saved() {}, dirty() {}, externalChange() {} })
      expose({ collect: renderer.collect, collectChanges: renderer.collectChanges })
      return () => null
    },
  })
  const Host = createDashboardLoader({ '../components/Form/FormRenderer.vue': { default: Form, __esModule: true }, '../components/Form/locale': locale })('entity-form/EntityFormExtensions.vue').default
  const items = bindEntityProperties([property('name', 'string', { required: true }), property('customFields.maintenance.report'), property('customFields.billing.contact')], 'owner')
  const app = vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
    .createApp({ setup: () => () => vue.h(Host, { ref: value => { form = value }, point: 'entity:org:information', mode,
      bindings: items, values: { name: 'Prefilled organization', customFields: { maintenance: { report: 'Initial report' }, billing: { contact: 'Do not write' } } },
      access: { [items[0].key]: 'write', [items[1].key]: 'write', [items[2].key]: 'read' }, submit,
    }) })
  app.mount({}); t.after(() => app.unmount())
  return { form, renderer, reportKey: items[1].key }
}

test('creation excludes conditional candidates while instance forms retain grants from the source', () => {
  const scoped = bindEntityProperties([properties[0],
    property('customFields.a.shared', 'string', { appliesTo: { terms: [{ column: 'region', termType: 'eq', value: 'east' }] } }),
    property('customFields.b.shared', 'string', { appliesTo: { future: true } }),
  ], 'organization')
  const create = createEntityForm(options({ bindings: scoped, mode: 'create' }))
  assert.deepEqual(create.fields.map(field => field.key), [bindings[0].key])
  assert.deepEqual(create.layout.sections.map(section => section.id), ['basic'])
  assert.deepEqual(create.toPatch({ [bindings[1].key]: 'not authorized' }), {})
  const existing = createEntityForm(options({ bindings: scoped, mode: 'update' }))
  assert.deepEqual(new Set(existing.fields.map(field => field.key)), new Set(scoped.map(item => item.key)))
})

test('entity creation collects and saves initial values while updates collect only changed fields', async t => {
  const writes = [], create = host(t, 'create', async values => writes.push(values))
  const initial = { name: 'Prefilled organization', customFields: { maintenance: { report: 'Initial report' } } }
  assert.deepEqual(create.form.collect(), initial)
  await create.renderer.save()
  assert.deepEqual(writes, [initial])
  create.renderer.session.commit(create.reportKey, 'Edited report')
  await create.renderer.save()
  assert.deepEqual(writes[1], { ...initial, customFields: { maintenance: { report: 'Edited report' } } })
  const update = host(t, 'update', async values => writes.push(values))
  assert.deepEqual(update.form.collect(), {})
  update.renderer.session.commit(update.reportKey, '')
  assert.deepEqual(update.form.collect(), { customFields: { maintenance: { report: '' } } })
  await update.renderer.save()
  assert.deepEqual(writes[2], { customFields: { maintenance: { report: '' } } })
})

test('subject and application contributions never compete for the same authorized group', () => {
  const contributions = ['subject', 'application'].map(scope => ({
    id: scope, scope, contractVersion: 1, point: 'entity:org:information', label: () => scope, source: { extensionKey: 'a' },
  }))
  for (const scope of ['subject', 'application']) {
    const form = createEntityForm(options({ bindings: [bindings[1]], contributions,
      context: { subject: { type: 'org', id: '1' }, ...(scope === 'application' ? { application: { businessTypeId: 'a' } } : {}) } }))
    assert.deepEqual(form.layout.sections.map(section => section.label), [scope])
    assert.equal(form.conflicts.length, 0)
  }
})

test('accepted canonical values remain the form baseline after saving', async t => {
  let reportKey
  const state = host(t, 'update', async () => ({ values: { [reportKey]: 'Canonical report' } }))
  reportKey = state.reportKey
  state.renderer.session.commit(reportKey, '  Canonical report  ')
  await state.renderer.save()
  assert.equal(state.renderer.session.value(reportKey), 'Canonical report')
  assert.equal(state.renderer.session.dirty.value, 0)
})

test('entity creation with untouched initial values persists through the real test-service', { skip: !process.env.TEST_SERVICE_URL }, async t => {
  const url = process.env.TEST_SERVICE_URL
  const request = async (path, method = 'GET', body) => {
    const response = await fetch(url + '/test/organizations' + path, { method,
      headers: { Authorization: 'Bearer test-admin', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    const payload = await response.json()
    assert.equal(response.status, 200, payload.message)
    return payload.result
  }
  let id
  t.after(async () => { if (id) await request('/' + id, 'DELETE') })
  const create = host(t, 'create', async values => { id = (await request('', 'POST', values)).id })
  await create.renderer.save()
  assert.ok(id, create.renderer.session.failure.value)
  const saved = await request('/' + id)
  assert.equal(saved.name, 'Prefilled organization')
  assert.equal(saved.customFields.maintenance.report, 'Initial report')
  assert.equal(saved.customFields.billing?.contact, undefined)
})

test('field editor validation follows context changes even when its value and definition are unchanged', async t => {
  const Editor = createDashboardLoader()('field-renderers/FieldRendererEditor.vue').default
  const context = vue.ref({ property: property('note'), path: ['note'], options: { allowed: true } })
  const errors = [], definition = { valueTypes: ['string'], editor: vue.defineComponent({ setup: () => () => null }),
    validate: (_value, context) => context.options.allowed ? undefined : 'blocked' }
  const app = vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
    .createApp({ setup: () => () => vue.h(Editor, { definition, context: context.value, modelValue: 'Unchanged', unavailableMessage: 'unavailable', onValidation: error => errors.push(error) }) })
  app.mount({}); t.after(() => app.unmount())
  await vue.nextTick()
  assert.equal(errors.at(-1), undefined)
  context.value.options.allowed = false
  await vue.nextTick()
  assert.equal(errors.at(-1), 'blocked')
  context.value = { ...context.value, options: { allowed: true } }
  await vue.nextTick()
  assert.equal(errors.at(-1), undefined)
})

test('one source identity and exact path retain dotted field IDs and same-name groups', () => {
  assert.deepEqual(entityFieldPath('customFields.online.limit.high'), ['customFields', 'online', 'limit.high'])
  assert.throws(() => entityFieldPath('customFields.invalid'))
  assert.notEqual(bindings[1].key, bindings[2].key)
  assert.notEqual(bindEntityProperties([properties[1]], 'another-source')[0].key, bindings[1].key)
  const form = createEntityForm(options())
  assert.equal(form.values[bindings[3].key], '9007199254740992.123456789')
  assert.deepEqual(form.toPatch({ [bindings[3].key]: '9007199254740992.123456790' }), { customFields: { online: { 'limit.high': '9007199254740992.123456790' } } })
})

test('business modules scope same-name fields by explicit application context and receive original semantics', () => {
  const property = { id: 'customFields.spec.contact', name: 'Contact', valueType: { type: 'string' }, expands: { semanticId: 'urn:test:contact' } }
  const contributions = entityFormContributions([
    { moduleId: 'property', entityFormExtensions: { data: { point: 'entity:space:information', businessTypeIds: ['property-profile'], contractVersion: 1,
      source: { extensionKey: 'spec' }, label: () => 'Property', fieldUI: { contact: { renderer: 'property/contact' } } } } },
    { moduleId: 'fire', entityFormExtensions: { data: { point: 'entity:space:information', businessTypeIds: ['fire-profile'], contractVersion: 1,
      source: { extensionKey: 'spec' }, label: () => 'Fire', fieldUI: { contact: { renderer: 'fire/contact' } } } } },
  ])
  const context = { subject: { type: 'space', id: 'S1' }, application: { id: 'application-a', businessTypeId: 'property-profile', modelRevision: 2 } }
  const form = createEntityForm(options({ point: 'entity:space:information', businessTypeId: 'property-profile', context,
    bindings: bindEntityProperties([property], 'application-a'), contributions }))
  assert.deepEqual(form.layout.sections.map(section => section.label), ['Property'])
  assert.equal(form.conflicts.length, 0)
  assert.equal(form.fields[0].renderer, 'property/contact')
  assert.equal(form.fields[0].renderContext.property.expands.semanticId, 'urn:test:contact')
  assert.deepEqual(form.fields[0].renderContext.application, context.application)
  const dynamic = createEntityForm(options({ point: 'entity:space:information', businessTypeId: 'unknown-dynamic',
    bindings: bindEntityProperties([property], 'dynamic'), contributions }))
  assert.equal(dynamic.fields.length, 1)
  assert.equal(dynamic.fields[0].renderer, undefined)
})

test('module load order never changes section order or produces duplicate fields', () => {
  const forward = createEntityForm(options())
  const backward = createEntityForm(options({ contributions: entityFormContributions([...modules].reverse()) }))
  assert.deepEqual(forward.layout, backward.layout)
  assert.deepEqual(forward.layout.sections.map(item => item.label), ['Basic', 'Second', 'First', 'Additional'])
  assert.equal(new Set(forward.layout.sections.flatMap(item => item.items.map(field => field.key))).size, properties.length)
})

test('new server fields enter their owning set without a new frontend field list', () => {
  const extended = bindEntityProperties([...properties, property('customFields.a.newField')], 'organization')
  const form = createEntityForm(options({ bindings: extended }))
  assert.equal(form.layout.sections.find(section => section.label === 'First').items.length, 2)
  const withoutUI = createEntityForm(options({ contributions: [] }))
  assert.equal(withoutUI.fields.length, properties.length)
  assert.deepEqual(withoutUI.toPatch({}), {})
})

test('duplicate group owners block only their edits without picking a last registration', () => {
  const contributions = [...entityFormContributions(modules), { ...entityFormContributions(modules)[0], id: 'duplicate/profile' }]
  const form = createEntityForm(options({ contributions }))
  assert.deepEqual(form.conflicts, [bindings[1].key])
  assert.equal(form.fields.find(field => field.key === bindings[1].key).editorUnavailable, 'conflict')
  assert.throws(() => form.toPatch({ [bindings[1].key]: 'unsafe' }), /conflict/)
  assert.deepEqual(form.toPatch({ [bindings[2].key]: 'new' }), { customFields: { b: { shared: 'new' } } })
})

test('missing write grants and view mode never create writable patches', () => {
  assert.deepEqual(createEntityForm(options({ access: {} })).toPatch({ [bindings[1].key]: 'new' }), {})
  assert.deepEqual(createEntityForm(options({ mode: 'view' })).toPatch({ [bindings[1].key]: 'new' }), {})
  const input = options({ access: { [bindings[1].key]: 'hidden', [bindings[2].key]: 'denied' } })
  const form = createEntityForm(input)
  assert.equal(Object.hasOwn(form.values, bindings[1].key), false)
  assert.equal(Object.hasOwn(form.values, bindings[2].key), false)
})

test('masked object access does not leak old values and still permits an explicit replacement', () => {
  const binding = bindings[1]
  const form = createMetadataForm([binding], options().values, { access: { [binding.key]: { display: 'masked', writable: true, filled: true } }, message: issue => issue })
  assert.equal(Object.hasOwn(form.values, binding.key), false)
  assert.deepEqual(form.toPatch({}), {})
  assert.deepEqual(form.toPatch({ [binding.key]: 'replacement' }), { customFields: { a: { shared: 'replacement' } } })
  const readonly = createMetadataForm([{ ...binding, property: { ...binding.property, expands: { readOnly: true } } }], options().values,
    { access: { [binding.key]: { display: 'value', writable: true } }, message: issue => issue })
  assert.deepEqual(readonly.toPatch({ [binding.key]: 'blocked' }), {})
})

test('zero, false, null and explicit empty values survive a sparse patch', () => {
  const form = createEntityForm(options())
  assert.deepEqual(form.toPatch({ [bindings[1].key]: null, [bindings[2].key]: '', [bindings[3].key]: 0 }),
    { customFields: { b: { shared: '' }, a: { shared: null }, online: { 'limit.high': 0 } } })
  assert.deepEqual(form.toPatch({ [bindings[2].key]: false }), { customFields: { b: { shared: false } } })
})

test('renderer references resolve only compatible installed components and options', () => {
  const definition = { valueTypes: ['string'], editor: {}, validateOptions: options => options.mode === 'safe' ? undefined : 'invalid' }
  const registry = fieldRendererRegistry([{ moduleId: 'first', fieldRenderers: { text: definition } }])
  const context = { property: properties[1], path: bindings[1].path, options: { mode: 'safe' } }
  assert.equal(resolveFieldRenderer('first/text', context, registry).status, 'available')
  assert.equal(resolveFieldRenderer('missing/text', context, registry).status, 'missing')
  assert.equal(resolveFieldRenderer('first/text', { ...context, property: properties[3] }, registry).status, 'incompatible')
  assert.equal(resolveFieldRenderer('first/text', { ...context, options: {} }, registry).status, 'invalid')
  const conflict = fieldRendererRegistry([{ moduleId: 'first', fieldRenderers: { text: definition } }, { moduleId: 'first', fieldRenderers: { text: definition } }])
  assert.equal(resolveFieldRenderer('first/text', context, conflict).status, 'conflict')
})

test('metadata hints preserve original models and module field overrides', () => {
  const original = property('customFields.a.shared', 'string', { ui: { renderer: 'first/text', options: { mode: 'safe' } } })
  const form = createEntityForm(options({ bindings: bindEntityProperties([original], 'organization') }))
  assert.equal(form.fields[0].type, 'custom')
  assert.equal(form.fields[0].renderer, 'first/text')
  assert.equal(form.fields[0].renderContext.property, original)
  const contributions = entityFormContributions(modules).map(entry => entry.source.extensionKey === 'a' ? { ...entry, fieldUI: { shared: { renderer: 'override/text', options: { language: 'en' } } } } : entry)
  const overridden = createEntityForm(options({ bindings: bindEntityProperties([original], 'organization'), contributions }))
  assert.equal(overridden.fields[0].renderer, 'override/text')
  assert.deepEqual(overridden.fields[0].renderContext.options, { language: 'en' })
})

test('module lifecycle publishes replacements and removal through the original registry', () => {
  const { moduleRegistry } = load('../src/utils/module-registry-state.ts')
  let changes = 0
  const stop = moduleRegistry.onChange(() => changes++)
  moduleRegistry.register('first', { fieldRenderers: { input: { valueTypes: ['string'], editor: {} } } })
  assert.equal(fieldRendererRegistry([...moduleRegistry.getAllModules().values()]).has('first/input'), true)
  moduleRegistry.register('first', { fieldRenderers: {} }, { override: true })
  assert.equal(fieldRendererRegistry([...moduleRegistry.getAllModules().values()]).has('first/input'), false)
  moduleRegistry.handleModuleUnload('first')
  assert.equal(moduleRegistry.hasModule('first'), false)
  stop()
  assert.equal(changes, 3)
})
