import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const root = resolve(import.meta.dirname, '../src/components/ConditionFilter')
const require = createRequire(import.meta.url)
const operatorMessages = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/locales/lang/zh.json'), 'utf8'))
let nextKey = 0
const dependencies = {
  'vue-i18n': { useI18n: () => ({ t: (key, values = {}) => key.includes('.operatorExample.')
    ? Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), operatorMessages[key] || key) : key,
    locale: vue.ref('zh'), te: key => Object.hasOwn(operatorMessages, key) }) },
  '@jetlinks-web/utils': { randomString: () => `key-${++nextKey}` },
  '@jetlinks-web/core': { request: { get: () => { throw new Error('Unexpected remote request') } } },
  '@jetlinks-web-core/locales': { __esModule: true, default: { global: { t: key => key, te: () => false, locale: vue.ref('zh') } } },
}

const loadFilterModule = createDashboardLoader(dependencies)
const { loadObjectQueryFields, querySpecFields, rebindQueryTerms } = loadFilterModule('components/ConditionFilter/querySpec.ts')
const { decodeConditionFilterQuery, buildQueryFilter } = loadFilterModule('components/ConditionFilter/utils.ts')

// Run the real SFC setup and local query transforms with Vue's reactive scheduler.
// Only rendering, i18n and network boundaries are replaced; input handlers stay real.
const loadComponent = (name, render = false) => {
  const cache = new Map()
  const load = (filename, component = false) => {
    if (cache.has(filename)) return cache.get(filename).exports
    const module = { exports: {} }
    cache.set(filename, module)
    let source = readFileSync(filename, 'utf8')
    if (component) source = compileScript(parse(source, { filename }).descriptor, { id: name, inlineTemplate: render }).content
    const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
    const imports = id => {
      if (Object.hasOwn(dependencies, id)) return dependencies[id]
      if (id.endsWith('.vue')) return render && id.endsWith('/ValueItem.vue') ? load(resolve(dirname(filename), id), true) : {}
      if (id.startsWith('.')) return load(resolve(dirname(filename), `${id}.ts`))
      return require(id)
    }
    new Function('require', 'module', 'exports', ...Object.keys(vue), code)(imports, module, module.exports, ...Object.values(vue))
    return module.exports
  }
  const component = load(resolve(root, name), true).default
  if (!render) component.render = () => null
  return component
}

const renderer = vue.createRenderer({
  createElement: tag => ({ tag, children: [] }),
  createText: text => ({ text }), createComment: text => ({ text }),
  insert: (child, parent, anchor) => {
    if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1)
    child.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
  },
  remove: child => {
    if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1)
    child.parent = null
  },
  setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: child => child.parent, nextSibling: child => child.parent?.children[child.parent.children.indexOf(child) + 1] || null,
})

const fields = [
  { title: 'Time', dataIndex: 'requestTime', search: { type: 'date', rename: 'timestamp', defaultTermType: 'btw', defaultValue: [1000, 2000] } },
  { title: 'URL', dataIndex: 'url', search: { type: 'string' } },
  { title: 'Count', dataIndex: 'count', search: { type: 'number' } },
  { title: 'Status', dataIndex: 'status', search: { type: 'select', options: [{ label: 'OK', value: 0 }] } },
]

const mountFilter = ({ bindModel = true, ...initialProps } = {}, storage = new Map()) => {
  const timers = new Map()
  let timerKey = 0
  const previousWindow = globalThis.window
  const previousDocument = globalThis.document
  globalThis.window = {
    atob, btoa,
    setTimeout: (fn, delay) => { const id = ++timerKey; timers.set(id, { fn, delay }); return id },
    clearTimeout: id => timers.delete(id),
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  }
  globalThis.document = { activeElement: null }
  const changes = []
  const models = []
  const props = vue.reactive({ fields, ...(bindModel && { modelValue: [] }), ...initialProps })
  const component = loadComponent('ConditionFilter.vue')
  const app = renderer.createApp({
    setup: () => () => vue.h(component, {
      ...props,
      'onUpdate:modelValue': bindModel ? value => { models.push(value); props.modelValue = value } : undefined,
      'onUpdate:where': value => { if ('where' in props) props.where = value },
      onChange: value => changes.push(value),
    }),
  })
  app.mount({ children: [] })
  const instance = app._instance.subTree.component
  let stopped = false
  return {
    props, changes, models, timers, state: vue.proxyRefs(instance.setupState.editor), api: instance.exposed,
    drain: () => { const tasks = [...timers.values()]; timers.clear(); tasks.forEach(task => task.fn()) },
    stop: () => {
      if (stopped) return
      stopped = true
      app.unmount()
      globalThis.window = previousWindow
      globalThis.document = previousDocument
    },
  }
}

const url = value => ({ column: 'url', termType: 'eq', value, type: 'and' })

const settleFields = () => new Promise(resolve => setImmediate(resolve))
const idField = { id: 'id', valueType: { type: 'string' }, operators: ['eq'] }
const dynamicFields = (objectType, pending) => loadObjectQueryFields({
  describeObjects: async () => ({ properties: [idField], fieldSources: [{}] }),
  resolveQueryFields: (target, columns, signal) => new Promise((resolve, reject) => {
    pending.push({ target, columns, signal, reject, succeed: (property = {}) => resolve(columns.map(column => ({
      reference: { column },
      declaration: { metadata: { querySpec: { properties: [
        { id: column, name: target.objectType, valueType: { type: 'string' }, operators: ['eq', 'like'], ...property },
      ] } } },
    }))) })
  }),
}, { objectType })

test('a retired dynamic operator keeps the original filters until the user removes it', async () => {
  const id = { column: 'id', termType: 'eq', value: 'A' }
  const modelValue = [id, { column: 'remote', termType: 'present', type: 'and' }]
  const where = 'id = A and remote present'
  for (const binding of [{ modelValue }, { bindModel: false, where }, { modelValue, where }]) {
    const pending = []
    const h = mountFilter({ fields: await dynamicFields('current', pending), ...binding })
    try {
      pending[0].succeed()
      await settleFields()
      assert.equal(h.state.fieldSchemasError, true)
      assert.equal(h.state.termsModel[1].termType, 'present')
      if (binding.where) assert.equal(h.props.where, where)
      if (binding.modelValue) assert.deepEqual(h.props.modelValue, modelValue)
      assert.equal(h.api.getRouteQuery(), undefined)
      h.state.triggerSearch()
      assert.equal(h.changes.length, 0)
      h.state.onRemoveTerm(h.state.termsModel[1].key)
      await settleFields()
      assert.equal(h.state.fieldSchemasError, false)
      h.state.triggerSearch()
      assert.deepEqual(h.changes.at(-1).filter.terms, [id])
      assert.ok(h.api.getRouteQuery())
    } finally { h.stop() }
  }
})

test('a scope change rechecks the selected operation and its input even when the column survives', async () => {
  const numeric = { valueType: { type: 'double' } }
  const present = inputs => ({ operators: ['present'], operatorMetadata: [{ id: 'present', inputs }] })
  const scalar = present([{ id: 'value', ...numeric }])
  const named = present([{ id: 'limit', ...numeric }])
  const latest = properties => ({ operators: ['latest'], operatorMetadata: [{ id: 'latest', inputs: [
    { id: 'value', valueType: { type: 'array' }, expands: { querySpec: { properties } } },
  ] }] })
  const time = { id: 'time', valueType: { type: 'date' }, operators: ['gt'] }
  const reading = { id: 'value', ...numeric, ...present([]) }
  for (const [term, before, after] of [
    [{ column: 'remote', termType: 'gt', value: 10 }, { ...numeric, operators: ['gt'] }, { ...numeric, operators: ['eq'] }],
    [{ column: 'remote', termType: 'present' }, present([]), scalar],
    [{ column: 'remote', termType: 'present', value: 1 }, scalar, named],
    [{ column: 'remote', termType: 'present', value: { limit: 1 } }, named, scalar],
    [{ column: 'remote', termType: 'present', value: { limit: 0 } }, named,
      present([{ id: 'limit', ...numeric }, { id: 'unit', ...numeric, expands: { required: true } }])],
    [{ column: 'remote', termType: 'latest', value: [{ column: 'value', termType: 'present' }] },
      latest([reading, time]), latest([time])],
    [{ column: 'remote', termType: 'latest', value: [{ column: 'value', termType: 'present' }] },
      latest([reading, time]), latest([{ ...reading, ...scalar }, time])],
  ]) {
    const pending = []
    const h = mountFilter({ fields: await dynamicFields('old', pending), modelValue: [term] })
    try {
      pending[0].succeed(before)
      await settleFields()
      const saved = h.api.getRouteQuery()
      assert.ok(saved)
      h.props.fields = await dynamicFields('new', pending)
      await vue.nextTick()
      pending[1].succeed(after)
      await settleFields()
      assert.equal(h.state.fieldSchemasError, true)
      assert.deepEqual(h.props.modelValue, [term])
      assert.equal(h.api.getRouteQuery(), undefined)
      h.state.triggerSearch()
      assert.equal(h.changes.length, 0)
      const reload = h.state.reloadFields()
      pending[2].succeed(before)
      await reload
      await settleFields()
      assert.equal(h.api.getRouteQuery(), saved)
      h.state.triggerSearch()
      assert.deepEqual(h.changes.at(-1).filter.terms, [term])
    } finally { h.stop() }
  }
})

test('a bare operator in a saved where cannot become an incomplete draft after resolution', async () => {
  const pending = []
  const where = 'id = A and remote present'
  const h = mountFilter({ fields: await dynamicFields('current', pending), where, bindModel: false })
  try {
    pending[0].succeed({ operators: ['present'],
      operatorMetadata: [{ id: 'present', inputs: [{ id: 'value', valueType: { type: 'double' } }] }] })
    await settleFields()
    h.state.triggerSearch()
    assert.equal(h.state.fieldSchemasError, true)
    assert.equal(h.props.where, where)
    assert.equal(h.api.getRouteQuery(), undefined)
    assert.equal(h.changes.length, 0)
  } finally { h.stop() }
})

test('where received during a scope change uses the new field type even when the old label is retained', async () => {
  const pending = []
  const h = mountFilter({ fields: await dynamicFields('old', pending), bindModel: false, where: 'enabled = X' })
  try {
    pending[0].succeed()
    await settleFields()
    h.props.fields = await dynamicFields('new', pending)
    await vue.nextTick()
    h.props.where = 'enabled = false'
    await vue.nextTick()
    assert.equal(h.changes.length, 0)
    pending[1].succeed({ valueType: { type: 'boolean' }, operators: ['eq'] })
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ column: 'enabled', termType: 'eq', value: false }]])
    assert.equal(h.props.where, 'enabled = false')
  } finally { h.stop() }
})

test('the latest where keeps its literal types and declared operands across a pending lookup', async () => {
  const pending = []
  const h = mountFilter({ fields: await dynamicFields('current', pending), where: 'remote exists "0"', bindModel: false })
  try {
    h.props.where = 'remote exists 0'
    await vue.nextTick()
    const valueType = { type: 'long' }
    pending[0].succeed({ valueType, operators: ['exists'],
      operatorMetadata: [{ id: 'exists', inputs: [{ id: 'value', valueType }] }] })
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ column: 'remote', termType: 'exists', value: 0 }]])
    assert.equal(h.props.where, 'remote exists 0')
    assert.deepEqual(decodeConditionFilterQuery(h.api.getRouteQuery())[0].value, 0)
  } finally { h.stop() }
})

test('selecting a QuerySpec field leaves a new draft editable without a schema error', async () => {
  const h = mountFilter({ fields: querySpecFields({ properties: [idField] }) })
  try {
    await h.state.onSelectField('id')
    await vue.nextTick()
    assert.equal(h.state.fieldSchemasError, false)
    assert.equal(h.changes.length, 0)
    h.state.onValueInput({ target: { value: 'A' } })
    h.state.onValueKeydown({ key: 'Enter', preventDefault() {} })
    await vue.nextTick()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ column: 'id', termType: 'eq', value: 'A' }]])
  } finally { h.stop() }
})

