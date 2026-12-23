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

test('host saves accept complete drafts and preserve incomplete or cancelled edits', t => {
  const { editor, current } = setup(t, sequenceAction([action]))
  const saved = current.value
  editor.editing.value = 0
  assert.equal(editor.dirty.value, false)
  editor.pending.value = { dirty: true }
  assert.equal(editor.finishEditing(), false)
  assert.equal(editor.dirty.value, true)
  editor.editing.value = undefined
  assert.equal(editor.dirty.value, false)
  assert.equal(current.value, saved)
  editor.editing.value = 0
  editor.pending.value = { dirty: true, operation: { ...action, name: '启动', capability: 'start' } }
  assert.equal(editor.finishEditing(), true)
  assert.equal(editor.dirty.value, false)
  assert.equal(editor.steps.value[0].capability, 'start')
})

test('known units and opaque source identities survive round trips and reject incompatible changes', () => {
  const { matchesOperation } = load('components/ProcessEditor/model.ts')
  const options = unit => operationOptions([{ providerId: 'control', metadata: { functions: [{
    id: 'set', name: '设置', expands: { functionKind: 'action', automatable: true },
    inputs: [{ id: 'value', name: '温度', valueType: { type: 'double', unit } }],
  }] } }])
  const roundTrip = arg => {
    const group = sequenceAction([{ ...action, capability: 'set', args: [{ path: ['value'], name: '温度', ...arg }] }])
    return readSequence(group.config, group.options)[0]
  }
  const fixed = roundTrip({ unit: '℃', value: 26 })
  assert.ok(matchesOperation(fixed, options('℃')))
  assert.equal(matchesOperation(fixed, options('℉')), false)
  assert.equal(matchesOperation(fixed, options()), false)
  assert.ok(matchesOperation(roundTrip({ value: 26 }), options('℃')))
  const reading = { origin: ['sample', 'source.1'], id: 'sensor.t', path: ['items', 'sensor.t'], type: 'number', name: '温度', unit: '℃' }
  const linked = roundTrip({ reading })
  assert.ok(matchesOperation(linked, options('℃'), reading))
  assert.equal(matchesOperation(linked, options('℃'), { ...reading, origin: ['sample', 'source.2'] }), false)
})

test('current target names come from the host without replacing the dynamic binding', () => {
  const dynamic = { ...action, target: { type: 'pump', id: '$subject', name: '旧名称' } }
  assert.equal(operationText(dynamic, t, undefined, undefined, '当前水泵'), '让当前水泵停止')
  const related = { ...dynamic, target: { ...dynamic.target, related: { objectType: 'pump', relation: 'backup' }, relationNames: ['备用泵'] } }
  assert.equal(operationText(related, t, undefined, undefined, '当前水泵'), '让当前水泵的备用泵停止')
  assert.equal(sequenceAction([related]).config.targets.step1.objectId, '$subject')
})

test('save identifies an invalid step and clears the warning once that step is removed', async t => {
  const { editor } = setup(t, sequenceAction([action, { ...action, capability: 'retired' }]))
  const read = { actions: async () => [{ provider: 'control', capability: 'stop', fields: [] }] }
  assert.equal(await editor.validate(read), false)
  assert.equal(editor.validationIssue.value.index, 2)
  editor.remove(1)
  assert.equal(editor.validationIssue.value, undefined)
  assert.ok(await editor.validate(read))
})

test('reordering a whole step preserves the dynamic relation, parameter values and host settings', t => {
  const related = { relation: 'locatedIn', objectType: 'room', next: {
    relation: 'illuminates', objectType: 'lights', options: { reverse: true },
  } }
  const lighting = {
    target: { type: 'panel', id: '$subject', name: '签到屏', related, relationNames: ['所在会议室', '主照明'] },
    name: '调节照明', provider: 'light', capability: 'set',
    args: [{ name: '亮度', path: ['brightness'], value: 0, unit: '%' }, { name: '渐变', path: ['fade'], value: false }],
  }
  const saved = sequenceAction([action, { ...action, capability: 'start' }, lighting], true, 5000)
  const { current, editor } = setup(t, saved)
  const original = editor.steps.value
  editor.editing.value = 1
  editor.move(2, -2)
  assert.equal(current.value, saved)
  editor.editing.value = undefined
  editor.move(2, -2)
  assert.deepEqual(editor.steps.value, [original[2], original[0], original[1]])
  assert.deepEqual(current.value.config.targets.step1, saved.config.targets.step3)
  assert.equal(current.value.config.targets.step3, undefined)
  assert.equal(current.value.config.reliable, true)
  assert.equal(current.value.config.validForMillis, 5000)
  editor.move(0, 2)
  assert.deepEqual(editor.steps.value, original)
})

test('relation ambiguity identifies the step while transport errors remain retryable', async () => {
  let result
  const loadWithCatalog = createModuleLoader({
    '@jetlinks-web-core/object-capability/api': {
      objectCapabilitiesApi: () => ({
        resolve: async () => { if (result instanceof Error) throw result; return result },
        models: async () => { throw new Error('must not read an ambiguous member') },
      }),
    },
  })
  const { targetReader, loadCatalogs, groupIssue } = loadWithCatalog('components/ProcessEditor/service.ts')
  const related = { ...action, target: { ...action.target, related: { relation: 'backup', objectType: 'pump' } } }
  const group = [action, related]
  const check = () => {
    const read = targetReader()
    return loadCatalogs(group, {
      actions: target => target.related ? read.actions(target) : [{ provider: 'control', capability: 'stop', fields: [] }],
    })
  }
  const pump = { type: 'pump', id: 'a' }
  for (result of [{ objects: [] }, { objects: [pump], limited: true }, { objects: [pump, { ...pump, id: 'b' }] }]) {
    const catalogs = await check()
    assert.deepEqual(groupIssue(group, catalogs, undefined, false), { reason: 'checkRelation', index: 2, name: '停止' })
  }
  result = new Error('offline')
  await assert.rejects(check(), /offline/)
})
