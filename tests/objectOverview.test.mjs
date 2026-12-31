import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { transformSync } from 'esbuild'
import { parse, compileScript } from 'vue/compiler-sfc'
import * as vue from 'vue'
import { Subject } from 'rxjs'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '../src/components/ObjectOverview')
function load(filename, overrides = {}, cache = new Map()) {
  if (cache.has(filename)) return cache.get(filename).exports
  let source = readFileSync(filename, 'utf8')
  if (filename.endsWith('.vue')) source = compileScript(parse(source, { filename }).descriptor, { id: filename, inlineTemplate: true }).content
  const module = { exports: {} }
  cache.set(filename, module)
  const code = transformSync(source, { loader: 'ts', format: 'cjs', supported: { 'dynamic-import': false } }).code
  new Function('require', 'module', 'exports', code)(id => {
    if (id in overrides) return overrides[id]
    if (id.endsWith('/useFieldRenderers') && overrides['../../field-renderers/useFieldRenderers']) return overrides['../../field-renderers/useFieldRenderers']
    if (id === './useObjectPresentationRegistry' && overrides['../../object-capability/useObjectPresentationRegistry']) return overrides['../../object-capability/useObjectPresentationRegistry']
    if (id === '../AMapComponent') return { __esModule: true, default: () => null }
    if (id.endsWith('.css')) return {}
    if (id === '../../services/file-address') return { getFileUrlById: id => `/file/${id}` }
    if (id === '../Upload/File/useFileDownload') return { useFileDownload: () => ({ isDownloading: () => false, handleDownload() {} }) }
    if (id === 'ant-design-vue') return { ...require(id), Button: vue.defineComponent({ setup: (_props, { attrs, slots }) => () => vue.h('AButton', attrs, slots.default?.()) }) }
    if (id.endsWith('/useObjectPresentationRegistry')) return { useObjectPresentationRegistry: () => vue.computed(() => new Map()) }
    if (id === 'vue-i18n') return { useI18n: () => ({ t: (key, params) => key === 'source' && params?.name ? `source ${params.name}` : key, locale: vue.ref('zh') }) }
    if (id.endsWith('/operationInputMemory')) return { operationInputMemory: () => ({ key: '', read: () => ({}), remember() {}, forget() {} }) }
    if (id === '@ant-design/icons-vue') return Object.fromEntries(['ThunderboltOutlined', 'InfoCircleOutlined', 'HistoryOutlined', 'DownOutlined', 'PlusOutlined', 'EditOutlined', 'ReloadOutlined', 'MoreOutlined', 'ArrowRightOutlined'].map(key => [key, () => null]))
    if (['./ObjectInputValue.vue', './ObjectReferenceSelect.vue', './ObjectDataExplorer.vue', './ObjectDataTools.vue', './ObjectGoalEntry.vue', '../FeatureTour/index.vue', '../Form/FormRenderer.vue'].includes(id)) return { __esModule: true, default: () => null }
    if (id.startsWith('.')) {
      const target = resolve(dirname(filename), id.endsWith('.vue') ? id : `${id}.ts`)
      return load(existsSync(target) ? target : resolve(dirname(filename), id, 'index.ts'), overrides, cache)
    }
    return require(id)
  }, module, module.exports)
  return module.exports
}
const Content = load(resolve(root, 'ObjectContentGroup.vue')).default
test('explicit field editors block unavailable or display-only renderers and recover after registration', async t => {
  const definitions = vue.ref(new Map()), validation = []
  const Input = load(resolve(root, 'ObjectInputValue.vue'), {
    '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => vue.computed(() => definitions.value) },
    '../../field-renderers/FieldRendererEditor.vue': { __esModule: true, default: () => null },
    '../MetadataValueItem/index.vue': { __esModule: true, default: () => null },
    './ObjectArrayInput.vue': { __esModule: true, default: () => null },
    './ObjectFileInput.vue': { __esModule: true, default: () => null },
  }).default
  const field = { id: 'notes', valueType: { type: 'string' }, expands: { ui: { renderer: 'sample/report' } } }
  const h = render(t, () => () => vue.h(Input, { field, modelValue: 'retained', onValidation: error => validation.push(error) }))
  assert.match(h.text(), /editorUnavailable/)
  assert.equal(validation.at(-1), 'editorUnavailable')
  definitions.value = new Map([['sample/report', { valueTypes: ['string'], display: {} }]])
  await flush()
  assert.equal(validation.at(-1), 'editorUnavailable')
  definitions.value = new Map([['sample/report', { valueTypes: ['string'], editor: {} }]])
  await flush()
  assert.equal(validation.at(-1), undefined)
})
test('unnamed identity sources use localized type declarations without changing provider routing or declared names', async () => {
  const providers = [{ providerId: 'sample-source', name: 'sample-source', identity: true, metadata: {} }, { providerId: 'metrics', name: 'Owner supplied label', identity: false, metadata: {} }]
  const calls = []
  const { objectCapabilitiesApi } = load(resolve(root, '../../object-capability/api.ts'), {
    '../data-capability/request': { getDataCapabilityRequest: () => ({ get: async url => { calls.push(url); return { status: 200, result: url === '/relation/types' ? [{ id: 'sample', name: 'Sample', i18nName: 'Localized type' }] : providers } } }) }
  })
  const models = await objectCapabilitiesApi({}).models('sample', 'A')
  assert.equal(models[0].name, 'Localized type')
  assert.equal(models[0].providerId, 'sample-source')
  assert.equal(models[1].name, 'Owner supplied label')
  assert.equal(providers[0].name, 'sample-source')
  assert.deepEqual(calls, ['/relation/objects/sample/A/providers', '/relation/types'])
  providers[0].name = 'Explicit name'; calls.length = 0
  assert.equal((await objectCapabilitiesApi({}).models('sample', 'A'))[0].name, 'Explicit name')
  assert.deepEqual(calls, ['/relation/objects/sample/A/providers'])
})

test('an unavailable type label cannot prevent model reading', async () => {
  const providers = [{ providerId: 'sample', name: 'sample', identity: true, metadata: {} }]
  const { objectCapabilitiesApi } = load(resolve(root, '../../object-capability/api.ts'), {
    '../data-capability/request': { getDataCapabilityRequest: () => ({ get: async url => { if (url === '/relation/types') throw Error('unavailable'); return { status: 200, result: providers } } }) }
  })
  assert.deepEqual(await objectCapabilitiesApi({}).models('sample', 'A'), providers)
})
test('shared overview messages switch languages without missing keys or losing interpolation', () => {
  const { createI18n } = require('vue-i18n')
  const { objectOverviewMessages: messages } = load(resolve(root, 'messages.ts'))
  const i18n = createI18n({ legacy: false, locale: 'zh', fallbackLocale: false, messages })
  const expected = { zh: '否', en: 'No', ja: 'いいえ', 'zh-CN': '否', 'en-US': 'No', 'zh-TW': '否', 'ja-JP': 'いいえ' }
  for (const [locale, falseValue] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(messages[locale]).sort(), Object.keys(messages.zh).sort(), locale)
    i18n.global.locale.value = locale
    assert.equal(i18n.global.t('falseValue'), falseValue)
    assert.match(i18n.global.t('source', { name: 'Source-A' }), /Source-A/)
    for (const key of Object.keys(messages[locale])) {
      const translated = i18n.global.t(key, { name: 'Source-A', id: 'A-1', count: 2, shown: 1 })
      assert.equal(i18n.global.te(key, locale), true, `${locale}.${key}`)
      assert.doesNotMatch(translated, /\{(?:name|id|count|shown)\}/, `${locale}.${key}`)
    }
  }
})
test('structured field names follow metadata translations when language changes without rewriting field identity', async t => {
  const locale = vue.ref('zh')
  const Data = load(resolve(root, 'ObjectDataView.vue'), { 'vue-i18n': { useI18n: () => ({ t: key => key, locale }) } }).default
  const field = { id: 'representedAt', name: 'Source time', description: 'Keep the source time unchanged',
    valueType: { type: 'string' }, expands: { i18nMessages: { name: { zh: '来源时刻', en: 'Source time', ja: '対象時刻' } } } }
  const h = render(t, () => () => vue.h(Data, { value: { representedAt: '2026-12-06' }, metadata: { type: 'object', properties: [field] }, defaultExpanded: true }))
  assert.match(h.text(), /来源时刻/); assert.doesNotMatch(h.text(), /Keep the source/)
  locale.value = 'ja'; await flush(); assert.match(h.text(), /対象時刻/)
  locale.value = 'en'; await flush(); assert.match(h.text(), /Source time/)
  assert.equal(field.id, 'representedAt')
})

test('value nature uses explicit member and array declarations without classifying undeclared values', async t => {
  const entries = [
    { id: 'forecast', name: 'Forecast', valueType: { type: 'array', elementType: { type: 'double', expands: { valueKind: 'forecast' } } }, value: [0] },
    { id: 'reviewed', name: 'Reviewed', valueType: { type: 'double' }, expands: { valueKind: 'domain:reviewed' }, value: 7 },
    { id: 'unknown', name: 'Unknown', valueType: { type: 'double' }, value: 0 }
  ].map(item => {
    const ref = { type: 'sample', providerId: 'source', kind: 'property', id: item.id }
    return { selection: { member: ref }, member: { ref, name: item.name, metadata: { id: item.id, valueType: item.valueType, expands: item.expands } }, state: { status: 'ready', value: item.value } }
  })
  const h = render(t, () => () => vue.h(Content, { entries, runtime: () => undefined }))
  const meanings = h.all().filter(node => node.props.class === 'object-content-group__meaning')
  assert.equal(meanings.length, 2)
  assert.match(h.text(), /MetadataSemantics.valueKinds.forecast/)
  assert.match(h.text(), /domain:reviewed/)
  assert.doesNotMatch(h.text(), /MetadataSemantics.valueKinds.observed/)
})

test('boolean parameter readings use declared zero representations and keep unknown values', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const value = vue.ref(0)
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata: { type: 'boolean', trueValue: 1, falseValue: 0, trueText: '运行', falseText: '停止' } }))
  assert.match(h.text(), /停止/)
  value.value = '0'; await flush(); assert.match(h.text(), /停止/)
  value.value = 2; await flush(); assert.match(h.text(), /2/); assert.doesNotMatch(h.text(), /运行|停止/)
})

test('enum labels accept serialized numeric keys while retaining zero, false and wrapped values', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const value = vue.ref(0)
  const h = render(t, () => () => vue.h(Data, {
    value: value.value,
    metadata: { type: 'enum', elements: [{ value: '0', text: 'Offline' }, { value: false, text: 'Disabled' }] },
  }))
  assert.equal(h.text(), 'Offline')
  value.value = false; await flush()
  assert.equal(h.text(), 'Disabled')
  value.value = { value: 0, text: 'fallback' }; await flush()
  assert.equal(h.text(), 'Offline')
  value.value = null; await flush()
  assert.equal(h.text(), 'unknown')
})
test('reference display overrides a plain value presentation and forwards target identity without writing', async t => {
  const opened = [], preview = vue.ref(false)
  const member = { ref: { type: 'workOrder', providerId: 'identity', kind: 'property', id: 'project' }, name: 'Project', sourceName: 'Work orders', metadata: { id: 'project', valueType: { type: 'string' } } }
  const h = render(t, () => () => vue.h(Content, {
    entries: [{ selection: { member: member.ref }, member, presentation: { component: () => vue.h('span', 'RAW-ID') }, state: { status: 'ready', value: 'P1', references: { items: [{ type: 'project', id: 'P1', name: 'Water supply' }, { type: 'project', id: 'removed', unavailable: true }], limited: false } } }],
    preview: preview.value, runtime: () => undefined, onOpen: object => opened.push(object),
  }))
  assert.ok(!h.text().includes('RAW-ID'))
  h.button('Water supply').props.onClick()
  assert.deepEqual(opened, [{ type: 'project', id: 'P1', name: 'Water supply' }])
  assert.equal(h.button('removed').props.disabled, true)
  preview.value = true; await flush()
  assert.equal(h.button('Water supply').props.disabled, true, 'layout editing retains the reference label and disables navigation')
})
test('shared values distinguish false, zero, empty text and missing data without leaking structured passwords', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const value = vue.ref(false), metadata = vue.ref({ type: 'boolean' })
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata: metadata.value }))
  assert.equal(h.text(), 'falseValue')
  value.value = true; await flush(); assert.equal(h.text(), 'trueValue')
  value.value = 0; await flush(); assert.equal(h.text(), '0')
  value.value = ''; await flush(); assert.equal(h.text(), 'emptyValue')
  value.value = undefined; await flush(); assert.equal(h.text(), 'unknown')
  metadata.value = { type: 'password' }; value.value = { secret: 'must-stay-hidden' }; await flush()
  assert.equal(h.text(), '••••••')
  assert.equal(h.all().some(node => node.type === 'details'), false)
})

test('compact scalar titles retain full precision and never expose password values', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const value = vue.ref(81.96394935431783), metadata = vue.ref({ type: 'double', unit: '%' }), compact = vue.ref(true)
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata: metadata.value, compact: compact.value }))
  assert.equal(h.text(), '81.96%')
  assert.equal(h.all().find(node => node.props.title)?.props.title, '81.96394935431783')
  assert.equal(h.all().filter(node => node.type === 'small').length, 1)
  compact.value = false; await flush()
  assert.equal(h.all().some(node => node.props.title !== undefined), false)
  compact.value = true; metadata.value = { type: 'password' }; value.value = { secret: 'must-stay-hidden' }; await flush()
  assert.equal(h.text(), '••••••')
  assert.equal(h.all().some(node => node.props.title !== undefined), false)
})