const nameField = { dataIndex: 'name', title: 'Name', search: { type: 'string', termTypeOptions: ['like', 'eq'] } }
const scopedFields = id => [nameField, ...querySpecFields({ properties: [
  { id, valueType: { type: 'double' }, operators: ['gt'], expands: { querySemanticKey: 'temperature' } },
] })]

test('edits during a scope change reach the bound draft before the parent rebinds it', async () => {
  const before = scopedFields('group'), after = scopedFields('exact')
  const reading = { column: 'group', termType: 'gt', value: 12 }
  const name = { column: 'name', termType: 'like', value: 'A', type: 'and' }
  const h = mountFilter({ fields: before, modelValue: [reading] })
  try {
    h.props.fields = [nameField]
    await settleFields()
    await h.state.onSelectField('name')
    h.state.onValueInput({ target: { value: 'A' } })
    h.state.onValueKeydown({ key: 'Enter', preventDefault() {} })
    await settleFields()
    h.state.triggerSearch()
    assert.equal(h.changes.length, 0)
    assert.equal(h.api.getRouteQuery(), undefined)
    assert.deepEqual(h.props.modelValue, [reading, name])
    h.props.modelValue = rebindQueryTerms(h.props.modelValue, before, after)
    h.props.fields = after
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ ...reading, column: 'exact' }, { ...name, value: '%A%' }]])
  } finally { h.stop() }
})

test('edits stay bound during lookup and after failure without submitting an unconfirmed filter', async () => {
  const pending = []
  const remote = { column: 'remote', termType: 'eq', value: 'A' }
  const local = { column: 'id', termType: 'eq', value: 'B' }
  const h = mountFilter({ fields: await dynamicFields('current', pending), modelValue: [remote] })
  try {
    await h.state.onSelectField('id')
    h.state.onValueInput({ target: { value: 'B' } })
    h.state.onValueKeydown({ key: 'Enter', preventDefault() {} })
    await settleFields()
    assert.equal(h.state.fieldSchemasLoading, true)
    assert.deepEqual(h.props.modelValue, [remote, { ...local, type: 'and' }])
    pending.at(-1).reject(new Error('unavailable'))
    await settleFields()
    h.state.onChangeLogic(1, 'or')
    await settleFields()
    assert.deepEqual(h.props.modelValue, [remote, { ...local, type: 'or' }])
    assert.equal(h.api.getRouteQuery(), undefined)
    assert.equal(h.changes.length, 0)
    h.state.onRemoveTerm(h.state.termsModel[0].key)
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[local]])
  } finally { h.stop() }
})

test('an unfinished comparison stays editable after rebinding and remounting the bound draft', async () => {
  const before = scopedFields('group'), after = scopedFields('exact')
  const name = { column: 'name', termType: 'eq', value: 'A' }
  const h = mountFilter({ fields: before, modelValue: [name] })
  try {
    await h.state.onSelectField('group')
    await settleFields()
    h.props.modelValue = rebindQueryTerms(h.props.modelValue, before, after)
    h.props.fields = after
    await settleFields()
    assert.equal(h.state.fieldSchemasError, false)
    assert.deepEqual(h.api.getFilter().terms, [name])
    assert.deepEqual(h.props.modelValue, [name, { column: 'exact', termType: 'gt', type: 'and' }])
  } finally { h.stop() }
  const restored = mountFilter({ fields: after, modelValue: h.props.modelValue })
  try {
    await settleFields()
    assert.equal(restored.state.fieldSchemasError, false)
    restored.state.onRemoveTerm(restored.state.termsModel[0].key)
    await settleFields()
    assert.deepEqual(restored.props.modelValue, [{ column: 'exact', termType: 'gt' }])
    assert.equal(restored.api.getRouteQuery(), '')
    assert.equal(restored.changes.length, 0)
    restored.state.triggerSearch()
    assert.deepEqual(restored.changes.map(change => change.filter.terms), [[]])
  } finally { restored.stop() }
})

for (const next of ['removed', 'nullary']) {
  test(`a draft cannot activate when its operator becomes ${next} on the same column`, async () => {
    const valueType = { type: 'double' }
    const declaration = inputs => querySpecFields({ properties: [{ id: 'reading', valueType,
      operators: inputs ? ['present'] : ['eq'], operatorMetadata: inputs ? [{ id: 'present', inputs }] : [] }] })
    const h = mountFilter({ fields: declaration([{ id: 'value', valueType }]) })
    try {
      await h.state.onSelectField('reading')
      await settleFields()
      assert.equal(h.api.getRouteQuery(), '')
      h.props.fields = declaration(next === 'removed' ? undefined : [])
      await settleFields()
      h.state.triggerSearch()
      assert.equal(h.changes.length, 0)
      assert.equal(h.api.getRouteQuery(), undefined)
      assert.deepEqual(h.props.modelValue, [{ column: 'reading', termType: 'present' }])
    } finally { h.stop() }
  })
}

test('returning to the previous where cancels the intervening field lookup', async () => {
  const pending = []
  const h = mountFilter({ fields: await dynamicFields('first', pending), bindModel: false, where: 'id = A' })
  try {
    await settleFields()
    h.props.where = 'remote = B'
    await settleFields()
    h.props.where = 'id = A'
    await settleFields()
    assert.equal(pending[0].signal.aborted, true)
    pending[0].succeed()
    await settleFields()
    assert.equal(h.props.where, 'id = A')
    assert.deepEqual(h.api.getFilter().terms, [{ column: 'id', termType: 'eq', value: 'A' }])
    assert.ok(h.changes.every(change => change.where === 'id = A'))
  } finally { h.stop() }
})

test('a new external model supersedes the initial where during dynamic restoration', async () => {
  const pending = []
  const h = mountFilter({ fields: await dynamicFields('first', pending), where: 'remote = A' })
  try {
    const next = [{ column: 'remote', termType: 'eq', value: 'B' }]
    await vue.nextTick()
    h.props.modelValue = next
    await vue.nextTick()
    pending[0].succeed()
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [next])
    assert.equal(h.props.where, 'remote = B')
    assert.deepEqual(h.api.getFilter().terms, next)
  } finally { h.stop() }
})

test('removing another filter during lookup preserves the resolved type of the remaining where clause', async () => {
  const pending = []
  const h = mountFilter({ fields: await dynamicFields('first', pending), bindModel: false, where: 'enabled = false and id = A' })
  try {
    h.state.onRemoveTerm(h.state.termsModel[1].key)
    await settleFields()
    assert.equal(h.changes.length, 0)
    pending.at(-1).succeed({ valueType: { type: 'boolean' }, operators: ['eq'] })
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ column: 'enabled', termType: 'eq', value: false }]])
    assert.equal(h.props.where, 'enabled = false')
  } finally { h.stop() }
})

test('removing a pending nullary filter submits once even if its value was missing from the initial projection', async () => {
  const pending = []
  const id = { column: 'id', termType: 'eq', value: 'A' }
  const h = mountFilter({ fields: await dynamicFields('first', pending),
    modelValue: [id, { column: 'remote', termType: 'present', type: 'and' }] })
  try {
    await settleFields()
    assert.equal(h.changes.length, 0)
    h.state.onRemoveTerm(h.state.termsModel[1].key)
    await settleFields()
    assert.equal(pending[0].signal.aborted, true)
    pending[0].succeed({ operators: ['present'], operatorMetadata: [{ id: 'present', inputs: [] }] })
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[id]])
    assert.deepEqual(h.props.modelValue, [id])
  } finally { h.stop() }
})

test('external dynamic terms wait for the latest schema, including edits during loading, and submit once', async () => {
  const pending = []
  const term = { column: 'remote', termType: 'eq', value: 'a' }
  const h = mountFilter({ fields: await dynamicFields('first', pending) })
  try {
    h.props.modelValue = [term]
    await vue.nextTick()
    h.props.modelValue = [{ ...term, value: 'b' }]
    await vue.nextTick()
    assert.equal(h.changes.length, 0)
    assert.equal(pending.length, 1)
    pending[0].succeed()
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ ...term, value: 'b' }]])
    h.props.modelValue = [{ ...term, column: 'old' }]
    await vue.nextTick()
    h.props.modelValue = [{ ...term, column: 'new' }]
    await vue.nextTick()
    assert.equal(pending[1].signal.aborted, true)
    pending[1].succeed()
    await settleFields()
    assert.equal(h.changes.length, 1)
    pending[2].succeed()
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms[0].column), ['remote', 'new'])
  } finally { h.stop() }
})

test('where and exposed setters resolve the active terms even without a model binding', async () => {
  const terms = [{ column: 'remote', termType: 'like', value: 'abc' }]
  for (const apply of [
    h => { h.props.where = 'remote like abc' },
    h => h.api.setTerms(terms),
    h => h.api.setFilter({ terms }),
    h => h.api.setWhere('remote like abc'),
  ]) {
    const pending = []
    const h = mountFilter({ bindModel: false, fields: await dynamicFields('first', pending), where: '' })
    try {
      apply(h)
      if (!h.props.where) assert.equal(h.api.getRouteQuery(), undefined)
      await settleFields()
      assert.equal(h.changes.length, 0)
      assert.deepEqual(pending.map(request => request.columns), [['remote']])
      pending[0].succeed()
      await settleFields()
      assert.deepEqual(h.changes.map(change => change.filter.terms), [[{ ...terms[0], value: '%abc%' }]])
      assert.equal(h.props.where, 'remote like %abc%')
      h.props.fields = await dynamicFields('next', pending)
      await vue.nextTick()
      assert.equal(pending[1].target.objectType, 'next')
      pending[1].reject(new Error('unavailable'))
      await settleFields()
      assert.equal(h.api.getRouteQuery(), undefined)
      h.state.triggerSearch()
      assert.equal(h.changes.length, 1)
      assert.equal(h.state.termsModel[0].value, 'abc')
    } finally { h.stop() }
  }
})

test('where-only restoration applies the resolved field type without a first search', async () => {
  const h = mountFilter({ bindModel: false, fields: [], where: 'enabled = false', resolveFields: async () =>
    querySpecFields({ properties: [{ id: 'enabled', valueType: { type: 'boolean' }, operators: ['eq'] }] }) })
  try {
    await settleFields()
    assert.equal(h.state.termsModel[0].value, false)
    assert.equal(h.changes.length, 0)
    h.state.triggerSearch()
    assert.equal(h.changes[0].filter.terms[0].value, false)
  } finally { h.stop() }
})

test('model feedback during setWhere keeps the original expression until the schema arrives', async () => {
  const h = mountFilter({ fields: [], where: '', resolveFields: async () =>
    querySpecFields({ properties: [{ id: 'enabled', valueType: { type: 'boolean' }, operators: ['eq'] }] }) })
  try {
    h.api.setWhere('enabled = false')
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms[0].value), [false])
    assert.equal(h.props.where, 'enabled = false')
    assert.equal(h.props.modelValue[0].value, false)
  } finally { h.stop() }
})

