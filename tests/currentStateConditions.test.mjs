import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createI18n } from 'vue-i18n'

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
  '@jetlinks-web-core/locales': { __esModule: true, default: { global: { t, te } } },
}
const cache = new Map()
const load = filename => {
  if (cache.has(filename)) return cache.get(filename).exports
  const module = { exports: {} }; cache.set(filename, module)
  const isSfc = filename.endsWith('.vue')
  const source = readFileSync(filename, 'utf8')
  const code = transformSync(isSfc ? compileScript(parse(source, { filename }).descriptor, { id: 'current-state-test' }).content : source,
    { loader: 'ts', format: 'cjs' }).code
  const imports = id => {
    if (Object.hasOwn(dependencies, id)) return dependencies[id]
    if (id.endsWith('.vue')) return {}
    if (id.startsWith('.')) return load(resolve(dirname(filename), `${id}.ts`))
    return require(id)
  }
  new Function('require', 'module', 'exports', ...Object.keys(vue), code)(imports, module, module.exports, ...Object.values(vue))
  if (isSfc) module.exports.default.render = () => null
  return module.exports
}
const duration = load(resolve(root, 'duration.ts'))
const query = load(resolve(root, 'utils.ts'))
globalThis.window = { btoa, atob }
const renderer = vue.createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null,
})
const mount = (filename, props) => {
  const previousWindow = globalThis.window, previousDocument = globalThis.document
  globalThis.window = { btoa, atob, setTimeout: () => 1, clearTimeout() {}, localStorage: { getItem: () => null, setItem() {} } }
  globalThis.document = { activeElement: null }
  const app = renderer.createApp(load(resolve(root, filename)).default, props)
  app.mount({})
  return { state: app._instance.setupState, api: app._instance.exposed,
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

test('real duration editor changes display units without changing elapsed time and rejects inverted ranges', async () => {
  const events = []
  const editor = mount('ConditionDurationValueEditor.vue', { value: 86400000, termType: 'gt', 'onUpdate:value': value => events.push(value) })
  try {
    assert.equal(editor.state.unit, 86400000)
    assert.deepEqual(editor.state.amounts, [1])
    editor.state.changeUnit(3600000)
    assert.deepEqual(editor.state.amounts, [24])
    assert.deepEqual(events, [])
    editor.state.update(0, 25)
    assert.equal(events.at(-1), 90000000)
    editor.state.update(0, null)
    assert.equal(events.at(-1), undefined)
  } finally { editor.stop() }
  const rangeEvents = []
  const range = mount('ConditionDurationValueEditor.vue', { value: [0, 60000], termType: 'btw', 'onUpdate:value': value => rangeEvents.push(value) })
  try {
    range.state.update(0, 2)
    assert.equal(rangeEvents.at(-1), undefined)
    range.state.update(1, 3)
    assert.deepEqual(rangeEvents.at(-1), [120000, 180000])
    range.state.update(1, Number.MAX_SAFE_INTEGER)
    assert.equal(rangeEvents.at(-1), undefined)
  } finally { range.stop() }
  await vue.nextTick()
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