test('compact numbers keep tiny nonzero values and enum text follows declared languages', async t => {
  const locale = vue.ref('en-US')
  const Data = load(resolve(root, 'ObjectDataView.vue'), { 'vue-i18n': { useI18n: () => ({ t: key => key, locale }) } }).default
  const value = vue.ref(0.000000123456789), metadata = vue.ref({ type: 'double' })
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata: metadata.value, compact: true }))
  assert.equal(h.text(), '0.00000012')
  value.value = '0.123456789'; await flush(); assert.equal(h.text(), '0.12')
  assert.equal(h.all().find(node => node.props.title)?.props.title, '0.123456789')
  value.value = '1e-400'; await flush(); assert.equal(h.text(), '1e-400', 'decimal transport must not underflow to zero')
  value.value = 1.234567; await flush(); assert.equal(h.text(), '1.23')
  metadata.value = { type: 'double', scale: 3 }; await flush(); assert.equal(h.text(), '1.235')
  metadata.value = { type: 'double' }; value.value = 12; await flush(); assert.equal(h.text(), '12')
  metadata.value = { type: 'unknown' }; value.value = 12.34567; await flush(); assert.equal(h.text(), '12.35')
  metadata.value = { type: 'string' }; value.value = '0012.34567'; await flush(); assert.equal(h.text(), '0012.34567')
  metadata.value = { type: 'long' }; value.value = '9007199254740993'; await flush(); assert.equal(h.text(), '9007199254740993')
  metadata.value = { type: 'enum', elements: [{ value: 2, text: '连接正常', textI18n: { en: 'Connected', ja: '接続済み' } }] }; value.value = 2; await flush()
  assert.equal(h.text(), 'Connected')
  locale.value = 'ja'; await flush(); assert.equal(h.text(), '接続済み')
})

test('structured values disclose large collections progressively instead of silently truncating them', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const h = render(t, () => () => vue.h(Data, { value: Array.from({ length: 45 }, (_, index) => `item-${index}`) }))
  assert.match(h.text(), /1\s*item-0/)
  assert.doesNotMatch(h.text(), /item-4/)
  h.all().find(node => node.type === 'details').props.onToggle({ target: { open: true } }); await flush()
  assert.match(h.text(), /item-19/); assert.doesNotMatch(h.text(), /item-20/)
  h.button('showMore').props.onClick(); await flush()
  h.button('showMore').props.onClick(); await flush()
  assert.match(h.text(), /item-44/)
  assert.equal(h.button('showMore'), undefined)
})

test('file collections show human ordinals and stable file links instead of internal metadata fields', t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const { fileValueType } = load(resolve(root, '../../object-capability/fileValue.ts'))
  const h = render(t, () => () => vue.h(Data, {
    value: [{ id: 'report-v1', name: 'First report.txt' }],
    metadata: { type: 'array', elementType: fileValueType() }, defaultExpanded: true
  }))
  assert.match(h.text(), /1\s*First report.txt/)
  assert.equal(h.all().find(node => node.type === 'a').props.href, '/file/report-v1')
  assert.doesNotMatch(h.text(), /sha256|createTime|\[0\]/)
})

test('failed source reads cannot be replaced by a ready-only custom presentation', async t => {
  const entry = { selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id: 'value' } },
    member: { name: 'Value', sourceName: 'Source', ref: { kind: 'property' }, metadata: { valueType: { type: 'double' }, expands: { semanticRole: 'value' } } },
    state: { status: 'failed' }, presentation: { component: () => vue.h('span', 'FAKE-NORMAL') } }
  const h = render(t, () => () => vue.h(Content, { entries: [entry], appearance: 'section', runtime: () => undefined }))
  assert.doesNotMatch(h.text(), /FAKE-NORMAL/)
  assert.match(h.text(), /loadFailed/)
})

test('a missing observation stays missing even when a custom presenter is registered', async t => {
  const entry = { selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id: 'reading' } },
    member: { name: 'Reading', sourceName: 'Source', ref: { kind: 'property' }, metadata: { valueType: { type: 'double' }, expands: { semanticRole: 'value' } } },
    state: { status: 'ready', value: null }, presentation: { component: () => vue.h('span', 'FAKE-NORMAL') } }
  const h = render(t, () => () => vue.h(Content, { entries: [entry], appearance: 'section', runtime: () => undefined }))
  assert.doesNotMatch(h.text(), /FAKE-NORMAL/)
  assert.match(h.text(), /noReading/)
})

test('standard reading groups by declarations and keeps observation evidence apart from editable data', async t => {
  const Reading = load(resolve(root, 'ObjectReadingView.vue')).default
  const entries = [
    ['plain', 'data', 0], ['reading', 'value', 0], ['state', 'status', false],
  ].map(([id, role, value]) => ({ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id } },
    member: { name: id, sourceName: 'Source', ref: { kind: 'property' }, metadata: { valueType: { type: 'double' }, expands: { semanticRole: role } } }, state: { status: 'ready', value } }))
  const h = render(t, () => () => vue.h(Reading, { entries, runtime: () => undefined }))
  assert.ok(h.text().indexOf('reading') < h.text().indexOf('plain'))
  assert.doesNotMatch(h.text(), /timeUnavailable/)
  assert.match(h.text(), /falseValue/)
  assert.equal(h.all().filter(node => node.type === 'article' || node.type === 'li').length, 3)
  assert.equal(h.all().filter(node => node.type === 'ul').length, 1)
  assert.equal(h.all().some(node => node.props.role === 'columnheader'), false)
  assert.doesNotMatch(h.text(), /currentValue|observation/)
  assert.doesNotMatch(h.text(), /recordedAt/, 'refresh time is never presented as collection time')
})

test('headerless readings preserve units, declared states, dates, missing data and retry', async t => {
  let retries = 0
  const rows = [
    ['Utilization', 0, { type: 'double', unit: '%' }],
    ['Connectivity', false, { type: 'boolean', falseText: 'Disconnected' }],
    ['State', 0, { type: 'enum', elements: [{ value: '0', text: 'Offline' }] }],
    ['Sample time', '2026-11-27T08:00:00', { type: 'date' }],
    ['Missing', null, { type: 'double' }],
    ['Failed', undefined, { type: 'double' }, 'failed'],
  ].map(([id, value, valueType, status = 'ready']) => ({ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id }, binding: { source: { capabilityId: id } } }, member: { name: id, sourceName: 'Source', ref: { kind: 'property' }, metadata: { valueType, expands: { semanticRole: 'value' } } }, state: { status, value } }))
  const h = render(t, () => () => vue.h(Content, { entries: rows, appearance: 'section', runtime: () => undefined, onRetry: () => retries++ }))
  assert.equal(h.all().filter(node => node.type === 'li').length, 6)
  assert.equal(h.all().some(node => node.type === 'table'), false)
  for (const value of ['0', '%', 'Disconnected', 'Offline', '2026-11-27', 'noReading']) assert.ok(h.text().includes(value), value)
  h.button('retry').props.onClick(); assert.equal(retries, 1)
})

test('continuous defaults preserve explicit query bindings and do not duplicate field editor actions', () => {
  const { objectReadingSelections, currentObjectSelection, dashboardSelections } = load(resolve(root, '../../object-capability/dashboard.ts'))
  const member = (kind, id, metadata) => ({ ref: { type: 'sample', providerId: 'source', kind, id }, name: id, sourceName: 'Source', metadata })
  const property = member('property', 'value', { valueType: { type: 'double' }, expands: { edit: { providerId: 'source', command: 'save', inputPath: ['value'] } } })
  const query = member('query', 'requiresParameters', { inputs: [{ id: 'scope', valueType: { type: 'string' } }] })
  const editor = member('action', 'save', {}), action = member('action', 'inspect', {})
  const defaults = objectReadingSelections([property, query, editor, action])
  assert.deepEqual(defaults.map(item => item.member.id).sort(), ['inspect', 'value'])
  const explicit = currentObjectSelection(query)
  assert.equal(dashboardSelections({ components: [{ id: 'configured-query', type: 'object-data', componentProps: { selections: [explicit] } }] })[0].member.id, 'requiresParameters')
})

test('automatic reading cards retain scalar and collection order while delayed values arrive', async t => {
  const make = (id, valueType, status = 'ready', value) => ({ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id }, binding: { source: { capabilityId: id } } },
    member: { name: id, ref: { kind: 'property' }, metadata: { valueType, expands: { semanticRole: 'result' } } }, state: { status, value } })
  const entries = vue.ref([make('Pressure', { type: 'double', unit: 'kPa' }, 'loading'), make('Bits', { type: 'array', elementType: { type: 'boolean' } }, 'loading')])
  const h = render(t, () => () => vue.h(Content, { entries: entries.value, appearance: 'section', runtime: () => undefined }))
  const bands = () => h.all().filter(node => node.type === 'ul')
  assert.equal(bands().length, 1)
  assert.match(String(bands()[0].props.class), /reading-cards/)
  assert.match(h.text(bands()[0]), /Pressure/)
  assert.match(h.text(bands()[0]), /Bits/)
  assert.ok(h.text().indexOf('Pressure') < h.text().indexOf('Bits'))
  entries.value = [make('Pressure', { type: 'double', unit: 'kPa' }, 'ready', 0), make('Bits', { type: 'array', elementType: { type: 'boolean' } }, 'ready', [false])]; await flush()
  assert.equal(bands().length, 1)
  assert.match(String(bands()[0].props.class), /reading-cards/)
  assert.equal(h.all().filter(node => node.props.role === 'listitem').length, 1)
  assert.match(h.text(), /0kPa/)
})

test('large reading directories use bounded cards, prioritize declared primary and preserve explicit layouts', t => {
  const entries = Array.from({ length: 45 }, (_, index) => ({ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id: `${index}` }, binding: { source: { capabilityId: `${index}` } } },
    member: { name: `Point ${index}`, ref: { kind: 'property' }, metadata: { valueType: { type: 'double' }, expands: { semanticRole: 'result', ...(index === 44 ? { presentation: { primary: true } } : {}) } } }, state: { status: 'ready', value: index } }))
  const h = render(t, () => () => vue.h(Content, { entries, appearance: 'section', runtime: () => undefined }))
  assert.ok(h.text().indexOf('Point 44') < h.text().indexOf('Point 0'))
  assert.equal(h.all().filter(node => node.type === 'li').length, 20)
  assert.match(String(h.all().find(node => node.type === 'ul').props.class), /reading-cards/)
  const explicit = render(t, () => () => vue.h(Content, { entries, section: { layout: 'readings' }, appearance: 'section', runtime: () => undefined }))
  assert.equal(explicit.all().some(node => node.type === 'list-meta' && explicit.text(node) === 'Point 44'), false)
  assert.equal(explicit.all().filter(node => node.type === 'ul').length, 1)
  const unfeatured = render(t, () => () => vue.h(Content, { entries: entries.slice(0, 44), appearance: 'section', runtime: () => undefined }))
  assert.equal(unfeatured.all().filter(node => node.type === 'ul').length, 1)
  assert.match(String(unfeatured.all().find(node => node.type === 'ul').props.class), /reading-cards/)
  assert.equal(unfeatured.all().filter(node => node.type === 'li').length, 20)
  let received
  const component = vue.defineComponent({ props: ['entries'], setup: props => () => { received = props.entries; return vue.h('span', 'CUSTOM') } })
  const custom = render(t, () => () => vue.h(Content, { entries, section: { component }, appearance: 'section', runtime: () => undefined }))
  assert.equal(received[0].member.name, 'Point 0', 'business renderers keep their original input order')
  assert.match(custom.text(), /CUSTOM/)
})

test('short typed arrays show all values without expanding to a wide detail layout', t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const props = { value: [0, -5104, null, 1331], metadata: { type: 'array', elementType: { type: 'int' } } }
  const h = render(t, () => () => vue.h(Data, props))
  assert.match(h.text(), /10.*2-5,104.*3unknown.*41,331/)
  assert.equal(h.all().find(node => node.type === 'details').props.open, true)
  assert.equal(h.all().some(node => String(node.props.class).includes('structure--wide')), false)
  const collapsed = render(t, () => () => vue.h(Data, { ...props, defaultExpanded: false }))
  assert.equal(collapsed.all().find(node => node.type === 'details').props.open, false)
})

test('reading keeps declaration order while values become available or fail', async t => {
  const Reading = load(resolve(root, 'ObjectReadingView.vue')).default
  const entries = [['Missing', null, 'Unavailable source'], ['Zero', 0, 'Live source'], ['False', false, 'Live source']].map(([name, value, source]) => ({
    selection: { member: { type: 'sample', providerId: source, kind: 'property', id: name } },
    member: { name, sourceName: source, ref: { type: 'sample', providerId: source, kind: 'property', id: name }, metadata: { valueType: { type: typeof value === 'boolean' ? 'boolean' : 'double' } } },
    state: { status: 'ready', value },
  }))
  const current = vue.shallowRef(entries)
  const h = render(t, () => () => vue.h(Reading, { entries: current.value, runtime: () => undefined }))
  assert.match(h.text(), /Zero/)
  assert.match(h.text(), /False/)
  assert.equal(h.button('showAll'), undefined)
  assert.ok(h.text().indexOf('Missing') < h.text().indexOf('Zero'))
  assert.ok(h.text().indexOf('Zero') < h.text().indexOf('False'))
  assert.match(h.text(), /unknown/)
  const help = h.all().filter(node => node.type === 'ATooltip').map(node => node.props.title).join('\n')
  assert.match(help, /Unavailable source/); assert.match(help, /Live source/)
  assert.equal(h.all().some(node => node.props.class === 'object-content-group__evidence'), false, 'field sources stay in help without squeezing the values into a separate footer')
  assert.equal(h.all().filter(node => node.type === 'article').length, 3)
  assert.equal(entries[0].member.name, 'Missing', 'display ordering must not mutate the source model')
  current.value = entries.map((entry, index) => ({ ...entry, state: index === 0 ? { status: 'ready', value: 7 } : { status: 'failed' } }))
  await flush()
  assert.ok(h.text().indexOf('Missing') < h.text().indexOf('Zero'))
  assert.ok(h.text().indexOf('Zero') < h.text().indexOf('False'))
})