test('dynamic route encoding uses resolved operands and raw editor values across remounts', async () => {
  const declaration = { metadata: { querySpec: { properties: [
    { id: 'remote', valueType: { type: 'double' }, operators: ['present'], operatorMetadata: [{ id: 'present', inputs: [] }] },
    { id: 'label', valueType: { type: 'string' }, operators: ['like'] },
  ] } } }
  const requests = []
  const fields = await loadObjectQueryFields({
    describeObjects: async () => ({ properties: [idField], fieldSources: [{}] }),
    resolveQueryFields: async (_, columns) => {
      requests.push(columns)
      return columns.map(column => ({ reference: { column }, declaration }))
    },
  }, { objectType: 'first' })
  const terms = [{ column: 'id', termType: 'eq', value: 'A' }, { type: 'or', terms: [
    { column: 'remote', termType: 'present' }, { column: 'label', termType: 'like', value: 'abc', type: 'and' },
  ] }]
  let h = mountFilter({ fields, modelValue: terms })
  try {
    assert.equal(h.api.getRouteQuery(), undefined)
    await settleFields()
    const q = h.api.getRouteQuery()
    const where = h.api.getWhere()
    assert.match(where, /remote present/)
    const expected = h.api.getFilter()
    assert.equal(expected.terms[1].terms[1].value, '%abc%')
    assert.equal(requests.length, 1)
    const restored = decodeConditionFilterQuery(q, fields)
    assert.equal(restored[1].terms[0].termType, 'present')
    assert.equal(restored[1].terms[1].value, 'abc')
    h.stop()
    h = mountFilter({ fields, modelValue: restored })
    await settleFields()
    assert.deepEqual(h.api.getFilter(), expected)
    assert.equal(h.api.getRouteQuery(), q)
    assert.deepEqual(requests, [['label', 'remote'], ['label', 'remote']])
    h.stop()
    h = mountFilter({ fields, bindModel: false, where })
    await settleFields()
    assert.deepEqual(h.api.getFilter(), expected)
    assert.equal(h.api.getRouteQuery(), q)
    assert.equal(h.changes.length, 0)
  } finally { h.stop() }
})

test('initial restoration stays quiet even when the resolved schema normalizes the value', async () => {
  const pending = []
  const term = { column: 'remote', termType: 'like', value: 'abc' }
  const h = mountFilter({ fields: await dynamicFields('first', pending), modelValue: [term] })
  try {
    pending[0].succeed()
    await settleFields()
    assert.equal(h.changes.length, 0)
    assert.equal(h.api.getFilter().terms[0].value, '%abc%')
    h.props.modelValue = [{ ...term, value: 'next' }]
    await settleFields()
    assert.deepEqual(h.changes.map(change => change.filter.terms[0].value), ['%next%'])
  } finally { h.stop() }
})

test('editing during refresh or after denial never promotes an old label to an authorized field', async () => {
  const pending = []
  const remote = { column: 'remote', termType: 'eq', value: 'a' }
  const local = { column: 'id', termType: 'eq', value: 'b', type: 'and' }
  const h = mountFilter({ fields: await dynamicFields('old', pending), modelValue: [remote] })
  try {
    pending[0].succeed()
    await settleFields()
    h.props.fields = await dynamicFields('current', pending)
    await vue.nextTick()
    assert.equal(h.state.columnsMap.remote.title, 'old')
    h.props.modelValue = [remote, local]
    await vue.nextTick()
    assert.equal(h.state.fieldSchemasLoading, true)
    assert.equal(h.changes.length, 0)
    pending.at(-1).reject(new Error('403'))
    await settleFields()
    assert.equal(h.state.fieldSchemasError, true)
    h.props.modelValue = [remote]
    await vue.nextTick()
    assert.equal(h.state.fieldSchemasLoading, true)
    assert.deepEqual(pending.at(-1).columns, ['remote'])
    pending.at(-1).reject(new Error('403'))
    await settleFields()
    h.state.triggerSearch()
    assert.equal(h.changes.length, 0)
    h.props.modelValue = [remote, local]
    await vue.nextTick()
    assert.equal(h.state.fieldSchemasLoading, true)
    assert.equal(pending.at(-1).target.objectType, 'current')
    pending.at(-1).succeed()
    await settleFields()
    assert.equal(h.state.columnsMap.remote.title, 'current')
    assert.deepEqual(h.changes.map(change => change.filter.terms), [[remote, local]])
  } finally { h.stop() }
})

const structuredFields = querySpecFields({
  properties: [
    idField,
    { id: 'owner', valueType: { type: 'object', properties: [idField] }, operators: ['eq'] },
    { id: 'reading', name: 'Reading', valueType: { type: 'double' }, operators: ['matches'],
      operatorMetadata: [{ id: 'matches', name: 'Matches', inputs: [{
        id: 'value', valueType: { type: 'array' }, expands: { querySpec: { properties: [
          { id: 'value', name: 'Value', valueType: { type: 'double' }, operators: ['gt'] },
          { id: 'limit', name: 'Limit', valueType: { type: 'int' }, operators: ['eq'] },
        ] } },
      }] }] },
  ], operands: { eq: 'single' },
})

test('nested labels and summaries retain native leaves and both sides of mixed comparisons', async () => {
  const leaf = { column: 'value', termType: 'gt', value: 12 }
  const child = { column: 'limit', termType: 'eq', value: 0 }
  const term = terms => ({ column: 'reading', termType: 'matches', value: [{ ...leaf, terms }] })
  const h = mountFilter({ fields: structuredFields, modelValue: [term([])] })
  try {
    await vue.nextTick()
    assert.match(h.state.summary, /Value.*12/)
    assert.match(h.state.getValueLabel(h.state.termsModel[0]), /Value.*12/)
    assert.deepEqual(h.api.getFilter().terms[0].value, [leaf])
    h.props.modelValue = [term([child])]
    await vue.nextTick()
    assert.match(h.state.summary, /Value.*12.*Limit.*0/)
    assert.match(h.state.getValueLabel(h.state.termsModel[0]), /Value.*12.*Limit.*0/)
    assert.deepEqual(h.changes.at(-1).filter.terms[0].value, [leaf, { terms: [child], type: 'and' }])
    assert.deepEqual(h.props.modelValue, [term([child])])
  } finally { h.stop() }
})

test('a bound where follows resolved values without blocking later model changes', async () => {
  const pending = []
  const h = mountFilter({ fields: await dynamicFields('first', pending), where: '' })
  const like = value => [{ column: 'remote', termType: 'like', value }]
  try {
    h.props.modelValue = [{ column: 'id', termType: 'eq', value: 'A' }]
    await settleFields()
    h.props.modelValue = like('a')
    await vue.nextTick()
    h.props.modelValue = like('abc')
    await vue.nextTick()
    assert.equal(h.props.where, 'id = A')
    pending[0].succeed()
    await settleFields()
    assert.equal(h.props.where, 'remote like %abc%')
    assert.equal(h.props.where, h.api.getWhere())
    h.props.modelValue = like('def')
    await settleFields()
    assert.equal(h.props.where, 'remote like %def%')
    assert.deepEqual(h.props.modelValue, like('def'))
    assert.deepEqual(h.changes.map(change => change.filter.terms[0].value), ['A', '%abc%', '%def%'])
  } finally { h.stop() }
})

test('a bound where cannot overwrite structured terms and still accepts external scalar edits', async () => {
  const scalar = { column: 'id', termType: 'eq', value: 'A' }
  const nested = { column: 'reading', termType: 'matches', type: 'and', value: [{ column: 'value', termType: 'gt', value: 0 }] }
  const owner = { column: 'owner', termType: 'eq', value: { id: 'A' } }
  const h = mountFilter({ fields: structuredFields, where: '' })
  try {
    for (const terms of [[scalar], [scalar, nested], [owner], [scalar]]) {
      h.props.modelValue = terms
      await settleFields()
      assert.deepEqual(h.props.modelValue, terms)
      assert.deepEqual(h.changes.at(-1).filter.terms, terms)
      assert.equal(h.props.where, terms.length === 1 && terms[0] === scalar ? 'id = A' : '')
    }
    h.props.where = 'id = B'
    await settleFields()
    assert.deepEqual(h.api.getFilter().terms, [{ ...scalar, value: 'B' }])
    assert.equal(h.changes.length, 5)
  } finally { h.stop() }
})

test('switching an unfinished range to a list submits and saves only the completed endpoint', async () => {
  for (const valueType of [{ type: 'long', min: 0, unit: 'milliseconds' }, { type: 'double' }, { type: 'date' }]) {
    const fields = querySpecFields({ properties: [{ id: 'metric', valueType, operators: ['gt', 'btw', 'in', 'nin'] }],
      operands: { gt: 'single', btw: 'range', in: 'list', nin: 'list' } })
    const h = mountFilter({ fields, modelValue: [{ column: 'metric', termType: 'gt', value: 60000 }] })
    try {
      const key = h.state.termsModel[0].key
      for (const termType of ['in', 'nin']) {
        h.state.onTermTypeChange(key, 'btw')
        await settleFields()
        h.state.onValuePanelOpenChange(key, false)
        await settleFields()
        assert.equal(h.api.getRouteQuery(), '')
        h.state.onTermTypeChange(key, termType)
        await settleFields()
        const expected = { terms: [{ column: 'metric', termType, value: [60000] }] }
        assert.deepEqual(h.changes.at(-1).filter, expected)
        const restored = decodeConditionFilterQuery(h.api.getRouteQuery(), fields)
        assert.deepEqual(buildQueryFilter(restored, fields), expected)
      }
      assert.equal(h.changes.length, 2)
    } finally { h.stop() }
  }
})

test('remounting a bound where preserves comparison characters and following typed terms', async () => {
  const fields = querySpecFields({ properties: [
    { id: 'url', valueType: { type: 'string' }, operators: ['eq'] },
    { id: 'enabled', valueType: { type: 'boolean' }, operators: ['eq'] },
    { id: 'elapsed', valueType: { type: 'long', unit: 'milliseconds', min: 0 }, operators: ['in'] },
  ] })
  const modelValue = [{ column: 'url', termType: 'eq', value: '/devices?state=active' },
    { column: 'enabled', termType: 'eq', value: false, type: 'and' },
    { column: 'elapsed', termType: 'in', value: [0, 60000], type: 'and' }]
  let h = mountFilter({ fields, modelValue, where: '' })
  try {
    await settleFields()
    const where = h.props.where
    assert.ok(where)
    h.stop()
    h = mountFilter({ fields, modelValue, where })
    await settleFields()
    assert.deepEqual(h.props.modelValue, modelValue)
    assert.deepEqual(h.api.getFilter().terms, modelValue)
    assert.equal(h.changes.length, 0)
    h.stop()
    // 旧版未给比较符加引号，无法完整解析时保留同时保存的原生条件。
    h = mountFilter({ fields, modelValue, where: 'url = /devices?state=active and enabled = false and elapsed in (0, 60000)' })
    await settleFields()
    assert.deepEqual(h.api.getFilter().terms, modelValue)
    assert.equal(h.props.where, where)
  } finally { h.stop() }
})

test('new conditions recommend operators by value semantics and preserve saved comparisons', async () => {
  const cases = [
    ['duration', 'number', 'gt', {}],
    ['temperature', 'number', 'gt', {}],
    ['id', 'number', 'gt', {}],
    ['code', 'string', 'like', {}],
    ['identifier', 'string', 'eq', { defaultTermType: 'eq' }],
    ['createdAt', 'date', 'btw', {}],
    ['enabled', 'select', 'eq', { options: [{ value: false, label: 'No' }] }],
    ['status', 'select', 'eq', {}],
    ['products', 'select', 'in', { optionPanel: { multiple: true } }],
    ['name', 'string', 'like', {}],
    ['configured', 'number', 'eq', { defaultTermType: 'eq' }],
    ['custom', 'number', 'lte', { recommendTermType: () => 'lte' }],
    ['restricted', 'number', 'eq', { termTypeOptions: ['eq', 'not'] }],
  ]
  const schema = cases.map(([dataIndex, type, , config]) => ({ dataIndex, title: dataIndex, search: { type, ...config } }))
  const h = mountFilter({ fields: schema, modelValue: [{ column: 'duration', termType: 'eq', value: 0 }] })
  try {
    await vue.nextTick()
    for (const [column, , expected] of cases) {
      await h.state.onSelectField(column)
      await vue.nextTick()
      assert.equal(h.state.termsModel.at(-1).termType, expected, column)
    }
    assert.equal(h.api.getTerms()[0].termType, 'eq')
    assert.equal(h.api.getTerms()[0].value, 0)
  } finally { h.stop() }

  const component = loadComponent('ConditionInlineComposer.vue')
  const props = vue.reactive({ fields: schema, term: { column: 'duration', termType: 'eq', value: 0 } })
  const app = renderer.createApp({ setup() {
    vue.provide('columnsMapKey', Object.fromEntries(schema.map(field => [field.dataIndex, field])))
    return () => vue.h(component, props)
  } })
  app.mount({ children: [] })
  try {
    const state = app._instance.subTree.component.setupState
    assert.equal(state.draftTermType, 'eq')
    assert.equal(state.draftValue, 0)
    for (const [column, , expected] of cases) {
      state.onColumnSelect(column)
      assert.equal(state.draftTermType, expected, column)
    }
    props.term = { column: 'createdAt' }
    await vue.nextTick()
    assert.equal(state.draftTermType, 'btw')
    assert.deepEqual(state.draftValue, [undefined, undefined])
  } finally { app.unmount() }
})

