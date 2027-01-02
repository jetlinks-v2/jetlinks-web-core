import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createI18n } from 'vue-i18n'
import { createComponentRenderer, walk } from './helpers/componentRuntime.mjs'

const root = resolve(import.meta.dirname, '../src/components/ConditionFilter')
const require = createRequire(import.meta.url)
let nextKey = 0
const messages = Object.fromEntries(['zh', 'en', 'ja'].map(locale => [locale,
  JSON.parse(readFileSync(resolve(root, `../../locales/lang/${locale}.json`), 'utf8'))]))
const i18n = createI18n({ legacy: false, locale: 'zh', fallbackLocale: 'en', flatJson: true, messages })
const { t, locale, te } = i18n.global
const dependencies = {
  'vue-i18n': { useI18n: () => ({ t, locale, te }) },
  '@jetlinks-web/utils': { randomString: () => `state-condition-${++nextKey}` },
  '@jetlinks-web/core': { request: { get: () => { throw new Error('Unexpected network request') } } },
  '@jetlinks-web-core/locales': { __esModule: true, default: { global: { t, te, locale } } },
}
const cache = new Map()
const load = (filename, render = false) => {
  const key = render ? filename + '?render' : filename
  if (cache.has(key)) return cache.get(key).exports
  const module = { exports: {} }; cache.set(key, module)
  const isSfc = filename.endsWith('.vue')
  const source = readFileSync(filename, 'utf8')
  const code = transformSync(isSfc ? compileScript(parse(source, { filename }).descriptor, {
    id: 'current-state-test', inlineTemplate: render,
  }).content : source,
    { loader: 'ts', format: 'cjs' }).code
  const imports = id => {
    if (Object.hasOwn(dependencies, id)) return dependencies[id]
    if (id.endsWith('.vue')) return render && id.endsWith('/ConditionDurationValueEditor.vue') ? load(resolve(dirname(filename), id), true) : {}
    if (id.startsWith('.')) return load(resolve(dirname(filename), `${id}.ts`))
    return require(id)
  }
  new Function('require', 'module', 'exports', ...Object.keys(vue), code)(imports, module, module.exports, ...Object.values(vue))
  if (isSfc && !render) module.exports.default.render = () => null
  return module.exports
}
const duration = load(resolve(root, 'duration.ts'))
const query = load(resolve(root, 'utils.ts'))
globalThis.window = { btoa, atob }
const renderer = vue.createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null,
})
const mount = (filename, props, provides = {}) => {
  const previousWindow = globalThis.window, previousDocument = globalThis.document
  globalThis.window = { btoa, atob, setTimeout: () => 1, clearTimeout() {}, localStorage: { getItem: () => null, setItem() {} } }
  globalThis.document = { activeElement: null }
  const app = renderer.createApp(load(resolve(root, filename)).default, props)
  for (const [key, value] of Object.entries(provides)) app.provide(key, value)
  app.mount({})
  return { state: app._instance.setupState.editor ? vue.proxyRefs(app._instance.setupState.editor) : app._instance.setupState, api: app._instance.exposed,
    stop: () => { app.unmount(); globalThis.window = previousWindow; globalThis.document = previousDocument } }
}
const scalarFields = [
  { dataIndex: 'value', title: '当前值', search: { type: 'select', options: [{ value: false, label: '离线' }, { value: true, label: '在线' }] } },
  { dataIndex: 'duration', title: '当前持续时长', search: { type: 'duration', termTypeOptions: ['gt', 'gte', 'btw'] } },
  { dataIndex: 'timestamp', title: '来源时间', search: { type: 'date', termTypeOptions: ['btw'] } },
]
const field = { dataIndex: 'semantic.state', title: '设备状态', search: {
  type: 'select', routeAlias: 'semantic.state', nestedTermType: 'latest', nestedFields: scalarFields, termOptions: ['eq', { value: 'latest', label: '最新事实' }],
} }

test('declared no-value operators keep the connector without a wire placeholder, including before field restoration', () => {
  const operators = ['isnull', 'notnull', 'empty', 'nempty', 'exists', 'missing', 'hasSample']
  const column = 'semantic.source'
  const fields = [{ dataIndex: column, search: {
    type: 'string', routeAlias: column, operands: Object.fromEntries(operators.map(id => [id, 'none'])),
  } }]
  const input = operators.map((termType, index) => ({ column, termType, ...(index && { type: 'or' }) }))
  const legacy = input.map(term => ({ ...term, value: 1 }))
  const q = query.encodeConditionFilterQuery(legacy, fields)
  for (const schemas of [[], fields]) {
    const restored = query.decodeConditionFilterQuery(q, schemas)
    assert.deepEqual(query.buildQueryFilter(restored, fields).terms, input)
    assert.equal(query.encodeConditionFilterQuery(restored, fields), q)
  }
  const where = query.buildWhereExpression(input, fields)
  assert.deepEqual(query.buildOutputTerms(query.parseWhereExpression(where, fields), fields), input)
  const old = query.decodeConditionFilterQuery('v3.[["a",12],["a","missing",1]]')
  assert.deepEqual(query.buildOutputTerms(old, [{ dataIndex: 'a', search: { type: 'string' } }]), [
    { column: 'a', termType: 'isnull', value: 1 }, { column: 'a', termType: 'missing', value: 1, type: 'or' },
  ])
})

test('an extension with the same id can declare a value on another field', () => {
  const fields = [{ dataIndex: 'a', search: { type: 'number', routeAlias: 'a', operands: { exists: 'single' } } }]
  const input = [{ column: 'a', termType: 'exists', value: 1 }, { column: 'a', termType: 'exists', value: 0, type: 'or' }]
  const restored = query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(input, fields))
  assert.deepEqual(query.buildOutputTerms(restored, fields), input)
})