test('record content spans the reading layout without reserving an empty side column', async t => {
  const Reading = load(resolve(root, 'ObjectReadingView.vue')).default
  const visible = vue.ref(false)
  const entries = [{ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id: 'name' } },
    member: { name: 'Name', sourceName: 'Source', ref: { kind: 'property' }, metadata: { valueType: { type: 'string' } } },
    state: { status: 'ready', value: 'Original value' } }]
  const h = render(t, () => () => vue.h(Reading, { entries, runtime: () => undefined },
    visible.value ? { context: () => vue.h('records', 'Context content') } : {}))
  const hasSide = () => h.all().some(node => String(node.props.class || '').split(' ').includes('object-reading__context'))
  const hasRecords = () => h.all().some(node => String(node.props.class || '').split(' ').includes('object-reading__records'))
  assert.equal(hasSide(), false)
  assert.equal(hasRecords(), false)
  visible.value = true; await flush(); assert.equal(hasSide(), false); assert.equal(hasRecords(), true); assert.match(h.text(), /Context content/)
  visible.value = false; await flush(); assert.equal(hasRecords(), false); assert.match(h.text(), /Original value/)
})

test('reading sections append batches at the scroll boundary and retain the final missing value', async t => {
  let intersect
  const Group = load(resolve(root, 'ObjectContentGroup.vue'), {
    '@vueuse/core': { ...require('@vueuse/core'), useIntersectionObserver: (_target, callback) => { intersect = callback; return { stop() {} } } },
  }).default
  const entries = Array.from({ length: 45 }, (_, index) => {
    const ref = { type: 'sample', providerId: 'source', kind: 'property', id: `reading-${index}` }
    return { selection: { member: ref, binding: { source: { capabilityId: `reading-${index}` } } },
      member: { ref, name: `Reading ${index}`, sourceName: 'Source', metadata: { valueType: { type: 'double' }, expands: { semanticRole: 'value' } } },
      state: { status: 'ready', value: index === 44 ? null : index } }
  })
  const h = render(t, () => () => vue.h(Group, { entries, appearance: 'section', runtime: () => undefined }))
  const count = () => h.all().filter(node => node.type === 'li').length
  assert.equal(count(), 20)
  intersect([{ isIntersecting: false }]); await flush(); assert.equal(count(), 20)
  intersect([{ isIntersecting: true }]); await flush(); assert.equal(count(), 40)
  intersect([{ isIntersecting: true }]); await flush(); assert.equal(count(), 45)
  assert.match(h.text(), /Reading 44/); assert.match(h.text(), /noReading/)
  assert.equal(h.all().some(node => node.props.class === 'object-content-group__tail'), false)
  assert.equal(h.button('showAll'), undefined)
  assert.equal(entries.length, 45)
})

test('reading restores enough rows for a remembered scroll position', async t => {
  const entries = Array.from({ length: 70 }, (_, id) => ({ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id: String(id) } }, state: { status: 'ready', value: id } }))
  const h = render(t, () => () => vue.h(Content, { entries, appearance: 'section', position: { top: 900, visible: 60 }, runtime: () => undefined }))
  await flush()
  assert.equal(h.all().filter(node => node.type === 'article').length, 60)
  const viewport = h.all().find(node => node.props.class === 'object-content-group__viewport')
  assert.equal(viewport.scrollTop, 900)
})

test('delayed readings cannot overwrite a remembered position with a temporary scroll height', async t => {
  const entries = vue.ref(Array.from({ length: 70 }, (_, id) => ({ selection: { member: { type: 'sample', providerId: 'source', kind: 'property', id: String(id) } }, state: { status: 'loading' } })))
  const positions = []
  const h = render(t, () => () => vue.h(Content, { entries: entries.value, appearance: 'section', position: { top: 900, visible: 60 }, onPosition: value => positions.push(value), runtime: () => undefined }))
  await flush()
  const viewport = h.all().find(node => node.props.class === 'object-content-group__viewport')
  viewport.props.onScroll(); await flush()
  assert.deepEqual(positions, [])
  entries.value = entries.value.map(entry => ({ ...entry, state: { status: 'ready', value: 0 } }))
  await flush(); await flush()
  assert.equal(viewport.scrollTop, 900)
  assert.equal(h.all().filter(node => node.type === 'article').length, 60)
  viewport.scrollTop = 950; viewport.props.onScroll()
  assert.deepEqual(positions.at(-1), { top: 950, visible: 60 })
})

test('semantic dashboard defaults combine context above full-width readings', () => {
  const { objectDefaultDashboard, dashboardSelections, addObjectDashboardGroup } = load(resolve(root, '../../object-capability/dashboard.ts'))
  const members = [['reading', 'value'], ['name', 'data'], ['state', 'status']].map(([id, role]) => ({ ref: { type: 'sample', providerId: 'source', kind: 'property', id }, metadata: { valueType: { type: 'string' }, expands: { semanticRole: role } } }))
  const value = objectDefaultDashboard(members, { data: 'Data', observations: 'Readings', status: 'Status' })
  const [context, reading] = value.components
  assert.equal(reading.componentProps.contentGroup, 'observations')
  assert.deepEqual(context.componentProps.contentGroups, ['data', 'status'])
  assert.equal(context.componentProps.collapsible, true)
  assert.deepEqual([reading.componentProps.gridItem.x, reading.componentProps.gridItem.w], [0, 12])
  assert.deepEqual([context.componentProps.gridItem.x, context.componentProps.gridItem.w], [0, 12])
  assert.ok(context.componentProps.gridItem.h < reading.componentProps.gridItem.h)
  assert.equal(reading.componentProps.gridItem.y, context.componentProps.gridItem.h)
  assert.deepEqual(dashboardSelections(value, members).map(item => item.member.id).sort(), ['name', 'reading', 'state'])
  assert.equal(addObjectDashboardGroup(value, 'status', { data: 'Data', actions: 'Actions' }), value)
  assert.equal(members[0].ref.id, 'reading')
})

test('context details expand and collapse without dropping missing values', async t => {
  const ref = { type: 'sample', providerId: 'source', kind: 'property', id: 'name' }
  const entries = [{ selection: { member: ref }, member: { ref, name: 'Name', metadata: { valueType: { type: 'string' } } }, state: { status: 'ready', value: null } }]
  const h = render(t, () => () => vue.h(Content, { title: 'Details', entries, collapsible: true, appearance: 'section', runtime: () => undefined }))
  assert.equal(h.all().filter(node => node.type === 'article').length, 0)
  h.button('expandDetails').props.onClick(); await flush()
  assert.equal(h.all().filter(node => node.type === 'article').length, 1)
  assert.match(h.text(), /unknown/)
  h.button('collapseDetails').props.onClick(); await flush()
  assert.equal(h.all().filter(node => node.type === 'article').length, 0)
  assert.equal(entries.length, 1)
})

test('invalid persisted context groups keep explicit bindings and valid groups are unique', () => {
  const { objectWidgetGroups, dashboardSelections } = load(resolve(root, '../../object-capability/dashboard.ts'))
  const selection = { member: { type: 'sample', providerId: 'source', kind: 'query', id: 'query' } }
  const widget = { id: 'saved', componentProps: { contentGroups: 'data', selections: [selection] } }
  assert.deepEqual(objectWidgetGroups(widget), [])
  assert.deepEqual(dashboardSelections({ components: [widget] }), [selection])
  widget.componentProps.contentGroups = ['data', 'unknown', 'data', 'status']
  assert.deepEqual(objectWidgetGroups(widget), ['data', 'status'])
})

test('a reading-only dashboard uses full width and actions stay below the data', () => {
  const { objectDefaultDashboard } = load(resolve(root, '../../object-capability/dashboard.ts'))
  const reading = { ref: { type: 'sample', providerId: 'source', kind: 'property', id: 'reading' }, metadata: { expands: { semanticRole: 'value' } } }
  const action = { ref: { type: 'sample', providerId: 'source', kind: 'action', id: 'inspect' }, metadata: {} }
  const value = objectDefaultDashboard([reading, action], { data: 'Data', actions: 'Actions', observations: 'Readings' })
  const [data, operations] = value.components.map(widget => widget.componentProps.gridItem)
  assert.deepEqual([data.x, data.y, data.w], [0, 0, 12])
  assert.ok(data.h < 10, 'a short reading group does not reserve an empty tall card')
  assert.deepEqual([operations.x, operations.w, operations.y], [0, 12, data.h])
})

test('reading search reaches unrendered entries and clearing restores the original reading batch', async t => {
  const entries = Array.from({ length: 45 }, (_, index) => ({
    selection: { member: { type: 'reservoir', providerId: 'source', kind: 'property', id: String(index) }, binding: { source: { capabilityId: String(index) } } },
    member: { ref: { kind: 'property' }, name: `Level ${index}:`, sourceName: 'Source', metadata: { valueType: { type: 'double', unit: 'm' }, expands: { semanticRole: 'result' } } },
    state: { status: 'ready', value: index },
  }))
  const h = render(t, () => () => vue.h(Content, { title: 'Data', appearance: 'section', entries, runtime: () => undefined }))
  assert.doesNotMatch(h.text(), /Level 44:/)
  const search = h.all().find(node => node.props['aria-label'] === 'searchReadings')
  assert.ok(search)
  search.props['onUpdate:value']('Level 44'); await flush()
  assert.match(h.text(), /Level 44:/)
  assert.doesNotMatch(h.text(), /Level 0:/)
  search.props['onUpdate:value']('unmatched'); await flush()
  assert.ok(h.all().some(node => node.props.description === 'noMatches'))
  search.props['onUpdate:value'](''); await flush()
  assert.match(h.text(), /Level 0:/)
  assert.doesNotMatch(h.text(), /Level 44:/)
})

test('visible properties prepare once per source after activation and propagate preparation failures', async t => {
  const calls = [], active = vue.ref(false), selected = vue.ref([])
  let capability, fail = false
  const { objectCapabilityId } = load(resolve(root, '../../object-capability/metadata.ts'))
  const { useObjectCapabilities } = load(resolve(root, '../../object-capability/useObjectCapabilities.ts'), {
    '../data-capability/registry': { dataCapabilityRegistry: { createRuntime: () => ({ dispose() {} }) } },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './api': { objectCapabilitiesApi: () => ({
      models: async () => [{ providerId: 'source', name: 'Source', metadata: {
        properties: ['one', 'two'].map(id => ({ id, valueType: { type: 'double' }, expands: { dataAccess: { prepare: 'prepare' } } })),
        functions: [{ id: 'prepare', expands: { functionKind: 'query' } }],
      } }],
      command: async (object, provider, command, input, query) => {
        calls.push(['prepare', object.id, provider, command, input, query]); if (fail) throw Error('unavailable'); return []
      },
      properties: async (_object, _provider, keys) => { calls.push(['read', keys]); return keys.map(property => ({ property, value: 0 })) },
    }) },
  })
  render(t, () => { capability = useObjectCapabilities(vue.ref({ type: 'sample', id: 'A' }), { active, selected }); return () => null })
  await flush(); await flush(); assert.equal(capability.members.value.length, 3); assert.deepEqual(calls, [])
  selected.value = ['one', 'two'].map(id => objectCapabilityId({ type: 'sample', providerId: 'source', kind: 'property', id }))
  await flush(); assert.deepEqual(calls, [])
  active.value = true; await flush(); await flush()
  assert.deepEqual(calls, [['prepare', 'A', 'source', 'prepare', {}, true], ['read', ['one', 'two']]])
  assert.ok(Object.values(capability.values.value).every(value => value.value === 0 && value.status === 'ready'))
  fail = true; await capability.read()
  assert.equal(calls.filter(call => call[0] === 'read').length, 1)
  assert.ok(Object.values(capability.values.value).every(value => value.status === 'failed'))
  selected.value = []; await flush(); const count = calls.length
  await capability.read(); assert.equal(calls.length, count)
})

test('preparation is grouped by product and a failed preparation does not fail another product from the same source', async t => {
  const calls = []
  let capability
  const { useObjectCapabilities } = load(resolve(root, '../../object-capability/useObjectCapabilities.ts'), {
    '../data-capability/registry': { dataCapabilityRegistry: { createRuntime: () => ({ dispose() {} }) } },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './api': { objectCapabilitiesApi: () => ({
      models: async () => [{ providerId: 'source', name: 'Source', metadata: {
        properties: ['current', 'forecast'].map(id => ({ id, valueType: { type: 'double' }, expands: { dataAccess: { prepare: `prepare-${id}` } } })),
        functions: ['current', 'forecast'].map(id => ({ id: `prepare-${id}`, expands: { functionKind: 'query' } })),
      } }],
      command: async (_object, _provider, command) => { calls.push(command); if (command === 'prepare-forecast') throw Error('forecast unavailable'); return [] },
      properties: async (_object, _provider, keys) => keys.map(property => ({ property, value: 17 })),
    }) },
  })
  render(t, () => { capability = useObjectCapabilities(vue.ref({ type: 'sample', id: 'A' })); return () => null })
  await flush(); await flush()
  assert.deepEqual(calls.sort(), ['prepare-current', 'prepare-forecast'])
  const values = Object.entries(capability.values.value)
  assert.equal(values.filter(([, value]) => value.status === 'ready' && value.value === 17).length, 1)
  assert.equal(values.filter(([, value]) => value.status === 'failed').length, 1)
})

test('object changes abort preparation and an old response cannot start a property read', async t => {
  const reads = [], pending = [], object = vue.ref({ type: 'sample', id: 'A' })
  const { useObjectCapabilities } = load(resolve(root, '../../object-capability/useObjectCapabilities.ts'), {
    '../data-capability/registry': { dataCapabilityRegistry: { createRuntime: () => ({ dispose() {} }) } },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './api': { objectCapabilitiesApi: () => ({
      models: async () => [{ providerId: 'source', name: 'Source', metadata: {
        properties: [{ id: 'one', valueType: { type: 'double' }, expands: { dataAccess: { prepare: 'prepare' } } }],
        functions: [{ id: 'prepare', expands: { functionKind: 'query' } }],
      } }],
      command: (target, _provider, _command, _input, _query, signal) => new Promise(resolve => pending.push({ id: target.id, signal, resolve })),
      properties: async target => { reads.push(target.id); return [{ property: 'one', value: target.id }] },
    }) },
  })
  render(t, () => { useObjectCapabilities(object); return () => null })
  await flush(); await flush(); assert.equal(pending[0].id, 'A')
  object.value = { type: 'sample', id: 'B' }; await flush(); await flush()
  assert.equal(pending[0].signal.aborted, true); assert.equal(pending[1].id, 'B')
  pending[0].resolve([]); await flush(); assert.deepEqual(reads, [])
  pending[1].resolve([]); await flush(); await flush(); assert.deepEqual(reads, ['B'])
})