test('keyword shortcuts follow field declarations without name guesses and keep range drafts incomplete', async () => {
  const h = mountFilter({ fields: [
    { dataIndex: 'duration', title: 'ID', search: { type: 'number' } },
    { dataIndex: 'id', title: 'Duration', search: { type: 'number' } },
    { dataIndex: 'code', title: 'Code', search: { type: 'string' } },
    { dataIndex: 'exact', title: 'Exact', search: { type: 'string', defaultTermType: 'eq' } },
    { dataIndex: 'window', title: 'Window', search: { type: 'number', defaultTermType: 'btw', termTypeOptions: ['eq', 'btw'] } },
  ] })
  try {
    h.state.fieldKeyword = '12'
    await vue.nextTick()
    const suggestion = column => h.state.fieldOptions.find(field => field.dataIndex === column).quickSuggestion
    assert.equal(suggestion('duration').termType, 'gt')
    assert.equal(suggestion('id').termType, 'gt')
    assert.equal(suggestion('code').termType, 'like')
    assert.equal(suggestion('exact').termType, 'eq')
    assert.deepEqual(suggestion('window').value, [12, undefined])
    await h.state.onSelectField('window')
    assert.deepEqual(h.api.getTerms(), [], 'a range still requires its second endpoint')
  } finally { h.stop() }
})

test('remote fields use their own schema and standard terms without a wrapper value', async () => {
  const field = { dataIndex: 'semantic.temperature', title: 'Temperature (Product A)', icon: 'DashboardOutlined', example: 'Temperature > 40 ℃', search: { type: 'number', defaultTermType: 'gt' } }
  const h = mountFilter({ fields: [{ dataIndex: 'catalog', title: 'Catalog', search: { type: 'string',
    loadSuggestions: async () => [{ key: field.dataIndex, title: 'Temperature', field }],
  } }] })
  try {
    h.state.fieldPanelOpen = true; h.state.fieldKeyword = 'temp'
    await vue.nextTick(); h.drain(); await new Promise(resolve => setImmediate(resolve)); await vue.nextTick()
    await h.state.onSelectField(h.state.fieldOptions[0].optionKey)
    await vue.nextTick()
    const term = h.state.termsModel[0]
    assert.equal(term.column, field.dataIndex)
    assert.equal(h.state.columnsMap[field.dataIndex].search.type, 'number')
    assert.equal(h.state.columnsMap[field.dataIndex].title, 'Temperature (Product A)')
    assert.deepEqual(h.api.getTerms(), [], 'an example must not become a submitted value')
    h.state.onApplyPanelValue(term.key, { column: field.dataIndex, termType: 'gt', value: 40 })
    await vue.nextTick()
    assert.equal(h.api.getFilter().terms[0].column, field.dataIndex)
    assert.equal(h.api.getFilter().terms[0].termType, 'gt')
    assert.equal(h.api.getFilter().terms[0].value, 40)
    h.state.fieldPanelOpen = true; h.state.fieldKeyword = 'temp'
    await vue.nextTick(); h.drain(); await new Promise(resolve => setImmediate(resolve)); await vue.nextTick()
    assert.equal(h.state.fieldOptions.filter(option => option.dataIndex === field.dataIndex).length, 1, 'a resolved field must not duplicate its remote candidate')
  } finally { h.stop() }
})

test('field restoration leaves provider-specific request budgets to the resolver', async () => {
  const terms = Array.from({ length: 130 }, (_, index) => ({ column: `external.${index}`, termType: 'eq', value: index }))
  let resolved = []
  const h = mountFilter({ fields: [], modelValue: terms, resolveFields: async columns => {
    resolved = columns
    return columns.map(column => ({ dataIndex: column, title: column, search: { type: 'number' } }))
  } })
  try {
    await new Promise(resolve => setImmediate(resolve)); await vue.nextTick()
    assert.equal(resolved.length, 130)
    assert.equal(h.state.fieldSchemasError, false)
    assert.equal(h.state.columnsMap['external.129'].dataIndex, 'external.129')
    assert.equal(h.api.getTerms().length, 130)
  } finally { h.stop() }
})

test('saved unknown fields survive schema loading, failures and a changed authorization context', async () => {
  const requests = []
  const column = 'semantic.saved'
  const h = mountFilter({ fields: [], modelValue: [{ column, termType: 'eq', value: false }],
    resolveFields: (columns, context) => new Promise(resolve => requests.push({ columns, context, resolve })),
  })
  const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await vue.nextTick() }
  try {
    await vue.nextTick()
    assert.equal(h.api.getTerms()[0].column, column)
    assert.equal(h.api.getTerms()[0].value, false)
    h.state.triggerSearch(); assert.equal(h.changes.length, 0)
    h.props.fieldContext = 'another-user'; await vue.nextTick()
    assert.equal(requests[0].context.signal.aborted, true)
    requests[0].resolve([{ dataIndex: column, title: 'Private field', search: { type: 'number' } }]); await settle()
    assert.equal(h.state.columnsMap[column], undefined)
    requests[1].resolve([]); await settle()
    assert.equal(h.state.fieldSchemasError, true)
    assert.equal(h.api.getTerms()[0].value, false)
    h.state.triggerSearch(); assert.equal(h.changes.length, 0)
    const reload = h.state.reloadFields()
    requests[2].resolve([{ dataIndex: column, title: 'Ready', search: { type: 'select', options: [{ value: false, label: 'No' }] } }])
    await reload; await settle()
    h.state.triggerSearch()
    assert.equal(h.changes.at(-1).filter.terms[0].value, false)
    const encoded = h.api.getTerms()
    h.props.modelValue = [{ column, termType: 'missing' }]; await settle()
    assert.equal(h.api.getFilter().terms[0].termType, 'missing')
    assert.equal(encoded[0].column, column)
  } finally { h.stop() }
})

test('refreshing selected fields keeps their labels until the resolver confirms availability', async () => {
  const requests = []
  const column = 'semantic.saved'
  const resolveFields = () => new Promise(resolve => requests.push(resolve))
  const h = mountFilter({ fields: [], modelValue: [{ column, termType: 'gt', value: 30 }], resolveFields })
  const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await vue.nextTick() }
  const field = title => ({ dataIndex: column, title, search: { type: 'number' } })
  try {
    requests[0]([field('Energy')]); await settle()
    h.props.resolveFields = () => resolveFields(); await vue.nextTick()
    assert.equal(h.state.fieldSchemasLoading, true)
    assert.equal(h.state.columnsMap[column].title, 'Energy')
    h.state.triggerSearch(); assert.equal(h.changes.length, 0)
    requests[1]([field('Updated energy')]); await settle()
    assert.equal(h.state.columnsMap[column].title, 'Updated energy')
    assert.equal(h.state.fieldSchemasLoading, false)
    const reload = h.state.reloadFields()
    assert.equal(h.state.columnsMap[column].title, 'Updated energy')
    requests[2]([]); await reload; await settle()
    assert.equal(h.state.columnsMap[column], undefined)
    assert.equal(h.state.fieldSchemasError, true)
    assert.equal(h.api.getTerms()[0].value, 30)
    h.state.triggerSearch(); assert.equal(h.changes.length, 0)
  } finally { h.stop() }
})

test('remote candidates keep one query field, ignore stale responses and commit only complete values', async () => {
  const requests=[]
  const h=mountFilter({fields:[{title:'Measurement',dataIndex:'measurement',search:{type:'component',
    loadSuggestions:(keyword,context)=>new Promise(resolve=>requests.push({keyword,context,resolve})),
  }}]})
  const settle=async()=>{await new Promise(resolve=>setImmediate(resolve));await vue.nextTick()}
  try {
    h.state.fieldPanelOpen=true
    h.state.fieldKeyword='温度'
    await vue.nextTick();h.drain()
    assert.equal(requests.length,1)
    h.state.fieldKeyword='压力'
    await vue.nextTick();h.drain()
    assert.equal(requests[0].context.signal.aborted,true)
    requests[0].resolve([{key:'stale',title:'Old temperature',draftValue:{source:'old'}}])
    requests[1].resolve([
      {key:'A',title:'压力',description:'Product A',draftValue:{source:'A'}},
      {key:'B',title:'压力',description:'Product B',draftValue:{source:'B'}},
    ])
    await settle()
    assert.deepEqual(h.state.fieldOptions.map(option=>option.description),['Product A','Product B'])
    assert.equal(h.state.fieldSuggestionsLoading,false)
    assert.equal(h.changes.length,0)
    h.state.fieldPanelActiveIndex=1
    h.state.selectActiveFieldOption()
    await vue.nextTick()
    const term=h.state.termsModel[0]
    assert.equal(term.column,'measurement')
    assert.equal(h.state.valueEditorSeedMap[term.key].source,'B')
    assert.deepEqual(h.api.getTerms(),[])
    assert.equal(h.changes.length,0)
    h.state.onApplyPanelValue(term.key,{column:'measurement',termType:'eq',value:{source:'B',operator:'gt',value:40}},{close:true,source:'commit'})
    await vue.nextTick();h.drain();await vue.nextTick()
    assert.equal(h.api.getTerms()[0].value.source,'B')
    assert.equal(h.api.getTerms()[0].value.value,40)
    assert.equal(h.state.valueEditorSeedMap[term.key],undefined)

    h.state.startFieldEdit(term.key)
    h.state.fieldKeyword='压力'
    await vue.nextTick();h.drain()
    requests.at(-1).resolve([{key:'A',title:'压力',draftValue:{source:'A'}}])
    await settle()
    h.state.selectActiveFieldOption()
    await vue.nextTick()
    assert.equal(h.state.valueEditorSeedMap[term.key].source,'A')
    assert.equal(h.api.getTerms()[0].value.source,'B','replacing a source stays a draft until confirmation')
    h.state.onValuePanelOpenChange(term.key,false)
    await vue.nextTick()
    assert.equal(h.api.getTerms()[0].value.source,'B','cancelling keeps the previous condition')
    assert.equal(h.state.valueEditorSeedMap[term.key],undefined)
  } finally {h.stop()}
})

test('remote candidates wait for composition and expose failures without losing local suggestions', async () => {
  let calls=0
  const h=mountFilter({fields:[{title:'Name',dataIndex:'name',search:{type:'string'}},
    {title:'Measurement',dataIndex:'measurement',search:{type:'component',loadSuggestions:async()=>{calls++;throw new Error('unavailable')}}}]})
  try {
    h.state.fieldPanelOpen=true;h.state.fieldComposing=true;h.state.fieldKeyword='温度'
    await vue.nextTick();h.drain();assert.equal(calls,0)
    h.state.onTailKeydown({key:'Enter',isComposing:true,preventDefault:()=>{}})
    h.state.onFieldKeydown({key:'Enter',isComposing:true,preventDefault:()=>{}})
    assert.equal(h.state.termsModel.length,0,'composition Enter must not accept a local fallback')
    h.state.fieldComposing=false
    await vue.nextTick();h.drain()
    await new Promise(resolve=>setImmediate(resolve));await vue.nextTick()
    assert.equal(calls,1)
    assert.equal(h.state.fieldSuggestionsError,true)
    assert.deepEqual(h.state.fieldOptions.map(option=>option.dataIndex),['name'])
  } finally {h.stop()}
})