test('a comparison with child terms keeps the EZORM sibling order and connection on both sides', () => {
  const fields = [{ dataIndex: 'code', search: { type: 'string', operands: { empty: 'none' } } }]
  const a = { column: 'code', termType: 'eq', value: 'A' }
  const b = { column: 'code', termType: 'eq', value: 'B', type: 'or' }
  const children = [{ column: 'flag', termType: 'eq', value: false }, { column: 'code', termType: 'empty', type: 'or' }]
  const last = { column: 'amount', termType: 'eq', value: 0, type: 'and' }
  const input = [a, { ...b, terms: children }, last]
  const expected = [a, b, { type: 'or', terms: children }, last]
  assert.deepEqual(query.cloneTerms(input), expected)
  assert.equal(query.isSameTerms(input, expected), true)
  assert.equal(query.isSameTerms(input, [a, { ...b, value: 'C', terms: children }, last]), false)
  assert.deepEqual(query.buildOutputTerms(input, fields), expected)
  const route = query.encodeConditionFilterQuery(input, fields)
  assert.deepEqual(query.buildOutputTerms(query.decodeConditionFilterQuery(route, fields), fields), expected)
  assert.deepEqual(query.buildOutputTerms([{ ...b, terms: [a] }], fields),
    [{ column: 'code', termType: 'eq', value: 'B' }, { type: 'or', terms: [a] }])
  assert.deepEqual(input[1].terms, children)
})

test('QuerySpec restricts controls to common column ids and supported operator shapes', () => {
  const { querySpecFields } = load(resolve(root, 'querySpec.ts'))
  const spec = {
    properties: [
      { id: 'x', name: '比较值', valueType: { type: 'boolean', falseText: '否' }, operators: ['eq', 'not', 'latest'] },
      { id: 'y', name: '比较值', valueType: { type: 'enum', elements: [{ value: 0, text: '空闲' }, { value: 1, text: '运行' }] }, operators: ['in'] },
      { id: 'z', name: '温度', valueType: { type: 'double', unit: '℃' }, operators: ['btw', 'gt', 'custom'] },
    ],
    operands: { eq: 'single', not: 'single', in: 'list', btw: 'range', gt: 'single', custom: 'single' },
  }
  const fields = querySpecFields(spec)
  assert.deepEqual(fields.map(f => f.search.termTypeOptions), [['eq', 'not'], ['in'], ['btw', 'gt']])
  assert.equal(fields[0].search.options[1].value, false)
  assert.equal(fields[1].search.options[0].value, 0)
  assert.equal(fields[2].search.componentProps.addonAfter, '℃')
  const terms = [{ column: 'x', termType: 'eq', value: false }, { type: 'and', terms: [
    { column: 'y', termType: 'in', value: [0, 1] }, { type: 'or', column: 'z', termType: 'btw', value: [0, 1.25] },
  ] }]
  const restored = query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(terms, fields), fields)
  assert.deepEqual(query.buildQueryFilter(restored, fields).terms, terms)
  const other = structuredClone(spec)
  other.properties[0].operators = ['not']
  other.properties[1].id = 'different'
  other.operands.btw = 'list'
  assert.deepEqual(querySpecFields([spec, other]).map(f => [f.dataIndex, f.search.termTypeOptions]), [['x', ['not']], ['z', ['gt']]])
  assert.deepEqual(querySpecFields([spec, other, { properties: [] }], 'union').map(f => [f.dataIndex, f.search.termTypeOptions]),
    [['x', ['not']], ['y', ['in']], ['z', ['gt']], ['different', ['in']]])
  other.properties[2].valueType.unit = '℉'
  other.properties[0].valueType.type = 'string'
  assert.deepEqual(querySpecFields([spec, other]), [])
  assert.deepEqual(querySpecFields([spec, other], 'union').map(f => f.dataIndex), ['y', 'different'])
  assert.deepEqual(querySpecFields([spec, { properties: [] }]), [])
  assert.deepEqual(querySpecFields([{ ...spec, properties: [spec.properties[0], spec.properties[0]] }, { properties: [] }]), [])
})

test('catalog and QuerySpec fields preserve exact numeric comparisons in suggestions, editors, routes and where', async () => {
  const { querySpecFields, conditionValueSearch } = load(resolve(root, 'querySpec.ts'))
  const fields = querySpecFields({
    properties: [{ id: 'reading', valueType: { type: 'double', unit: 'm' }, operators: ['gt', 'btw', 'in'] }],
    operands: { gt: 'single', btw: 'range', in: 'list' },
  })
  const integer = '9007199254740993', decimal = '5.0000000000000001'
  const comparisons = [[integer, integer], [decimal, decimal], ['0', 0], ['-1.25', -1.25]]
  assert.deepEqual(fields[0].search.componentProps, { addonAfter: 'm', stringMode: true })
  const catalog = conditionValueSearch({ type: 'long', unit: 'm' }, 'zh', {})
  assert.deepEqual(catalog.componentProps, fields[0].search.componentProps)
  const filter = mount('ConditionFilter.vue', { fields: [...fields,
    { dataIndex: 'catalog', title: 'Catalog', search: catalog },
    { dataIndex: 'count', title: 'Count', search: { type: 'number' } }] })
  try {
    for (const [text, value] of comparisons) {
      filter.state.fieldKeyword = text
      const suggested = id => filter.state.fieldOptions.find(field => field.dataIndex === id).quickSuggestion.value
      assert.equal(suggested('reading'), value)
      assert.equal(suggested('catalog'), value)
      assert.equal(suggested('count'), Number(text))
    }
  } finally { filter.stop() }

  const editor = load(resolve(root, '../Search/Filter/ValueItem.vue')).default
  const app = renderer.createApp(editor, { column: 'reading', termType: 'gt' })
  app.provide('columnsMapKey', { reading: fields[0] })
  app.provide('useColumnItemOptionsKey', {})
  app.mount({})
  const state = app._instance.setupState
  try {
    for (const [text, value] of comparisons) {
      state.onNumberChange(text)
      assert.equal(state.myValue, value)
    }
    state.onRangeNumberChange(decimal, 0)
    state.onRangeNumberChange(integer, 1)
    await vue.nextTick()
    assert.deepEqual(state.myValue, [decimal, integer])
    const terms = [{ column: 'reading', termType: 'btw', value: state.myValue },
      { type: 'and', column: 'reading', termType: 'in', value: [0, integer, decimal] }]
    for (const restored of [query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(terms, fields), fields),
      query.parseWhereExpression(query.buildWhereExpression(terms, fields), fields),
      query.decodeLegacySearchQuery(`reading:btw:${decimal}|${integer} reading:in:0|${integer}|${decimal}`, fields)]) {
      assert.deepEqual(query.buildQueryFilter(restored, fields).terms, terms)
    }
  } finally { app.unmount() }
})