test('reading demand excludes collapsed, offscreen and preview entries and limits the first batch', async t => {
  let intersection
  const events = [], preview = vue.ref(false), collapsed = vue.ref(false)
  const Reading = load(resolve(root, 'ObjectContentGroup.vue'), {
    '@vueuse/core': { useResizeObserver: () => {}, useIntersectionObserver: (_target, callback) => { intersection ||= callback } },
  }).default
  const entries = Array.from({ length: 30 }, (_, id) => ({ selection: { member: { kind: 'property', id: String(id) } },
    member: { ref: { kind: 'property' }, name: String(id), metadata: {} }, state: { status: 'loading' } }))
  const h = render(t, () => () => vue.h(Reading, { appearance: 'section', entries, collapsible: collapsed.value, preview: preview.value,
    runtime: () => undefined, onVisible: values => events.push(values) }))
  await flush(); assert.equal(events.at(-1).length, 0)
  intersection([{ isIntersecting: true }]); await flush(); assert.equal(events.at(-1).length, 20)
  collapsed.value = true; await flush(); assert.equal(events.at(-1).length, 0)
  h.button('expandDetails').props.onClick(); await flush(); assert.equal(events.at(-1).length, 20)
  preview.value = true; await flush(); assert.equal(events.at(-1).length, 0)
  preview.value = false; await flush(); assert.equal(events.at(-1).length, 20)
  intersection([{ isIntersecting: false }]); await flush(); assert.equal(events.at(-1).length, 0)
})

test('reading demand drops removed bindings and previous object visibility', async t => {
  const { useObjectReadDemand } = load(resolve(root, '../../object-capability/useObjectReadDemand.ts'))
  const selection = id => ({ member: { id }, binding: { source: { capabilityId: id } } })
  const first = selection('one'), second = selection('two'), available = vue.ref([first, second]), object = vue.ref({ type: 'sample', id: 'A' })
  let demand
  render(t, () => { demand = useObjectReadDemand(available, object); return () => null })
  demand.show('first', [first]); demand.show('second', [first, second]); assert.equal(demand.selections.value.length, 2)
  available.value = [second]; assert.equal(demand.selections.value.length, 1)
  object.value = { type: 'sample', id: 'B' }; await flush(); assert.equal(demand.selections.value.length, 0)
})

test('automatic updates stay batched, retain old values on failure and stop while hidden or disposed', async t => {
  let tick, resumed = 0, paused = 0, reads = 0, fail = false, capability
  const visibility = vue.ref('visible'), active = vue.ref(true), interval = vue.ref(2)
  const { useObjectCapabilities } = load(resolve(root, '../../object-capability/useObjectCapabilities.ts'), {
    '@vueuse/core': { useDocumentVisibility: () => visibility, useIntervalFn: callback => { tick = callback; return { resume: () => resumed++, pause: () => paused++ } } },
    '../data-capability/registry': { dataCapabilityRegistry: { createRuntime: () => ({ dispose() {} }) } },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './api': { objectCapabilitiesApi: () => ({
      models: async () => [{ providerId: 'source', name: 'Source', metadata: { properties: [
        { id: 'level', valueType: { type: 'double' } }, { id: 'pressure', valueType: { type: 'double' } },
      ] } }],
      properties: async (_object, _provider, keys) => { reads++; assert.equal(keys.length, 2); if (fail) throw Error('unavailable'); return keys.map(property => ({ property, value: 0 })) },
    }) }
  })
  const h = render(t, () => { capability = useObjectCapabilities(vue.ref({ type: 'reservoir', id: 'R' }), { active, interval }); return () => null })
  await flush(); await flush()
  assert.equal(reads, 1); assert.ok(resumed > 0)
  fail = true; tick(); await flush(); await flush()
  assert.equal(reads, 2)
  assert.ok(Object.values(capability.values.value).every(value => value.status === 'ready' && value.value === 0 && value.refreshError))
  visibility.value = 'hidden'; await flush(); tick(); await flush()
  assert.equal(reads, 2)
  visibility.value = 'visible'; active.value = false; await flush(); tick(); await flush()
  assert.equal(reads, 2)
  active.value = true; fail = false; await flush(); tick(); await flush(); await flush()
  assert.equal(reads, 3)
  assert.ok(Object.values(capability.values.value).every(value => !value.refreshError))
  assert.ok(paused > 0)
})

test('history selection follows current members and closes when its selection disappears', async t => {
  let selected
  const ContentWithExplorer = load(resolve(root, 'ObjectContentGroup.vue'), {
    './ObjectDataExplorer.vue': { __esModule: true, default: vue.defineComponent({ props: ['entry'], setup: props => () => { selected = props.entry; return null } }) },
  }).default
  const ref = { type: 'reservoir', providerId: 'source', kind: 'property', id: 'level' }
  const initial = { selection: { member: ref, binding: { source: { capabilityId: 'level' } } },
    member: { ref, name: 'Level', metadata: { valueType: { type: 'double' }, expands: { dataAccess: { history: 'history', pageSize: 20 } } } }, state: { status: 'ready', value: 1 } }
  const entries = vue.shallowRef([initial])
  const h = render(t, () => () => vue.h(ContentWithExplorer, { entries: entries.value, runtime: () => undefined }))
  h.button('historyAndStats').props.onClick(); await flush()
  assert.equal(selected, initial)
  const current = { ...initial, member: { ...initial.member, name: 'Updated level', metadata: { ...initial.member.metadata, valueType: { type: 'double', unit: 'm' } } }, state: { status: 'ready', value: 2 } }
  entries.value = [current]; await flush()
  assert.equal(selected, current, 'the open panel receives the current model and value, not its opening snapshot')
  entries.value = []; await flush()
  assert.equal(selected, undefined, 'removing the semantic selection closes its query panel')
  entries.value = [current]; await flush()
  assert.equal(selected, undefined, 'reintroducing a member does not reopen a closed panel')
})

test('related reads isolate replacement runtimes without needing readiness or selection changes', async t => {
  const ref = { type: 'reservoir', providerId: 'source', kind: 'property', id: 'level' }
  const selection = { member: ref, object: { objectType: 'reservoir', objectSource: { source: 'fixed', value: ['R'] } }, binding: { source: { capabilityId: 'level' } } }
  let resolveOld, oldSignal
  const session = vue.shallowRef({ query: (_binding, { signal }) => { oldSignal = signal; return new Promise(resolve => { resolveOld = resolve }) } })
  const { useObjectRelatedData } = load(resolve(root, '../../object-capability/useObjectRelatedData.ts'), {
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './api': { objectCapabilitiesApi: () => ({ models: async () => [{ providerId: 'source', metadata: { properties: [{ id: 'level' }] } }] }) },
  })
  let related
  render(t, () => { related = useObjectRelatedData(vue.ref([selection]), vue.ref(true), () => session.value); return () => null })
  await flush()
  assert.equal(oldSignal.aborted, false)
  let resolveNew, reads = 0
  session.value = { query: () => { reads++; return new Promise(resolve => { resolveNew = resolve }) } }
  await flush()
  assert.equal(oldSignal.aborted, true, 'replacing the runtime cancels its pending read')
  assert.equal(reads, 1)
  const value = number => ({ data: { values: [{ object: { type: 'reservoir', id: 'R' }, value: number }], limited: false } })
  resolveOld(value(1)); await flush()
  assert.equal(Object.values(related.states.value)[0].status, 'loading', 'a late old runtime cannot supply the new context')
  resolveNew(value(2)); await flush()
  assert.equal(Object.values(related.states.value)[0].value.values[0].value, 2)
  session.value = undefined; await flush()
  assert.deepEqual(related.states.value, {}, 'removing the runtime clears its old results without attempting an unavailable query')
  assert.equal(reads, 1)
})

test('related auto updates deduplicate bindings, keep old results and discard cancelled background responses', async t => {
  let tick, reads = 0, models = 0, fail = false, delay = false, complete, signal, related
  const visibility = vue.ref('visible'), active = vue.ref(true), interval = vue.ref(2)
  const member = { type: 'reservoir', providerId: 'ledger', kind: 'property', id: 'level' }
  const selection = { member, object: { objectType: 'reservoir', objectId: 'R' }, binding: { version: 1, source: { capabilityId: 'level', version: 1 } } }
  const { useObjectRelatedData } = load(resolve(root, '../../object-capability/useObjectRelatedData.ts'), {
    '@vueuse/core': { useDocumentVisibility: () => visibility, useIntervalFn: callback => { tick = callback; return { resume() {}, pause() {} } } },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './api': { objectCapabilitiesApi: () => ({ models: async () => { models++; return [{ providerId: 'ledger', name: 'Ledger', metadata: { properties: [{ id: 'level', valueType: { type: 'double' } }] } }] } }) }
  })
  const runtime = { async query(_binding, options) {
    reads++; signal = options.signal
    if (delay) return new Promise(resolve => { complete = resolve })
    if (fail) throw Error('unavailable')
    return { data: { values: [{ object: { type: 'reservoir', id: 'R' }, value: 0 }], limited: false } }
  } }
  const h = render(t, () => {
    related = useObjectRelatedData(vue.ref([selection, selection]), vue.ref(true), () => runtime, { active, interval })
    return () => null
  })
  await flush(); await flush()
  assert.equal(reads, 1); assert.equal(models, 1)
  fail = true; tick(); await flush(); await flush()
  assert.equal(reads, 2); assert.equal(models, 1, 'polling does not reload the type catalog')
  assert.equal(Object.values(related.states.value)[0].value.values[0].value, 0)
  assert.equal(Object.values(related.states.value)[0].refreshError, true)
  fail = false; delay = true; tick(); await flush(); tick(); await flush()
  assert.equal(reads, 3, 'a pending update cannot overlap another tick')
  visibility.value = 'hidden'; await flush()
  assert.equal(signal.aborted, true)
  complete({ data: { values: [{ value: 99 }], limited: false } }); await flush(); await flush()
  assert.equal(Object.values(related.states.value)[0].value.values[0].value, 0, 'cancelled reads cannot replace the retained value')
  tick(); await flush(); assert.equal(reads, 3)
  visibility.value = 'visible'; active.value = false; await flush(); tick(); await flush()
  assert.equal(reads, 3)
  active.value = true; delay = false; await flush(); tick(); await flush(); await flush()
  assert.equal(reads, 4); assert.equal(Object.values(related.states.value)[0].refreshError, undefined)
})

test('history defaults to a chart, switches to the same raw rows and uses a table for nonnumeric values', async t => {
  const charts = vue.ref([{ key: 'series' }]), samples = vue.ref([{ timestamp: 100, value: 0, object: { type: 'sample', id: 'A' } }])
  let reads = 0, retries = 0
  const refs = { access: vue.ref({ history: 'past' }), analysis: vue.ref(), objectTypes: vue.ref([]), valueType: vue.ref(), range: vue.ref(),
    mode: vue.ref('history'), operation: vue.ref(), intervalSeconds: vue.ref(1), input: vue.ref({}), busy: vue.ref(false), failed: vue.ref(false),
    hasMore: vue.ref(false), result: vue.ref({ values: [{ object: { type: 'sample', id: 'A' } }] }), charts, samples,
    query: () => reads++, retry: () => retries++ }
  const Explorer = load(resolve(root, 'ObjectDataExplorer.vue'), {
    '../JlDrawerShell/index.vue': { __esModule: true, default: vue.defineComponent({ setup: (_props, { slots }) => () => slots.default?.() }) },
    '../RuntimeDiagnostics/history/HistoryMetricCharts.vue': { __esModule: true, default: () => vue.h('history-chart') },
    '../RuntimeDiagnostics/history/HistoryRangeControl.vue': { __esModule: true, default: () => null },
    '../../object-capability/useObjectDataQuery': { useObjectDataQuery: () => refs },
    './ObjectParameters.vue': { __esModule: true, default: vue.defineComponent({ props: ['optionsLoading', 'modelValue'], setup(props, { expose }) { expose({ accept: () => props.modelValue }); return () => vue.h('query-parameters', { loading: props.optionsLoading }) } }) },
  }).default
  const h = render(t, () => () => vue.h(Explorer, { entry: { member: { name: 'Level' } }, runtime: () => undefined }))
  await flush()
  assert.ok(h.all().some(node => node.type === 'history-chart'))
  assert.equal(h.all().some(node => node.type === 'data-table'), false)
  const switchView = h.all().find(node => node.props['aria-label'] === 'dataDisplay')
  switchView.props.onChange('table'); await flush()
  assert.equal(h.all().some(node => node.type === 'history-chart'), false)
  const table = h.all().find(node => node.type === 'data-table')
  assert.equal(table.props.dataSource[0].value, 0)
  assert.equal(table.props.columns.at(-1).title, 'Level')
  assert.equal(reads, 0, 'presentation changes do not reload or aggregate source data')
  switchView.props.onChange('chart'); await flush()
  assert.ok(h.all().some(node => node.type === 'history-chart'))
  charts.value = []; samples.value[0].value = false; await flush()
  assert.equal(h.all().some(node => node.type === 'history-chart'), false)
  assert.equal(h.all().find(node => node.type === 'data-table').props.dataSource[0].value, false)
  refs.hasMore.value = true; await flush()
  assert.ok(h.button('showMore'))
  refs.failed.value = true; await flush()
  assert.equal(h.button('showMore'), undefined, 'a failed continuation has one retry action')
  h.button('retry').props.onClick(); assert.equal(retries, 1)
})