const remoteCandidate = index => {
  const field = { dataIndex: `remote.${index}`, title: `Reading ${index}`, search: { type: 'number' } }
  return { key: field.dataIndex, title: field.title, field }
}
const settleSuggestions = async h => {
  await vue.nextTick(); h.drain()
  await new Promise(resolve => setImmediate(resolve)); await vue.nextTick()
}

test('empty input browses remote pages without truncation, duplicate entries or resetting keyboard position', async () => {
  const pages = []
  const h = mountFilter({ fields: [fields[1], { dataIndex: 'catalog', title: 'Catalog', search: {
    type: 'string', loadSuggestions: async (keyword, { pageIndex }) => {
      pages.push([keyword, pageIndex])
      return { items: Array.from({ length: 20 }, (_, index) => remoteCandidate(index + pageIndex * 19)), hasMore: pageIndex === 0 }
    },
  } }] })
  try {
    h.state.fieldPanelOpen = true
    await settleSuggestions(h)
    assert.deepEqual(pages, [['', 0]])
    assert.equal(h.state.fieldOptions.length, 21)
    h.state.fieldPanelActiveIndex = 18
    await h.state.loadMoreFields(); await vue.nextTick()
    assert.deepEqual(pages, [['', 0], ['', 1]])
    assert.equal(h.state.fieldOptions.length, 40)
    assert.equal(h.state.fieldPanelActiveIndex, 18)
    assert.equal(h.state.fieldSuggestionsHasMore, false)
    await h.state.loadMoreFields()
    assert.equal(pages.length, 2)
  } finally { h.stop() }
})

test('recent dynamic fields retain only ten references, move repeated selections first and resolve fresh visible labels', async () => {
  const storage = new Map()
  const candidates = Array.from({ length: 11 }, (_, index) => remoteCandidate(index))
  let hidden = -1
  let language = 'Reading'
  const catalog = { dataIndex: 'catalog', title: 'Catalog', search: {
    type: 'string', loadSuggestions: async () => candidates.filter(item => item.key !== `remote.${hidden}`),
    resolveFields: async columns => columns.filter(column => column !== `remote.${hidden}`).map(column => ({
      dataIndex: column, title: `${language} ${column}`, search: { type: 'number' },
    })),
  } }
  const schema = [fields[1], catalog]
  let h = mountFilter({ fields: schema }, storage)
  const select = async index => {
    h.state.fieldPanelOpen = true
    await settleSuggestions(h)
    await h.state.onSelectField(h.state.fieldOptions.find(field => field.dataIndex === `remote.${index}`).optionKey)
    await vue.nextTick(); h.api.clear(); await vue.nextTick()
  }
  try {
    for (let i = 0; i < 11; i++) await select(i)
    const key = 'condition-filter:recent:catalog'
    assert.deepEqual(JSON.parse(storage.get(key)), Array.from({ length: 10 }, (_, i) => `remote.${10 - i}`))
    await select(5)
    const saved = JSON.parse(storage.get(key))
    assert.equal(saved[0], 'remote.5'); assert.equal(new Set(saved).size, 10)
    h.stop()
    hidden = 5; language = '当前名称'
    h = mountFilter({ fields: schema }, storage)
    h.state.fieldPanelOpen = true
    await settleSuggestions(h)
    assert.equal(h.state.fieldOptions[0].dataIndex, 'remote.10')
    assert.equal(h.state.fieldOptions[0].title, '当前名称 remote.10')
    assert.equal(h.state.fieldOptions[9].dataIndex, 'url', 'ordinary fields follow the nine visible recent entries')
    assert.equal(h.state.fieldOptions.some(field => field.dataIndex === 'remote.5'), false)
    assert.equal(h.state.fieldOptions.filter(field => field.dataIndex === 'remote.10').length, 1)
    h.stop()
    h = mountFilter({ fields: schema, modelValue: [{ column: 'remote.1', termType: 'gt', value: 99 }] }, storage)
    await settleSuggestions(h)
    assert.deepEqual(JSON.parse(storage.get(key)), saved, 'route restoration does not count as use or persist values')
  } finally { h.stop() }
})

test('changing a search cancels an in-flight next page and prevents overlapping page requests', async () => {
  const requests = []
  const h = mountFilter({ fields: [{ dataIndex: 'catalog', title: 'Catalog', search: {
    type: 'string', loadSuggestions: (keyword, context) => new Promise(resolve => requests.push({ keyword, context, resolve })),
  } }] })
  try {
    h.state.fieldPanelOpen = true
    await vue.nextTick(); h.drain()
    requests[0].resolve({ items: [remoteCandidate(0)], hasMore: true })
    await settleSuggestions(h)
    const pending = h.state.loadMoreFields()
    void h.state.loadMoreFields()
    assert.equal(requests.length, 2)
    assert.equal(requests[1].context.pageIndex, 1)
    h.state.fieldKeyword = 'pressure'
    await vue.nextTick(); h.drain()
    assert.equal(requests[1].context.signal.aborted, true)
    requests[1].resolve({ items: [remoteCandidate(1)], hasMore: false })
    requests[2].resolve({ items: [remoteCandidate(2)], hasMore: false })
    await pending; await settleSuggestions(h)
    assert.deepEqual(h.state.fieldOptions.map(field => field.dataIndex), ['remote.2'])
  } finally { h.stop() }
})

test('history lookup failure keeps browsing available and retries without refetching a completed page', async () => {
  const storage = new Map([['condition-filter:recent:catalog', JSON.stringify(['remote.1'])]])
  let reads = 0
  let attempts = 0
  const h = mountFilter({ fields: [fields[1], { dataIndex: 'catalog', title: 'Catalog', search: {
    type: 'string', loadSuggestions: async () => { reads++; return [remoteCandidate(0)] },
    resolveFields: async () => {
      if (++attempts === 1) throw new Error('unavailable')
      return [remoteCandidate(1).field]
    },
  } }] }, storage)
  try {
    h.state.fieldPanelOpen = true
    await settleSuggestions(h)
    assert.deepEqual(h.state.fieldOptions.map(field => field.dataIndex), ['url', 'remote.0'])
    assert.equal(h.state.fieldSuggestionsError, true)
    await h.state.loadMoreFields(); await vue.nextTick()
    assert.equal(reads, 1)
    assert.equal(h.state.fieldSuggestionsError, false)
    assert.deepEqual(h.state.fieldOptions.map(field => field.dataIndex), ['remote.1', 'url', 'remote.0'])
    window.localStorage.setItem = () => { throw new Error('storage disabled') }
    await h.state.onSelectField(h.state.fieldOptions[0].optionKey)
    assert.equal(h.state.termsModel[0].column, 'remote.1')
  } finally { h.stop() }
})

test('the field menu requests another page near its bottom and pauses automatic retries after errors', async () => {
  let requests = 0
  const props = vue.reactive({ hasMore: true, loading: false, error: false })
  const app = renderer.createApp({ setup: () => () => vue.h(loadComponent('FieldSelectPanel.vue'), {
    ...props, onLoadMore: () => requests++,
  }) })
  app.mount({ children: [] })
  try {
    const state = app._instance.subTree.component.setupState
    state.listRef = { scrollHeight: 600, scrollTop: 0, clientHeight: 200 }
    state.loadNearBottom(); assert.equal(requests, 0)
    state.listRef.scrollTop = 300
    state.loadNearBottom(); assert.equal(requests, 1)
    props.loading = true; await vue.nextTick()
    state.loadNearBottom(); assert.equal(requests, 1)
    props.loading = false; props.error = true; await vue.nextTick()
    state.loadNearBottom(); assert.equal(requests, 1)
  } finally { app.unmount() }
})

test('appending candidates does not scroll an earlier active row back into view', async () => {
  let scrolls = 0
  const props = vue.reactive({ fields: [remoteCandidate(0).field], activeKey: 'remote.0', keyword: '' })
  const component = loadComponent('FieldSelectPanel.vue')
  const app = renderer.createApp({ setup: () => () => vue.h(component, props) })
  app.mount({ children: [] })
  try {
    const state = app._instance.subTree.component.setupState
    state.listRef = { scrollTop: 200, querySelectorAll: () => [
      { dataset: { fieldKey: 'remote.0' }, scrollIntoView: () => scrolls++ },
    ] }
    props.fields = [...props.fields, remoteCandidate(1).field]
    await vue.nextTick(); await vue.nextTick()
    assert.equal(state.listRef.scrollTop, 200)
    assert.equal(scrolls, 0)
    props.keyword = 'changed'
    await vue.nextTick()
    assert.equal(state.listRef.scrollTop, 0)
  } finally { app.unmount() }
})

test('typed field candidates rank exact, prefix and contained matches before literal fallbacks, with stable ties', async () => {
  const h = mountFilter({ fields: [
    {title:'关联设备',dataIndex:'related',search:{type:'string'}},
    {title:'设备名称',dataIndex:'name',search:{type:'string'}},
    {title:'设备',dataIndex:'device',search:{type:'string'}},
    {title:'设备编号',dataIndex:'code',search:{type:'string'}},
    {title:'备注',dataIndex:'remark',search:{type:'string'}},
  ] })
  try {
    h.state.fieldKeyword = '设备'
    await vue.nextTick()
    assert.deepEqual(h.state.fieldOptions.map(field=>field.dataIndex),['device','name','code','related','remark'])
    h.state.fieldKeyword = 'pump-1'
    await vue.nextTick()
    assert.deepEqual(h.state.fieldOptions.map(field=>field.dataIndex),['related','name','device','code','remark'])
    assert.equal(h.changes.length,0)
  } finally {h.stop()}
})

test('an exact option value outranks generic text fields and its hint uses the business label', async () => {
  const h = mountFilter({fields:[
    {title:'设备名称',dataIndex:'name',search:{type:'string'}},
    {title:'设备编号',dataIndex:'id',search:{type:'string'}},
    {title:'状态',dataIndex:'state',search:{type:'select',defaultTermType:'eq',options:[{label:'离线',value:'offline'}]}},
  ]})
  try {
    h.state.fieldKeyword='offline'
    await vue.nextTick()
    const best=h.state.fieldOptions[0]
    assert.equal(best.dataIndex,'state')
    assert.equal(best.quickSuggestion.value,'offline')
    assert.match(best.description,/离线/)
    assert.doesNotMatch(best.description,/offline/)
    assert.equal(h.changes.length,0)
  } finally {h.stop()}
})

test('typing a field name selects the field without a redundant pseudo-value hint', async () => {
  const h = mountFilter({fields:[
    {title:'归属',dataIndex:'assetOwnership',search:{type:'component'}},
    {title:'创建时间',dataIndex:'createTime',search:{type:'date'}},
  ]})
  try {
    for (const keyword of ['归属','创建时间']) {
      h.state.fieldKeyword=keyword
      await vue.nextTick()
      assert.equal(h.state.fieldOptions[0].title,keyword)
      assert.equal(h.state.fieldOptions[0].description,undefined)
      assert.equal(h.state.fieldOptions[0].quickSuggestion,undefined)
    }
    assert.equal(h.changes.length,0)
  } finally {h.stop()}
})

test('self-describing conditions omit a redundant single operator while other operations remain explicit', () => {
  const h = mountFilter({fields:[
    {title:'归属',dataIndex:'owner',search:{type:'component',termOptions:['eq'],formatValuePreview:value=>`分配给组织：${value}`}},
    {title:'名称',dataIndex:'name',search:{type:'string',termOptions:['eq']}},
    {title:'缺失信息',dataIndex:'missing',search:{type:'component',termOptions:['isnull'],formatValuePreview:()=>''}},
  ],modelValue:[{column:'owner',termType:'eq',value:'总公司'}]})
  try {
    assert.equal(h.state.showTermOperator({column:'owner',termType:'eq'}),false)
    assert.equal(h.state.showTermOperator({column:'owner',termType:'not'}),true)
    assert.equal(h.state.showTermOperator({column:'name',termType:'eq'}),true)
    assert.equal(h.state.showTermOperator({column:'missing',termType:'isnull'}),true)
    assert.equal(h.state.summary,'归属 分配给组织：总公司')
    assert.deepEqual(h.api.getFilter().terms,[{column:'owner',termType:'eq',value:'总公司'}])
  } finally {h.stop()}
})

