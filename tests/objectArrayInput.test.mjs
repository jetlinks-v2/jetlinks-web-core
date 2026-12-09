import test from 'node:test'
import assert from 'node:assert/strict'
import { defineComponent, effectScope, h, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentLoader, createComponentRenderer, walk } from './helpers/componentRuntime.mjs'

test('table cell semantics retain the segmented array index and property path', () => {
  const Table = defineComponent({
    props: ['columns', 'dataSource'],
    setup:
      (props, { slots }) =>
      () =>
        h(
          'table',
          props.dataSource.flatMap((record) => props.columns.map((column) => slots.bodyCell?.({ column, record })))
        )
  })
  const Value = defineComponent({
    props: ['value', 'context'],
    setup: (props) => () => h('cell-value', { value: props.value, path: props.context.path })
  })
  const Component = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: (key) => key, locale: ref('en') }) },
    '@vueuse/core': { useElementSize: () => ({ width: ref(900) }) },
    'ant-design-vue': { Table, Button: 'button' },
    './ObjectDataView.vue': { default: Value, __esModule: true }
  })('components/ObjectOverview/ObjectArrayInput.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({
    setup: () => () =>
      h(Component, {
        field: {
          id: 'measurements',
          valueType: {
            type: 'array',
            elementType: { type: 'object', properties: [{ id: 'reading', valueType: { type: 'double' } }] }
          }
        },
        modelValue: [{ reading: 0 }],
        context: { path: ['measurements'] }
      })
  })
  app.config.warnHandler = () => {}
  app.mount(root)
  const cell = walk(root, (node) => node.type === 'cell-value')[0]
  assert.deepEqual(cell.props.path, ['measurements', 0, 'reading'])
  assert.equal(cell.props.value, 0)
  app.unmount()
})

test('structured row edits are collected immediately, preserve types and cancel without mutating the original', () => {
  const source = [{ reading: 0, passed: false, note: null }]
  const value = ref(source),
    scope = effectScope()
  const load = createDashboardLoader({
    '@vueuse/core': { useElementSize: () => ({ width: ref(900) }) },
    'vue-i18n': { useI18n: () => ({ locale: ref('en') }) }
  })
  const { useObjectArrayInput } = load('object-capability/useObjectArrayInput.ts')
  const input = scope.run(() =>
    useObjectArrayInput(
      ref({
        id: 'measurements',
        valueType: {
          type: 'array',
          elementType: { type: 'object', properties: [{ id: 'reading', valueType: { type: 'double' } }] }
        }
      }),
      value,
      (next) => (value.value = next)
    )
  )
  input.edit(0)
  input.updateDraft({ reading: 7.5, passed: true, note: null })
  assert.deepEqual(value.value, [{ reading: 7.5, passed: true, note: null }])
  assert.deepEqual(source, [{ reading: 0, passed: false, note: null }])
  input.cancel()
  assert.deepEqual(value.value, source)
  input.add()
  input.updateDraft({ reading: 2 })
  input.confirm()
  assert.equal(value.value.length, 2)
  input.add()
  input.cancel()
  assert.equal(value.value.length, 2)
  input.remove(0)
  assert.deepEqual(value.value, [{ reading: 2 }])
  assert.equal(input.editing.value, undefined)
  scope.stop()
})