test('native query options show their own loading and retry without querying data', async t => {
  let catalogRetries = 0, queries = 0
  let valid = true
  const refs = { access: vue.ref(), analysis: vue.ref({ objectTypes: ['category'] }),
    fields: vue.ref([{ id: 'category', name: 'Category', valueType: { type: 'string' } }]), objectTypes: vue.ref([]),
    typesBusy: vue.ref(true), typesFailed: vue.ref(false), valueType: vue.ref(), range: vue.ref(),
    mode: vue.ref('aggregate'), operation: vue.ref(), intervalSeconds: vue.ref(1), input: vue.ref({}),
    busy: vue.ref(false), failed: vue.ref(false), hasMore: vue.ref(false), result: vue.ref(), charts: vue.ref([]), samples: vue.ref([]),
    query: () => queries++, retryTypes: () => catalogRetries++, changeRange: () => {} }
  const Explorer = load(resolve(root, 'ObjectDataExplorer.vue'), {
    '../JlDrawerShell/index.vue': { __esModule: true, default: vue.defineComponent({ setup: (_props, { slots }) => () => slots.default?.() }) },
    '../RuntimeDiagnostics/history/HistoryMetricCharts.vue': { __esModule: true, default: () => null },
    '../RuntimeDiagnostics/history/HistoryRangeControl.vue': { __esModule: true, default: () => vue.h('range-control') },
    '../../object-capability/useObjectDataQuery': { useObjectDataQuery: () => refs },
    './ObjectParameters.vue': { __esModule: true, default: vue.defineComponent({ props: ['optionsLoading', 'modelValue'], setup(props, { expose }) { expose({ accept: () => valid ? props.modelValue : undefined }); return () => vue.h('query-parameters', { loading: props.optionsLoading }) } }) },
  }).default
  const h = render(t, () => () => vue.h(Explorer, { entry: { member: { name: 'Scope' } }, runtime: () => undefined }))
  await flush()
  assert.equal(h.all().filter(node => node.type === 'range-control').length, 1)
  assert.equal(h.all().find(node => node.type === 'query-parameters').props.loading, true)
  assert.equal(h.button('queryData').props.loading, false, 'option loading does not become a data request')
  refs.typesBusy.value = false; refs.typesFailed.value = true; await flush()
  assert.equal(h.all().find(node => node.type === 'AAlert').props.message, 'queryOptionsFailed')
  h.button('retry').props.onClick(); assert.equal(catalogRetries, 1); assert.equal(queries, 0)
  h.button('queryData').props.onClick(); assert.equal(queries, 1,
    'option lookup does not invent required-input rules; the source still validates native query parameters')
  valid = false; h.button('queryData').props.onClick()
  assert.equal(queries, 1, 'invalid parameter drafts do not fall back to an old input and start a query')
  refs.typesFailed.value = false; await flush()
  assert.notEqual(h.button('queryData').props.disabled, true)
})

test('auto update tools follow controlled intervals and remember the last period while paused', async t => {
  const interval = vue.ref(5000), members = vue.ref([])
  const Tools = load(resolve(root, 'ObjectDataTools.vue'), {
    '../RuntimeDiagnostics': { defaultDiagnosticSamplingInterval: 1000, SamplingIntervalControl: vue.defineComponent({
      props: ['value'], setup: (props, { attrs }) => () => vue.h('interval-control', { ...attrs, value: props.value }),
    }) },
    '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => vue.shallowRef(new Map()) },
    './ObjectDataExplorer.vue': { __esModule: true, default: vue.defineComponent({ props: ['entry'], setup: props => () => vue.h('query-entry', { entry: props.entry }) }) },
  }).default
  const h = render(t, () => () => vue.h(Tools, { interval: interval.value, members: members.value, runtime: () => undefined,
    'onUpdate:interval': value => { interval.value = value } }))
  const period = () => h.all().find(node => node.type === 'interval-control')
  const toggle = () => h.all().find(node => node.props['aria-label'] === 'autoUpdate')
  assert.equal(period().props.value, 5000)
  interval.value = 15000; await flush(); assert.equal(period().props.value, 15000)
  toggle().props.onChange(false); await flush(); assert.equal(interval.value, 0); assert.equal(period(), undefined)
  toggle().props.onChange(true); await flush(); assert.equal(interval.value, 15000)
  const analysis = (providerId, id) => ({ ref: { type: 'sample', providerId, id, kind: 'query' }, name: id, metadata: {
    inputs: ['from', 'to', 'interval'].map(id => ({ id, valueType: { type: 'long' } })),
    expands: { dataAnalysis: { kind: 'aggregate', from: 'from', to: 'to', interval: 'interval', pageSize: 20 } },
  } })
  members.value = [analysis('a/b', 'c'), analysis('a', 'b/c')]; await flush()
  const { objectCapabilityId } = load(resolve(root, '../../object-capability/metadata.ts'))
  h.all().find(node => node.type === 'AMenu').props.onClick({ key: objectCapabilityId(members.value[1].ref) }); await flush()
  assert.deepEqual(h.all().find(node => node.type === 'query-entry').props.entry.member.ref, members.value[1].ref,
    'opaque source IDs use the canonical member identity rather than a path separator')
})

test('explicit member presentations override source-wide fallbacks in either module order', () => {
  const ref = { providerId: 'ledger', kind: 'query', id: 'summary' }
  const fallback = { typeId: '*', fields: [], members: [{ ref, component: 'Fallback' }] }
  const exact = { typeId: 'reservoir', fields: [], members: [{ ref, component: 'Exact' }] }
  for (const entries of [[exact, fallback], [fallback, exact]]) {
    const { useObjectPresentationRegistry } = load(resolve(root, '../../object-capability/useObjectPresentationRegistry.ts'), {
      '../utils/module-registry-state': { moduleRegistry: { onChange: () => () => {}, getAllModules: () => new Map(entries.map((entry, i) => [i, { objectPresentations: { entry } }])) } }
    })
    const scope = vue.effectScope()
    scope.run(() => {
      const { objectMemberPresentation } = load(resolve(root, '../../object-capability/presentations.ts'))
      const type = vue.ref('reservoir'), registry = useObjectPresentationRegistry()
      const presentation = vue.computed(() => objectMemberPresentation({ ...ref, type: type.value }, registry.value))
      assert.equal(presentation.value.component, 'Exact')
      type.value = 'warehouse'
      assert.equal(presentation.value.component, 'Fallback')
    })
    scope.stop()
  }
})

test('saved and editing dashboards use the same container-driven narrow projection without rewriting coordinates', () => {
  const width = vue.ref(760)
  const { useObjectDashboardLayout } = load(resolve(root, '../../object-capability/useObjectDashboardLayout.ts'), {
    '@vueuse/core': { useElementSize: () => ({ width }) }
  })
  const stored = { canvas: {}, components: [
    { id: 'main', componentProps: { gridItem: { x: 0, y: 0, w: 8, h: 8 } } },
    { id: 'side', componentProps: { gridItem: { x: 8, y: 0, w: 4, h: 3 } } },
  ] }
  const value = vue.ref(structuredClone(stored)), editing = vue.ref(false), saved = vue.ref('personal')
  const layout = useObjectDashboardLayout(value, editing, saved)
  assert.equal(layout.displayed.value, value.value)
  width.value = 560
  assert.equal(layout.narrow.value, true)
  const narrow = JSON.parse(JSON.stringify(layout.displayed.value))
  assert.ok(narrow.components.every(widget => widget.componentProps.gridItem.x === 0 && widget.componentProps.gridItem.w === 12))
  editing.value = true
  assert.deepEqual(layout.displayed.value, narrow)
  assert.deepEqual(value.value, stored)
  width.value = 760
  assert.equal(layout.displayed.value, value.value)
})

test('default reading panels fit their viewport and compact empty sections while saved sizes remain intact', () => {
  const width = vue.ref(1200), height = vue.ref(640)
  const { useObjectDashboardLayout } = load(resolve(root, '../../object-capability/useObjectDashboardLayout.ts'), {
    '@vueuse/core': { useElementSize: () => ({ width, height }) }
  })
  const stored = { canvas: { gridLayout: { rowHeight: 32, marginVertical: 12 } }, components: [
    { id: 'readings', componentProps: { gridItem: { x: 0, y: 0, w: 12, h: 7, minH: 3 } } },
    { id: 'records', componentProps: { gridItem: { x: 0, y: 7, w: 12, h: 7, minH: 3 } } },
    { id: 'next', componentProps: { gridItem: { x: 0, y: 14, w: 12, h: 7, minH: 3 } } },
  ] }
  const value = vue.ref(structuredClone(stored)), editing = vue.ref(false), saved = vue.ref()
  const layout = useObjectDashboardLayout(value, editing, saved)
  layout.measure('readings', 1200); layout.measure('records', 102)
  const grids = layout.displayed.value.components.map(item => item.componentProps.gridItem)
  assert.equal(grids[0].h, 15)
  assert.equal(grids[1].h, 3)
  assert.equal(grids[2].y, grids[0].h + grids[1].h, 'shrunk sections leave no grid-sized holes')
  assert.deepEqual(value.value, stored)
  saved.value = 'shared-page'; assert.equal(layout.displayed.value, value.value)
  saved.value = undefined; editing.value = true; assert.equal(layout.displayed.value, value.value)
})

const flush = async () => { await vue.nextTick(); await Promise.resolve(); await vue.nextTick() }
test('member picker retains the declared catalog and returns its original binding', async t => {
  const property = { ref: { type: 'user', providerId: 'owner', kind: 'property', id: 'name' }, name: 'Name', sourceName: 'owner', metadata: {} }
  const query = { ...property, ref: { ...property.ref, kind: 'query', id: 'summary' }, name: 'Summary', metadata: { inputs: [] } }
  const binding = { member: property.ref, object: { related: { objectType: 'user', relation: 'owner' } }, binding: { source: { capabilityId: 'original' } } }
  const picker = load(resolve(root, 'ObjectCapabilityPicker.vue'), {
    '../RelationSelector/index.vue': { __esModule: true, default: () => null },
    '../MetadataValueItem/index.vue': { __esModule: true, default: () => null },
    '../../object-capability/useObjectCapabilityPicker': { useObjectCapabilityPicker: () => ({ members: vue.ref([property, query]), loading: vue.ref(false), failed: vue.ref(false), load() {}, selection: () => binding }) }
  }).default
  const events = [], props = vue.reactive({ options: { origins: [] } })
  const h = render(t, () => () => vue.h(picker, { ...props, onSelect: (...values) => events.push(values) }))
  assert.ok(h.button('Name'))
  assert.ok(h.button('Summary'))
  h.button('Name').props.onClick()
  assert.deepEqual(events[0], [binding])
})

test('related value names navigate the authorized object and previews retain static names', async t => {
  const opened = [], preview = vue.ref(false)
  const object = { type: 'user', id: 'U1', name: 'Owner' }
  const entry = { related: true, selection: {}, state: { status: 'ready', value: { values: [{ object, value: 0 }], limited: false } } }
  const value = load(resolve(root, 'ObjectContentValue.vue'), { './ObjectMemberValue.vue': { __esModule: true, default: () => null } }).default
  const h = render(t, () => () => vue.h(value, { entry, preview: preview.value, onOpen: target => opened.push(target) }))
  h.all().find(node => node.type === 'button').props.onClick()
  assert.deepEqual(opened, [object])
  preview.value = true; await flush()
  assert.equal(h.all().some(node => node.type === 'button'), false)
  assert.ok(h.text().includes('Owner'))
})

test('short boolean arrays show every indexed value by default with one neutral legend', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const value = vue.ref(Array.from({ length: 12 }, (_, i) => i % 2 === 0))
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata: { type: 'array', elementType: { type: 'boolean', trueText: 'Closed', falseText: 'Open' } }, compact: true }))
  const cells = () => h.all().filter(node => node.props.role === 'listitem')
  assert.equal(cells().length, 12)
  assert.equal(cells()[11].props['aria-label'], '[11] Open')
  assert.equal(cells()[0].props['aria-label'], '[0] Closed')
  assert.equal(h.text().match(/Closed/g)?.length, 1)
  assert.doesNotMatch(h.text(), /alarm|normal|remainingItems/)
  h.all().find(node => node.type === 'details').props.onToggle({ target: { open: false } }); await flush()
  assert.equal(cells().length, 0)
  value.value = [...value.value]; await flush()
  assert.equal(cells().length, 0, 'refreshing values preserves a manual collapse')
})

test('member defaults preserve automatic expansion, explicit collapse and distinct missing boolean values', t => {
  const Member = load(resolve(root, 'ObjectMemberValue.vue')).default
  const props = { value: [true, false, null, 2], metadata: { valueType: { type: 'array', elementType: { type: 'boolean' } } } }
  const h = render(t, () => () => vue.h(Member, props))
  assert.deepEqual(h.all().filter(node => node.props.role === 'listitem').map(node => node.props['aria-label']), ['[0] trueValue', '[1] falseValue', '[2] unknown', '[3] 2'])
  const collapsed = render(t, () => () => vue.h(Member, { ...props, defaultExpanded: false }))
  assert.equal(collapsed.all().filter(node => node.props.role === 'listitem').length, 0)
})

test('boolean batches stay bounded and preserve enum labels and semantic element extensions', async t => {
  const reads = new Set()
  const value = new Proxy(Array.from({ length: 45 }, () => false), { get(target, key) { if (/^\d+$/.test(String(key))) reads.add(Number(key)); return Reflect.get(target, key) } })
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const h = render(t, () => () => vue.h(Data, { value, metadata: { type: 'array', elementType: { type: 'boolean' } } }))
  assert.equal(h.all().filter(node => node.props.role === 'listitem').length, 20)
  assert.match(h.text(), /shownItemCount/)
  assert.equal(Math.max(...reads), 19)
  h.button('showMore').props.onClick(); await flush()
  assert.equal(h.all().filter(node => node.props.role === 'listitem').length, 40)
  h.button('showMore').props.onClick(); await flush()
  assert.equal(h.all().filter(node => node.props.role === 'listitem').length, 45)
  assert.equal(h.button('showMore'), undefined)
  assert.doesNotMatch(h.text(), /shownItemCount/)
  const mixed = render(t, () => () => vue.h(Data, { value: [...Array(20).fill(false), 'untyped later value'] }))
  mixed.button('showMore').props.onClick(); await flush()
  assert.match(mixed.text(), /untyped later value/, 'a later mixed batch does not automatically collapse the opened collection')
  const enumeration = render(t, () => () => vue.h(Data, { value: [true, false], metadata: { type: 'array', elementType: { type: 'enum', elements: [{ value: true, text: 'Enabled' }, { value: false, text: 'Disabled' }] } } }))
  assert.match(enumeration.text(), /Enabled.*Disabled/)
  assert.equal(enumeration.all().some(node => node.props.role === 'listitem'), false)
  const registry = new Map([['sample', { typeId: 'sample', fields: [], values: [{ semanticType: 'switch', renderer: 'test/switch' }] }]])
  const Custom = load(resolve(root, 'ObjectDataView.vue'), { '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => vue.computed(() => registry) }, '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => vue.ref(new Map([['test/switch', { valueTypes: ['boolean'], display: () => vue.h('span', 'CUSTOM') }]])) } }).default
  const custom = render(t, () => () => vue.h(Custom, { value: [false], metadata: { type: 'array', elementType: { type: 'boolean', expands: { semanticTypes: ['switch'] } } }, context: { object: { type: 'sample', id: 'A' } } }))
  assert.match(custom.text(), /CUSTOM/)
  assert.equal(custom.all().some(node => node.props.role === 'listitem'), false)
})

