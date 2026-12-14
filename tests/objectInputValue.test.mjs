import test from 'node:test'
import assert from 'node:assert/strict'
import { h, ref, nextTick, defineComponent } from 'vue'
import { createComponentLoader, createComponentRenderer, walk } from './helpers/componentRuntime.mjs'

test('semantic draft editor updates host values and missing or failed editors use the ordinary input', async () => {
  const editor = defineComponent({
    props: ['modelValue'],
    emits: ['update:modelValue', 'validation'],
    setup:
      (props, { emit }) =>
      () =>
        h('draft-editor', { value: props.modelValue, update: (value) => emit('update:modelValue', value),
          validate: (message) => emit('validation', message) })
  })
  const registry = ref(
    new Map([['*', { typeId: '*', fields: [], values: [{ semanticType: 'measurement', component: {}, editor }] }]])
  )
  const generic = defineComponent({
    props: ['modelValue'],
    setup: (props) => () => h('generic-input', { value: props.modelValue })
  })
  const Component = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ locale: ref('en') }) },
    '../../object-capability/useObjectPresentationRegistry': { useObjectPresentationRegistry: () => registry },
    '../MetadataValueItem/index.vue': { default: generic, __esModule: true }
  })('components/ObjectOverview/ObjectInputValue.vue').default
  const errors = []
  const { renderer, root } = createComponentRenderer(),
    field = ref({ id: 'value', valueType: { type: 'double', expands: { semanticTypes: ['measurement'] } } }),
    value = ref(2)
  const app = renderer.createApp({
    setup: () => () =>
      h(Component, {
        field: field.value,
        modelValue: value.value,
        onValidation: (error) => errors.push(error),
        'onUpdate:modelValue': (next) => (value.value = next)
      })
  })
  app.config.warnHandler = () => {}
  app.mount(root)
  const input = walk(root, (node) => node.type === 'draft-editor')[0]
  assert.equal(input.props.value, 2)
  input.props.update(3)
  await nextTick()
  assert.equal(value.value, 3)
  input.props.validate('invalid draft')
  assert.equal(errors.at(-1), 'invalid draft')
  field.value = { id: 'value', valueType: { type: 'double' } }
  await nextTick()
  assert.equal(walk(root, (node) => node.type === 'generic-input')[0].props.value, 3)
  assert.equal(errors.at(-1), undefined)
  const broken = defineComponent({
    setup(_, { emit }) {
      emit('validation', 'failed editor')
      throw new Error('business editor unavailable')
    }
  })
  registry.value = new Map([
    ['*', { typeId: '*', fields: [], values: [{ semanticType: 'broken', component: {}, editor: broken }] }]
  ])
  field.value = { id: 'value', valueType: { type: 'double', expands: { semanticTypes: ['broken'] } } }
  await nextTick()
  await nextTick()
  assert.equal(walk(root, (node) => node.type === 'generic-input')[0].props.value, 3)
  assert.equal(errors.at(-1), undefined)
  app.unmount()
})