test('QuerySpec remaps only a unique equivalent field supporting the existing comparison', () => {
  const { rebindQueryTerms, querySpecFields } = load(resolve(root, 'querySpec.ts'))
  const field = (id, key = 'sensor.state', operators = ['eq'], unit) => ({
    id, name: 'Active', expands: { querySemanticKey: key }, valueType: { type: 'boolean', unit }, operators
  })
  const fields = (...properties) => querySpecFields({ properties, operands: { eq: 'single', not: 'single' } })
  const before = fields(field('all'))
  const after = fields(field('scoped'))
  const leaf = { type: 'or', column: 'all', termType: 'eq', value: false }
  const plain = { column: 'name', termType: 'like', value: 'Main' }
  const input = [{ type: 'and', terms: [plain, leaf] }]
  assert.deepEqual(rebindQueryTerms(input, before, after), [{ type: 'and', terms: [plain, { ...leaf, column: 'scoped' }] }])
  assert.equal(leaf.column, 'all')
  for (const blocked of [[], fields(field('scoped', 'other')), fields(field('c', '')),
    fields(field('c'), field('d')), fields(field('c', undefined, ['not'])), fields(field('c', undefined, ['eq'], 'kWh'))]) {
    assert.deepEqual(rebindQueryTerms(input, before, blocked), input)
  }
  assert.deepEqual(rebindQueryTerms(input, fields(field('all'), field('other')), after), input)
})

test('QuerySpec alignment and rebind compare the declared value domain, not translated labels', () => {
  const { rebindQueryTerms, querySpecFields } = load(resolve(root, 'querySpec.ts'))
  const spec = (id, valueType) => ({ operands: { eq: 'single' }, properties: [
    { id, expands: { querySemanticKey: 'declared' }, valueType, operators: ['eq'] }
  ] })
  const values = (...codes) => ({ type: 'enum', elements: codes.map(value => ({ value, text: String(value) })) })
  const current = spec('A', values(0, 1))
  const terms = [{ column: 'A', termType: 'eq', value: 0 }]
  for (const [domain, compatible] of [[values('1', '0'), true], [values(0, 2), false], [{ type: 'boolean' }, false]]) {
    assert.equal(querySpecFields([current, spec('A', domain)]).length, compatible ? 1 : 0)
    const next = rebindQueryTerms(terms, querySpecFields(current), querySpecFields(spec('B', domain)))
    assert.equal(next[0].column, compatible ? 'B' : 'A')
  }
  assert.equal(querySpecFields([spec('A', { type: 'boolean', trueValue: 'Y' }), spec('A', { type: 'boolean', trueValue: 'N' })]).length, 0)
  assert.equal(querySpecFields([spec('A', { type: 'float' }), spec('A', { type: 'double' })]).length, 1)
})

test('QuerySpec latest requires a declared nested value input on all sources', () => {
  const { querySpecFields } = load(resolve(root, 'querySpec.ts'))
  const inner = { properties: [
    { id: 'value', valueType: { type: 'boolean' }, operators: ['eq'] },
    { id: 'timestamp', valueType: { type: 'date' }, operators: ['gte'] },
  ], operands: { eq: 'single', gte: 'single' } }
  const latest = { id: 'latest', name: '同一条记录', inputs: [{ id: 'value', expands: { querySpec: inner } }] }
  const spec = { properties: [{ id: 'x', valueType: { type: 'boolean' }, operators: ['latest'], operatorMetadata: [latest] }] }
  const fields = querySpecFields(spec)
  assert.deepEqual(fields[0].search.nestedFields.map(f => f.dataIndex), ['value', 'timestamp'])
  const terms = [{ column: 'x', termType: 'latest', value: [
    { column: 'value', termType: 'eq', value: false }, { column: 'timestamp', termType: 'gte', value: 0, type: 'and' },
  ] }]
  const restored = query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(terms, fields), fields)
  assert.deepEqual(query.buildQueryFilter(restored, fields).terms, terms)
  const other = structuredClone(spec)
  other.properties[0].operatorMetadata = []
  assert.deepEqual(querySpecFields([spec, other]), [])
})

test('same-field latest predicates preserve false, zero and relative duration through q round trips', () => {
  const input = [{ column: field.dataIndex, termType: 'latest', value: [
    { column: 'value', termType: 'eq', value: false },
    { column: 'duration', termType: 'gte', value: 0, type: 'and' },
    { column: 'timestamp', termType: 'btw', value: [0, 1000], type: 'and' },
  ] }]
  const encoded = query.encodeConditionFilterQuery(input, [field])
  assert.ok(encoded)
  for (const schemas of [[field], []]) {
    const restored = query.decodeConditionFilterQuery(encoded, schemas)
    const wire = query.buildQueryFilter(restored, [field]).terms
    assert.deepEqual(wire, input)
    assert.equal(wire.length, 1, 'one latest record must satisfy all predicates')
    assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(restored, schemas), schemas), [field]).terms, input)
  }
})

test('nested text predicates normalize wildcards once per submission without mutating the saved condition', () => {
  const textField = { ...field, search: { ...field.search, nestedFields: [{ dataIndex: 'value', title: '值', search: { type: 'string' } }] } }
  const input = [{ column: textField.dataIndex, termType: 'latest', value: [{ column: 'value', termType: 'like', value: 'north%\\line' }] }]
  const before = structuredClone(input)
  let restored = input
  for (let round = 0; round < 3; round++) {
    restored = query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(restored, [textField]), [textField])
    assert.equal(query.buildQueryFilter(restored, [textField]).terms[0].value[0].value, '%north\\%\\\\line%')
  }
  assert.deepEqual(input, before)
})