test('named status fields need no Presentation and nested structures remain progressively disclosed', t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const status = { type: 'object', properties: [
    { id: 'pump', name: 'Pump', valueType: { type: 'boolean', falseText: 'Stopped' }, expands: { semanticRole: 'status' } },
    { id: 'signal', name: 'Signal', valueType: { type: 'enum', elements: [{ value: 0, text: 'Unavailable' }] }, expands: { semanticRole: 'quality' } }
  ] }
  const h = render(t, () => () => vue.h(Data, { value: { pump: false, signal: 0 }, metadata: status }))
  assert.match(h.text(), /PumpStopped.*SignalUnavailable/)
  assert.ok(h.all().some(node => String(node.props.class).includes('object-value-fields--states')))
  const nested = render(t, () => () => vue.h(Data, { value: { pump: false, signal: 0 }, metadata: status, context: { path: ['child'] } }))
  assert.equal(nested.all().find(node => node.type === 'details').props.open, false)
  assert.doesNotMatch(nested.text(), /Stopped|Unavailable/)
})

test('numeric identifiers retain their source spelling while readings keep numeric formatting', t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const h = render(t, () => () => vue.h(Data, { value: '0012345', metadata: { type: 'long' }, compact: true, context: { field: { expands: { semanticRole: 'identifier' } } } }))
  assert.equal(h.text(), '0012345')
})

test('existing boolean codes use the same labels in scalars and matrices without coercing unknowns', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const metadata = { type: 'boolean', trueValue: '1', falseValue: '0', trueText: 'Running', falseText: 'Stopped' }
  const value = vue.ref(0)
  const scalar = render(t, () => () => vue.h(Data, { value: value.value, metadata }))
  assert.equal(scalar.text(), 'Stopped')
  value.value = '1'; await flush(); assert.equal(scalar.text(), 'Running')
  value.value = 2; await flush(); assert.equal(scalar.text(), '2')
  value.value = null; await flush(); assert.equal(scalar.text(), 'unknown')
  const matrix = render(t, () => () => vue.h(Data, { value: [1, '0', null, 2], metadata: { type: 'array', elementType: metadata } }))
  assert.deepEqual(matrix.all().filter(node => node.props.role === 'listitem').map(node => node.props['aria-label']), ['[0] Running', '[1] Stopped', '[2] unknown', '[3] 2'])
})

test('schema object arrays use named columns, preserve unknown fields and retain segmented semantic paths', t => {
  const paths = [], values = []
  const Renderer = vue.defineComponent({ props: ['value', 'context'], setup: props => () => { paths.push(props.context.path); values.push(props.value); return vue.h('span', String(props.value)) } })
  const registry = new Map([['sample', { typeId: 'sample', fields: [], values: [{ semanticType: 'pressure', renderer: 'test/pressure' }] }]])
  const Data = load(resolve(root, 'ObjectDataView.vue'), { '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => vue.computed(() => registry) }, '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => vue.ref(new Map([['test/pressure', { valueTypes: ['double'], display: Renderer }]])) } }).default
  const h = render(t, () => () => vue.h(Data, { value: [{ 'a.b': 0, secret: 'DO-NOT-EXPOSE', unknown: 'Retained' }],
    metadata: { type: 'array', elementType: { type: 'object', properties: [{ id: 'a.b', name: 'Pressure', valueType: { type: 'double', unit: 'kPa' }, expands: { semanticTypes: ['pressure'] } }, { id: 'secret', name: 'Secret', valueType: { type: 'password' } }] } },
    context: { object: { type: 'sample', id: 'Pump' } } }))
  const table = h.all().find(node => node.type === 'data-table')
  assert.deepEqual(table.props.columns.map(column => column.title), ['arrayIndex', 'Pressure', 'Secret', 'otherFields'])
  assert.match(h.text(), /Retained|itemCount/)
  assert.doesNotMatch(h.text(), /DO-NOT-EXPOSE/)
  assert.deepEqual(paths, [[0, 'a.b']]); assert.deepEqual(values, [0])
  const other = h.all().find(node => node.type === 'details')
  assert.ok(other, 'undeclared fields stay available for full expansion')
})

test('semantic values resolve exact declarations, mask nested secrets and recover after renderer failure or unload', async t => {
  const { objectPresentationRegistry } = load(resolve(root, '../../object-capability/presentations.ts'))
  const received = []
  const Render = vue.defineComponent({ props: ['value', 'context'], setup: props => () => { received.push(props.value); return vue.h('span', 'SPECIAL') } })
  const entries = [{ typeId: '*', fields: [], values: [{ semanticType: 'measurement', renderer: 'test/generic' }] },
    { typeId: 'sample', fields: [], values: [{ semanticType: 'measurement', renderer: 'test/special' }] }]
  const registry = vue.shallowRef(objectPresentationRegistry(entries))
  const definitions = vue.shallowRef(new Map([['test/special', { valueTypes: ['object'], display: Render }], ['test/generic', { valueTypes: ['object'], display: () => vue.h('span', 'GENERIC') }]]))
  const Data = load(resolve(root, 'ObjectDataView.vue'), { '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => registry }, '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => definitions } }).default
  const value = vue.shallowRef({ value: 0, secret: 'HIDDEN' })
  const metadata = { type: 'object', properties: [{ id: 'value', valueType: { type: 'double' } }, { id: 'secret', valueType: { type: 'password' } }] }
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata, context: { object: { type: 'sample', id: 'A' }, field: { id: 'result', valueType: metadata, expands: { semanticTypes: ['measurement'] } } } }))
  assert.equal(h.text(), 'SPECIAL'); assert.deepEqual(received[0], { value: 0, secret: '••••••' })
  const Broken = () => { throw Error('bad renderer') }
  definitions.value = new Map([['test/special', { valueTypes: ['object'], display: Broken }]]); await flush(); await flush()
  assert.match(h.text(), /itemCount/); assert.doesNotMatch(h.text(), /HIDDEN/)
  registry.value = objectPresentationRegistry([]); await flush()
  assert.match(h.text(), /value\s*0/)
  assert.equal(value.value.secret, 'HIDDEN', 'display masking never changes source data')
})

test('multiple matching meanings and duplicate registrations return to the generic renderer', () => {
  const { objectPresentationRegistry, objectValuePresentation } = load(resolve(root, '../../object-capability/presentations.ts'))
  const entry = { typeId: 'sample', fields: [], values: [{ semanticType: 'pressure', renderer: 'test/pressure' }, { semanticType: 'voltage', renderer: 'test/voltage' }] }
  assert.equal(objectValuePresentation('sample', ['pressure', 'voltage'], objectPresentationRegistry([entry])), undefined)
  assert.equal(objectValuePresentation('sample', ['pressure'], objectPresentationRegistry([entry, entry])), undefined)
})

test('nested fields do not inherit parent semantics and observation mappings follow declared object fields only', async t => {
  const { childValueContext, observationFields } = load(resolve(root, '../../object-capability/valueDisplay.ts'))
  const field = { id: 'reading', valueType: { type: 'double' }, expands: { semanticTypes: ['pressure'], presentation: { observedAt: 'timestamp', quality: 'quality' } } }
  const metadata = { type: 'object', properties: [field, { id: 'timestamp', valueType: { type: 'date' } }, { id: 'quality', valueType: { type: 'enum', elements: [{ value: 0, text: 'Valid' }] } }, { id: 'secret', valueType: { type: 'password' } }] }
  const value = { reading: 0, timestamp: 0, quality: 0, secret: 'HIDDEN' }
  assert.equal(childValueContext({ field }, 'x').field, undefined)
  assert.equal(observationFields(field, value, metadata).observedAt.value, 0)
  assert.equal(observationFields({ ...field, expands: { presentation: { quality: 'secret' } } }, value, metadata).quality, undefined)
  assert.equal(observationFields({ ...field, expands: { presentation: { observedAt: 'missing' } } }, value, metadata).observedAt, undefined)
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const h = render(t, () => () => vue.h(Data, { value, metadata, defaultExpanded: true }))
  assert.match(h.text(), /recordedAt/); assert.match(h.text(), /quality.*Valid/); assert.doesNotMatch(h.text(), /HIDDEN/)
})

test('member and section extensions receive masked query outputs while property arrays retain their identity', t => {
  const { memberPresentationValue } = load(resolve(root, '../../object-capability/valueDisplay.ts'))
  const metadata = { id: 'query', output: { type: 'object', properties: [{ id: 'password', valueType: { type: 'password' } }] } }
  const member = { ref: { kind: 'query' }, metadata }
  assert.deepEqual(memberPresentationValue([{ password: 'HIDDEN' }], member), [{ password: '••••••' }])
  const received = []
  const Body = load(resolve(root, 'ObjectSectionBody.vue')).default
  const entry = { selection: { member: member.ref, binding: {} }, member, state: { status: 'ready', value: [{ password: 'HIDDEN' }] } }
  render(t, () => () => vue.h(Body, { entries: [entry], section: { id: 'safe', label: () => 'Safe', component: props => { received.push(props.entries[0].state.value); return null } } }))
  assert.deepEqual(received[0], [{ password: '••••••' }])
})

test('section bodies keep preview navigation disabled and fall back without losing the host content', async t => {
  const Body = load(resolve(root, 'ObjectSectionBody.vue')).default
  const opened = [], preview = vue.ref(true)
  const section = vue.shallowRef({ id: 'water', label: () => 'Water meters', component: vue.defineComponent({ emits: ['open'], setup: (_, { emit }) => () => vue.h('button', { onClick: () => emit('open', { type: 'device', id: 'A' }) }, 'Open meter') }) })
  const h = render(t, () => () => vue.h(Body, { entries: [], section: section.value, preview: preview.value, onOpen: object => opened.push(object) }, { default: () => vue.h('span', 'ORIGINAL') }))
  h.all().find(node => node.type === 'button').props.onClick(); assert.deepEqual(opened, [])
  preview.value = false; await flush(); h.all().find(node => node.type === 'button').props.onClick(); assert.equal(opened.length, 1)
  section.value = { ...section.value, component: () => { throw Error('broken') } }; await flush(); await flush()
  assert.match(h.text(), /unavailable.*ORIGINAL/)
})

test('two source sections share the standard reading host without changing identity or grouping by labels', t => {
  const Reading = load(resolve(root, 'ObjectReadingView.vue')).default
  const sections = ['pump', 'meter'].map(id => ({ id, label: () => `Section ${id}`, members: [{ providerId: id, kind: 'property' }], layout: 'fields' }))
  const entries = sections.map(section => { const ref = { type: 'device', providerId: section.id, kind: 'property', id: 'value' }; return { selection: { member: ref, binding: { source: section.id } }, member: { ref, name: 'Value', metadata: { id: 'value', valueType: { type: 'double' } } }, state: { status: 'ready', value: 0 } } })
  const h = render(t, () => () => vue.h(Reading, { entries, sections, object: { type: 'device', id: 'gateway' }, runtime: () => undefined }))
  assert.match(h.text(), /Section pump/); assert.match(h.text(), /Section meter/)
  assert.equal(h.all().filter(node => node.type === 'article').length, 2)
})

test('presentation registry is shared across nested values and its listener is disposed on unmount', t => {
  let listeners = 0, disposed = 0
  const modules = new Map()
  const { useObjectPresentationRegistry: useRegistry } = load(resolve(root, '../../object-capability/useObjectPresentationRegistry.ts'), {
    '../utils/module-registry-state': { moduleRegistry: { onChange() { listeners++; return () => disposed++ }, getAllModules: () => modules } }
  })
  const refs = []
  const Child = vue.defineComponent({ setup() { refs.push(useRegistry()); return () => null } })
  render(t, () => { refs.push(useRegistry()); return () => vue.h('div', [vue.h(Child), vue.h(Child)]) })
  assert.equal(listeners, 1); assert.equal(refs.every(ref => ref === refs[0]), true)
  t.after(() => assert.equal(disposed, 1))
})

test('facility-space references and multiple meter projections preserve each target and its own schema', async t => {
  const open = [], object = { type: 'facility', id: 'pump-room', name: 'Pump room' }
  const ref = { type: 'facility', providerId: 'business-type:waterMeter', kind: 'property', id: 'reading' }
  const metadata = { id: 'reading', valueType: { type: 'double', unit: 'm³' } }
  const selection = { member: ref, binding: { source: { capabilityId: 'readMeters' } } }
  const entries = [{ selection, related: true, member: { ref, name: 'Meters', sourceName: 'Meters', metadata }, state: { status: 'ready', value: { values: [
    { object: { type: 'device', id: 'one', name: 'Meter one' }, value: 0, metadata },
    { object: { type: 'waterMeter', id: 'two', name: 'Meter two' }, value: 123.45, metadata }
  ], limited: false } } }, { selection: { member: { ...ref, id: 'space' }, binding: { source: { capabilityId: 'space' } } },
    state: { status: 'ready', references: { items: [{ type: 'space', id: 'B2', name: 'Basement 2' }], limited: false } } }]
  const h = render(t, () => () => vue.h(Content, { object, entries, appearance: 'section', runtime: () => undefined, onOpen: value => open.push(value) }))
  assert.match(h.text(), /Meter one0m³/); assert.match(h.text(), /Meter two123\.45m³/)
  assert.doesNotMatch(h.text(), /123\.450m³/)
  h.button('Basement 2').props.onClick(); assert.deepEqual(open, [{ type: 'space', id: 'B2', name: 'Basement 2' }])
})

