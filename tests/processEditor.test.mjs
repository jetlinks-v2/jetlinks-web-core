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

test('nested fields and values stay separately editable when a presentation changes the word order', () => {
  const nested = { ...step, args: [{ name: '流量', path: ['settings', 'rate'], value: 0, unit: 'l/s' }] }
  const registry = presentation('将{target}的{field:settings}{action}为{value:settings}')
  registry.get('pump').members[0].label = () => '设置'
  const parts = operationParts(nested, t, registry)
  assert.equal(parts.map(p => p.text).join(''), '将一号泵的流量设置为0 l/s')
  assert.deepEqual(parts.flatMap(p => p.edit === undefined ? [] : [p.edit]), ['target', 'field:0', 'action', 0])
  const related = { ...nested, target: { type: 'room', id: 'r1', name: '机房',
    related: { objectType: 'pump', relation: 'contains' }, relationNames: ['水泵'] } }
  assert.equal(operationText(related, t, registry), '将机房 › 水泵的流量设置为0 l/s')
  assert.equal(operationText({ ...nested, provider: 'another' }, t, registry), '让一号泵调速，将流量设为0 l/s')
})

test('relation and enum labels stay outside execution bindings and use the destination presentation', () => {
  const target = { type: 'room', id: 'r1', name: '机房', related: { objectType: 'pump', relation: 'contains' } }
  const saved = { ...step, target: { ...target, relationNames: ['水泵'] }, args: [{ ...step.args[0], valueLabel: '低速' }] }
  const action = sequenceAction([saved])
  assert.deepEqual(action.config, sequenceAction([{ ...step, target }]).config)
  const [roundTrip] = readSequence(action.config, action.options)
  assert.deepEqual(roundTrip, saved)
  const sentence = presentation('让{target}{action}{value:speed.now}')
  assert.equal(operationText(roundTrip, t, sentence), '让机房 › 水泵把转速调到低速')
  const unnamed = { ...roundTrip, target: { ...roundTrip.target, name: undefined } }
  assert.equal(operationText(unnamed, t, sentence), '让r1 › 水泵把转速调到低速')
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
  assert.equal(operationText(related, t, undefined, undefined, '当前水泵'), '让当前水泵 › 备用泵停止')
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

const { processAction, readProcess } = load('components/ProcessEditor/sequence.ts')
const measure = { target: action.target, name: '压力', provider: 'meter', property: 'pressure.actual', unit: 'kPa',
  type: 'number', operator: 'gt', value: 5, maxAgeMillis: 60000 }
const waitFor = { ...measure, kind: 'wait', operator: 'le', value: 3, stableMillis: 2000, timeoutMillis: 12000, fresh: true }
const branch = { ...measure, kind: 'branch', whenTrue: [action, waitFor, step], whenFalse: [step] }
const controls = { conditions: true }
const readProcessValue = value => readProcess(value.config, value.options)
const field = { memberProvider: measure.provider, property: measure.property, unit: measure.unit, valueType: measure.type,
  object: { objectType: 'pump', objectId: 'one' },
  metadata: { id: measure.property, valueType: { type: 'double', unit: 'kPa', min: 0, max: 10, scale: 1 },
    expands: { metricUpdates: { eventType: 'measurement' } } } }
const validRead = { actions: async () => [{ provider: 'control', capability: 'stop', fields: [] }], conditions: async () => [field] }

test('branch and wait round-trip on the native process contract and share a bounded observation', () => {
  const saved = processAction([branch])
  const { template, inputs } = saved.config
  assert.deepEqual(readProcessValue(JSON.parse(JSON.stringify(saved))), [branch])
  assert.equal(readSequence(saved.config, saved.options), undefined)
  assert.deepEqual(template.inputs, { input1: { name: '压力', type: 'number', unit: 'kPa' } })
  assert.deepEqual(inputs.input1, { member: 'input1', maxAgeMillis: 60000, source: {
    provider: 'objects', sourceType: 'property', subject: { type: 'pump', id: 'one' },
    configuration: { providerId: 'meter', property: 'pressure.actual' },
  } })
  const [test, end] = template.root.body
  assert.equal(test.type, 'branch')
  assert.equal(test.onUnavailable, undefined)
  assert.equal(test.whenFalse.length, 1)
  const [first, wait] = test.whenTrue
  assert.equal(wait.afterAction, first.id)
  assert.equal(wait.condition.expression.root.left.id, 'input1')
  assert.equal(wait.onTimeout[0].outcome, 'failed')
  assert.equal(end.outcome, 'completed')
  assert.equal(Object.keys(processAction([branch, { ...waitFor, fresh: false, maxAgeMillis: 100 }]).config.inputs).length, 2)
})

test('current subject mapping and a relative relation survive when only a condition uses the subject', () => {
  const target = { type: 'pump', id: '$subject', name: '现场泵', subjectKey: 'asset.id', subjectTypeKey: 'asset.type',
    related: { relation: 'sensor', objectType: 'meter' }, relationNames: ['压力计'] }
  const tree = [{ ...branch, target, whenTrue: [action] }]
  const saved = processAction(tree)
  const source = saved.config.inputs.input1.source
  assert.deepEqual(saved.config.subject.root.entries.id.path, ['asset.id'])
  assert.deepEqual(source.subject, { id: '$subject', type: 'pump' })
  assert.deepEqual(source.configuration.object, { objectType: 'pump', related: target.related })
  assert.deepEqual(readProcessValue(saved), tree)
})

test('foreign exit policies, invalid times, alternate comparisons and stale action references remain read-only', t => {
  for (const mutate of [
    (test, wait) => { wait.timeoutMillis = 0 },
    (test, wait) => { wait.stableMillis = 12001 },
    (test, wait) => { wait.stableMillis = -1 },
    (test, wait) => { wait.afterAction = 'step4' },
    (test, wait) => { wait.onTimeout = [] },
    test => { test.condition.expression.root.operator = 'custom' },
    test => { test.onUnavailable = test.whenFalse },
    (test, wait, config) => { config.inputs.input1.maxAgeMillis = 0 },
    (test, wait, config) => { config.inputs.input1.source.provider = 'private' },
  ]) {
    const value = processAction([branch])
    const test = value.config.template.root.body[0]
    mutate(test, test.whenTrue[1], value.config)
    const { current, editor } = setup(t, value, controls)
    assert.equal(editor.editable.value, false)
    editor.remove(0)
    assert.equal(current.value, value)
  }
  assert.equal(setup(t, processAction([branch])).editor.editable.value, false)
})

test('a branch can grow from one action, keep its alternative and return to a single action', t => {
  const { editor } = setup(t, processAction([{ ...branch, whenTrue: [], whenFalse: [] }]), controls)
  const condition = () => editor.blocks.value[0]
  const append = (list, item) => {
    editor.begin(list, list.length, 'action')
    editor.apply(item)
  }
  append(condition().whenTrue, action)
  append(condition().whenFalse, step)
  append(condition().whenTrue, step)
  editor.move(1, -1, condition().whenTrue)
  assert.deepEqual(condition().whenTrue, [step, action])
  editor.remove(0, condition().whenTrue)
  assert.deepEqual(condition().whenTrue, [action])
  editor.remove(0, condition().whenTrue)
  assert.deepEqual(condition().whenFalse, [step])
  append(condition().whenTrue, action)
  assert.deepEqual(condition(), { ...branch, whenTrue: [action] })
})

test('inserting between groups keeps the linked wait with its action and cancelling leaves no insertion behind', t => {
  const { editor, current } = setup(t, processAction([branch]), controls)
  const list = () => editor.blocks.value[0].whenTrue
  editor.begin(list(), list().length, 'action', 1)
  assert.equal(editor.editing.value, undefined)
  const saved = current.value
  editor.begin(list(), list().length, 'action', 2)
  editor.editing.value = undefined
  assert.equal(current.value, saved)
  editor.begin(list(), list().length, 'action')
  editor.apply(action)
  assert.deepEqual(list(), [action, waitFor, step, action])
  editor.begin(list(), list().length, 'action', 2)
  editor.pending.value = { dirty: true, operation: action }
  assert.ok(editor.finishEditing())
  assert.deepEqual(list(), [action, waitFor, action, step, action])
  const body = current.value.config.template.root.body[0].whenTrue
  assert.equal(body[1].afterAction, body[0].id)
  assert.deepEqual(editor.blocks.value[0].whenFalse, [step])
})

test('moving either linked row moves the pair, preserves sibling branches and rebinds the exact preceding action', t => {
  const { editor, current } = setup(t, processAction([branch, step]), controls)
  const list = () => editor.blocks.value[0].whenTrue
  const saved = current.value
  editor.remove(0, list())
  assert.equal(current.value, saved)
  editor.move(1, 1, list())
  assert.deepEqual(list(), [step, action, waitFor])
  assert.deepEqual(editor.blocks.value[0].whenFalse, [step])
  editor.move(0, 1)
  assert.deepEqual(editor.blocks.value[1].whenTrue, [step, action, waitFor])
  const body = current.value.config.template.root.body[1].whenTrue
  assert.equal(body[2].afterAction, body[1].id)
  editor.move(1, -1)
  editor.move(1, -1, list())
  assert.deepEqual(current.value, { config: saved.config, options: saved.options })
  editor.begin(list(), 1, 'wait')
  editor.pending.value = { dirty: true }
  editor.move(0, 1, list())
  assert.equal(editor.finishEditing(), false)
  editor.pending.value = { dirty: true, operation: { ...waitFor, value: 2 } }
  assert.ok(editor.finishEditing())
  assert.equal(list()[1].value, 2)
  editor.remove(1, list())
  editor.remove(0, list())
  assert.deepEqual(list(), [step])
})

test('saving rechecks input type, unit, live capability, bounds, precision, empty branches and in-flight changes', async t => {
  const minimal = { ...branch, whenTrue: [action, waitFor], whenFalse: [] }
  const { editor, current } = setup(t, processAction([minimal]), { ...controls, hostReliable: ref(true) })
  assert.ok(await editor.validate(validRead))
  assert.equal(editor.canSubmitReliably.value, false)
  for (const change of [{ unit: 'bar' }, { valueType: 'string' }, { metadata: { ...field.metadata, expands: {} } }]) {
    assert.equal(await editor.validate({ ...validRead, conditions: async () => [{ ...field, ...change }] }), false)
    assert.equal(editor.validationIssue.value.reason, 'invalidCondition')
  }
  for (const value of [5.21, -1, 12]) {
    current.value = processAction([{ ...minimal, value }])
    assert.equal(await editor.validate(validRead), false)
  }
  current.value = processAction([{ ...minimal, whenTrue: [] }])
  assert.equal(await editor.validate(validRead), false)
  assert.equal(editor.validationIssue.value.reason, 'emptyBranch')
  current.value = processAction([minimal])
  const saved = editor.validate(validRead)
  current.value = processAction([minimal])
  assert.equal(await saved, false)
  current.value = processAction([minimal], true)
  assert.equal(await editor.validate(validRead), false)
  assert.equal(current.value.config.reliable, true)
})

test('a related observation needs a unique instance and a type-level source contract and never claims a live feed', async () => {
  const property = { ...field.metadata, name: '压力', expands: { ...field.metadata.expands, objectSampleAccess: true } }
  let type = [], objects = [{ type: 'meter', id: 'outlet' }]
  const loadCatalog = createModuleLoader({ '@jetlinks-web-core/object-capability/api': { objectCapabilitiesApi: () => ({
    resolve: async () => ({ objects }),
    models: async (_, id) => [{ providerId: 'meter', metadata: { properties: id ? [property] : type } }],
  }) } })
  const { targetReader, observation } = loadCatalog('components/ProcessEditor/service.ts')
  const target = { ...action.target, related: { relation: 'instrument', objectType: 'meter' } }
  const fields = () => targetReader().conditions(target)
  assert.deepEqual(await fields(), [])
  type = [property]
  assert.equal(observation((await fields())[0]).live, false)
  objects = [...objects, { type: 'meter', id: 'backup' }]
  assert.deepEqual(await fields(), [])
})

test('an independent wait sorts alone and its latest property declaration controls subscription and value labels', async t => {
  const metadata = { id: 'valve.open', name: '阀门开启', expands: { objectSampleAccess: true },
    valueType: { type: 'boolean', trueText: '已开', falseText: '已关' } }
  const provider = { providerId: 'meter', name: '现场仪表', metadata: { properties: [metadata] } }
  const catalog = createModuleLoader({ '@jetlinks-web-core/object-capability/api': { objectCapabilitiesApi: () => ({
    models: async () => [provider],
  }) } })
  const { targetReader, observation } = catalog('components/ProcessEditor/service.ts')
  const conditions = target => targetReader().conditions(target)
  const [option] = await conditions(action.target)
  assert.equal(option.providerName, provider.name)
  assert.equal(observation(option).live, false)
  const independent = { kind: 'wait', target: action.target, provider: provider.providerId, property: metadata.id,
    type: 'boolean', name: metadata.name, operator: 'eq', value: false, valueLabel: '已关',
    stableMillis: 0, timeoutMillis: 10000, maxAgeMillis: 1000 }
  const { current, editor } = setup(t, processAction([action, independent]), controls)
  editor.move(1, -1)
  assert.deepEqual(readProcessValue(current.value), [independent, action])
  assert.equal(await editor.validate({ ...validRead, conditions }), true)
  const updates = { eventType: 'valve', valuePath: ['valve.open'] }
  metadata.expands.dataAccess = { updates }
  assert.equal(await editor.validate({ ...validRead, conditions }), false)
  current.value = processAction([action, { ...independent, updates, fresh: true }])
  assert.deepEqual(current.value.config.inputs.input2.source.configuration.updates, updates)
  assert.equal(await editor.validate({ ...validRead, conditions }), true)
})

const person = { id: 'assignee', name: '负责人', valueType: { type: 'string' },
  expands: { required: true, reference: { targetType: 'user' } } }
const text = { id: 'message', name: '说明', valueType: { type: 'string' }, expands: { required: true } }
const optional = { id: 'notify', name: '通知', valueType: { type: 'boolean' } }
const attachments = { id: 'files', name: '附件', valueType: { type: 'array', elementType: { type: 'string' } } }
const assign = { id: 'assign', name: '指派', expands: { functionKind: 'action', automatable: true,
  operationProtocol: { operationIdParameter: 'requestId', durableIdempotency: true } },
  inputs: [{ ...text, id: 'requestId' }, person, text, optional, attachments] }
function business(inputs = assign.inputs) {
  return [{ providerId: 'dispatch', metadata: { properties: [{ ...person, name: '登记人', expands: { reference: person.expands.reference } }],
    functions: [{ ...assign, inputs }] } }]
}
const assigned = { ...action, provider: 'dispatch', name: assign.name, capability: assign.id, args: [
  { name: '负责人', path: ['assignee'], referenceType: 'user', value: 'u1', valueLabel: '小李' },
  { name: '说明', path: ['message'], value: '复查' },
] }

test('参数不借用同名属性，缺失类型和重复的操作标识不产生可选动作', () => {
  const candidate = input => operationOptions(business([assign.inputs[0], input]))
  assert.equal(candidate({ ...person, name: person.id })[0].fields[0].choices[0].name, person.id)
  assert.equal(candidate({ ...person, name: undefined, description: '经办人' })[0].fields[0].choices[0].name, '经办人')
  assert.deepEqual(candidate({ ...person, valueType: undefined }), [])
  assert.deepEqual(candidate(assign.inputs[0]), [])
})

test('创建、人工、错误类型和显式撤销自动化的动作不进入目标实例候选', () => {
  const model = expands => [{ providerId: 'source', metadata: { functions: [
    { id: 'apply', name: '办理', expands: { functionKind: 'action', ...expands } },
  ] } }]
  const legacy = { semanticTypes: ['scene:automatable'] }
  assert.deepEqual(operationOptions(model(legacy)), [])
  assert.equal(operationOptions(model(legacy), true).length, 1)
  for (const expands of [{ objectCreate: true, automatable: true }, { automatable: 'true' }, {},
    { ...legacy, automatable: false }, { functionKind: 'query', automatable: true }]) {
    assert.deepEqual(operationOptions(model(expands), true), [])
  }
})

test('declared arguments omit optional inputs, keep typed references, and never expose the operation identity', () => {
  const { matchesOperation, acceptsReading } = load('components/ProcessEditor/catalog.ts')
  const options = operationOptions(business())
  assert.deepEqual(options[0].fields.map(field => [field.key, field.required]), [['assignee', true], ['message', true], ['notify', false]])
  assert.equal(options[0].fields[0].choices[0].name, '负责人')
  assert.equal(options[0].omitsArrays, true)
  assert.equal(acceptsReading(person, { type: 'string' }), false)
  assert.ok(matchesOperation(assigned, options, undefined, true))
  for (const args of [assigned.args.slice(1), [assigned.args[0], { ...assigned.args[1], value: '  ' }],
    [{ ...assigned.args[0], referenceType: 'group' }, assigned.args[1]], [...assigned.args, assigned.args[1]],
    [...assigned.args, { path: ['files'], value: 'not an array' }]]) {
    assert.equal(matchesOperation({ ...assigned, args }, options), false)
  }
  assert.deepEqual(operationOptions(business([...assign.inputs.slice(0, -1), { ...attachments, expands: { required: true } }])), [])
  const saved = processAction([assigned], true)
  assert.deepEqual(readProcessValue(JSON.parse(JSON.stringify(saved))), [assigned])
  assert.deepEqual(saved.config.template.actions.step1.parameters, { assignee: 'string', message: 'string' })
  assert.equal(saved.config.template.root.body[0].arguments.assignee.root.value, 'u1')
  assert.equal(JSON.stringify(saved.config).includes('小李'), false)
})

test('only explicit removal omits a selected field, preserving zero and false', async t => {
  const source = business([...assign.inputs, { id: 'priority', name: '排序', valueType: { type: 'int' } }])
  const loader = createModuleLoader({ '@jetlinks-web-core/object-capability/api': {
    objectCapabilitiesApi: () => ({ models: async () => source }),
  } })
  const { useOperationEditor } = loader('components/ProcessEditor/useOperationEditor.ts')
  const scope = effectScope()
  t.after(() => scope.stop())
  const edit = scope.run(() => useOperationEditor({ initial: assigned }))
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(edit.valid.value)
  assert.equal(edit.dirty.value, false)
  edit.addField(edit.optional.value[0])
  assert.equal(edit.valid.value, false)
  assert.equal(edit.dirty.value, true)
  edit.setValue(edit.draft.value.args[2], false)
  edit.addField(edit.optional.value[0])
  edit.setValue(edit.draft.value.args[3], 0)
  assert.deepEqual(edit.draft.value.args.map(arg => arg.value), ['u1', '复查', false, 0])
  edit.setValue(edit.draft.value.args[2], undefined)
  assert.equal(edit.valid.value, false)
  assert.equal(edit.draft.value.args.length, 4)
  edit.removeField(2)
  assert.equal(edit.valid.value, true)
  assert.deepEqual(edit.draft.value.args.map(arg => arg.value), ['u1', '复查', 0])
  assert.deepEqual(assigned.args.map(arg => arg.value), ['u1', '复查'])
})

test('save rechecks visible reference ids by type once, even with saved names and repeated actions', async t => {
  let available = true
  const requests = []
  const { targetReader } = createModuleLoader({ '@jetlinks-web-core/object-capability/api': {
    objectCapabilitiesApi: () => ({ models: async () => business(), objects: async (type, ids) => {
      requests.push([type, ids])
      return available ? [{ id: 'u1', name: '李工' }] : []
    } }),
  } })('components/ProcessEditor/service.ts')
  const { editor } = setup(t, processAction([assigned, assigned]))
  assert.ok(await editor.validate(targetReader()))
  assert.deepEqual(requests, [['user', ['u1']]])
  available = false
  assert.equal(await editor.validate(targetReader()), false)
  assert.equal(editor.validationIssue.value.reason, 'missingReference')
})

test('a bound wait cannot become orphaned or attach to another branch when editing and moving', t => {
  const { current, editor } = setup(t, processAction([branch, step]), controls)
  const list = () => editor.blocks.value[0].whenTrue
  const before = current.value
  editor.begin(list(), 0, 'action')
  editor.apply(waitFor)
  assert.equal(current.value, before)
  editor.editing.value = undefined
  editor.move(1, 1, list())
  const moved = current.value.config.template.root.body[0]
  assert.equal(moved.whenTrue[2].afterAction, moved.whenTrue[1].id)
  assert.deepEqual(editor.blocks.value[0].whenFalse, branch.whenFalse)
  assert.deepEqual(list(), [step, action, waitFor])
  editor.move(0, 1)
  const reordered = current.value.config.template.root.body[1]
  assert.equal(reordered.whenTrue[2].afterAction, reordered.whenTrue[1].id)
  assert.deepEqual(editor.blocks.value[1].whenTrue, [step, action, waitFor])
})

test('步骤候选按用途、起点和剩余跳数裁剪，不以类型提示替代实例声明', () => {
  const { targetScope, reachableTargets } = load('components/ProcessEditor/service.ts')
  const node = (id, target, hints = {}) => ({ id, ...hints, relations: target ? [{ targetType: target }] : [] })
  const types = [node('origin', 'point'), node('point', 'run'), node('run', 'finding'), node('finding', 'order'),
    node('order', null, { automatable: true }), node('tooFar', 'origin'), node('manual'), node('loop', 'loop'),
    node('meter', null, { instanceReadings: true, instanceActions: true }), node('space', 'meter'),
    node('weather', null, { readings: true }), node('city', 'weather')]
  const actions = targetScope(types, 'action')
  assert.deepEqual([...reachableTargets('origin', actions)], ['order'])
  assert.equal(reachableTargets('tooFar', actions).size, 0)
  assert.deepEqual([...reachableTargets('space', actions)], ['meter'])
  assert.equal(targetScope(types, 'action', 'order').has('meter'), false)
  assert.equal(targetScope(types, 'action', 'weather').size, 0)
  assert.equal(actions.get('origin').distance, 4)
  assert.equal(actions.get('space').distance, 1)
  assert.deepEqual([...actions.keys()].sort(), ['finding', 'meter', 'order', 'origin', 'point', 'run', 'space'])
  const current = targetScope(types, 'current')
  assert.equal(current.get('meter').distance, 0)
  assert.equal(current.get('space').distance, 1)
  assert.equal(current.has('order'), false)
  const readings = targetScope(types, 'reading')
  assert.equal(readings.get('meter').rootOnly, true)
  assert.equal(readings.has('space'), false)
  assert.deepEqual([...readings.keys()].sort(), ['city', 'meter', 'weather'])
})

test('input identity is independent of translations and old named aliases still round-trip', () => {
  const first = { ...waitFor, fresh: undefined }
  const second = { ...first, name: 'Pressure' }
  const saved = processAction([first, second, { ...first, property: 'other' }, { ...second, maxAgeMillis: 2 }])
  assert.deepEqual(Object.keys(saved.config.inputs), ['input1', 'input3', 'input4'])
  assert.deepEqual(readProcessValue(saved).map(s => s.name), ['压力', 'Pressure', '压力', 'Pressure'])
  const old = processAction([first, second])
  old.config.inputs.input2 = { ...structuredClone(old.config.inputs.input1), member: 'input2' }
  old.config.template.inputs.input2 = { ...old.config.template.inputs.input1, name: 'Pressure' }
  old.config.template.root.body[1].condition.expression.root.left.id = 'input2'
  delete old.options.labels.step2.inputName
  assert.deepEqual(readProcessValue(old).map(s => s.name), ['压力', 'Pressure'])
  old.config.inputs.input2.member = 'input1'
  assert.equal(readProcessValue(old), undefined)
})

test('integer limits apply to action fields, enum codes and comparisons without explicit bounds', () => {
  const { matchesValue } = load('components/ProcessEditor/catalog.ts')
  const { sourceEnumCode } = load('data-capability/sourceSchema.ts')
  const { matchesCondition } = load('components/ProcessEditor/service.ts')
  for (const [type, max] of [['byte', 127], ['short', 32767], ['int', 2147483647], ['integer', 2147483647]]) {
    const metadata = { ...field.metadata, valueType: { type, unit: 'kPa' } }
    for (const [value, valid] of [[max, true], [-max - 1, true], [max + 1, false], [-max - 2, false], [1.1, false]]) {
      assert.equal(matchesValue(value, metadata), valid)
      assert.equal(matchesCondition({ ...waitFor, value }, [{ ...field, metadata }]), valid)
      assert.equal(sourceEnumCode({ valueType: { type } }, String(value)), valid ? value : undefined)
    }
  }
})

test('dynamic bindings require a currently declared directed path and normalize the default source key', async () => {
  const subject = { type: 'site', subjectKey: 'sourceId' }
  const selected = { ...subject, id: '$subject', related: { relation: 'supply', objectType: 'pump', options: { reverse: true } } }
  const saved = processAction([{ ...assigned, target: selected }])
  const target = readProcessValue(saved)[0].target
  let direction = true, requests = 0, reads = 0
  const { targetReader } = createModuleLoader({ '@jetlinks-web-core/object-capability/api': { objectCapabilitiesApi: () => ({
    candidates: async () => {
      requests++
      return [{ id: 'site', relations: [{ relation: 'supply', reverse: direction, name: 'Feeds', reverseName: 'Fed by', targetType: 'pump' }] },
        { id: 'pump', name: 'Pump', relations: [] }]
    },
    models: async () => { reads++; return business() },
  }) } })('components/ProcessEditor/service.ts')
  const read = targetReader(subject)
  assert.equal((await read.actions(target)).length, 1)
  assert.deepEqual(await read.path(target), ['Fed by → Pump'])
  await read.conditions(target)
  assert.equal(requests, 1)
  assert.equal(reads, 1)
  direction = false
  assert.deepEqual(await targetReader(subject).conditions(target), [])
  await assert.rejects(targetReader(subject).actions(target), /Unavailable path/)
  assert.equal(reads, 1)
})

test('explicit current references are scoped to the resolved endpoint and never silently retargeted', async t => {
  const target = { type: 'building', id: 'b1', related: { relation: 'contains', objectType: 'pump' } }
  let people = ['u1'], constrained = true
  const api = {
    models: async () => business([assign.inputs[0], { ...person, expands: {
      reference: { targetType: 'user', relationId: 'manages', reverse: true, matchCurrent: constrained } } }, text]),
    resolve: async spec => {
      if (spec.objectId === 'b1') return { objects: [{ type: 'pump', id: 'p1' }] }
      assert.deepEqual(spec, { objectType: 'pump', objectId: 'p1', related: { objectType: 'user', relation: 'manages', options: { reverse: true } } })
      return { objects: people.map(id => ({ type: 'user', id })) }
    },
    objects: async (_, ids) => ids.map(id => ({ id, name: 'User ' + id })),
  }
  const { targetReader } = createModuleLoader({ '@jetlinks-web-core/object-capability/api': { objectCapabilitiesApi: () => api } })('components/ProcessEditor/service.ts')
  const { editor, current } = setup(t, processAction([{ ...assigned, target }]))
  const omitted = setup(t, processAction([{ ...assigned, target, args: assigned.args.slice(1) }])).editor
  const selected = async () => {
    const read = targetReader()
    const [raw] = await read.actions(target)
    assert.equal(raw.fields[0].choices[0].current, undefined)
    return read.bind(raw, target)
  }
  assert.deepEqual((await selected()).fields[0].choices[0].current, { type: 'user', id: 'u1', name: 'User u1' })
  assert.ok(await editor.validate(targetReader()))
  assert.equal(await omitted.validate(targetReader()), false)
  people = ['u2']
  assert.equal(await editor.validate(targetReader()), false)
  assert.equal(readProcessValue(current.value)[0].args[0].value, 'u1')
  people = []
  assert.ok(await omitted.validate(targetReader()))
  assert.equal(await editor.validate(targetReader()), false)
  people = ['u1', 'u2']
  assert.equal(await selected(), undefined)
  constrained = false
  assert.ok(await editor.validate(targetReader()))
})

test('numeric editing preserves invalid text and validates precision before committing', () => {
  const { scalarInput, matchesValue } = load('components/ProcessEditor/catalog.ts')
  const input = { valueType: { type: 'double', min: 2, max: 8, scale: 1 } }
  for (const raw of ['12', '5.34', '1e-7', '9007199254740993', '4.0000000000000001']) {
    const value = scalarInput('double', raw)
    assert.equal(matchesValue(value, input), false)
  }
  assert.equal(scalarInput('double', '5.2'), 5.2)
  assert.equal(scalarInput('string', '012'), '012')
})

test('object parameters follow the parent declaration independently of child requirements', () => {
  const { operationFields } = load('components/ProcessEditor/catalog.ts')
  const child = { id: 'city', name: 'City', valueType: { type: 'string' }, expands: { required: true } }
  const address = { id: 'address', name: 'Address', valueType: { type: 'object', properties: [child, optional] } }
  const inputs = item => operationOptions(business([assign.inputs[0], item]))
  const [item] = inputs(address)
  assert.equal(item.fields[0].required, false)
  assert.deepEqual(operationFields(item, { args: [] }), [])
  assert.equal(operationFields(item, { args: [{ path: ['address', 'city'] }] })[0].input.id, 'city')
  for (const required of [{ ...address, expands: { required: true } },
    { ...address, valueType: { ...address.valueType, expands: { required: true } } }]) {
    assert.equal(operationFields(inputs(required)[0], { args: [] }), undefined)
  }
  const [both] = inputs({ ...address, expands: { required: true },
    valueType: { ...address.valueType, properties: [child, text] } })
  const city = { path: ['address', 'city'] }, note = { path: ['address', 'message'] }
  assert.equal(operationFields(both, { args: [city] }), undefined)
  assert.equal(operationFields(both, { args: [city, city] }), undefined)
  assert.deepEqual(operationFields(both, { args: [note, city] }).map(f => f.input.id), ['message', 'city'])
  assert.deepEqual(inputs({ ...address, valueType: { type: 'object', properties: [child, child] } }), [])
  const unsupported = { ...address, valueType: { type: 'object', properties: [child, { ...text, valueType: { type: 'array' } }] } }
  assert.deepEqual(inputs(unsupported)[0].fields, [])
  assert.deepEqual(inputs({ ...unsupported, expands: { required: true } }), [])
})

test('number-coded categories have no implicit order, even for an existing comparison', () => {
  const { comparisonOperators, valueHint } = load('components/ProcessEditor/catalog.ts')
  const { matchesCondition } = load('components/ProcessEditor/service.ts')
  const category = { ...field, metadata: { ...field.metadata, valueType: {
    type: 'enum', valueType: { type: 'int' }, elements: [{ text: 'Online', value: 5 }, { text: 'Store', value: 7 }] } } }
  assert.deepEqual(comparisonOperators(category.metadata), ['eq', 'ne'])
  assert.equal(matchesCondition({ ...measure, kind: 'wait' }, [category]), false)
  assert.ok(matchesCondition({ ...measure, kind: 'branch', operator: 'eq' }, [category]))
  assert.ok(comparisonOperators(field.metadata).includes('gt'))
  assert.equal(valueHint(field.metadata, 12).key, 'range')
  assert.equal(valueHint(field.metadata, 5.34).key, 'precision')
})

test('only the chosen action resolves a constrained parameter, with failures isolated from other actions', async t => {
  const models = business([assign.inputs[0], { ...person, expands: { reference: {
    targetType: 'user', relationId: 'assigned', matchCurrent: true } } }])
  models[0].metadata.functions.push({ id: 'reschedule', name: 'Reschedule', expands: { functionKind: 'action', automatable: true } })
  let requests = 0
  const loader = createModuleLoader({ '@jetlinks-web-core/object-capability/api': { objectCapabilitiesApi: () => ({
    models: async () => models, resolve: async () => { requests++; throw new Error('unavailable') }
  }) } })
  const { targetReader, loadCatalogs, targetSetKey } = loader('components/ProcessEditor/service.ts')
  const other = { ...assigned, capability: 'reschedule', args: [] }
  assert.equal((await targetReader().actions(other.target)).length, 2)
  assert.notEqual(targetSetKey([assigned]), targetSetKey([other]))
  const { editor } = setup(t, processAction([other]))
  assert.ok(await editor.validate(targetReader()))
  assert.equal(requests, 0)
  await assert.rejects(loadCatalogs([assigned], targetReader()), /unavailable/)
  assert.equal(requests, 1)
  const scope = effectScope()
  t.after(() => scope.stop())
  const edit = scope.run(() => loader('components/ProcessEditor/useOperationEditor.ts').useOperationEditor({ initial: other }))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 1)
  edit.choose(edit.options.value.find(option => option.capability === 'assign'))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(edit.referenceFailed.value, true)
  assert.equal(edit.valid.value, false)
  edit.choose(edit.options.value.find(option => option.capability === 'reschedule'))
  assert.equal(edit.valid.value, true)
  assert.equal(requests, 2)
})

test('compound values share one expression and round trip by exact paths, independent of object order', () => {
  const args = [
    { name: '流量', path: ['settings', 'rate.now'], value: 0, unit: 'l/s' },
    { name: '开关', path: ['settings', 'enabled'], value: false, valueLabel: '关' },
    { name: '负责人', path: ['settings', 'owner'], referenceType: 'user', value: 'u1', valueLabel: '小李' },
    { name: '目标', path: ['settings', 'goal'], reading: { id: 'value.x', name: '本次值', path: ['properties', 'value.x'], type: 'number', unit: 'l/s' } },
  ]
  const group = { ...action, args }
  const saved = processAction([group])
  const [command, done] = saved.config.template.root.body
  assert.equal(done.type, 'end')
  assert.deepEqual(saved.config.template.actions[command.id].parameters, { settings: 'object' })
  const root = command.arguments.settings.root
  assert.equal(root.type, 'object')
  assert.equal(root.entries['rate.now'].value, 0)
  assert.equal(root.entries.enabled.value, false)
  assert.equal(root.entries.goal.type, 'reference')
  root.entries = Object.fromEntries(Object.entries(root.entries).reverse())
  assert.deepEqual(readProcessValue(saved), [group])
  const labels = saved.options.labels[command.id].fields
  const second = labels[1]
  labels[1] = labels[0]
  assert.equal(readProcessValue(saved), undefined)
  labels[1] = second
  labels.pop()
  assert.equal(readProcessValue(saved), undefined)
  assert.throws(() => processAction([{ ...action, args: [args[0], args[0]] }]))
  assert.throws(() => processAction([{ ...action, args: [args[0], { ...args[1], path: ['settings'] }] }]))
  const single = processAction([{ ...action, args: [args[0]] }])
  assert.equal(Object.values(single.options.labels)[0].fields[0].member, undefined)
  assert.deepEqual(readProcessValue(single)[0].args, [args[0]])
})

test('every member stays editable in both registered and generic sentences', () => {
  const multi = { ...step, args: [
    { name: '流量', path: ['settings', 'rate'], value: 0 },
    { name: '开关', path: ['settings', 'enabled'], value: false },
  ] }
  const registry = presentation('将{target}的{field:settings}{action}为{value:settings}')
  const { operationRows } = load('components/ProcessEditor/sentence.ts')
  const rows = operationRows(multi, t, registry)
  assert.deepEqual(rows.map(row => row.map(word => word.edit)), [['target', undefined, 'action'], ['field:0', 0], ['field:1', 1]])
  assert.deepEqual(rows.slice(1).map(row => row.map(word => word.text)), [['流量', '0'], ['开关', '否']])
  registry.get('pump').members[0].verb = () => '设置'
  assert.equal(operationText({ ...multi, args: multi.args.slice(0, 1) }, t, registry), '将一号泵的流量设置为0')
  assert.deepEqual(operationParts(multi, t, registry).flatMap(p => p.edit === undefined ? [] : [p.edit]),
    ['target', 'field:0', 'action', 0, 'field:1', 1])
  assert.equal(operationText(multi, t), '让一号泵调速，将流量设为0，将开关设为否')
  assert.equal(operationText(multi, t, presentation('{target}{action}')), operationText(multi, t))
})

test('a selected optional object includes all mandatory children and can be removed together', async t => {
  const field = { id: 'details', name: '详情', valueType: { type: 'object', properties: [
    text, { id: 'priority', name: '顺序', valueType: { type: 'int', expands: { required: true } } }, optional,
  ] } }
  const source = business([assign.inputs[0], field])
  const loader = createModuleLoader({ '@jetlinks-web-core/object-capability/api': {
    objectCapabilitiesApi: () => ({ models: async () => source }),
  } })
  const scope = effectScope()
  t.after(() => scope.stop())
  const edit = scope.run(() => loader('components/ProcessEditor/useOperationEditor.ts').useOperationEditor({ initial: { ...assigned, args: [] } }))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(edit.valid.value, true)
  edit.addField(edit.optional.value[0])
  assert.deepEqual(edit.draft.value.args.map(arg => arg.path[1]), ['message', 'priority'])
  assert.equal(edit.valid.value, false)
  edit.changeField(0, 'notify')
  assert.equal(edit.draft.value.args[0].path[1], 'message')
  edit.setValue(edit.draft.value.args[0], '复查')
  edit.setValue(edit.draft.value.args[1], '0')
  assert.equal(edit.valid.value, true)
  edit.addField(edit.optional.value[0])
  edit.setValue(edit.draft.value.args[2], false)
  assert.deepEqual(edit.draft.value.args.map(arg => arg.value), ['复查', 0, false])
  assert.deepEqual(edit.optional.value, [])
  edit.removeField(2)
  assert.equal(edit.optional.value[0].choices[0].id, 'notify')
  edit.removeField(0)
  assert.deepEqual(edit.draft.value.args, [])
  assert.equal(edit.valid.value, true)
})

test('required objects allow multiple distinct choices but cannot be saved empty', async t => {
  const field = { id: 'settings', name: '设置', expands: { required: true }, valueType: { type: 'object', properties: [
    { id: 'level', name: '等级', valueType: { type: 'int' } }, optional,
  ] } }
  const loader = createModuleLoader({ '@jetlinks-web-core/object-capability/api': {
    objectCapabilitiesApi: () => ({ models: async () => business([assign.inputs[0], field]) }),
  } })
  const scope = effectScope()
  t.after(() => scope.stop())
  const edit = scope.run(() => loader('components/ProcessEditor/useOperationEditor.ts').useOperationEditor({ initial: { ...assigned, args: [] } }))
  await new Promise(resolve => setImmediate(resolve))
  edit.choose(edit.options.value[0])
  assert.equal(edit.valid.value, false)
  edit.addField(edit.optional.value[0])
  assert.equal(edit.valid.value, false)
  edit.setValue(edit.draft.value.args[1], false)
  assert.equal(edit.valid.value, false)
  assert.equal(edit.draft.value.args.length, 2)
  edit.changeField(1, 'level')
  assert.equal(edit.draft.value.args[1].path[1], 'notify')
  edit.setValue(edit.draft.value.args[0], '0')
  assert.equal(edit.valid.value, true)
  edit.setValue(edit.draft.value.args[0], '')
  assert.equal(edit.valid.value, false)
  edit.setValue(edit.draft.value.args[0], 0)
  assert.deepEqual(edit.draft.value.args.map(arg => arg.value), [0, false])
  edit.removeField(0)
  edit.removeField(0)
  assert.deepEqual(edit.draft.value.args.map(arg => arg.value), [false])
})

test('flat mappings observe compiler limits per object and preserve scalar precision', () => {
  const { operationFields, matchesValue } = load('components/ProcessEditor/catalog.ts')
  const { fitsObjectExpression } = load('components/Expression/validation.ts')
  const make = keys => {
    const properties = keys.map(id => ({ ...optional, id }))
    const [option] = operationOptions(business([assign.inputs[0], { id: 'values', expands: { required: true }, valueType: { type: 'object', properties } }]))
    return option && operationFields(option, { args: keys.map(id => ({ path: ['values', id] })) })
  }
  const keys = Array.from({ length: 128 }, (_, i) => 'field.' + i)
  assert.equal(make(keys.slice(1)).length, 127)
  assert.equal(make(keys), undefined)
  assert.equal(make(['x'.repeat(129)]), undefined)
  assert.equal(make(keys.slice(1).map(id => "'".repeat(50) + id)), undefined)
  assert.ok(fitsObjectExpression(new Map([['x'.repeat(128), 'step1_arg0']])))
  const input = { valueType: { type: 'float' } }
  for (const value of [0, 0.1, -1.25, 1.2345678]) assert.ok(matchesValue(value, input))
  for (const value of [1.23456789, 1e-49, 16777217]) assert.equal(matchesValue(value, input), false)
  const multi = { ...optional, valueType: { type: 'enum', multi: true, elements: [{ value: 'a' }] } }
  assert.equal(operationOptions(business([assign.inputs[0], multi]))[0].fields.length, 0)
  assert.deepEqual(operationOptions(business([assign.inputs[0], { ...multi, expands: { required: true } }])), [])
})

test('a constrained sibling binds by its own relation and save rechecks the original reference', async t => {
  let id = 'u1'
  const constrained = { ...person, expands: { required: true, reference: { targetType: 'user', relationId: 'owns', matchCurrent: true } } }
  const field = { id: 'details', expands: { required: true }, valueType: { type: 'object', properties: [text, constrained] } }
  const api = {
    models: async () => business([assign.inputs[0], field]),
    resolve: async spec => {
      assert.equal(spec.objectId, assigned.target.id)
      assert.equal(spec.related.relation, 'owns')
      return { objects: id ? [{ type: 'user', id, name: id }] : [] }
    },
    objects: async (_, ids) => ids.map(id => ({ id, name: id })),
  }
  const { targetReader } = createModuleLoader({ '@jetlinks-web-core/object-capability/api': { objectCapabilitiesApi: () => api } })('components/ProcessEditor/service.ts')
  const args = assigned.args.map(arg => ({ ...arg, path: ['details', ...arg.path] }))
  const { editor, current } = setup(t, processAction([{ ...assigned, args }]))
  assert.ok(await editor.validate(targetReader()))
  id = 'u2'
  assert.equal(await editor.validate(targetReader()), false)
  id = ''
  assert.equal(await editor.validate(targetReader()), false)
  assert.equal(readProcessValue(current.value)[0].args[0].value, 'u1')
})

test('shared validation checks references inside branches and does not silently enable reliable waits', async () => {
  const { validateProcess, readProcess, processText } = load('components/ProcessEditor/model.ts')
  const tree = readProcessValue(processAction([branch]))
  const nested = tree[0].whenTrue[0]
  nested.args.push({ path: ['recipient'], name: 'recipient', referenceType: 'person', value: 'gone' })
  const recipient = { id: 'recipient', name: 'recipient', valueType: { type: 'string' }, expands: { reference: { targetType: 'person' } } }
  const read = { ...validRead, references: async group => group.indexOf(nested),
    actions: async () => [{ provider: nested.provider, capability: nested.capability,
      fields: [{ key: 'recipient', nested: false, choices: [recipient] }] }] }
  const result = await validateProcess(tree, read)
  assert.equal(result.issue.index, 2)
  assert.equal(result.issue.reason, 'missingReference')
  assert.equal((await validateProcess(tree, read, undefined, true)).issue.reason, 'noLiveRecovery')
  const saved = processAction([branch])
  const steps = readProcess(saved.config, saved.options)
  const nestedWait = steps[0].whenTrue[1]
  const display = { labels: new Map([[nestedWait, { ...nestedWait, name: '实时压力' }]]) }
  assert.match(processText(steps, t, undefined, undefined, display), /如果.*等到.*实时压力.*否则/)
  assert.equal(nestedWait.name, '压力')
  const ja = JSON.parse((await import('node:fs')).readFileSync(new URL('../src/locales/lang/ja.json', import.meta.url), 'utf8'))
  const summary = processText([nestedWait], (key, values = {}) => ja[key].replace(/\{([^}]+)\}/g, (_, name) => values[name]))
  assert.match(summary, /の压力が3 kPa以下/)
})

test('input support can be discovered after loading a saved process', t => {
  const conditions = ref(false)
  const { editor } = setup(t, processAction([branch]), { conditions })
  assert.equal(editor.editable.value, false)
  conditions.value = true
  assert.equal(editor.editable.value, true)
  assert.equal(editor.conditions, true)
})

test('comparison and action inputs require the selected source even with matching paths and units', () => {
  const { sameReading } = load('components/ProcessEditor/catalog.ts')
  const field = { type: 'number', unit: 'C', id: 'avg', path: ['value'], configId: 'room' }
  assert.ok(sameReading(field, { ...field, name: 'Average' }))
  assert.ok(sameReading(field, { ...field, origin: ['metric', 'room'] }))
  assert.equal(sameReading(field, { ...field, configId: 'outside' }), false)
  assert.equal(sameReading(field, { ...field, id: 'max' }), false)
})