test('duration conversion preserves millisecond precision, zero and safe integer limits', () => {
  assert.equal(duration.durationMillis(1, 86400000), 86400000)
  assert.equal(duration.durationMillis(1.5, 3600000), 5400000)
  assert.equal(duration.durationMillis(0.001, 1000), 1)
  assert.equal(duration.durationMillis(0, 60000), 0)
  assert.equal(duration.durationMillis(Number.MAX_SAFE_INTEGER, 1), Number.MAX_SAFE_INTEGER)
  for (const [value, unit] of [[-1, 1000], [Infinity, 1], [NaN, 1], ['1', 1000], [1, 7], [0.0001, 1000], [Number.MAX_SAFE_INTEGER + 1, 1], [Number.MAX_SAFE_INTEGER, 86400000]])
    assert.equal(duration.durationMillis(value, unit), undefined, `${String(value)} × ${unit}`)
  assert.equal(duration.durationUnit([0, 60000]), 60000)
  assert.equal(duration.durationUnit([1000, 1500]), 1)
  assert.equal(duration.durationText(86400000, t), '1 天')
  assert.equal(duration.durationText([0, 60000], t), '0 小时 ~ 1 分钟')
  assert.equal(duration.durationText(-1, t), '')
})

test('reading durations use bounded compound units while condition text stays exact', () => {
  assert.equal(duration.durationSummaryText(2434169, t), '40 分钟 34 秒')
  assert.equal(duration.durationSummaryText(86400000 + 2 * 3600000 + 3 * 60000, t), '1 天 2 小时')
  assert.equal(duration.durationSummaryText(1001, t), '1 秒 1 毫秒')
  assert.equal(duration.durationSummaryText(0, t), '0 毫秒')
  assert.equal(duration.durationText(2434169, t), '2434169 毫秒')
  for (const value of [null, undefined, -1, NaN, Infinity, '1000', Number.MAX_SAFE_INTEGER + 1])
    assert.equal(duration.durationSummaryText(value, t), '')
  try {
    locale.value = 'en'
    assert.equal(duration.durationSummaryText(61000, t), '1 minute 1 second')
    assert.equal(duration.durationSummaryText(122000, t), '2 minutes 2 seconds')
    locale.value = 'ja'
    assert.equal(duration.durationSummaryText(2434169, t), '40 分 34 秒')
  } finally { locale.value = 'zh' }
})

test('duration unit changes keep input amounts and update query milliseconds for scalars and ranges', async () => {
  const events = []
  const editor = mount('ConditionDurationValueEditor.vue', { value: 86400000, termType: 'gt', 'onUpdate:value': value => events.push(value) })
  try {
    assert.equal(editor.state.unit, 86400000)
    assert.deepEqual(editor.state.amounts, [1])
    editor.state.changeUnit(3600000)
    assert.deepEqual(editor.state.amounts, [1])
    assert.equal(events.at(-1), 3600000)
    editor.state.changeUnit(86400000)
    assert.deepEqual(editor.state.amounts, [1])
    assert.equal(events.at(-1), 86400000)
    editor.state.changeUnit(3600000)
    editor.state.update(0, 25)
    assert.equal(events.at(-1), 90000000)
    editor.state.update(0, null)
    assert.equal(events.at(-1), undefined)
  } finally { editor.stop() }
  const rangeEvents = []
  const range = mount('ConditionDurationValueEditor.vue', { value: [0, 60000], termType: 'btw', 'onUpdate:value': value => rangeEvents.push(value) })
  try {
    range.state.changeUnit(1000)
    assert.deepEqual(range.state.amounts, [0, 1])
    assert.deepEqual(rangeEvents.at(-1), [0, 1000])
    range.state.update(0, 2)
    assert.equal(rangeEvents.at(-1), undefined)
    range.state.update(1, 3)
    assert.deepEqual(rangeEvents.at(-1), [2000, 3000])
    range.state.update(1, Number.MAX_SAFE_INTEGER)
    assert.equal(rangeEvents.at(-1), undefined)
  } finally { range.stop() }
  await vue.nextTick()
})

test('QuerySpec restores historical hashed aliases and keeps exact list members on re-save', () => {
  const fields = load(resolve(root, 'querySpec.ts')).querySpecFields({
    properties: [{ id: 'reading', valueType: { type: 'double' }, operators: ['in'] }],
    operands: { in: 'list' },
  })
  for (const [old, value] of [
    // bea402c0 generated vkP9 for reading.
    ['v3.W1sidmtQOSIsOCxbMzJdXV0', [32]],
    ['v3.[["vkP9",8,["5.0000000000000001",null]]]', ['5.0000000000000001']],
  ]) {
    const expected = [{ column: 'reading', termType: 'in', value }]
    const restored = query.decodeConditionFilterQuery(old, fields)
    assert.deepEqual(query.buildQueryFilter(restored, fields).terms, expected)
    const saved = query.encodeConditionFilterQuery(restored, fields)
    assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(saved, fields), fields).terms, expected)
  }
})

test('an old range-to-list link keeps both filters through restore, submit and re-save', async () => {
  // 2.21 (77ce01fb) mounted with state=online, metric>32, then switched to btw and in without an upper bound.
  const old = 'v3.W1sic3RhdGUiLDAsIm9ubGluZSJdLFsibWV0cmljIiw4LFszMixudWxsXV1d'
  const fields = [
    { dataIndex: 'state', title: 'State', search: { type: 'string', routeAlias: 'state' } },
    { dataIndex: 'metric', title: 'Metric', search: { type: 'number', routeAlias: 'metric' } },
  ]
  const expected = [{ column: 'state', termType: 'eq', value: 'online' },
    { column: 'metric', termType: 'in', value: [32], type: 'and' }]
  const restored = query.decodeConditionFilterQuery(old, fields)
  assert.deepEqual(query.buildQueryFilter(restored, fields).terms, expected)
  const changes = []
  const h = mount('ConditionFilter.vue', { fields, modelValue: restored, onChange: change => changes.push(change.filter.terms) })
  try {
    await vue.nextTick()
    assert.equal(changes.length, 0)
    h.state.triggerSearch()
    assert.deepEqual(changes, [expected])
    const saved = h.api.getRouteQuery()
    assert.equal(saved, query.encodeConditionFilterQuery(expected, fields))
    assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(saved, fields), fields).terms, expected)
  } finally { h.stop() }
})