test('saved section reads and rendering follow the current declaration and fall back to saved source bindings after unload', () => {
  const { objectWidgetSelections, dashboardSelections } = load(resolve(root, '../../object-capability/dashboard.ts'))
  const member = id => ({ ref: { type: 'sample', providerId: 'meters', kind: 'property', id }, metadata: { id, valueType: { type: 'double' } } })
  const members = [member('old'), member('new')]
  const widget = { id: 'meters', type: 'object-data', componentProps: { sectionId: 'meters', sectionMembers: [{ providerId: 'meters', kind: 'property', id: 'old' }] } }
  const sections = [{ id: 'meters', label: () => 'Meters', members: [{ providerId: 'meters', kind: 'property', id: 'new' }] }]
  assert.deepEqual(objectWidgetSelections(widget, members, 0, sections).map(item => item.member.id), ['new'])
  assert.deepEqual(dashboardSelections({ components: [widget] }, members, {}, sections).map(item => item.member.id), ['new'])
  assert.deepEqual(objectWidgetSelections(widget, members).map(item => item.member.id), ['old'])
})

test('a section action intent uses the original prepare and confirmation flow', async t => {
  const custom = vue.defineComponent({ props: ['entries'], emits: ['invoke'], setup: (props, { emit }) => () => vue.h('button', { onClick: () => emit('invoke', props.entries[0].selection) }, 'Request action') })
  const h = harness(t, { section: { id: 'actions', label: () => 'Actions', component: custom } })
  h.all().find(node => node.type === 'button').props.onClick(); await flush()
  assert.equal(h.preparations(), 1); assert.equal(h.executions(), 0)
  h.button('confirmOperation').props.onClick(); await flush(); assert.equal(h.executions(), 1)
})

test('object table inspection stays within the rendered batch instead of scanning hidden records', t => {
  const inspected = new Set()
  const values = Array.from({ length: 45 }, (_, index) => new Proxy({ reading: index }, { ownKeys: target => { inspected.add(index); return Reflect.ownKeys(target) } }))
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const h = render(t, () => () => vue.h(Data, { value: values, metadata: { type: 'array', elementType: { type: 'object', properties: [{ id: 'reading', valueType: { type: 'double' } }] } }, defaultExpanded: true }))
  assert.equal(h.all().find(node => node.type === 'data-table').props.dataSource.length, 20)
  assert.equal(inspected.size, 20); assert.equal(Math.max(...inspected), 19)
})

test('backend Presentation JSON keeps multiple primary fields and hides zero only in closed summaries', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const metadata = { type: 'object', properties: [
    { id: 'id', name: 'Identifier', valueType: { type: 'string' } },
    { id: 'faults', name: 'Current faults', valueType: { type: 'int' }, expands: { semanticRole: 'result', presentation: { primary: true, hideWhenZero: true, attention: 'error', icon: 'error' } } },
    { id: 'total', name: 'Historical total', valueType: { type: 'long' }, expands: { presentation: { primary: true } } }
  ] }
  const value = vue.ref({ id: 'A', faults: 0, total: 10543 })
  const h = render(t, () => () => vue.h(Data, { value: value.value, metadata }))
  assert.match(h.text(), /Historical total10,543/)
  assert.doesNotMatch(h.text(), /Current faults|Identifier/)
  h.all().find(node => node.type === 'details').props.onToggle({ target: { open: true } }); await flush()
  assert.match(h.text(), /Current faults0/); assert.match(h.text(), /IdentifierA/)
  value.value = { ...value.value, faults: 2 }; await flush()
  assert.match(h.text(), /Current faults2/); assert.match(h.text(), /Historical total10,543/)
  const highlighted = h.all().filter(node => Array.isArray(node.props.class) ? node.props.class.includes('object-value--error') : String(node.props.class).includes('object-value--error'))
  assert.equal(highlighted.length, 1, 'a historical cumulative count does not become a current error')
  assert.match(highlighted[0].props['aria-label'], /attention_error/)
  const zero = render(t, () => () => vue.h(Data, { value: { faults: 0 }, metadata: { type: 'object', properties: [metadata.properties[1]] } }))
  assert.equal(zero.all().find(node => node.type === 'details').props.open, false, 'a hidden primary value must not automatically open its own details')
  assert.doesNotMatch(zero.text(), /Current faults/)
})

test('declared status, attention and time semantics do not turn ordinary numbers or booleans into guessed business states', async t => {
  const { presentationAttention } = load(resolve(root, '../../object-capability/valueDisplay.ts'))
  const metadata = { id: 'faults', valueType: { type: 'int' }, expands: { presentation: { attention: 'warning' } } }
  for (const value of [0, false, null, undefined, -1]) assert.equal(presentationAttention(value, metadata), undefined)
  assert.equal(presentationAttention(1, metadata), 'warning'); assert.equal(presentationAttention(true, metadata), 'warning')
  assert.equal(presentationAttention(1, { ...metadata, expands: {} }), undefined)
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const field = vue.ref({ id: 'time', valueType: { type: 'long' }, expands: { semanticRole: 'observedAt' } })
  const h = render(t, () => () => vue.h(Data, { value: 1796313600000, metadata: field.value.valueType, context: { field: field.value }, compact: true }))
  assert.match(h.text(), /2026-12-/)
  field.value = { ...field.value, expands: { semanticRole: 'result' } }; await flush()
  assert.doesNotMatch(h.text(), /2026-12-/)
})

test('date values use epoch milliseconds for numeric strings while ordinary identifiers and unknown times retain their values', t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const show = (value, metadata = { type: 'date' }) => render(t, () => () => vue.h(Data, { value, metadata, compact: true })).text()
  assert.equal(show('1796313600000'), show(1796313600000))
  assert.equal(show('0'), show(0))
  assert.equal(show('1796313600000', { type: 'long' }), '1,796,313,600,000')
  assert.equal(show(0.5), '0.5')
  assert.equal(show('unavailable'), 'unavailable')
})

test('action output streams reuse their declared result model and preserve business arrays and nested password masking', t => {
  const Member = load(resolve(root, 'ObjectMemberValue.vue')).default
  const output = { type: 'object', properties: [
    { id: 'pressure', name: 'Pressure', valueType: { type: 'double', unit: 'bar' } },
    { id: 'secret', name: 'Credential', valueType: { type: 'password' } },
  ] }
  const member = { ref: { type: 'facility', providerId: 'control', kind: 'action', id: 'inspect' }, metadata: { id: 'inspect', output } }
  const h = render(t, () => () => vue.h(Member, { member, value: [{ pressure: 0, secret: 'HIDDEN-ACTION' }], defaultExpanded: true, compact: true }))
  assert.match(h.text(), /Pressure.*0.*bar/)
  assert.match(h.text(), /••••••/)
  assert.doesNotMatch(h.text(), /HIDDEN-ACTION/)
  const arrayMember = { ...member, metadata: { id: 'inspect', output: { type: 'array', elementType: output } } }
  const array = render(t, () => () => vue.h(Member, { member: arrayMember, value: [[{ pressure: 0, secret: 'HIDDEN-ARRAY' }]], defaultExpanded: true }))
  assert.match(array.text(), /0.*bar/)
  assert.ok(array.all().find(node => node.type === 'data-table').props.columns.some(column => column.title === 'Pressure'))
  assert.doesNotMatch(array.text(), /HIDDEN-ARRAY/)
  const { memberPresentationValue } = load(resolve(root, '../../object-capability/valueDisplay.ts'))
  assert.deepEqual(memberPresentationValue([{ pressure: 0, secret: 'HIDDEN' }], member), [{ pressure: 0, secret: '••••••' }])
})

test('execution schemas retain core byte and short members without replacing the original value model', () => {
  const { objectValueSchema } = load(resolve(root, '../../object-capability/metadata.ts'))
  for (const type of ['byte', 'short', 'int', 'long']) assert.equal(objectValueSchema({ type }).type, 'integer')
})

test('nested fact links forward original target identity through record and collection renderers', t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const target = { type: 'space', id: 'north-building', name: 'North building' }
  const fact = { value: 0, $metadata: { relations: [{ relationId: 'observedIn', related: target, role: 'security:zone' }] } }
  for (const value of [{ nested: fact }, [fact]]) {
    const opened = []
    const h = render(t, () => () => vue.h(Data, { value, defaultExpanded: true, onOpen: object => opened.push(object) }))
    h.button('North building').props.onClick()
    assert.deepEqual(opened, [target])
  }
})

test('operation hosts see drafts, accepted input, failure and completion before the stream closes', async t => {
  const streams = [new Subject(), new Subject()]
  const panel = vue.ref()
  let editor, calls = 0, receipt
  const Panel = load(resolve(root, 'ObjectOperationPanel.vue'), {
    '../../object-capability/operationInputMemory': { operationInputMemory: () => ({ key: 'task', read: () => ({ note: 'old' }), remember() {} }) },
    '../Form/FormRenderer.vue': { __esModule: true, default: vue.defineComponent({
      setup(_, { expose, emit }) {
        editor = emit
        expose({ restore() {}, collectChanges: () => ({ note: 'changed' }) })
        return () => null
      }
    }) },
    '../../object-capability/useObjectParameterReferences': { useObjectParameterReferences: () => ({ references: vue.ref({}), refresh() {} }) }
  }).default
  const runtime = {
    async prepareOperation(request) { return { id: 'prepared', request, impacts: [] } },
    confirmOperation: id => ({ id }), executeOperation: () => ({ events$: streams[calls++] }),
  }
  const member = { ref: { type: 'task', providerId: 'tasks', kind: 'action', id: 'review' },
    metadata: { id: 'review', inputs: [{ id: 'note', name: 'Note', valueType: { type: 'string' } }] } }
  const h = render(t, () => () => vue.h(Panel, { ref: panel, member, lockCloseWhileBusy: true,
    binding: { version: 1, operation: { capabilityId: 'sample.review', version: 1 } }, runtime: () => runtime,
    onOperation(event) { if (event.type === 'completed') receipt = [panel.value.busy, panel.value.dirty] }
  }))
  assert.equal(panel.value.dirty, false)
  editor('dirty-change', true)
  assert.equal(panel.value.dirty, true)
  editor('dirty-change', false)
  assert.equal(panel.value.dirty, false)
  for (const stream of streams) {
    h.button('reviewOperation').props.onClick()
    assert.equal(panel.value.busy, true)
    await flush()
    assert.equal(panel.value.dirty, true)
    h.button('confirmOperation').props.onClick()
    await flush()
    assert.equal(panel.value.busy, true)
    assert.equal(h.button('closeOperation').props.disabled, true)
    if (calls === 1) {
      stream.error(new Error('failed'))
      await flush()
      assert.equal(panel.value.busy, false)
      assert.equal(panel.value.dirty, true)
    } else {
      stream.next({ type: 'completed' })
      assert.deepEqual(receipt, [false, false])
      stream.complete()
    }
  }
})

test('operation panels render the original command stream through the same masked member output and retain request acceptance wording', t => {
  const member = { ref: { type: 'facility', providerId: 'control', kind: 'action', id: 'inspect' }, metadata: { id: 'inspect', output: { type: 'object', properties: [{ id: 'credential', name: 'Credential', valueType: { type: 'password' } }] } } }
  const Panel = load(resolve(root, 'ObjectOperationPanel.vue'), {
    '../../object-capability/useObjectOperation': { useObjectOperation: () => ({ input: vue.ref({}), prepared: vue.ref(), resolvedInput: vue.ref({}), impacts: vue.ref([{ type: 'facility', id: 'pump-room' }]), busy: vue.ref(false), failed: vue.ref(false), warning: vue.ref(false), result: vue.ref([{ credential: 'HIDDEN-COMMAND' }]), completed: vue.ref(true), prepare() {}, execute() {}, revise() {}, reset() {} }) },
  }).default
  const h = render(t, () => () => vue.h(Panel, { member, runtime: () => undefined }))
  assert.match(h.text(), /Credential.*••••••/)
  assert.doesNotMatch(h.text(), /HIDDEN-COMMAND/)
  assert.match(h.text(), /operationEnded/)
})

test('presentation icon overrides use known platform icons and unknown declarations preserve type fallback', () => {
  const { getPresentationIcon, getObjectMemberIcon } = load(resolve(root, '../IconValue/objectMemberIcons.ts'))
  assert.equal(getPresentationIcon('error'), 'CloseCircleOutlined')
  assert.equal(getPresentationIcon('InfoCircleOutlined'), 'InfoCircleOutlined')
  assert.equal(getPresentationIcon('domain:unrecognized'), undefined)
  const member = { ref: { kind: 'property' }, metadata: { valueType: { type: 'boolean' }, expands: { presentation: { icon: 'domain:unrecognized' } } } }
  assert.equal(getObjectMemberIcon(member), 'CheckSquareOutlined')
})