test('ambiguous option matches keep the search keyword for explicit selection and never guess a value', async () => {
  const h = mountFilter({fields:[
    {title:'设备名称',dataIndex:'name',search:{type:'string'}},
    {title:'产品',dataIndex:'productId',search:{type:'select',defaultTermType:'in',options:[
      {label:'冷链车载终端',value:'p1'},{label:'冷链仓储终端',value:'p2'},
    ]}},
  ]})
  try {
    h.state.fieldKeyword='冷链'
    await vue.nextTick()
    const best=h.state.fieldOptions[0]
    assert.equal(best.dataIndex,'productId')
    assert.equal(best.quickSuggestion.value,undefined)
    assert.equal(best.quickSuggestion.panelKeyword,'冷链')
    h.state.onSelectField('productId')
    await vue.nextTick()
    assert.equal(h.state.getValuePanelKeyword(h.state.valuePanelTermKey),'冷链')
    assert.deepEqual(h.api.getFilter().terms,[])
    assert.equal(h.changes.length,0)
  } finally {h.stop()}
})

test('overflow floats by default while explicit multiline mode remains available', () => {
  const component = loadComponent('ConditionFilter.vue')
  assert.equal(component.props.compact.default, true)
  const h = mountFilter({ compact: false })
  try { assert.equal(h.state.compactExpanded, false); assert.equal(h.state.compactSummary, false) }
  finally { h.stop() }
})

test('default summary preserves groups, OR, zero and resolved option labels without changing query terms', async () => {
  const terms = [
    { column: 'name', termType: 'like', value: '123' },
    { type: 'or', terms: [
      { column: 'id', termType: 'eq', value: 0 },
      { column: 'org', termType: 'eq', value: 'private-id' },
    ] },
    { column: 'name', termType: 'eq' },
  ]
  const h = mountFilter({ modelValue: terms, fields: [
    { title: '名称', dataIndex: 'name', search: { type: 'string' } },
    { title: 'ID', dataIndex: 'id', search: { type: 'number' } },
    { title: '组织', dataIndex: 'org', search: { type: 'select', options: async () => [{ value: 'private-id', label: '生产组织' }] } },
  ] })
  try {
    await vue.nextTick()
    assert.match(h.state.summary, /^名称 .*123.*orCompact \(ID = 0 .*andCompact 组织 = 生产组织\)$/)
    assert.doesNotMatch(h.state.summary, /private-id/)
    assert.deepEqual(h.api.getFilter().terms, [
      { column: 'name', termType: 'like', value: '%123%' },
      { type: 'or', terms: [{ column: 'id', termType: 'eq', value: 0 }, { column: 'org', termType: 'eq', value: 'private-id', type: 'and' }] },
    ])
  } finally { h.stop() }
})

test('finishing overflow editing does not repeat a settled query', async () => {
  const h = mountFilter({ fields: [{ title: 'URL', dataIndex: 'url', search: { type: 'string' } }], modelValue: [url('/ready')] })
  try {
    await vue.nextTick()
    const before = h.changes.length
    h.state.finishCompactEditor(); await vue.nextTick(); await vue.nextTick()
    assert.equal(h.changes.length, before)
    assert.deepEqual(h.api.getFilter().terms, [{ column: 'url', termType: 'eq', value: '/ready' }])
  } finally { h.stop() }
})

for (const prop of ['fields', 'columns']) {
  test(`${prop}: supported operators follow type and declarations regardless of field name`, async () => {
    const field = (dataIndex, search = {}) => ({ title: dataIndex, dataIndex, search: { type: 'string', ...search } })
    const h = mountFilter({ fields: [], [prop]: [field('id'), field('parentId'), field('alias', { rename: 'id' })] })
    const options = key => h.state.getTermTypeOptions(h.state.columnsMap[key]).map(option => option.value)
    const textOps = ['like', 'nlike', 'eq', 'not']
    const allTextOps = [...textOps, 'isnull', 'notnull']
    try {
      assert.deepEqual(options('id'), allTextOps)
      assert.deepEqual(options('parentId'), allTextOps)
      assert.deepEqual(options('alias'), allTextOps)
      for (const [search, expected] of [
        [{ rename: 'id', termFilter: ['nlike'] }, ['like', 'eq', 'not', 'isnull', 'notnull']],
        [{ type: 'number' }, ['eq', 'not', 'gt', 'gte', 'lt', 'lte', 'isnull', 'notnull']],
        [{ type: 'select' }, ['in', 'nin', 'eq', 'not', 'isnull', 'notnull']],
        [{ rename: 'parentId' }, allTextOps],
        [{ termTypeOptions: ['eq', 'isnull'] }, ['eq', 'isnull']],
        [{ type: 'select', termOptions: [{ value: 'knowledge-tag-bind', label: '任意标签' }] }, ['knowledge-tag-bind']],
      ]) {
        h.props[prop] = [field('id', search)]
        await vue.nextTick()
        assert.deepEqual(options('id'), expected)
      }
    } finally { h.stop() }
  })
}

test('declared operators preserve saved null checks and exclude unsupported options on field switch', async () => {
  const h = mountFilter({ fields: [
    { dataIndex: 'id', title: 'ID', search: { type: 'string', defaultTermType: 'eq', termTypeOptions: ['like', 'nlike', 'eq', 'not'] } },
    { dataIndex: 'remark', title: '备注', search: { type: 'string' } },
  ] })
  try {
    for (const [termType, label] of [['isnull', '为空'], ['notnull', '不为空']]) {
      h.api.setTerms([{ column: 'id', termType }])
      assert.equal(h.state.getTermTypeReadableText(termType, h.state.columnsMap.id), label)
      assert.deepEqual(h.api.getFilter().terms, [{ column: 'id', termType, value: 1 }])
      h.api.setTerms([{ column: 'remark', termType }])
      h.state.applyFieldSelection(h.state.termsModel[0].key, 'id')
      assert.equal(h.state.termsModel[0].termType, 'eq')
      assert.deepEqual(h.api.getFilter().terms, [])
    }
    for (const [termType, expected] of [['like', '%dev-42%'], ['eq', 'dev-42']]) {
      h.api.setTerms([{ column: 'id', termType, value: 'dev-42' }])
      assert.deepEqual(h.api.getFilter().terms, [{ column: 'id', termType, value: expected }])
    }
    await vue.nextTick()
  } finally { h.stop() }
})

test('tree option labels include the full ancestor path without changing submitted values', async () => {
  const assetValue = id => JSON.stringify({ assetType: 'product', targets: [{ type: 'org', id }] })
  const tree = [{
    id: 'root', name: '一级组织', value: assetValue('root'),
    children: [{
      id: 'child', name: '二级组织', value: assetValue('child'),
      children: [{ id: 'leaf', name: '三级组织', value: assetValue('leaf') }],
    }],
  }]
  const column = { title: '所属组织', dataIndex: 'org', search: { type: 'treeSelect', options: tree } }
  const h = mountFilter({ fields: [column] })
  try {
    await vue.nextTick()
    for (const [value, label] of [
      [assetValue('root'), '一级组织'],
      [assetValue('child'), '一级组织/二级组织'],
      [assetValue('leaf'), '一级组织/二级组织/三级组织'],
      [[assetValue('child'), assetValue('leaf')], '一级组织/二级组织、一级组织/二级组织/三级组织'],
      ['missing', 'missing'],
    ]) {
      const term = { column: 'org', termType: Array.isArray(value) ? 'in' : 'eq', value }
      h.api.setTerms([term])
      await vue.nextTick()
      assert.equal(h.state.getValueLabel(h.state.termsModel[0]), label)
      assert.equal(h.state.getValueTooltip(h.state.termsModel[0]), label)
      assert.deepEqual(h.changes.at(-1).filter.terms[0].value, value)
    }
  } finally { h.stop() }
})

test('async tree options restore nested labels and recognize already loaded selected values', async () => {
  const value = JSON.stringify({ assetType: 'product', targets: [{ type: 'org', id: 'child' }] })
  let selectedLoads = 0
  const column = {
    title: '所属组织', dataIndex: 'org', search: {
      type: 'treeSelect',
      options: async () => [{ value: 'root', name: '一级组织', children: [{ value, name: '二级组织' }] }],
      optionPanel: { loadSelectedOptions: async () => { selectedLoads++; return [] } },
    },
  }
  const h = mountFilter({ fields: [column], modelValue: [{ column: 'org', termType: 'eq', value }] })
  try {
    await vue.nextTick()
    assert.equal(h.state.getValueLabel(h.state.termsModel[0]), '一级组织/二级组织')
    selectedLoads = 0
    await h.state.createOptionsLoader(column, h.state.termsModel[0])
    assert.equal(selectedLoads, 0)
    assert.equal(h.state.hasResolvedOptionValues(column, [value]), true)
    assert.equal(h.state.hasResolvedOptionValues(column, [value, 'missing']), false)

    const valuesColumn = {
      dataIndex: 'values', search: { type: 'tree', options: [
        { value: 'root', label: 'Root', children: [{ value: 0, label: 'Zero' }, { value: false, label: 'False' }] },
      ] },
    }
    assert.equal(h.state.getOptionLabel(valuesColumn, 0), 'Root/Zero')
    assert.equal(h.state.getOptionLabel(valuesColumn, false), 'Root/False')
    assert.equal(h.state.hasResolvedOptionValues(valuesColumn, [0, false]), true)
  } finally { h.stop() }
})

test('initial defaults are mirrored before the first external append and confirmed changes have no timer', async () => {
  const h = mountFilter()
  try {
    assert.equal(h.models[0][0].column, 'requestTime')
    assert.deepEqual(h.models[0][0].value, [1000, 2000])
    await vue.nextTick()
    h.props.modelValue = [...h.props.modelValue, url('/first')]
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.deepEqual(h.changes[0].filter.terms, [
      { column: 'timestamp', termType: 'btw', value: [1000, 2000] }, url('/first'),
    ])
    assert.equal(h.timers.size, 0)
    h.props.modelValue = [...h.props.modelValue]
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
  } finally { h.stop() }
})

test('same-turn external changes coalesce, incomplete edits stay quiet and manual refresh remains repeatable', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([...h.props.modelValue, url('/old')])
    h.api.setTerms([...h.props.modelValue, url('/latest')])
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.changes[0].terms.at(-1).value, '/latest')
    h.api.setTerms([...h.props.modelValue, { column: 'count', termType: 'eq' }])
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    h.state.triggerSearch()
    h.state.triggerSearch()
    assert.equal(h.changes.length, 3)
    assert.equal(h.timers.size, 0)
  } finally { h.stop() }
})

test('closing a cleared multi-select submits the remaining conditions exactly once', async () => {
  const selected = { column: 'status', termType: 'in', value: [0] }
  const h = mountFilter({ modelValue: [url('/kept'), selected] })
  try {
    await vue.nextTick()
    const term = h.state.termsModel.find(item => item.column === 'status')
    const change = value => h.state.onApplyPanelValue(term.key, { ...selected, value }, { close: false, allowEmpty: true })
    change([])
    await vue.nextTick()
    assert.equal(h.changes.length, 0)
    change([0])
    await vue.nextTick()
    assert.equal(h.changes.length, 0, 'reselecting before closing leaves the applied query unchanged')
    change([])
    await vue.nextTick()
    h.state.onValuePanelOpenChange(term.key, false)
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.deepEqual(h.changes[0].terms.map(({ column, value }) => [column, value]), [['url', '/kept']])
    assert.equal(h.timers.size, 0)
  } finally { h.stop() }
})

