import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const load = createModuleLoader()
const { useProcessEditor, sequenceAction, readSequence, operationOptions } = load('components/ProcessEditor/model.ts')
const action = {
  target: { type: 'pump', id: 'one', name: '一号泵' },
  name: '停止', provider: 'control', capability: 'stop', args: [],
}
function setup(t, value, options = {}) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const current = shallowRef(value)
  const editor = scope.run(() => useProcessEditor({ current, update: next => { current.value = next }, ...options }))
  return { current, editor }
}

test('a host needs no scene or trigger to compose, reorder and remove fixed object operations', async t => {
  const { current, editor } = setup(t)
  editor.editing.value = 0
  assert.equal(await editor.validate(), false)
  editor.apply(action)
  assert.equal(current.value.config.template.id, 'process-actions')
  const saved = current.value
  editor.editing.value = 1
  const second = { ...action, name: '启动', capability: 'start' }
  editor.apply(second)
  editor.move(1, -1)
  assert.deepEqual(editor.steps.value, [second, action])
  assert.deepEqual(readSequence(saved.config, saved.options), [action])
  editor.remove(1)
  editor.remove(0)
  assert.equal(current.value, undefined)
  assert.equal(await editor.validate(), true)
})

test('changing reliability preserves host labels and template identity without mutating saved configuration', async t => {
  const saved = sequenceAction([action], true, 3000, 'custom-actions')
  saved.options.note = 'keep'
  const { current, editor } = setup(t, saved)
  editor.setValidity(1.234)
  assert.equal(current.value.config.validForMillis, 1234)
  assert.equal(saved.config.validForMillis, 3000)
  editor.setReliable(false)
  assert.equal(current.value.config.reliable, undefined)
  assert.equal(current.value.config.validForMillis, undefined)
  assert.equal(saved.config.reliable, true)
  editor.editing.value = 0
  editor.apply(action)
  assert.equal(current.value.options.note, 'keep')
  assert.equal(current.value.config.template.id, 'custom-actions')
  assert.equal(editor.canSubmitReliably.value, false)
})

test('unsupported configurations and unavailable executors cannot be overwritten', async t => {
  const advanced = sequenceAction([action])
  advanced.config.reply = { key: 'custom' }
  const supported = ref(true)
  const { editor, current } = setup(t, advanced, { supported })
  assert.equal(editor.editable.value, false)
  editor.editing.value = 0
  editor.apply(action)
  editor.remove(0)
  assert.equal(current.value, advanced)
  assert.equal(await editor.validate(), false)
  current.value = sequenceAction([action])
  assert.equal(editor.editing.value, undefined)
  editor.editing.value = 0
  supported.value = false
  assert.equal(editor.editing.value, undefined)
  editor.remove(0)
  assert.equal(editor.steps.value.length, 1)
  assert.equal(await editor.validate(), false)
})

test('selectable functions and save checks use the same provider and automation declaration', async t => {
  const member = { id: 'stop', name: '停止', expands: { functionKind: 'action', automatable: true } }
  const catalog = operationOptions([{ providerId: 'control', name: '设备控制', metadata: { functions: [
    member, { ...member, id: 'manual', expands: { functionKind: 'action' } },
    { ...member, id: 'read', expands: { functionKind: 'query', automatable: true } },
  ] } }])
  assert.deepEqual(catalog.map(item => [item.provider, item.capability]), [['control', 'stop']])
  const { editor } = setup(t, sequenceAction([action]))
  assert.equal(await editor.validate({ actions: async () => catalog }), true)
  const pending = editor.validate({ actions: async () => catalog })
  editor.editing.value = 0
  await nextTick()
  assert.equal(await pending, false)
  editor.editing.value = undefined
  assert.equal(await editor.validate({ actions: async () => [] }), false)
})

const { operationText, operationParts } = load('components/ProcessEditor/model.ts')
const messages = JSON.parse((await import('node:fs')).readFileSync(new URL('../src/locales/lang/zh.json', import.meta.url), 'utf8'))
const t = (key, values = {}) => messages[key].replace(/\{([^}]+)\}/g, (_, name) => values[name])
const step = { ...action, name: '调速', args: [{ name: '转速', path: ['speed.now'], value: 0, unit: 'rpm' }] }
function presentation(sentence, type = 'pump', providerId = 'control') {
  return new Map([[type, { typeId: type, members: [{ ref: { providerId, id: action.capability, kind: 'action' },
    sentence: () => sentence, label: () => '把转速调到' }] }]])
}

test('localized words preserve dotted input IDs, target type and provider', () => {
  const sentence = '让{target}{action}{value:speed.now}'
  assert.equal(operationText(step, t, presentation(sentence)), '让一号泵把转速调到0 rpm')
  assert.deepEqual(operationParts(step, t, presentation(sentence)).map(word => word.edit), [undefined, 'target', 'action', 0])
  assert.equal(operationText(step, t, presentation(sentence, 'pump', 'another')), '让一号泵调速，将转速设为0 rpm')
  assert.equal(operationText(action, t), '让一号泵停止')
})

test('unknown, duplicate and missing placeholders never conceal a value, including nested choices', () => {
  const nested = { ...step, args: [{ name: '电源', path: ['settings', 'on'], value: false }] }
  for (const phrase of ['{target}{action}', '{target}{action}{value:settings}', '{action}{target}{other}',
    '{target}{action}{target}{field:settings}{value:settings}']) {
    assert.equal(operationText(nested, t, presentation(phrase)), '让一号泵调速，将电源设为否')
  }
  assert.equal(operationText(nested, t, presentation('让{target}{action}{field:settings}为{value:settings}')), '让一号泵把转速调到电源为否')
})

test('relation and enum labels stay outside execution bindings and use the destination presentation', () => {
  const target = { type: 'room', id: 'r1', name: '机房', related: { objectType: 'pump', relation: 'contains' } }
  const saved = { ...step, target: { ...target, relationNames: ['水泵'] }, args: [{ ...step.args[0], valueLabel: '低速' }] }
  const action = sequenceAction([saved])
  assert.deepEqual(action.config, sequenceAction([{ ...step, target }]).config)
  const [roundTrip] = readSequence(action.config, action.options)
  assert.deepEqual(roundTrip, saved)
  assert.equal(operationText(roundTrip, t, presentation('让{target}{action}{value:speed.now}')), '让机房的水泵把转速调到低速')
})