test('old nested route recovery waits for the actual field declaration before handling child lists', async () => {
  // 77ce01fb confirmed the same incomplete range in a child editor and saved the outer filter.
  const old = 'v3.W1sic2VtYW50aWMuYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYSIsImxhdGVzdCIsW3siY29sdW1uIjoidmFsdWUiLCJ0ZXJtVHlwZSI6ImluIiwidmFsdWUiOlszMixudWxsXX1dXV0'
  const column = 'semantic.' + 'a'.repeat(64)
  const fields = [{ ...field, dataIndex: column, search: { ...field.search, routeAlias: column,
    nestedFields: [{ dataIndex: 'value', title: 'Value', search: { type: 'number' } }] } }]
  const expected = [{ column, termType: 'latest', value: [{ column: 'value', termType: 'in', value: [32] }] }]
  const restored = query.decodeConditionFilterQuery(old)
  const before = structuredClone(restored)
  assert.deepEqual(query.buildQueryFilter(restored, fields).terms, expected)
  assert.deepEqual(restored, before)
  const h = mount('ConditionFilter.vue', { fields: [], modelValue: restored, resolveFields: async () => fields })
  try {
    await vue.nextTick()
    await vue.nextTick()
    assert.deepEqual(h.api.getFilter().terms, expected)
    const saved = h.api.getRouteQuery()
    assert.equal(saved, query.encodeConditionFilterQuery(expected, fields))
    assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(saved, fields), fields).terms, expected)
  } finally { h.stop() }
})

test('v1, grouped v2 and v3 text lists preserve an explicit empty string, even before discovery', () => {
  // Encoded by bf264a49 (v1/v2) and 77ce01fb (v3) from x in ("ON", "").
  const fields = [{ dataIndex: 'x', title: 'State', search: { type: 'string', routeAlias: 'x' } }]
  const leaf = { column: 'x', termType: 'in', value: ['ON', ''] }
  for (const [old, expected] of [
    ['v1.eyJ0IjpbWyJ4IiwiaW4iLFsiT04iLCIiXV1dfQ', [leaf]],
    ['v2.eyJ0IjpbeyJnIjpbWyJ4IiwiaW4iLFsiT04iLCIiXV1dfV19', [{ terms: [leaf] }]],
    ['v3.W1sieCIsOCxbIk9OIiwiIl1dXQ', [leaf]],
  ]) {
    const restored = query.decodeConditionFilterQuery(old)
    assert.deepEqual(query.buildQueryFilter(restored).terms, expected)
    const saved = query.encodeConditionFilterQuery(restored, fields)
    const again = query.decodeConditionFilterQuery(saved, fields)
    assert.deepEqual(query.buildQueryFilter(again, fields).terms, expected)
    assert.equal(query.encodeConditionFilterQuery(again, fields), saved)
  }
  const h = mount('ConditionFilter.vue', { fields, modelValue: query.decodeConditionFilterQuery('v3.W1sieCIsOCxbIk9OIiwiIl1dXQ') })
  try {
    assert.equal(h.state.getValueLabel(h.state.termsModel[0]), 'ON、""')
    assert.equal(h.api.getWhere(), 'x in (ON, "")')
  } finally { h.stop() }
})

test('route recovery respects declared list shapes, aliases, groups and unrelated values', () => {
  const fields = [{ dataIndex: 'reading', search: { type: 'number', routeAlias: 'm', operands: { anyOf: 'list' } } }]
  const old = 'v3.[["x",0,"A"],{"t":1,"g":[["m","anyOf",[0,null,2]],["flag",9,[null,false],1]]},["obj","custom",[0,null]]]'
  const expected = [
    { column: 'x', termType: 'eq', value: 'A' },
    { type: 'or', terms: [
      { column: 'reading', termType: 'anyOf', value: [0, 2] },
      { column: 'flag', termType: 'nin', value: [false], type: 'or' },
    ] },
    { column: 'obj', termType: 'custom', value: [0, null], type: 'and' },
  ]
  const restored = query.decodeConditionFilterQuery(old, fields)
  assert.deepEqual(query.buildQueryFilter(restored, fields).terms, expected)
  assert.equal(query.encodeConditionFilterQuery(restored, fields), query.encodeConditionFilterQuery(expected, fields))
  assert.deepEqual(query.decodeConditionFilterQuery('v3.[["m","btw",[0,null]]]', fields)[0].value, [0, null])
  assert.throws(() => query.decodeConditionFilterQuery('v3.[["x",0,"A"],["m","anyOf",[null]]]', fields), TypeError)
  const legacy = query.decodeLegacySearchQuery('reading:in:0|', fields)
  assert.deepEqual(query.buildQueryFilter(legacy, fields).terms, [{ column: 'reading', termType: 'in', value: [0] }])
})

test('an old nested list with no filled endpoints keeps the other child when fields arrive late', async () => {
  // bea402c0 switched an empty numeric editor from gt to btw to in alongside timestamp > 1000.
  const old = 'v3.W1sibSIsImxhdGVzdCIsW3siY29sdW1uIjoidGltZXN0YW1wIiwidGVybVR5cGUiOiJndCIsInZhbHVlIjoxMDAwfSx7ImNvbHVtbiI6InZhbHVlIiwidGVybVR5cGUiOiJpbiIsInZhbHVlIjpbbnVsbCxudWxsXSwidHlwZSI6ImFuZCJ9XV1d'
  const fields = [{ dataIndex: 'm', search: { type: 'number', routeAlias: 'm', nestedTermType: 'latest',
    nestedFields: [{ dataIndex: 'value', search: { type: 'number' } }, { dataIndex: 'timestamp', search: { type: 'date' } }] } }]
  const expected = [{ column: 'm', termType: 'latest', value: [{ column: 'timestamp', termType: 'gt', value: 1000 }] }]
  const restored = query.decodeConditionFilterQuery(old)
  assert.deepEqual(query.buildQueryFilter(restored, fields).terms, expected)
  assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(old, fields), fields).terms, expected)
  const h = mount('ConditionFilter.vue', { fields: [], modelValue: restored, resolveFields: async () => fields })
  try {
    await vue.nextTick()
    await vue.nextTick()
    assert.deepEqual(h.api.getFilter().terms, expected)
    const saved = h.api.getRouteQuery()
    assert.equal(saved, query.encodeConditionFilterQuery(expected, fields))
    assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(saved, fields), fields).terms, expected)
    h.api.setTerms([{ column: 'm', termType: 'latest', value: [{ column: 'value', termType: 'in', value: [null, null] }] }])
    await vue.nextTick()
    assert.equal(h.state.fieldSchemasError, true)
    assert.equal(h.api.getRouteQuery(), undefined)
  } finally { h.stop() }
})