test('declared valueless operators submit immediately, preserve labels and reopen scalar drafts without placeholders', async () => {
  const field = { dataIndex: 'metric', title: 'Metric', search: {
    type: 'number', operands: { ready: 'none', exists: 'single' },
    termOptions: [{ value: 'ready', label: 'Ready' }, 'exists', 'empty', 'nempty'],
  } }
  const h = mountFilter({ fields: [field] })
  try {
    await vue.nextTick()
    await h.state.onSelectField(field.dataIndex)
    await vue.nextTick()
    const term = h.state.termsModel[0]
    assert.equal(h.state.summary, 'Metric Ready')
    assert.deepEqual(h.changes.at(-1).terms, [{ column: field.dataIndex, termType: 'ready' }])
    assert.equal(h.state.valuePanelTermKey, undefined)
    h.state.onTermTypeChange(term.key, 'exists')
    await vue.nextTick()
    assert.equal(h.state.valuePanelTermKey, term.key)
    assert.equal(h.changes.length, 1)
    h.state.onApplyPanelValue(term.key, { column: field.dataIndex, termType: 'exists', value: 0 })
    await vue.nextTick()
    assert.equal(h.changes.at(-1).terms[0].value, 0)
    for (const termType of ['empty', 'nempty', 'ready']) {
      h.state.onTermTypeChange(term.key, termType)
      await vue.nextTick()
      assert.equal(h.state.getValueLabel(h.state.termsModel[0]), '')
      assert.deepEqual(h.changes.at(-1).terms, [{ column: field.dataIndex, termType }])
    }
  } finally { h.stop() }
})

test('operator argument editing separates scalar values, waits for valid named inputs and previews the committed object', async () => {
  const properties = [
    { id: 'level', name: 'Level', expands: { required: true }, valueType: { type: 'int' } },
    { id: 'active', name: 'Active', valueType: { type: 'enum', expands: { required: true }, elements: [{ value: false, text: 'No' }] } },
  ]
  const field = { dataIndex: 'name', title: 'Name', search: {
    type: 'string', termOptions: ['eq', { value: 'match', label: 'Matches', valueField: { id: 'match', valueType: { type: 'object', properties } } }],
  } }
  const h = mountFilter({ fields: [field], modelValue: [{ column: 'name', termType: 'eq', value: 'old' }] })
  const panel = loadComponent('ConditionEditorPanel.vue')
  const app = renderer.createApp({ setup() {
    vue.provide('columnsMapKey', { name: field })
    vue.provide('useColumnItemOptionsKey', {})
    return () => vue.h(panel, { column: 'name', term: h.state.termsModel[0], onApply: (value, options) =>
      h.state.onApplyPanelValue(h.state.termsModel[0].key, value, options) })
  } })
  try {
    await vue.nextTick()
    const key = h.state.termsModel[0].key
    h.state.onTermTypeChange(key, 'match')
    await vue.nextTick()
    assert.equal(h.state.valuePanelTermKey, key)
    assert.equal(h.state.termsModel[0].value, undefined)
    app.mount({ children: [] })
    const state = app._instance.subTree.component.setupState
    assert.equal(state.valueField.id, 'match')
    state.setDraftValue({ level: 0 })
    assert.equal(state.canApply, false)
    const value = { level: 0, active: false }
    state.setDraftValue(value)
    state.inputError = 'invalid'
    state.onSubmit()
    await vue.nextTick()
    assert.equal(h.changes.length, 0)
    state.inputError = undefined
    assert.equal(state.canApply, true)
    state.onSubmit({ close: true, source: 'commit' })
    await vue.nextTick()
    assert.deepEqual(h.changes.at(-1).terms, [{ column: 'name', termType: 'match', value }])
    assert.equal(h.state.summary, 'Name Matches Level 0、Active No')
    assert.equal(h.state.getValueTooltip(h.state.termsModel[0]), 'Level 0、Active No')
    h.state.onTermTypeChange(key, 'eq')
    await vue.nextTick()
    assert.equal(h.state.termsModel[0].value, undefined)
    assert.equal(h.changes.length, 1)
  } finally { if (app._instance) app.unmount(); h.stop() }
})

test('switching a nullary condition to a comparison retains the draft until its value is complete', async () => {
  const h = mountFilter({ modelValue: [{ column: 'count', termType: 'isnull' }] })
  try {
    await vue.nextTick()
    const term = h.state.termsModel[0]
    h.state.onTermTypeChange(term.key, 'gt')
    await vue.nextTick()
    assert.equal(h.changes.length, 0, 'an incomplete comparison must not publish an empty route query')
    assert.equal(h.timers.size, 0)
    assert.equal(h.state.termsModel[0].termType, 'gt')
    assert.equal(h.state.valuePanelTermKey, term.key)
    h.state.onApplyPanelValue(term.key, { column: 'count', termType: 'gt', value: 40 })
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.changes[0].terms[0].value, 40)
    assert.equal(h.changes[0].terms[0].termType, 'gt')
    h.state.onRemoveTerm(term.key)
    await vue.nextTick()
    assert.deepEqual(h.changes.at(-1).terms, [], 'explicit removal still updates the query')
  } finally { h.stop() }
})

test('continuous numeric inputs debounce; a confirmed append cancels the timer and uses the latest full model', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([...h.props.modelValue, { column: 'count', termType: 'eq', value: 1 }])
    await vue.nextTick()
    h.changes.length = 0
    const term = h.state.termsModel.find(item => item.column === 'count')
    h.state.onApplyPanelValue(term.key, { ...term, value: 12 }, { close: false, source: 'input' })
    await vue.nextTick()
    h.state.onApplyPanelValue(term.key, { ...term, value: 123 }, { close: false, source: 'input' })
    await vue.nextTick()
    assert.equal(h.changes.length, 0)
    assert.equal(h.timers.size, 1)
    assert.equal([...h.timers.values()][0].delay, 260)
    h.props.modelValue = [...h.props.modelValue, url('/confirmed')]
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.changes[0].terms.find(item => item.column === 'count').value, 123)
    assert.equal(h.changes[0].terms.at(-1).value, '/confirmed')
    assert.equal(h.timers.size, 0)
    h.drain()
    assert.equal(h.changes.length, 1)
  } finally { h.stop() }
})

test('Enter and closing the input panel flush once; an expired input timer also commits only once', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([{ column: 'count', termType: 'eq', value: 0 }])
    await vue.nextTick()
    h.changes.length = 0
    const term = h.state.termsModel[0]
    h.state.onApplyPanelValue(term.key, { ...term, value: 2 }, { close: false, source: 'input' })
    await vue.nextTick()
    h.state.onApplyPanelValue(term.key, { ...term, value: 2 })
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.timers.size, 0)
    h.state.onApplyPanelValue(term.key, { ...term, value: 3 }, { close: false, source: 'input' })
    await vue.nextTick()
    h.state.onValuePanelOpenChange(term.key, false)
    await vue.nextTick()
    assert.equal(h.changes.length, 2)
    assert.equal(h.timers.size, 0)
    h.state.onApplyPanelValue(term.key, { ...term, value: 4 }, { close: false, source: 'input' })
    await vue.nextTick()
    h.drain()
    assert.equal(h.changes.length, 3)
    assert.equal(h.changes.at(-1).terms[0].value, 4)
  } finally { h.stop() }
})

test('deletion cancels input work, zero and nullary selections query immediately, unmount clears timers', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([{ column: 'count', termType: 'eq', value: 0 }])
    await vue.nextTick()
    const term = h.state.termsModel[0]
    h.state.onApplyPanelValue(term.key, { ...term, value: 10 }, { close: false, source: 'input' })
    await vue.nextTick()
    h.state.onRemoveTerm(term.key)
    await vue.nextTick()
    assert.equal(h.timers.size, 0)
    assert.deepEqual(h.changes.at(-1).terms, [])
    h.api.setTerms([{ column: 'status', termType: 'eq', value: 0 }, { column: 'url', termType: 'isnull', type: 'and' }])
    await vue.nextTick()
    assert.equal(h.changes.at(-1).terms[0].value, 0)
    assert.equal(h.changes.at(-1).terms[1].termType, 'isnull')
    assert.equal(h.timers.size, 0)
    h.api.setTerms([{ column: 'count', termType: 'eq', value: 1 }])
    await vue.nextTick()
    const pending = h.state.termsModel[0]
    h.state.onApplyPanelValue(pending.key, { ...pending, value: 2 }, { close: false, source: 'input' })
    await vue.nextTick()
    assert.equal(h.timers.size, 1)
    h.stop()
    assert.equal(h.timers.size, 0)
  } finally { h.stop() }
})

test('confirmation in the same turn as input is immediate even before a debounce timer exists', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([{ column: 'count', termType: 'eq', value: 1 }])
    await vue.nextTick()
    h.changes.length = 0
    const term = h.state.termsModel[0]
    h.state.onApplyPanelValue(term.key, { ...term, value: 12 }, { close: false, source: 'input' })
    h.state.onApplyPanelValue(term.key, { ...term, value: 12 })
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.timers.size, 0)
    h.state.onApplyPanelValue(term.key, { ...term, value: 123 }, { close: false, source: 'input' })
    h.state.onValuePanelOpenChange(term.key, false)
    await vue.nextTick()
    assert.equal(h.changes.length, 2)
    assert.equal(h.timers.size, 0)
    h.state.onApplyPanelValue(term.key, { ...term, value: 1234 }, { close: false, source: 'input' })
    await vue.nextTick()
    assert.equal(h.timers.size, 1)
    assert.equal(h.changes.length, 2)
  } finally { h.stop() }
})

test('inline text stays a draft until confirmation and composition Enter does not submit', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([{ column: 'url', termType: 'eq', value: '/old' }])
    await vue.nextTick()
    h.changes.length = 0
    h.state.startValueEdit(h.state.termsModel[0].key)
    h.state.onValueInput({ target: { value: '/中文' } })
    h.state.onValueKeydown({ key: 'Enter', isComposing: true })
    await vue.nextTick()
    assert.equal(h.changes.length, 0)
    h.state.onValueKeydown({ key: 'Enter', isComposing: false, preventDefault: () => {} })
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.changes[0].terms[0].value, '/中文')
    assert.equal(h.timers.size, 0)
  } finally { h.stop() }
})

test('value panel marks continuous edits as input and leaves date/option selection to their own commit handlers', async () => {
  const component = loadComponent('ConditionEditorPanel.vue')
  const applies = []
  const props = vue.reactive({ column: 'count', term: { column: 'count', termType: 'eq', value: 1 } })
  const app = renderer.createApp({
    setup() {
      vue.provide('columnsMapKey', Object.fromEntries(fields.map(field => [field.dataIndex, field])))
      vue.provide('useColumnItemOptionsKey', {})
      return () => vue.h(component, { ...props, onApply: (value, options) => applies.push({ value, options }) })
    },
  })
  app.mount({ children: [] })
  const state = app._instance.subTree.component.setupState
  try {
    state.onValueItemUpdate(12)
    assert.equal(applies.at(-1).options.source, 'input')
    state.onConfirmKeydown({ key: 'Enter', isComposing: true })
    assert.equal(applies.length, 1)
    state.onConfirmKeydown({ key: 'Enter', isComposing: false })
    assert.equal(applies.length, 2)
    assert.equal(applies.at(-1).options, undefined)
    props.term = { column: 'count', termType: 'in', value: [32, 21] }
    await vue.nextTick()
    const beforeIncomplete = applies.length
    for (const incomplete of [[32, 21, undefined], [32, null], [32, ''], [32, NaN], [Infinity], []]) {
      state.onValueItemUpdate(incomplete)
      state.onConfirmKeydown({ key: 'Enter', isComposing: false })
    }
    assert.equal(applies.length, beforeIncomplete, 'an unfinished third value must not submit the first two')
    state.onValueItemSubmit([32, 21, 0])
    assert.deepEqual(applies.at(-1).value.value, [32, 21, 0])
    assert.equal(applies.at(-1).options.close, true)
    props.column = 'requestTime'
    props.term = { column: 'requestTime', termType: 'btw', value: [1000, 2000] }
    await vue.nextTick()
    state.onValueItemUpdate([3000, 4000])
    assert.equal(applies.at(-1).options.source, 'commit')
    const count = applies.length
    state.onConfirmKeydown({ key: 'Enter', isComposing: false })
    assert.equal(applies.length, count)
    props.term = { column: 'requestTime', termType: 'in', value: [1000, 2000] }
    await vue.nextTick()
    state.onValueItemUpdate([3000, 4000, 5000])
    assert.equal(applies.at(-1).options.close, false, 'date sets stay open for more values')
    assert.equal(applies.at(-1).options.source, 'input')
    props.column = 'status'
    props.term = { column: 'status', termType: 'eq', value: 0 }
    await vue.nextTick()
    state.onSubmit({ close: false })
    assert.equal(applies.at(-1).value.value, 0)
    assert.notEqual(applies.at(-1).options.source, 'input')
  } finally { app.unmount() }
})

