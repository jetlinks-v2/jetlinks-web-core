import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { readFileSync } from 'node:fs'
import { createComponentLoader, createComponentRenderer, flush, passthrough, walk } from './helpers/componentRuntime.mjs'

test('event catalogs preserve original payload semantics and never become value reads or actions', () => {
  const load = createComponentLoader()
  const { objectModelSections } = load('object-capability/modelSections.ts')
  const { objectMembers } = load('object-capability/metadata.ts')
  const event = { id: 'leak', name: '漏水', valueType: { type: 'object', properties: [{ id: 'at', valueType: { type: 'long' }, expands: { semanticRole: 'occurredAt' } }] }, expands: { semanticId: 'water:leak' } }
  const model = { properties: [{ id: 'volume', valueType: { type: 'double', unit: 'm³' }, expands: { valueKind: 'nominal' } }], functions: [{ id: 'close', expands: { functionKind: 'action' } }, { id: 'unknown' }], events: [event] }
  const sections = objectModelSections(model)
  assert.equal(sections.find(section => section.id === 'events').items[0], event)
  assert.equal(sections.find(section => section.id === 'functions').items[0].id, 'unknown')
  assert.deepEqual(objectMembers('device', [{ providerId: 'native', metadata: model }]).map(member => member.ref.kind), ['property', 'action'])
  assert.equal(model.properties[0].expands.valueKind, 'nominal')
})

test('semantic editing changes the original draft extension keys and preserves unknown and nested hints', async t => {
  let fields, change
  const form = { props: ['groups'], emits: ['change'], setup(props, { emit }) { fields = props; change = (key, value) => emit('change', key, value); return () => null } }
  const load = createComponentLoader({ 'vue-i18n': { useI18n: () => ({ t: key => key }) }, '../InlineEditForm/index.vue': { default: form, __esModule: true } })
  const record = vue.reactive({ id: 'value', expands: { custom: false, semanticTypes: ['domain:meter'], presentation: { primary: true, icon: 'Gauge', quality: 'sample.quality' } } })
  const props = vue.reactive({ record, kind: 'field', readonly: false })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => vue.h(load('components/Metadata/Semantics.vue').default, props) })
  app.component('a-select', passthrough('a-select'))
  app.mount(root); t.after(() => app.unmount())
  change('semanticId', 'water:cumulativeVolume'); change('semanticTypes', ['domain:meter', 'observation']); change('observedAt', 'sample.timestamp'); await flush()
  assert.equal(record.expands.semanticId, 'water:cumulativeVolume')
  assert.deepEqual(record.expands.semanticTypes, ['domain:meter', 'observation'])
  assert.deepEqual(record.expands.presentation, { primary: true, icon: 'Gauge', quality: 'sample.quality', observedAt: 'sample.timestamp' })
  assert.equal(record.expands.custom, false)
  change('observedAt', ''); assert.equal(record.expands.presentation.observedAt, undefined)
  props.readonly = true; await flush(); change('semanticId', 'forbidden')
  assert.equal(record.expands.semanticId, 'water:cumulativeVolume')
  assert(fields.groups.every(group => group.fields.every(field => field.readonly)))
})

test('semantic and data type reading localizes known values and preserves extension IDs and stored values', async t => {
  const locales = Object.fromEntries(['zh', 'en', 'ja'].map(lang => [lang, JSON.parse(readFileSync(new URL(`../src/locales/lang/${lang}.json`, import.meta.url), 'utf8'))]))
  const locale = vue.ref('zh')
  const translate = key => key.split('.').reduce((value, part) => value?.[part], locales[locale.value]) || key
  let groups
  const form = { props: ['groups'], setup(props) { groups = props; return () => null } }
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: translate }) },
    '@jetlinks-web-core/locales': { default: { global: { t: translate } }, __esModule: true },
    '../InlineEditForm/index.vue': { default: form, __esModule: true },
  })
  const record = vue.reactive({ expands: { semanticTypes: ['resource', 'domain:meter'], valueKind: 'observed', functionKind: 'query', semanticRole: 'domain:volume' } })
  const original = JSON.stringify(record)
  const props = vue.reactive({ record, kind: 'field', readonly: true, compact: true })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => vue.h(load('components/Metadata/Semantics.vue').default, props) })
  app.component('a-select', passthrough('a-select'))
  app.mount(root); t.after(() => app.unmount())
  assert.equal(walk(root, node => node.type === 'details').length, 1)
  assert.equal(walk(root, node => node.type === 'details')[0].props.open, undefined, 'semantic details start collapsed')
  const field = key => groups.groups[0].fields.find(field => field.key === key)
  const { getTypeLabel, getTypeMap } = load('components/Metadata/components/Type/data.ts')
  const { readonlyValue } = load('components/Metadata/SectionEditor/useReadonlyMetadata.ts').useReadonlyMetadata(() => 'properties')
  for (const lang of ['zh', 'en', 'ja']) {
    locale.value = lang; props.kind = 'field'; await flush()
    assert.equal(field('semanticTypes').displayValue, `${translate('MetadataSemantics.types.resource')} · domain:meter`)
    assert.equal(field('valueKind').displayValue, translate('MetadataSemantics.valueKinds.observed'))
    assert.equal(field('semanticRole').value, 'domain:volume')
    props.kind = 'functions'; await flush()
    assert.equal(field('functionKind').displayValue, translate('MetadataSemantics.query'))
    assert.equal(field('functionKind').options[0].value, 'query')
    assert.equal(getTypeLabel('string', translate), translate('Base.columns.448718-37'))
    assert.equal(readonlyValue({ valueType: { type: 'string' } }, 'valueType'), translate('Base.columns.448718-37'))
    assert.equal(getTypeMap(translate).string, `text(${translate('Base.columns.448718-37')})`, 'technical editor choices keep their original labels')
  }
  assert.equal(JSON.stringify(record), original)
  record.expands.functionKind = 'domain:inspect'; await flush()
  assert.equal(field('functionKind').displayValue, 'domain:inspect')
  props.kind = 'field'; record.expands.valueKind = 'domain:verified'; await flush()
  assert.equal(field('valueKind').value, 'domain:verified')
  assert.equal(getTypeLabel('domain:quantity', translate), 'domain:quantity')
  assert.equal(readonlyValue({ output: { type: 'domain:quantity' } }, 'output'), 'domain:quantity')
  assert.equal(readonlyValue({}, 'output'), translate('ThingModelEditor.typeUnset'))
  props.readonly = false; await flush()
  assert.equal(walk(root, node => node.type === 'details').length, 0, 'compact mode never hides editable fields')
})