const temperatureFields = () => {
  const inner = { properties: [
    { id: 'timestamp', valueType: { type: 'date' }, operators: ['gt'] },
    { id: 'value', valueType: { type: 'double' }, operators: ['gt', 'btw', 'in'] },
    { id: 'note', valueType: { type: 'string' }, operators: ['like'] },
  ], operands: { gt: 'single', btw: 'range', in: 'list', like: 'single' } }
  const latest = { id: 'latest', inputs: [{ id: 'value', valueType: { type: 'array' }, expands: { querySpec: inner } }] }
  return load(resolve(root, 'querySpec.ts')).querySpecFields({ properties: [
    { id: 'temperature', valueType: { type: 'double' }, operators: ['latest'], operatorMetadata: [latest] },
  ] })
}
const latestTemperature = (...value) => ({ column: 'temperature', termType: 'latest', value })
const timestamp = { column: 'timestamp', termType: 'gt', value: 1000 }

test('old QuerySpec nested drafts keep the effective sibling through search, save and remount', async () => {
  // bea402c0 saved timestamp > 1000 alongside an unfilled gt, a half-filled btw or an empty in.
  const fields = temperatureFields()
  const expected = [latestTemperature(timestamp)]
  for (const old of [
    'v3.W1siQ1NrQiIsImxhdGVzdCIsW3siY29sdW1uIjoidGltZXN0YW1wIiwidGVybVR5cGUiOiJndCIsInZhbHVlIjoxMDAwfSx7ImNvbHVtbiI6InZhbHVlIiwidGVybVR5cGUiOiJndCIsInR5cGUiOiJhbmQifV1dXQ',
    'v3.W1siQ1NrQiIsImxhdGVzdCIsW3siY29sdW1uIjoidGltZXN0YW1wIiwidGVybVR5cGUiOiJndCIsInZhbHVlIjoxMDAwfSx7ImNvbHVtbiI6InZhbHVlIiwidGVybVR5cGUiOiJidHciLCJ2YWx1ZSI6WzMyLG51bGxdLCJ0eXBlIjoiYW5kIn1dXV0',
    'v3.W1siQ1NrQiIsImxhdGVzdCIsW3siY29sdW1uIjoidGltZXN0YW1wIiwidGVybVR5cGUiOiJndCIsInZhbHVlIjoxMDAwfSx7ImNvbHVtbiI6InZhbHVlIiwidGVybVR5cGUiOiJpbiIsInZhbHVlIjpbXSwidHlwZSI6ImFuZCJ9XV1d',
  ]) {
    let route = old
    for (let round = 0; round < 2; round++) {
      const changes = []
      const h = mount('ConditionFilter.vue', { fields, modelValue: query.decodeConditionFilterQuery(route, fields),
        onChange: change => changes.push(change.filter.terms) })
      try {
        await vue.nextTick()
        h.state.triggerSearch()
        assert.deepEqual(changes, [expected])
        route = h.api.getRouteQuery()
        assert.equal(route, query.encodeConditionFilterQuery(expected, fields))
      } finally { h.stop() }
    }
  }
})

test('nested panel confirms raw effective children without committing a new empty field', async () => {
  const fields = temperatureFields()
  const note = { column: 'note', termType: 'like', value: 'north%' }
  const changes = []
  const outer = mount('ConditionFilter.vue', { fields, modelValue: [latestTemperature(note)],
    onChange: change => changes.push(change.filter.terms) })
  const term = outer.state.termsModel[0]
  const applied = []
  const panel = mount('ConditionEditorPanel.vue', { column: term.column, term,
    onApply(value, options) {
      applied.push(value.value)
      outer.state.onApplyPanelValue(term.key, value, options)
    },
  }, { columnsMapKey: { temperature: fields[0] }, useColumnItemOptionsKey: {} })
  const inner = mount('ConditionFilter.vue', { fields: fields[0].search.nestedFields, modelValue: panel.state.draftValue,
    'onUpdate:modelValue': panel.state.setDraftValue })
  try {
    await inner.state.onSelectField('value')
    await vue.nextTick()
    assert.equal(panel.state.canApply, true)
    panel.state.onSubmit({ close: true, source: 'commit' })
    await vue.nextTick()
    assert.deepEqual(applied, [[note]])
    outer.state.triggerSearch()
    const expected = [latestTemperature({ ...note, value: '%north\\%%' })]
    assert.deepEqual(changes, [expected])
    const saved = query.decodeConditionFilterQuery(outer.api.getRouteQuery(), fields)
    assert.deepEqual(saved[0].value, [note])
    assert.deepEqual(query.buildQueryFilter(saved, fields).terms, expected)
  } finally { inner.stop(); panel.stop(); outer.stop() }
})

test('a retired nested field or operator cannot be discarded as a draft beside a valid sibling', async () => {
  const fields = temperatureFields()
  for (const child of [
    { column: 'retired', termType: 'gt', value: 0 }, { column: 'value', termType: 'retired', value: 0 },
    { column: 'retired', termType: 'in', value: [null, null] },
  ]) {
    const changes = []
    const input = [latestTemperature(timestamp, { ...child, type: 'and' })]
    const h = mount('ConditionFilter.vue', { fields, modelValue: input, onChange: change => changes.push(change) })
    try {
      await vue.nextTick()
      h.state.triggerSearch()
      assert.equal(h.state.fieldSchemasError, true)
      assert.deepEqual(h.state.termsModel[0].value, input[0].value)
      assert.equal(h.api.getRouteQuery(), undefined)
      assert.deepEqual(changes, [])
    } finally { h.stop() }
  }
})