test('manual search confirms an active text draft without a second automatic request', async () => {
  const h = mountFilter()
  try {
    await vue.nextTick()
    h.api.setTerms([{ column: 'url', termType: 'eq', value: '/old' }])
    await vue.nextTick()
    h.changes.length = 0
    h.state.startValueEdit(h.state.termsModel[0].key)
    h.state.onValueInput({ target: { value: '/submitted' } })
    h.state.triggerSearch()
    await vue.nextTick()
    assert.equal(h.changes.length, 1)
    assert.equal(h.changes[0].terms[0].value, '/submitted')
    assert.equal(h.timers.size, 0)
  } finally { h.stop() }
})

test('a rendered custom editor confirms its latest value, closes the panel and searches once', async () => {
  let editorEmit, editorProps, unmounts = 0
  const editor = vue.markRaw({
    props: ['value'], emits: ['update:value', 'change', 'submit'],
    setup(props, { emit }) {
      editorEmit = emit
      editorProps = props
      vue.onUnmounted(() => { unmounts++ })
      return () => vue.h('button', 'Confirm')
    },
  })
  const field = { title: 'Custom', dataIndex: 'custom', search: { type: 'component', components: editor, termOptions: ['eq'] } }
  const h = mountFilter({ fields: [field], modelValue: [{ column: 'custom', termType: 'eq', value: 'old' }] })
  const panel = loadComponent('ConditionEditorPanel.vue', true)
  const app = renderer.createApp({
    setup() {
      vue.provide('columnsMapKey', { custom: field })
      vue.provide('useColumnItemOptionsKey', {})
      return () => h.state.valuePanelTermKey ? vue.h(panel, {
        column: 'custom', term: h.state.termsModel[0],
        onApply: (value, options) => h.state.onApplyPanelValue(h.state.valuePanelTermKey, value, options),
      }) : null
    },
  })
  for (const name of ['a-input-number', 'a-input', 'a-button']) {
    app.component(name, { setup: () => () => null })
  }
  try {
    await vue.nextTick()
    h.changes.length = 0
    const open = async () => {
      h.state.activatePopupValueTerm(h.state.termsModel[0].key)
      await vue.nextTick()
    }
    await open()
    app.mount({ children: [] })
    await vue.nextTick()
    assert.equal(editorProps.value, 'old')
    const next = { ids: ['root'], closure: true, not: true }
    editorEmit('update:value', next)
    editorEmit('change', next)
    editorEmit('submit')
    await vue.nextTick()
    assert.equal(h.state.valuePanelTermKey, undefined)
    assert.equal(h.changes.length, 1)
    assert.deepEqual(h.changes[0].terms[0].value, next)
    assert.equal(h.timers.size, 0)
    assert.equal(unmounts, 1)

    await open()
    assert.deepEqual(editorProps.value, next, 'reopening restores the committed object')
    editorEmit('submit')
    await vue.nextTick()
    assert.equal(h.state.valuePanelTermKey, undefined)
    assert.equal(h.changes.length, 1, 'confirming an unchanged value only closes the panel')

    await open()
    editorEmit('update:value', 0)
    await vue.nextTick()
    assert.ok(h.state.valuePanelTermKey, 'an update without submit keeps the editor open')
    assert.equal(h.changes.length, 1)
    assert.equal(h.timers.size, 1)
    editorEmit('submit')
    await vue.nextTick()
    assert.equal(h.state.valuePanelTermKey, undefined)
    assert.equal(h.changes.length, 2)
    assert.equal(h.changes[1].terms[0].value, 0)
    assert.equal(h.timers.size, 0, 'confirmation consumes the pending input search')
    h.drain()
    await vue.nextTick()
    assert.equal(h.changes.length, 2)
  } finally { app.unmount(); h.stop() }
})

test('operator examples follow field types, preserve custom options and exist in all locales', () => {
  const component = loadComponent('OperatorSelectPanel.vue')
  const props = vue.reactive({ options: [], field: { title: '温度', dataIndex: 'temperature', search: { type: 'number', componentProps: { addonAfter: '℃' } } } })
  const app = renderer.createApp({ setup: () => () => vue.h(component, props) })
  app.mount({ children: [] })
  const state = app._instance.subTree.component.setupState
  try {
    assert.equal(state.example({ value: 'gt' }), '例：温度 > 40 ℃')
    assert.equal(state.example({ value: 'custom', shortDescription: 'Custom meaning' }), 'Custom meaning')
    for (const locale of ['en', 'ja']) {
      const messages = JSON.parse(readFileSync(resolve(import.meta.dirname, `../src/locales/lang/${locale}.json`), 'utf8'))
      for (const key of Object.keys(operatorMessages).filter(key => key.includes('.operatorExample.') || key.includes('.multiValue.'))) assert.ok(messages[key], `${locale}: ${key}`)
    }
  } finally { app.unmount() }
})

const mountValueEditor = (name, initialProps) => {
  const props = vue.reactive(initialProps)
  const updates = [], submissions = [], changes = []
  const component = loadComponent(name)
  const app = renderer.createApp({ setup() {
    vue.provide('columnsMapKey', Object.fromEntries(fields.map(field => [field.dataIndex, field])))
    vue.provide('useColumnItemOptionsKey', {})
    return () => vue.h(component, { ...props,
      'onUpdate:value': value => { updates.push(value); props.value = value },
      onSubmit: value => submissions.push(value), onChange: value => changes.push(value),
    })
  } })
  app.mount({ children: [] })
  return { props, updates, submissions, changes, state: app._instance.subTree.component.setupState, stop: () => app.unmount() }
}

test('sets use a variable-length editor while between retains two endpoints', async () => {
  const h = mountValueEditor('../Search/Filter/ValueItem.vue', { column: 'count', termType: 'in', value: [32, 21, 0] })
  try {
    for (const termType of ['in', 'nin']) {
      h.props.termType = termType; await vue.nextTick()
      assert.equal(h.state.isScalarSetMode, true)
      assert.equal(h.state.isNumberRangeMode, false)
    }
    h.state.onSetValueChange(2, -2.5)
    h.state.onSubmit()
    assert.deepEqual(h.changes.at(-1), [32, 21, -2.5], 'legacy Search still receives confirmation')
    for (const termType of ['btw', 'nbtw']) {
      h.props.termType = termType; await vue.nextTick()
      assert.equal(h.state.isScalarSetMode, false)
      assert.equal(h.state.isNumberRangeMode, true)
    }
    h.props.column = 'requestTime'; h.props.termType = 'in'; await vue.nextTick()
    assert.equal(h.state.isScalarSetMode, true); assert.equal(h.state.isRangeMode, false)
    h.props.termType = 'btw'; await vue.nextTick()
    assert.equal(h.state.isScalarSetMode, false); assert.equal(h.state.isRangeMode, true)
    h.props.column = 'url'; h.props.termType = 'nin'; await vue.nextTick()
    assert.equal(h.state.isScalarSetMode, true)
  } finally { h.stop() }
})

test('set edits use the shared value model and preserve zero, negative decimals and remaining values', async () => {
  const h = mountValueEditor('../Search/Filter/ValueItem.vue', { column: 'count', termType: 'in', value: [32, 21] })
  try {
    h.state.addSetValue(); await vue.nextTick()
    assert.deepEqual(h.updates.at(-1), [32, 21, undefined])
    h.state.onSetValueChange(2, 0); await vue.nextTick()
    assert.deepEqual(h.updates.at(-1), [32, 21, 0])
    h.state.removeSetValue(0); await vue.nextTick()
    assert.deepEqual(h.updates.at(-1), [21, 0])
    h.state.onSetValueChange(0, -2.5); h.state.onSubmit()
    assert.deepEqual(h.changes.at(-1), [-2.5, 0])
    h.state.removeSetValue(0); h.state.removeSetValue(0); await vue.nextTick()
    assert.deepEqual(h.updates.at(-1), [])
    assert.deepEqual(h.state.setValues, [undefined], 'an empty set retains a normal value input')
    h.props.value = [1, 2, 3, 4, 5]; await vue.nextTick()
    assert.equal(h.state.setValues.length, 5)
    h.props.column = 'url'; await vue.nextTick()
    h.props.value = ['001', '0', 'a b']; await vue.nextTick()
    h.state.onSetValueChange(1, '002'); h.state.onSubmit()
    assert.deepEqual(h.changes.at(-1), ['001', '002', 'a b'])
  } finally { h.stop() }
})

test('set rows render the existing scalar editor with its field props and never a range', async () => {
  const component = loadComponent('../Search/Filter/ValueItem.vue', true)
  const props = vue.reactive({ column: 'count', termType: 'in', value: [32, 21, 0] })
  const componentProps = { addonAfter: '℃', precision: 2 }
  const map = Object.fromEntries(fields.map(field => [field.dataIndex, field]))
  map.count = { ...map.count, search: { type: 'number', componentProps } }
  const app = renderer.createApp({ setup() {
    vue.provide('columnsMapKey', map)
    vue.provide('useColumnItemOptionsKey', {})
    return () => vue.h(component, { ...props, 'onUpdate:value': value => { props.value = value } })
  } })
  app.config.warnHandler = () => {}
  app.mount({ children: [] })
  const inputs = vnode => {
    if (!vnode || typeof vnode !== 'object') return []
    if (vnode.type === 'a-input-number' || vnode.type === 'a-input') return [vnode]
    return [vnode.component?.subTree, ...(Array.isArray(vnode.children) ? vnode.children : [])].flatMap(inputs)
  }
  try {
    let controls = inputs(app._instance.subTree)
    assert.equal(controls.length, 3)
    for (const control of controls) {
      assert.equal(control.type, 'a-input-number')
      assert.equal(control.props.addonAfter, '℃')
      assert.equal(control.props.precision, 2)
    }
    controls[2].props.onChange(-2.5)
    await vue.nextTick()
    assert.deepEqual(props.value, [32, 21, -2.5])
    props.termType = 'btw'; props.value = [21, 32]; await vue.nextTick()
    assert.equal(inputs(app._instance.subTree).length, 2)
    props.column = 'url'; props.termType = 'in'; props.value = ['001', 'a b', '0']; await vue.nextTick()
    controls = inputs(app._instance.subTree)
    assert.deepEqual(controls.map(control => control.props.value), ['001', 'a b', '0'])
    assert.ok(controls.every(control => control.type === 'a-input'))
  } finally { app.unmount() }
})

test('a stale option result cannot replace the new field context with the same column key', async () => {
  let finish
  const pending = new Promise(resolve => { finish = resolve })
  const original = { dataIndex: 'org', title: '组织', search: { type: 'select', options: () => pending } }
  const next = { dataIndex: 'org', title: '新组织', search: { type: 'select', options: [{ value: 1, label: '新名称' }] } }
  const view = mountFilter({ fields: [original] })
  try {
    const load = view.state.createOptionsLoader(original)
    view.props.fields = [next]
    await vue.nextTick()
    await view.state.createOptionsLoader(next)
    finish([{ value: 1, label: '旧名称' }])
    await load
    assert.equal(view.state.getOptionLabel(next, 1), '新名称')
  } finally { view.stop() }
})