test('model toolbar composes consumer context while preserving source and member selection and local empty states', async t => {
  const props = vue.reactive({ models: [
    { providerId: 'native', name: 'Device', metadata: { properties: [{ id: 'pressure' }], functions: [{ id: 'start', expands: { functionKind: 'action' } }] } },
    { providerId: 'standard', name: 'Facility', metadata: { events: [{ id: 'leak' }] } },
  ] })
  let source, section, content
  const sourceSelect = { inheritAttrs: false, props: ['value'], emits: ['update:value'], setup(props, { emit, slots }) { source = { props, select: value => emit('update:value', value) }; return () => slots.default?.() } }
  const memberSelect = { inheritAttrs: false, props: ['value'], emits: ['update:value'], setup(props, { emit, slots }) { section = { props, select: value => emit('update:value', value) }; return () => slots.default?.() } }
  const editor = { props: ['dataSource'], setup(props) { content = props; return () => vue.h('model-content') } }
  const componentLoad = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../Metadata': { MetadataSectionEditor: editor },
  })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => vue.h(componentLoad('components/ObjectOverview/ObjectModelView.vue').default, props, {
    context: () => vue.h('scope-context'), actions: () => vue.h('refresh-action'),
    ...(!props.models.length ? { default: () => vue.h('loading-state') } : {}),
  }) })
  app.component('a-select', sourceSelect); app.component('a-radio-group', memberSelect)
  for (const name of ['a-select-option', 'a-radio-button', 'a-empty']) app.component(name, passthrough(name))
  app.mount(root); t.after(() => app.unmount())
  assert.equal(source.props.value, 'native'); assert.equal(section.props.value, 'properties')
  section.select('action'); await flush(); assert.equal(content.dataSource[0].id, 'start')
  source.select('standard'); await flush(); assert.equal(section.props.value, 'events'); assert.equal(content.dataSource[0].id, 'leak')
  props.models = [props.models[1]]; await flush()
  assert.equal(walk(root, node => node.props?.class === 'object-model-view__source-name').length, 1, 'a single source is identified without an unnecessary selector')
  assert.equal(walk(root, node => node.type === 'scope-context').length, 1)
  assert.equal(walk(root, node => node.type === 'refresh-action').length, 1)
  props.models = []; await flush()
  assert.equal(walk(root, node => node.type === 'loading-state').length, 1)
  assert.equal(walk(root, node => node.type === 'model-content').length, 0)
  assert.equal(walk(root, node => node.type === 'scope-context').length, 1, 'status changes keep model controls available')
})

test('property cards, function returns and nested fields display the same localized type without changing unknown IDs', async t => {
  const locale = vue.ref('zh')
  const locales = Object.fromEntries(['zh', 'en', 'ja'].map(lang => [lang, JSON.parse(readFileSync(new URL(`../src/locales/lang/${lang}.json`, import.meta.url), 'utf8'))]))
  const translate = key => key.split('.').reduce((value, part) => value?.[part], locales[locale.value]) || key
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: translate, locale }) },
    '@jetlinks-web-core/locales': { default: { global: { t: translate } }, __esModule: true },
    '@jetlinks-web-core/components/I18n': { i18nText: value => value },
  })
  const components = ['SectionEditor/ModelItemControls.vue', 'SectionEditor/FunctionSignature.vue', 'components/Object/FieldIdentity.vue'].map(file => load(`components/Metadata/${file}`).default)
  const record = vue.reactive({ id: 'sample', name: 'Sample', valueType: { type: 'string' }, output: { type: 'string' }, expands: {} })
  const editing = { active: false, request: 0 }
  const apps = components.map((component, index) => {
    const { renderer, root } = createComponentRenderer()
    const app = renderer.createApp({ render: () => vue.h(component, { record, editing, editable: false, index: 0, ...(index === 0 ? { field: 'type', context: { kind: 'properties' } } : {}) }) })
    for (const name of ['a-tooltip', 'AIcon', 'a-button', 'a-form-item', 'a-checkbox']) app.component(name, passthrough(name))
    if (index === 0) app.provide(load('components/Metadata/SectionEditor/types.ts').MODEL_TYPE_DRAFTS, () => new Map())
    app.mount(root); t.after(() => app.unmount())
    return root
  })
  const texts = () => apps.map(root => walk(root, node => !!node.text).map(node => node.text).join(' '))
  for (const lang of ['zh', 'en', 'ja']) {
    locale.value = lang; await flush()
    for (const text of texts()) assert(text.includes(translate('Base.columns.448718-37')), `${lang}: ${text}`)
  }
  record.valueType.type = record.output.type = 'domain:quantity'; await flush()
  for (const text of texts()) assert(text.includes('domain:quantity'), text)
  assert.equal(record.valueType.type, 'domain:quantity')
})