test('old extended lists are restored once the declaration arrives, before submission and re-save', async () => {
  // bea402c0 saved a legacy isBtw extension after gt 0 → btw → anyOf.
  const old = 'v3.W1sic3RhdHVzIiwiYW55T2YiLFswLG51bGxdXV0'
  const expected = [{ column: 'status', termType: 'anyOf', value: [0] }]
  for (const declaration of [{ isBtw: ['anyOf'] }, { operands: { anyOf: 'list' } }]) {
    const fields = [{ dataIndex: 'status', search: { type: 'number', routeAlias: 'status',
      termTypeOptions: ['anyOf'], ...declaration } }]
    const restored = query.decodeConditionFilterQuery(old)
    const ready = query.restoreConditionTerms(restored, fields)
    assert.deepEqual(query.buildQueryFilter(ready, fields).terms, expected)
    const changes = []
    const h = mount('ConditionFilter.vue', { fields: [], modelValue: restored, resolveFields: async () => fields,
      onChange: change => changes.push(change.filter.terms) })
    try {
      await vue.nextTick()
      await vue.nextTick()
      assert.deepEqual(changes, [])
      h.state.triggerSearch()
      assert.deepEqual(changes, [expected])
      const saved = h.api.getRouteQuery()
      assert.equal(saved, query.encodeConditionFilterQuery(expected, fields))
      assert.deepEqual(query.buildQueryFilter(query.decodeConditionFilterQuery(saved, fields), fields).terms, expected)
      assert.deepEqual(restored[0].value, [0, null])
    } finally { h.stop() }
  }
})

test('unfilled nested drafts are not restored as historical lists', () => {
  const completed = { column: 'duration', termType: 'gte', value: 30 }
  const invalid = { column: 'value', termType: 'in', value: [null, null] }
  assert.deepEqual(query.restoreConditionTerms([invalid], scalarFields)[0].value, invalid.value)
  assert.deepEqual(query.restoreConditionTerms([{ terms: [] }], scalarFields), [])
  assert.deepEqual(query.normalizeInputTerms([{ column: field.dataIndex, termType: 'latest', value: [invalid] }], [field])[0].value, [invalid])
  const mixed = [{ ...completed, terms: [{ column: 'value', termType: 'eq', value: false }] }, { terms: [] }]
  const native = [{ column: field.dataIndex, termType: 'latest', value: [...mixed, invalid] }]
  assert.deepEqual(query.restoreConditionTerms(native, [field])[0].value, mixed)
  for (const value of [[], [32, undefined]]) {
    const draft = { column: 'value', termType: 'in', value }
    const input = [{ column: field.dataIndex, termType: 'latest', value: [completed, draft] }]
    assert.deepEqual(query.buildQueryFilter([{ ...input[0], value: [draft] }], [field]).terms, [])
    assert.equal(query.encodeConditionFilterQuery([{ ...input[0], value: [draft] }], [field]), '')
    for (const children of [[completed, draft], [draft, { ...completed, type: 'or' }]]) {
      const terms = [{ ...input[0], value: children }]
      const expected = [{ ...input[0], value: [completed] }]
      assert.deepEqual(query.buildQueryFilter(terms, [field]).terms, expected)
      const saved = query.encodeConditionFilterQuery(terms, [field])
      const restored = query.decodeConditionFilterQuery(saved, [field])
      assert.deepEqual(restored[0].value, [completed])
      assert.deepEqual(query.buildQueryFilter(restored, [field]).terms, expected)
    }
  }
})

test('range placeholders stay out of collections and incomplete operands never reach the route or query', () => {
  const { convertValue } = load(resolve(root, 'termEditing.ts'))
  const [field] = load(resolve(root, 'querySpec.ts')).querySpecFields({
    properties: [{ id: 'reading', valueType: { type: 'int' }, operators: ['span', 'anyOf'] }],
    operands: { span: 'range', anyOf: 'list' },
  })
  assert.deepEqual(convertValue(field, 'span', 'anyOf', [0, undefined]), [0])
  assert.deepEqual(convertValue(field, 'span', 'anyOf', [undefined, 2]), [2])
  assert.deepEqual(convertValue(field, 'span', 'anyOf', [0, 2]), [0, 2])
  for (const [termType, value] of [
    ['span', [0]], ['span', [0, 1, 2]], ['span', [0, undefined]],
    ['anyOf', []], ['anyOf', [0, null]], ['anyOf', [0, '']], ['anyOf', [0, Infinity]],
  ]) {
    const terms = [{ column: field.dataIndex, termType, value }]
    assert.deepEqual(query.buildQueryFilter(terms, [field]).terms, [])
    assert.equal(query.encodeConditionFilterQuery(terms, [field]), '')
  }
  const legacy = { dataIndex: 'flag', search: { type: 'select', isBtw: ['anyOf'] } }
  const terms = [{ column: 'flag', termType: 'anyOf', value: [false, 0] }]
  const restored = query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(terms, [legacy]), [legacy])
  assert.deepEqual(query.buildQueryFilter(restored, [legacy]).terms, terms)
})

test('duration lists reuse scalar editors and round-trip each value in milliseconds', async () => {
  const { querySpecFields } = load(resolve(root, 'querySpec.ts'))
  const fields = querySpecFields({
    properties: [{ id: 'elapsed', valueType: { type: 'long', unit: 'milliseconds', min: 0 },
      operators: ['in', 'nin', 'gt', 'btw', 'anyOf'] }],
    operands: { in: 'list', nin: 'list', gt: 'single', btw: 'range', anyOf: 'list' },
  })
  const component = load(resolve(root, '../Search/Filter/ValueItem.vue'), true).default
  const props = vue.reactive({ column: 'elapsed', termType: 'in', value: [] })
  const { renderer, root: view } = createComponentRenderer()
  const app = renderer.createApp({ setup() {
    vue.provide('columnsMapKey', { elapsed: fields[0] })
    vue.provide('useColumnItemOptionsKey', {})
    return () => vue.h(component, { ...props, showAction: false, 'onUpdate:value': value => { props.value = value } })
  } })
  for (const tag of ['a-input-number', 'a-select', 'a-input', 'a-button', 'AIcon']) {
    app.component(tag, attrs => vue.h(tag, attrs))
  }
  app.mount(view)
  const controls = tag => walk(view, node => node.type === tag).map(node => node.props)
  const roundTrip = expected => {
    assert.deepEqual(props.value, expected)
    const terms = [{ ...props }]
    const decoded = query.decodeConditionFilterQuery(query.encodeConditionFilterQuery(terms, fields), fields)
    assert.deepEqual(query.buildQueryFilter(decoded, fields).terms, terms)
  }
  try {
    controls('a-input-number')[0].onChange(2)
    await vue.nextTick()
    roundTrip([7200000])
    controls('a-button').find(button => button.type === 'link').onClick()
    await vue.nextTick()
    controls('a-select')[1].onChange(60000)
    controls('a-input-number')[1].onChange(3)
    await vue.nextTick()
    roundTrip([7200000, 180000])

    props.termType = 'nin'; props.value = [0, 60000, 123]
    await vue.nextTick()
    assert.deepEqual(controls('a-input-number').map(input => input.value), [0, 1, 123])
    assert.deepEqual(controls('a-select').map(input => input.value), [3600000, 60000, 1])
    controls('a-input-number')[1].onChange(5)
    await vue.nextTick()
    roundTrip([0, 300000, 123])
    controls('a-button')[1].onClick()
    await vue.nextTick()
    roundTrip([0, 123])

    props.termType = 'anyOf'
    await vue.nextTick()
    assert.equal(controls('a-select').length, 2)
    props.termType = 'btw'
    await vue.nextTick()
    assert.equal(controls('a-select').length, 1)
    assert.equal(controls('a-input-number').length, 2)
    props.termType = 'gt'; props.value = 3600000
    await vue.nextTick()
    controls('a-input-number')[0].onChange(4)
    await vue.nextTick()
    roundTrip(14400000)
  } finally { app.unmount() }
})