function render(t, setup) {
  const node = (type, text = '') => ({ type, text, props: {}, children: [], parent: null, clientHeight: 100, scrollTop: 0 })
  const renderer = vue.createRenderer({
    createElement: type => node(type), createText: text => node('#text', text), createComment: text => node('#comment', text),
    insert(child, parent, anchor) { if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1); child.parent = parent; const at = anchor ? parent.children.indexOf(anchor) : -1; at < 0 ? parent.children.push(child) : parent.children.splice(at, 0, child) },
    remove(child) { if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1); child.parent = null },
    setText: (node, text) => { node.text = text }, setElementText: (node, text) => { node.text = text; node.children = [] },
    patchProp: (node, key, _old, value) => { node.props[key] = value },
    parentNode: node => node.parent, nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
  })
  const target = node('root')
  const app = renderer.createApp({ setup })
  const shell = name => vue.defineComponent({ inheritAttrs: true, setup: (_props, { slots }) => () => vue.h(name, Object.values(slots).flatMap(slot => slot?.())) })
  for (const name of ['ACard', 'AButton', 'ATooltip', 'APopover', 'AIcon', 'AAlert', 'AEmpty', 'ATag', 'ASpace', 'ASpin', 'AForm', 'ASelect', 'ASelectOption', 'ASkeleton', 'AInput', 'AInputSearch', 'ADropdown', 'AMenu', 'AMenuItem', 'ASegmented']) app.component(name, shell(name))
  app.component('ATable', vue.defineComponent({ props: ['dataSource', 'columns'], setup: (props, { attrs, slots }) => () => vue.h('data-table', { ...attrs, ...props }, props.dataSource?.flatMap((record, index) => props.columns.flatMap(column => slots.bodyCell?.({ record, column, index })))) }))
  app.component('AList', vue.defineComponent({
    props: ['dataSource', 'rowKey', 'size'],
    setup: (props, { slots, attrs }) => () => vue.h('ul', attrs, props.dataSource.flatMap((item, index) => slots.renderItem?.({ item, index })))
  }))
  app.component('AListItem', vue.defineComponent({ setup: (_props, { slots }) => () => vue.h('li', [slots.default?.(), slots.extra?.()]) }))
  app.component('AListItemMeta', shell('list-meta'))
  app.component('AModal', vue.defineComponent({ props: ['open'], emits: ['cancel'], setup: (props, { slots, emit }) => () => props.open ? vue.h('dialog', { onClose: () => emit('cancel') }, slots.default?.()) : null }))
  app.mount(target); t.after(() => app.unmount())
  const all = (root = target) => [root, ...root.children.flatMap(all)]
  const text = (root = target) => root.type === '#comment' ? '' : root.text + root.children.map(text).join('')
  const button = label => all().find(item => (item.type === 'AButton' || item.type === 'button') && text(item) === label)
  return { all, text, button }
}
function harness(t, props = {}) {
  const stream = new Subject()
  let preparations = 0, executions = 0
  const operationEvents = []
  const binding = { version: 1, operation: { capabilityId: 'object.action.saved', version: 1 } }
  const selection = { member: { type: 'sample', providerId: 'operations', kind: 'action', id: 'apply' }, binding }
  const entries = vue.shallowRef([{ selection, member: { ref: selection.member, name: 'Apply', sourceName: 'Operations', metadata: { id: 'apply', inputs: [] } }, state: { status: 'ready' } }])
  const preview = vue.ref(false)
  const runtime = {
    async prepareOperation(request) { preparations++; return { id: 'prepared', request, summary: 'Apply', impacts: [{ type: 'sample', id: 'A', name: 'Pump A' }] } },
    confirmOperation(id) { assert.equal(id, 'prepared'); return { id: 'confirmed' } },
    executeOperation() { executions++; return { events$: stream } },
  }
  return { ...render(t, () => () => vue.h(Content, { title: 'Actions', entries: entries.value, preview: preview.value, runtime: () => runtime, onOperation: event => operationEvents.push(event), ...props })), entries, preview, stream, operationEvents, preparations: () => preparations, executions: () => executions }
}

test('a page host owns the original action intent without opening a card-local operation', async t => {
  const ref = { type: 'device', providerId: 'native', kind: 'action', id: 'start' }
  const binding = { version: 1, operation: { capabilityId: 'object.start', version: 1 }, input: { delay: { kind: 'literal', value: 0 } } }
  let opened
  const h = render(t, () => () => vue.h(Content, { entries: [{ selection: { member: ref, binding }, member: { ref, name: 'Start', metadata: { inputs: [] } }, state: { status: 'ready' } }], runtime: () => undefined, openOperation: entry => { opened = entry } }))
  h.button('Start').props.onClick(); await flush()
  assert.equal(opened.member.ref.id, 'start')
  assert.deepEqual(opened.selection.binding, binding)
  assert.equal(h.all().some(node => node.type === 'dialog'), false)
})

test('an action beyond the reading batch reaches the host with its original binding', async t => {
  const entries = Array.from({ length: 27 }, (_, id) => {
    const member = { type: 'device', providerId: 'native', kind: 'action', id: String(id) }
    return { selection: { member, binding: { version: 1, operation: { capabilityId: 'action.' + id, version: 1 } } }, member: { ref: member, name: 'Action ' + id }, state: { status: 'ready' } }
  })
  let choose, opened
  const Group = load(resolve(root, 'ObjectContentGroup.vue'), {
    './ObjectActions.vue': { __esModule: true, default: vue.defineComponent({ emits: ['choose'], setup: (_props, { emit }) => { choose = entry => emit('choose', entry); return () => null } }) }
  }).default
  render(t, () => () => vue.h(Group, { object: { type: 'device', id: 'D1' }, entries, appearance: 'section', runtime: () => undefined, openOperation: entry => { opened = entry } }))
  choose(entries[26]); await flush()
  assert.equal(opened.selection.member.id, '26')
  assert.deepEqual(opened.selection.binding, entries[26].selection.binding)
})

test('actual content group opens stable action selection and actual panel prepares, confirms and displays the original receipt', async t => {
  const h = harness(t)
  h.button('Apply').props.onClick(); await flush()
  assert.ok(h.all().some(item => item.type === 'dialog'), 'plain selection survives Vue ref proxying')
  assert.equal(h.preparations(), 1); assert.equal(h.executions(), 0)
  h.entries.value = structuredClone(h.entries.value); await flush()
  assert.ok(h.all().some(item => item.type === 'dialog'), 'equivalent bindings keep the selected operation')
  assert.match(h.text(), /Pump A/, 'confirmation identifies the frozen target')
  assert.equal(h.executions(), 0)
  h.button('confirmOperation').props.onClick(); h.button('confirmOperation').props.onClick(); await flush()
  assert.equal(h.executions(), 1, 'double-click dispatches once')
  h.stream.next({ type: 'result', result: { message: 'device refused' } })
  h.stream.next({ type: 'warning', message: 'Check receipt' }); h.stream.next({ type: 'completed' }); h.stream.complete(); await flush()
  assert.match(h.text(), /device refused/)
  assert.deepEqual(h.operationEvents.map(event => event.type), ['result', 'warning', 'completed'], 'the host receives original receipt and warning before deciding whether to read back')
  assert.ok(h.all().some(item => item.type === 'AAlert' && item.props.message === 'actionWarning'))
  h.button('reviewOperation').props.onClick(); await flush()
  assert.doesNotMatch(h.text(), /device refused/, 'a new attempt clears the old receipt')
  h.preview.value = true; await flush()
  assert.equal(h.all().some(item => item.type === 'dialog'), false)
  h.preview.value = false; await flush()
  assert.equal(h.all().some(item => item.type === 'dialog'), false, 'returning from layout editing does not reopen an operation')
})

test('closing an unconfirmed operation and entering layout preview never execute it', async t => {
  const h = harness(t)
  h.button('Apply').props.onClick(); await flush()
  h.all().find(item => item.type === 'dialog').props.onClose(); await flush()
  assert.equal(h.executions(), 0)
  h.preview.value = true; await flush()
  assert.equal(h.button('Apply').props.disabled, true)
})

function overview(t, store) {
  const capability = { members: vue.shallowRef([]), values: vue.shallowRef({}), loading: vue.ref(true), failed: vue.ref(false),
    refresh: () => { capability.loading.value = true }, getRuntime: () => undefined }
  const Canvas = vue.defineComponent({ props: ['modelValue'], setup: () => () => vue.h('dashboard') })
  const Overview = load(resolve(root, 'ObjectOverview.vue'), {
    '@vueuse/core': { ...require('@vueuse/core'), useIntersectionObserver: (_target, callback) => {
      vue.onMounted(() => callback([{ isIntersecting: true }]))
      return { stop() {} }
    } },
    '../DashBoardCanvas': { DashBoardCanvas: Canvas },
    './ObjectCapabilityPicker.vue': { __esModule: true, default: () => null },
    '../../object-capability/useObjectCapabilities': { useObjectCapabilities: (_object, options) => { capability.selected = options.selected; return capability } },
    '../../object-capability/useObjectRelatedData': { useObjectRelatedData: () => ({ members: vue.ref([]), states: vue.ref({}) }) },
    '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => vue.ref(new Map()) },
  }).default
  const h = render(t, () => () => vue.h(Overview, { object: { type: 'sample', id: 'A' }, store }, {
    actions: () => vue.h('button', 'Source action'), default: () => vue.h('records', 'Original records'),
  }))
  return { ...h, capability, alerts: () => h.all().filter(item => item.type === 'AAlert').map(item => item.props.message) }
}

test('standard reading retains all property reads without an expand-all action', async t => {
  const h = overview(t)
  h.capability.members.value = Array.from({ length: 12 }, (_, index) => ({
    ref: { type: 'sample', providerId: 'source', kind: 'property', id: `field-${index}` },
    name: `Field ${index}`, sourceName: 'Source', identitySource: true, metadata: { valueType: { type: 'string' } },
  }))
  h.capability.members.value = [...h.capability.members.value, { ref: { type: 'sample', providerId: 'source', kind: 'query', id: 'requiresParameters' },
    name: 'Parameterized query', sourceName: 'Source', metadata: { inputs: [{ id: 'scope', valueType: { type: 'string' } }] } }]
  h.capability.loading.value = false; await flush()
  assert.equal(h.capability.selected.value.length, 12)
  assert.equal(h.all().filter(node => node.type === 'article').length, 12)
  assert.equal(h.button('showAll'), undefined)
  assert.equal(h.capability.selected.value.length, 12, 'disclosure never rewrites the model or its reads')
  assert.doesNotMatch(h.text(), /Parameterized query/)
  assert.equal(h.all().some(node => node.type === 'dashboard'), false)
})

test('actual overview keeps records visible without a blank dashboard during model loading, failure and empty success', async t => {
  const h = overview(t)
  await flush()
  assert.ok(h.all().some(item => item.type === 'ASkeleton'))
  assert.equal(h.all().some(item => item.type === 'dashboard'), false)
  assert.match(h.text(), /Original records/)
  assert.ok(h.all().some(item => item.type === 'button' && h.text(item) === 'Source action'), 'host actions stay in the overview toolbar')
  h.capability.loading.value = false; h.capability.failed.value = true; await flush()
  assert.deepEqual(h.alerts(), ['dataLoadFailed'])
  assert.equal(h.all().some(item => item.type === 'dashboard'), false)
  assert.equal(h.button('customize'), undefined)
  assert.match(h.text(), /Original records/)
  h.button('retry').props.onClick(); await flush()
  assert.equal(h.capability.loading.value, true)
  h.capability.loading.value = false; h.capability.failed.value = false; await flush()
  assert.deepEqual(h.alerts(), [])
  assert.match(h.text(), /empty/)
  assert.equal(h.all().some(item => item.type === 'dashboard'), false)
})

test('actual overview retries failed personal views and restores saved content before allowing customization', async t => {
  let fail = true, reads = 0, writes = 0
  const store = {
    async list() { reads++; if (fail) throw new Error('404'); return [{ id: 'saved', objectType: 'sample', objectId: 'A', name: 'Saved', view: { canvas: { gridLayout: { rowHeight: 20, marginVertical: 10 } }, components: [{ id: 'data', type: 'object-data', componentProps: { gridItem: { x: 0, y: 0, w: 12, h: 4 }, selections: [] } }] } }] },
    async defaultView() { return 'saved' },
    async create() { writes++; }, async save() { writes++; }, async delete() { writes++; }, async setDefault() { writes++; },
  }
  const h = overview(t, store)
  h.capability.loading.value = false; await flush()
  assert.deepEqual(h.alerts(), ['viewLoadFailed'])
  assert.equal(h.button('customize'), undefined)
  assert.equal(h.all().some(item => item.type === 'dashboard'), false)
  assert.match(h.text(), /Original records/)
  fail = false
  h.all().find(item => item.type === 'AButton' && item.props['aria-label'] === 'retry').props.onClick(); await flush()
  assert.equal(reads, 2, 'refresh retries view persistence as well as the model')
  h.capability.loading.value = false; await flush()
  assert.deepEqual(h.alerts(), [])
  assert.ok(h.button('customize'))
  assert.ok(h.all().some(item => item.type === 'dashboard'))
  assert.equal(h.all().find(item => item.props.class?.includes('object-overview__canvas'))?.props.style.minHeight, '110px')
  assert.equal(writes, 0, 'recovery never writes a default page over the saved view')
})

test('declared geoPoints use the native fallback while ordinary structures and explicit renderers retain their own views', async t => {
  const Data = load(resolve(root, 'ObjectDataView.vue')).default
  const h = render(t, () => () => [
    vue.h(Data, { value: { lon: 0, lat: -30 }, metadata: { type: 'geoPoint' } }),
    vue.h(Data, { value: { lon: 0, lat: -30 }, metadata: { type: 'object' } }),
  ])
  assert.match(h.text(), /longitude:\s*0.*latitude:\s*-30.*viewMap/)
  assert.match(h.text(), /itemCount/)
  assert.equal(h.all().filter(node => node.text === 'viewMap').length, 1)

  const Custom = load(resolve(root, 'ObjectDataView.vue'), {
    '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => vue.computed(() => new Map([['sample', { typeId: 'sample', fields: [], values: [{ semanticType: 'location', renderer: 'test/geo' }] }]])) },
    '../../field-renderers/useFieldRenderers': { useFieldRenderers: () => vue.ref(new Map([['test/geo', { valueTypes: ['geoPoint'], display: () => vue.h('span', 'CUSTOM-GEO') }]])) },
  }).default
  const custom = render(t, () => () => vue.h(Custom, { value: { lon: 0, lat: -30 }, metadata: { type: 'geoPoint', expands: { semanticTypes: ['location'] } }, context: { object: { type: 'sample', id: 'A' } } }))
  await flush()
  assert.equal(custom.text(), 'CUSTOM-GEO')
})
