import test from 'node:test'
import assert from 'node:assert/strict'
import { h, ref, defineComponent } from 'vue'
import { createComponentLoader, createComponentRenderer, walk, flush } from './helpers/componentRuntime.mjs'

test('semantic parameter editors share registered fields and retain drafts when withdrawn or broken', async t => {
  const registry = ref(new Map([['*', { typeId: '*', fields: [], values: [{ semanticType: 'measurement', renderer: 'test/measurement' }] }]]))
  const editor = defineComponent({ props: ['modelValue'], emits: ['update:modelValue'], setup: (props, { emit }) =>
    () => h('draft-editor', { value: props.modelValue, update: value => emit('update:modelValue', value) }) })
  const definitions = ref(new Map([['test/measurement', { valueTypes: ['double'], editor }]]))
  const stubs = {
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: ref('en') }) },
    './useObjectPresentationRegistry': { useObjectPresentationRegistry: () => registry },
    '../field-renderers/useFieldRenderers': { useFieldRenderers: () => definitions },
  }
  const load = createComponentLoader(stubs)
  stubs['../../field-renderers/FieldRendererEditor.vue'] = { __esModule: true, default: load('field-renderers/FieldRendererEditor.vue').default }
  const Input = load('components/ObjectOverview/ObjectInputValue.vue').default
  const value = ref(0), errors = []
  const field = { id: 'pressure', valueType: { type: 'double' }, expands: { semanticTypes: ['measurement'] } }
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => h(Input, { field, modelValue: value.value,
    'onUpdate:modelValue': next => { value.value = next }, onValidation: error => errors.push(error) }) })
  app.config.warnHandler = () => {}; app.mount(root); t.after(() => app.unmount())
  assert.equal(walk(root, node => node.type === 'draft-editor')[0].props.value, 0)
  walk(root, node => node.type === 'draft-editor')[0].props.update(3); await flush()
  assert.equal(value.value, 3)
  definitions.value = new Map(); await flush()
  assert.equal(errors.at(-1), 'editorUnavailable')
  definitions.value = new Map([['test/measurement', { valueTypes: ['double'], editor: defineComponent({ setup() { throw Error('broken') } }) }]])
  await flush(); await flush()
  assert.equal(errors.at(-1), 'editorUnavailable'); assert.equal(value.value, 3)
})

test('preview, readonly and inactive inputs never mount an editor, including the default input', async t => {
  let editors = 0
  const flags = ref({ preview: true }), explicit = ref(true)
  const editor = defineComponent({ setup() { editors++; return () => h('draft-editor') } })
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: ref('en') }) },
    './useObjectPresentationRegistry': { useObjectPresentationRegistry: () => ref(new Map()) },
    '../field-renderers/useFieldRenderers': { useFieldRenderers: () => ref(new Map([['test/editor', { valueTypes: ['string'], editor }]])) },
    './ObjectDataView.vue': { __esModule: true, default: defineComponent({ props: ['value'], setup: props => () => h('readonly-value', String(props.value)) }) },
  })
  const Input = load('components/ObjectOverview/ObjectInputValue.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({ render: () => h(Input, { field: { id: 'name', valueType: { type: 'string' },
    expands: explicit.value ? { ui: { renderer: 'test/editor' } } : {} }, modelValue: 'North pump room', context: flags.value }) })
  app.config.warnHandler = () => {}; app.mount(root); t.after(() => app.unmount())
  for (const context of [{ preview: true }, { readonly: true }, { active: false }]) {
    for (const registered of [true, false]) {
      flags.value = context; explicit.value = registered; await flush()
      assert.equal(walk(root, node => node.type === 'readonly-value').length, 1)
    }
  }
  assert.equal(editors, 0)
})