test('unit changes survive parent updates while external durations still restore their own units', async () => {
  const value = vue.ref(3600000)
  const component = load(resolve(root, 'ConditionDurationValueEditor.vue')).default
  const app = renderer.createApp({ setup: () => () => vue.h(component, {
    value: value.value, termType: 'gt', 'onUpdate:value': next => { value.value = next },
  }) })
  app.mount({})
  const editor = app._instance.subTree.component.setupState
  try {
    editor.changeUnit(86400000)
    await vue.nextTick()
    assert.equal(value.value, 86400000)
    assert.equal(editor.unit, 86400000)
    assert.deepEqual(editor.amounts, [1])
    value.value = 120000
    await vue.nextTick()
    assert.equal(editor.unit, 60000)
    assert.deepEqual(editor.amounts, [2])
  } finally { app.unmount() }
})

test('numeric condition labels reuse editor suffixes without changing query values or custom previews', () => {
  const energy = { dataIndex: 'energy', title: 'Energy', search: { type: 'number', componentProps: { addonAfter: 'kWh' } } }
  for (const [termType, value, expected] of [
    ['gt', 1, '1 kWh'], ['btw', [0, 2.5], '0 kWh ~ 2.5 kWh'], ['in', [1, 2], '1 kWh、2 kWh'],
  ]) {
    const input = [{ column: 'energy', termType, value }]
    const filter = mount('ConditionFilter.vue', { fields: [energy], modelValue: input })
    try {
      assert.ok(filter.state.summary.includes(expected), filter.state.summary)
      assert.deepEqual(filter.api.getFilter().terms, input)
    } finally { filter.stop() }
  }
  const filter = mount('ConditionFilter.vue', { fields: [{ ...energy, search: { ...energy.search, formatValuePreview: value => `custom ${value} kWh` } }],
    modelValue: [{ column: 'energy', termType: 'gt', value: 1 }] })
  try {
    assert.ok(filter.state.summary.includes('custom 1 kWh'), filter.state.summary)
    assert.ok(!filter.state.summary.includes('kWh kWh'))
  } finally { filter.stop() }
})

test('real filter summary resolves nested state labels and elapsed units using each inner field schema', async () => {
  const term = { column: field.dataIndex, termType: 'latest', value: [
    { column: 'value', termType: 'eq', value: false },
    { column: 'duration', termType: 'gt', value: 86400000, type: 'and' },
    { column: 'timestamp', termType: 'btw', value: [0, 1000], type: 'and' },
  ] }
  const filter = mount('ConditionFilter.vue', { fields: [field], modelValue: [term] })
  try {
    await vue.nextTick()
    const label = filter.state.getValueLabel(filter.state.termsModel[0])
    assert.match(label, /离线/)
    assert.match(label, /1 天/)
    assert.match(label, /来源时间.*1970/)
    assert.doesNotMatch(label, /false|86400000/)
    assert.deepEqual(filter.api.getFilter().terms, [term])
  } finally { filter.stop() }
})

test('duration options and rendered summaries react to real locale changes without changing milliseconds', async () => {
  const events = []
  const editor = mount('ConditionDurationValueEditor.vue', { value: 86400000, termType: 'gt', 'onUpdate:value': value => events.push(value) })
  const filter = mount('ConditionFilter.vue', { fields: [{ dataIndex: 'elapsed', title: 'Elapsed', search: { type: 'duration' } }],
    modelValue: [{ column: 'elapsed', termType: 'gt', value: 86400000 }] })
  const units = [86400000, 3600000, 60000, 1000, 1]
  try {
    for (const [language, labels, oneDay, twoDays] of [
      ['zh', ['天', '小时', '分钟', '秒', '毫秒'], '1 天', '2 天'],
      ['en', ['day', 'hour', 'minute', 'second', 'millisecond'], '1 day', '2 days'],
      ['ja', ['日', '時間', '分', '秒', 'ミリ秒'], '1 日', '2 日'],
    ]) {
      locale.value = language
      await vue.nextTick()
      assert.deepEqual(editor.state.unitOptions.map(option => option.label), labels)
      assert.deepEqual(editor.state.unitOptions.map(option => option.value), units)
      assert.ok(filter.state.summary.includes(oneDay), `${language}: ${filter.state.summary}`)
      assert.equal(duration.durationText([86400000, 172800000], t), `${oneDay} ~ ${twoDays}`)
      assert.equal(editor.state.unit, 86400000)
      assert.deepEqual(editor.state.amounts, [1])
      assert.deepEqual(filter.api.getFilter().terms, [{ column: 'elapsed', termType: 'gt', value: 86400000 }])
      assert.deepEqual(events, [], 'changing language only changes labels, never the bound duration')
    }
  } finally {
    filter.stop(); editor.stop(); locale.value = 'zh'
  }
})
