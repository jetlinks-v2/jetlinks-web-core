import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { buildSync } from 'esbuild'
import { effectScope, nextTick, reactive, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const require = createRequire(import.meta.url)
function load(file) {
  const output = buildSync({ entryPoints: [resolve(import.meta.dirname, `../src/components/Form/${file}.ts`)], bundle: true, platform: 'node', format: 'cjs', external: ['vue'], write: false }).outputFiles[0].text
  const module = { exports: {} }
  new Function('require', 'module', 'exports', output)(require, module, module.exports)
  return module.exports
}
const { useFormSession } = load('useFormSession')
const { useFormDesigner } = load('useFormDesigner')
const { useFormValueEditor } = load('useFormValueEditor')
const { fieldAccess, moveField, displayValue, selectedOptions } = load('model')
test('a contributed validator failure stays inside the form and preserves the original value', t => {
  const definition = { valueTypes: ['string'], editor: {}, validate: () => { throw Error('module failure') } }
  const { useFormRenderer } = createDashboardLoader({
    './locale': { useFormLocale: () => ({ t: key => key, text: field => field.label, label: field => field.label }) },
    '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => ref(new Map([['sample/report', definition]])) },
  })('components/Form/useFormRenderer.ts')
  const field = { key: 'note', label: 'Note', type: 'custom', renderer: 'sample/report',
    renderContext: { property: { id: 'note', valueType: { type: 'string' } }, path: ['note'] } }
  const props = reactive({ fields: [field], values: { note: 'retained' }, readonly: false,
    layout: { version: 1, sections: [{ id: 'main', label: 'Main', items: [{ key: 'note' }] }] } })
  const scope = effectScope()
  const view = scope.run(() => useFormRenderer(props, {}, { change() {}, saved() {}, dirty() {}, externalChange() {} }))
  t.after(() => scope.stop())
  assert.equal(view.collect(), undefined)
  assert.equal(view.session.errors.value.note, 'editorUnavailable')
  assert.equal(view.session.value('note'), 'retained')
})
test('masked fields cannot be edited or collected', t => {
  const fields = [{ key: 'secret', label: 'Secret', type: 'text' }, { key: 'note', label: 'Note', type: 'text' }]
  const form = mount({ fields, layout: { version: 1, sections: [{ id: 'content', label: 'Content', items: fields.map(field => ({ key: field.key })) }] },
    values: { secret: 'original-value', note: 'visible' }, access: { secret: 'masked', note: 'write' } })
  t.after(form.stop)
  assert.equal(fieldAccess(fields[0], { key: 'secret' }, { secret: 'masked' }), 'masked')
  assert.equal(form.session.canWrite('secret'), false)
  assert.equal(form.session.commit('secret', 'replacement'), false)
  assert.deepEqual({ ...form.session.collect() }, { note: 'visible' })
})
test('redacted editable fields retain untouched values, validate replacements and distinguish explicit clearing', t => {
  const secret = { key: 'secret', label: 'Secret', type: 'text', required: true }
  const form = mount({ fields: [secret], layout: { version: 1, sections: [{ id: 's', label: 'Content', items: [{ key: 'secret' }] }] },
    values: {}, access: { secret: { display: 'masked', writable: true, filled: true } } })
  t.after(form.stop)
  assert.equal(fieldAccess(secret, { key: 'secret' }, form.state.access), 'replace')
  assert.equal(form.session.canWrite('secret'), true)
  assert.deepEqual(form.session.collect(), {})
  assert.equal(form.session.commit('secret', null), false)
  assert.equal(form.session.commit('secret', 'replacement'), true)
  assert.deepEqual(form.session.collect(), { secret: 'replacement' })
  form.session.restore()
  assert.deepEqual(form.session.collect(), {})
  form.state.fields[0].required = false
  assert.equal(form.session.commit('secret', null), true)
  assert.deepEqual(form.session.collect(), { secret: null })
  assert.equal(fieldAccess(secret, { key: 'secret', readonly: true }, form.state.access), 'masked')
})
test('editing an ordinary field never includes a protected retained value in the submitted form', t => {
  const fields = [{ key: 'secret', label: 'Secret', type: 'text', required: true }, { key: 'note', label: 'Note', type: 'text' }]
  const form = mount({ fields, layout: { version: 1, sections: [{ id: 's', label: 'Content', items: fields.map(field => ({ key: field.key })) }] },
    values: { note: 'Before' }, access: { secret: { display: 'masked', writable: true, filled: true }, note: 'write' } })
  t.after(form.stop)
  assert.equal(form.session.commit('note', 'After'), true)
  assert.deepEqual(JSON.parse(JSON.stringify(form.session.collect())), { note: 'After' })
  assert.equal(Object.hasOwn(form.session.collect(), 'secret'), false)
})
test('collect validates a whole business action even without dirty fields and never submits it', t => {
  const required = { key: 'answer', label: 'Answer', type: 'text', required: true }
  const form = mount({ fields: [required], layout: { version: 1, sections: [{ id: 'content', label: 'Content', items: [{ key: 'answer' }] }] }, values: {} })
  t.after(form.stop)
  assert.equal(form.session.collect(), undefined)
  assert.equal(form.session.errors.value.answer, 'required')
  assert.deepEqual({ ...form.session.collect(true) }, {})
  assert.equal(form.session.commit('answer', 'Accepted'), true)
  const collected = form.session.collect()
  assert.equal(collected.answer, 'Accepted')
  collected.answer = 'Changed outside'
  assert.equal(form.session.value('answer'), 'Accepted')
  const unchanged = mount({ fields: [], values: {}, layout: { version: 1, sections: [] } })
  t.after(unchanged.stop)
  assert.deepEqual({ ...unchanged.session.collect() }, {})
  assert.deepEqual(form.events.filter(([kind]) => kind === 'saved'), [])
  const constrained = mount({ fields: [required], layout: form.state.layout, values: {}, validate: () => 'source rule' })
  t.after(constrained.stop)
  assert.equal(constrained.session.collect(true), undefined)
  assert.equal(constrained.session.errors.value.answer, 'source rule')
})
const fields = [{ key: 'amount', label: 'Amount', type: 'number' }, { key: 'enabled', label: 'Enabled', type: 'boolean' }, { key: 'custom.height', label: 'Height', type: 'text' }]
test('replacement editing starts without an old value and cancellation preserves the retained value', t => {
  const { useFormRenderer } = createDashboardLoader({ './locale': { useFormLocale: () => ({ t: key => key, text: field => field.label, label: field => field.label }) } })('components/Form/useFormRenderer.ts')
  const field = { key: 'secret', label: 'Secret', type: 'text', required: true }
  const props = reactive({ fields: [field], layout: { version: 1, sections: [{ id: 's', label: 'S', items: [{ key: 'secret' }] }] },
    values: {}, access: { secret: { display: 'masked', writable: true, filled: true } }, readonly: false })
  const scope = effectScope(); t.after(() => scope.stop())
  const view = scope.run(() => useFormRenderer(props, {}, { change() {}, saved() {}, dirty() {}, externalChange() {} }))
  view.begin(field)
  assert.equal(view.draft.value, undefined)
  view.updateDraft('New value'); view.cancel()
  assert.deepEqual(view.collect(), {})
  view.begin(field); view.updateDraft('Confirmed value'); view.confirmEditor()
  assert.deepEqual(view.collect(), { secret: 'Confirmed value' })
  view.restoreAll()
  assert.deepEqual(view.collect(), {})
})
test('saved replacement values and explicit clears take precedence over the retained-value marker', async t => {
  const { useFormRenderer } = createDashboardLoader({ './locale': { useFormLocale: () => ({ t: key => key, text: field => field.label, label: field => field.label }) } })('components/Form/useFormRenderer.ts')
  const field = { key: 'secret', label: 'Secret', type: 'text' }
  const props = reactive({ fields: [field], layout: { version: 1, sections: [{ id: 's', label: 'S', items: [{ key: 'secret' }] }] },
    values: {}, access: { secret: { display: 'masked', writable: true, filled: true } }, readonly: false })
  const scope = effectScope(); t.after(() => scope.stop())
  const view = scope.run(() => useFormRenderer(props, {}, { change() {}, saved() {}, dirty() {}, externalChange() {} }))
  assert.equal(view.maskedFilled(field), true)
  view.clear(field)
  assert.deepEqual(view.collect(), { secret: null })
  props.values = { secret: null }; await nextTick()
  assert.equal(view.session.dirty.value, 0)
  assert.equal(view.maskedFilled(field), false)
  props.values = { secret: 'Saved replacement' }; await nextTick()
  assert.equal(view.maskedFilled(field), true)
  props.values = {}; await nextTick()
  assert.equal(view.maskedFilled(field), true)
  props.access.secret = { display: 'masked', writable: true }
  assert.equal(view.maskedFilled(field), undefined)
  assert.equal(view.hasWritableFields.value, true)
  props.access.secret = { display: 'masked', writable: false, filled: false }
  assert.equal(view.maskedFilled(field), false)
  assert.equal(view.hasWritableFields.value, false)
})
const layout = { version: 1, sections: [{ id: 'a', label: 'A', items: fields.map(({ key }) => ({ key })) }, { id: 'b', label: 'B', items: [] }] }
function mount(overrides = {}) {
  const state = reactive({ fields, layout, values: { amount: 1.2345, enabled: false, 'custom.height': '' }, access: {}, readonly: false, ...overrides })
  const events = []
  const scope = effectScope()
const session = scope.run(() => useFormSession({ fields: () => state.fields, layout: () => state.layout, values: () => state.values, access: () => state.access, readonly: () => state.readonly, submit: () => state.submit, validate: () => state.validate, submission: () => state.submission ?? 'full', requiredMessage: () => 'required', failedMessage: () => 'failed', change: value => events.push(['change', value]), saved: value => events.push(['saved', value]), externalChange: keys => events.push(['external', keys]) }))
  return { state, session, events, stop: () => scope.stop() }
}

test('finishing a field edit keeps a local draft, discarding another activation preserves it, and only Save submits', async t => {
  const { useFormRenderer } = createDashboardLoader({ './locale': { useFormLocale: () => ({ t: key => key, text: field => field.label, label: field => field.label }) } })('components/Form/useFormRenderer.ts')
  const writes = []
  const field = { key: 'notes', label: 'Notes', type: 'textarea' }
  const props = reactive({ fields: [field], layout: { version: 1, sections: [{ id: 'record', label: 'Record', items: [{ key: 'notes' }] }] }, values: { notes: 'Saved' }, readonly: false,
    submit: async values => { writes.push(values) } })
  const scope = effectScope(); t.after(() => scope.stop())
  const view = scope.run(() => useFormRenderer(props, {}, { change() {}, saved() {}, dirty() {}, externalChange() {} }))
  view.begin(field); view.updateDraft('Local change'); view.confirmEditor(); await nextTick()
  assert.deepEqual(writes, [])
  assert.equal(view.active.value, undefined)
  assert.equal(view.session.value('notes'), 'Local change')
  view.begin(field); view.updateDraft('Discard this activation'); view.cancel(); await nextTick()
  assert.equal(view.session.value('notes'), 'Local change')
  assert.deepEqual(writes, [])
  await view.save()
  assert.deepEqual(writes, [{ notes: 'Local change' }])
})
test('0, false, null and opaque dotted keys survive editing, restoration and normalized saves', async t => {
  let submitted
  const view = mount({ submit: async patch => { submitted = patch; return { values: { amount: 0 } } } }); t.after(view.stop)
  const { session } = view
  assert.equal(session.commit('enabled', false), true)
  assert.equal(session.dirty.value, 0)
  session.commit('amount', 0); session.commit('custom.height', null)
  assert.equal(view.state.values.amount, 1.2345)
  await session.save()
  assert.deepEqual(submitted, { amount: 0, 'custom.height': null })
  assert.equal(session.value('amount'), 0)
  assert.equal(session.dirty.value, 0)
  session.commit('amount', 99); session.restore('amount')
  assert.equal(session.value('amount'), 0)
})

test('host collection validates a complete editor snapshot without saving or changing its accepted baseline', t => {
  let saves = 0
  const view = mount({ fields: [{ ...fields[0], required: true }, ...fields.slice(1)], access: { 'custom.height': 'denied' },
    values: { enabled: false }, validate: (value, field, values) => field.key === 'amount' && value > 1 ? `maximum:${values.enabled}` : undefined,
    submit: async () => { saves++ } }); t.after(view.stop)
  assert.equal(view.session.collect(), undefined)
  assert.equal(view.session.errors.value.amount, 'required')
  assert.equal(view.session.collect(false, { amount: 2, enabled: false }), undefined)
  assert.equal(view.session.errors.value.amount, 'maximum:false')
  assert.deepEqual(view.session.collect(false, { amount: 0, enabled: false, 'custom.height': 'private', unknown: 'discard' }), { amount: 0, enabled: false })
  assert.equal(view.session.value('amount'), undefined)
  assert.equal(view.session.dirty.value, 0); assert.equal(saves, 0)
})

test('patch mode validates changes while full submission still requires all visible required fields', async t => {
  let submitted
  const overrides = { fields: [{ ...fields[0], required: true }, ...fields.slice(1)], values: { enabled: true }, submit: async changes => { submitted = changes } }
  const patch = mount({ ...overrides, submission: 'patch' }); t.after(patch.stop)
  patch.session.commit('enabled', false)
  await patch.session.save()
  assert.deepEqual(submitted, { enabled: false })
  assert.equal(patch.session.commit('amount', null), false)
  const full = mount(overrides); t.after(full.stop)
  full.session.commit('enabled', false)
  await full.session.save()
  assert.equal(full.session.errors.value.amount, 'required')
  assert.equal(full.session.dirty.value, 1)
})
test('creation submits authorized initial values without an edit while ordinary full save stays sparse', async t => {
  const writes = []
  const view = mount({ submission: 'create', values: { amount: 0, enabled: false, 'custom.height': 'read-only' },
    access: { amount: 'write', enabled: 'write', 'custom.height': 'read' }, submit: async value => writes.push(value) })
  t.after(view.stop)
  assert.deepEqual(view.session.collect(), { amount: 0, enabled: false })
  await view.session.save()
  assert.deepEqual(writes, [{ amount: 0, enabled: false }])
  const full = mount({ values: { amount: 0, enabled: false }, submit: async value => writes.push(value) }); t.after(full.stop)
  await full.session.save()
  assert.equal(writes.length, 1)
  full.session.commit('enabled', true)
  await full.session.save()
  assert.deepEqual(writes[1], { enabled: true })
})
test('creation keeps null and empty inputs, omits absent inputs, and still enforces required and readonly', async t => {
  for (const value of [null, '']) {
    let submitted
    const view = mount({ submission: 'create', values: { 'custom.height': value }, submit: async values => { submitted = values } }); t.after(view.stop)
    await view.session.save()
    assert.deepEqual(submitted, { 'custom.height': value })
  }
  let writes = 0
  const required = mount({ submission: 'create', fields: [{ ...fields[0], required: true }], values: {}, submit: async () => writes++ }); t.after(required.stop)
  await required.session.save()
  assert.equal(required.session.errors.value.amount, 'required')
  const readonly = mount({ submission: 'create', readonly: true, values: { amount: 0 }, submit: async () => writes++ }); t.after(readonly.stop)
  await readonly.session.save()
  assert.equal(writes, 0)
})
test('access intersection and revocation remove pending patches, errors and invalid layout entries', async t => {
  const view = mount(); t.after(view.stop)
  view.session.commit('amount', 2)
  view.state.access.amount = 'denied'
  assert.equal(view.session.canWrite('amount'), false)
  assert.equal(view.session.dirty.value, 0)
  assert.equal(view.session.commit('amount', 3), false)
  view.state.access.amount = 'write'
  view.state.fields = [{ ...fields[0], readonly: true }, ...fields.slice(1)]
  assert.equal(view.session.canWrite('amount'), false)
  assert.equal(fieldAccess(fields[0], { key: 'amount', readonly: true }, { amount: 'write' }), 'read')
  assert.equal(view.session.commit('not-declared', 'value'), false)
})
test('refresh reports a conflict and keeps local edits; matching refresh removes the difference', async t => {
  const view = mount(); t.after(view.stop)
  view.session.commit('amount', 2)
  view.state.values.amount = 3
  await nextTick()
  assert.equal(view.session.value('amount'), 2)
  assert.ok(view.events.some(([event, keys]) => event === 'external' && keys.includes('amount')))
  view.state.values.amount = 2; await nextTick()
  assert.equal(view.session.dirty.value, 0)
})
test('failure and field validation preserve edits, successful retry clears them', async t => {
  let fail = true
  const view = mount({ submit: async () => { if (fail) throw new Error('offline') } }); t.after(view.stop)
  view.session.commit('amount', 2)
  await view.session.save()
  assert.equal(view.session.failure.value, 'offline')
  assert.equal(view.session.dirty.value, 1)
  fail = false; await view.session.save()
  assert.equal(view.session.dirty.value, 0)
  view.state.submit = async () => ({ errors: { amount: 'invalid' } })
  view.session.commit('amount', 3); await view.session.save()
  assert.equal(view.session.errors.value.amount, 'invalid')
  assert.equal(view.session.dirty.value, 1)
})
test('in-flight save prevents duplicate operations and does not emit after unmount', async () => {
  let finish, calls = 0
  const view = mount({ submit: () => { calls++; return new Promise(resolve => { finish = resolve }) } })
  view.session.commit('amount', 2)
  const pending = view.session.save()
  await view.session.save(); view.session.restore()
  assert.equal(calls, 1); assert.equal(view.session.dirty.value, 1)
  view.stop(); finish(); await pending
  assert.equal(view.events.filter(([event]) => event === 'saved').length, 0)
})
test('enum identities, display-only precision and immutable two-dimensional movement', () => {
  const enumField = { key: 'choices', type: 'enum', multiple: true, options: [{ value: 1, label: 'Number' }, { value: '1', label: 'String' }, { value: false, label: 'No' }] }
  assert.deepEqual(selectedOptions(enumField, [false, '1', 'unknown']).map(option => option.label), ['No', 'String', 'unknown'])
  assert.equal(displayValue(fields[0], { key: 'amount', digits: 2 }, 1.2345, 'en'), '1.23')
  assert.equal(displayValue(fields[0], { key: 'amount' }, 1234567.12345678, 'en'), '1234567.12345678')
  const moved = moveField(layout, 'amount', 'a', 'custom.height')
  assert.deepEqual(moved.sections[0].items.map(item => item.key), ['enabled', 'amount', 'custom.height'])
  const cross = moveField(moved, 'amount', 'b')
  assert.deepEqual(cross.sections[1].items, [{ key: 'amount' }])
  assert.equal(layout.sections[0].items[0].key, 'amount')
  assert.deepEqual(moveField(cross, 'new', 'b', 'amount').sections[1].items.map(item => item.key), ['new', 'amount'])
})

test('required and custom rules skip inaccessible fields and preserve scalar versus array semantics', async t => {
  const view = mount({ fields: [{ ...fields[0], required: true }, { ...fields[1], required: true }, { ...fields[2], required: true }], access: { 'custom.height': 'hidden' }, validate: (value, field) => field.key === 'amount' && value < 0 ? 'negative' : undefined, submit: async () => {} }); t.after(view.stop)
  assert.equal(view.session.commit('amount', -1), false)
  assert.equal(view.session.errors.value.amount, 'negative')
  view.session.commit('amount', 0)
  await view.session.save()
  assert.equal(view.session.dirty.value, 0)
  assert.equal(view.session.errors.value['custom.height'], undefined)
  const multi = mount({ fields: [{ key: 'choices', label: 'Choices', type: 'enum', multiple: true }], layout: { version: 1, sections: [{ id: 'x', label: 'X', items: [{ key: 'choices' }] }] }, values: { choices: [1, false] } }); t.after(multi.stop)
  multi.session.commit('choices', [])
  assert.deepEqual(multi.session.value('choices'), [])
  multi.session.restore(); assert.deepEqual(multi.session.value('choices'), [1, false])
})
test('two sessions and nested custom drafts never mutate shared host values or submit snapshots', async t => {
  const shared = { amount: { interval: 30 } }
  const first = mount({ values: shared, submit: async patch => { patch.amount.interval = 999 } }); t.after(first.stop)
  const second = mount({ values: shared }); t.after(second.stop)
  const edited = { interval: 60 }
  first.session.commit('amount', edited); edited.interval = 80
  assert.equal(first.session.value('amount').interval, 60)
  assert.equal(second.session.value('amount').interval, 30)
  await first.session.save()
  assert.equal(first.session.value('amount').interval, 60)
  assert.equal(shared.amount.interval, 30)
})
test('permission revocation during save does not reintroduce hidden values or clear unrelated errors', async t => {
  let finish
  const view = mount({ submit: () => new Promise(resolve => { finish = resolve }) }); t.after(view.stop)
  view.session.commit('amount', 2); view.session.commit('enabled', true)
  const pending = view.session.save()
  view.state.access.amount = 'hidden'
  finish({ errors: { amount: 'rejected' } }); await pending
  assert.equal(view.session.failure.value, 'failed')
  assert.equal(view.session.value('enabled'), true)
  assert.equal(Object.hasOwn(view.session.changes.value, 'amount'), false)
  assert.equal(view.events.filter(([event]) => event === 'saved').length, 0)
})
test('external refresh, field removal and readonly mode reconcile patches without widening write access', async t => {
  const view = mount(); t.after(view.stop)
  view.session.commit('amount', 2); view.session.commit('enabled', true)
  view.state.layout = { version: 1, sections: [{ id: 'a', label: 'A', items: [{ key: 'enabled' }] }] }
  assert.equal(view.session.dirty.value, 1)
  view.state.readonly = true
  assert.equal(view.session.dirty.value, 0)
  assert.equal(view.session.commit('enabled', false), false)
})
test('designer uses immutable layout history, restores removed configuration and isolates tryout data', t => {
  const scope = effectScope(); t.after(() => scope.stop())
  const state = reactive({ layout: structuredClone(layout), values: { amount: { interval: 30 } } })
  const designer = scope.run(() => useFormDesigner({ layout: () => state.layout, fields: () => fields, sampleValues: () => state.values, update: value => { state.layout = value }, sectionLabel: () => ({ label: 'New' }), locale: () => 'en' }, ref()))
  designer.select('amount'); designer.patchItem({ digits: 2, span: 2 }); designer.remove()
  assert.equal(state.layout.sections[0].items.some(item => item.key === 'amount'), false)
  designer.undo()
  assert.equal(state.layout.sections[0].items[0].digits, 2)
  designer.select('amount'); designer.shift(1)
  assert.deepEqual(state.layout.sections[0].items.map(item => item.key), ['enabled', 'amount', 'custom.height'])
  designer.moveToSection('b')
  assert.equal(state.layout.sections[1].items[0].key, 'amount')
  designer.togglePreview()
  designer.previewValues.value.amount.interval = 90
  assert.equal(state.values.amount.interval, 30)
  assert.equal(layout.sections[0].items[0].span, undefined)
})

test('option editor preserves unknown values and typed identities when adding or clearing selections', t => {
  const scope = effectScope(); t.after(() => scope.stop())
  const state = reactive({ field: { key: 'options', label: 'Options', type: 'enum', multiple: true, options: [{ value: 1, label: 'Number' }, { value: '1', label: 'String' }, { value: false, label: 'No' }] }, value: [1, 'missing'] })
  const editor = scope.run(() => useFormValueEditor(state, { update: value => { state.value = value }, confirm() {}, cancel() {}, navigate() {} }, () => 'en'))
  assert.deepEqual(editor.selection.value, ['0', '3'])
  editor.selectValue(['0', '2', '3'])
  assert.deepEqual(state.value, [1, false, 'missing'])
  editor.selectValue([])
  assert.deepEqual(state.value, [])
})
test('editor keyboard contract leaves IME and multiline Enter intact, while Tab and Escape emit commands', t => {
  const scope = effectScope(); t.after(() => scope.stop())
  const state = reactive({ field: { key: 'note', label: 'Note', type: 'textarea' }, value: '' })
  const events = []
  const editor = scope.run(() => useFormValueEditor(state, { update() {}, confirm: () => events.push('confirm'), cancel: () => events.push('cancel'), navigate: reverse => events.push(reverse ? 'previous' : 'next') }, () => 'en'))
  const key = (key, extra = {}) => ({ key, preventDefault() {}, stopPropagation() {}, ...extra })
  editor.onKeydown(key('Enter', { isComposing: true }))
  editor.onKeydown(key('Enter'))
  assert.deepEqual(events, [])
  editor.onKeydown(key('Enter', { ctrlKey: true }))
  editor.onKeydown(key('Tab', { shiftKey: true }))
  editor.onKeydown(key('Escape'))
  assert.deepEqual(events, ['confirm', 'cancel'])
  state.field.type = 'text'
  editor.onKeydown(key('Tab', { shiftKey: true }))
  assert.deepEqual(events, ['confirm', 'cancel', 'previous'])
})

test('search filters localized options without losing typed or unknown selections; booleans retain false and null', t => {
  const scope = effectScope(); t.after(() => scope.stop())
  const locale = ref('en')
  const state = reactive({ field: { key: 'choice', label: 'Choice', type: 'enum', multiple: true, options: [{ value: 1, label: '数值', i18nMessages: { label: { en: 'Number' } } }, { value: '1', label: '文本', i18nMessages: { label: { en: 'Text' } } }] }, value: [1, 'retired'] })
  const events = { update: value => { state.value = value }, confirm() {}, cancel() {}, navigate() {} }
  const editor = scope.run(() => useFormValueEditor(state, events, () => locale.value, () => ['Yes', 'No']))
  editor.query.value = 'TEXT'
  assert.deepEqual(editor.visibleOptions.value.map(option => option.option.value), ['1'])
  assert.deepEqual(state.value, [1, 'retired'])
  editor.query.value = ''; locale.value = 'zh'
  assert.equal(editor.visibleOptions.value[0].label, '数值')
  const boolean = reactive({ field: { key: 'enabled', label: 'Enabled', type: 'boolean' }, value: false })
  const boolEditor = scope.run(() => useFormValueEditor(boolean, { ...events, update: value => { boolean.value = value } }, () => locale.value, () => ['是', '否']))
  assert.equal(boolEditor.selection.value, '1')
  boolEditor.selectValue('0'); assert.equal(boolean.value, true)
  boolEditor.selectValue(undefined); assert.equal(boolean.value, null)
})

test('date adapter only serializes DatePicker results, retains time and confirms after updating the draft', t => {
  const scope = effectScope(); t.after(() => scope.stop())
  const state = reactive({ field: { key: 'due', label: 'Due', type: 'datetime' }, value: '2026-09-16T14:30:45' })
  const confirmations = []
  const editor = scope.run(() => useFormValueEditor(state, { update: value => { state.value = value }, confirm() { confirmations.push(state.value) }, cancel() {}, navigate() {} }, () => 'zh', () => ['是', '否']))
  assert.equal(editor.date.value.locale(), 'zh-cn')
  assert.equal(state.value, '2026-09-16T14:30:45')
  editor.setDate('2026-10-20T09:10:11')
  assert.equal(state.value, '2026-10-20T09:10:11')
  editor.setDate(null)
  assert.equal(state.value, null)
  assert.deepEqual(confirmations, ['2026-10-20T09:10:11', null])
  state.field.type = 'date'
  editor.setDate('2026-10-21')
  assert.equal(state.value, '2026-10-21')
  editor.setDate(null)
  assert.equal(state.value, null)
})

test('multiline focus can reach its actions, while queued inline blur cannot confirm after disposal', async t => {
  const scope = effectScope(); t.after(() => scope.stop())
  const props = reactive({ field: { key: 'note', label: 'Note', type: 'textarea' }, value: 'draft' })
  let confirmations = 0
  const editor = scope.run(() => useFormValueEditor(props, { update() {}, confirm: () => confirmations++, cancel() {}, navigate() {} }, () => 'en'))
  const element = { isConnected: true, querySelector: () => null, contains: () => false, ownerDocument: { activeElement: null } }
  editor.root.value = element
  await editor.onBlur({ relatedTarget: null })
  editor.onKeydown({ key: 'Enter', target: { closest: () => ({}) }, preventDefault() { throw new Error('button must keep native activation') } })
  assert.equal(confirmations, 0)
  props.field.type = 'text'
  const blur = editor.onBlur({ relatedTarget: null })
  scope.stop(); await blur
  assert.equal(confirmations, 0)
})

test('a field definition owner can rename without creating a layout name override', t => {
  const state = reactive({ fields: [{ key: 'a', label: 'Original', type: 'text' }], layout: { version: 1, sections: [{ id: 's', label: 'Content', items: [{ key: 'a' }] }] } })
  const scope = effectScope()
  t.after(() => scope.stop())
  const designer = scope.run(() => useFormDesigner({ fields: () => state.fields, layout: () => state.layout, sampleValues: () => ({}),
    update: layout => { state.layout = layout }, locale: () => 'en', sectionLabel: () => ({ label: 'New' }),
    renameField: (key, name) => { state.fields.find(field => field.key === key).label = name } }, ref()))
  designer.editTitle('a')
  designer.titleDraft.value = 'Renamed'
  designer.finishTitle()
  assert.equal(state.fields[0].key, 'a')
  assert.equal(state.fields[0].label, 'Renamed')
  assert.equal(state.layout.sections[0].items[0].label, undefined)
  assert.equal(state.layout.sections[0].items[0].i18nMessages, undefined)
})
