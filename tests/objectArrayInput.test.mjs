import test from 'node:test'
import assert from 'node:assert/strict'
import { defineComponent, effectScope, h, ref } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import {
  createComponentLoader,
  createComponentRenderer,
  flush,
  textContent,
  walk
} from './helpers/componentRuntime.mjs'

const reading = { id: 'reading', name: 'Reading', valueType: { type: 'double' } }
const passed = { id: 'passed', name: 'Passed', valueType: { type: 'boolean' } }

function mountRows(t, initial, elementType = { type: 'object', properties: [reading, passed] }) {
  const value = ref(initial)
  const width = ref(900)
  const errors = []
  const Table = defineComponent({
    props: ['columns', 'dataSource'],
    setup:
      (props, { slots }) =>
      () =>
        h(
          'table',
          props.dataSource.map((record) =>
            h(
              'tr',
              { key: record.key },
              props.columns.map((column) => {
                const { colSpan = 1 } = column.customCell?.(record) || {}
                const text = column.dataIndex?.reduce((value, key) => value?.[key], record)
                return colSpan ? h('td', { colSpan }, slots.bodyCell?.({ column, record, text })) : null
              })
            )
          )
        )
  })
  const Value = defineComponent({
    props: ['value', 'context'],
    setup: (props) => () => h('cell-value', { value: props.value, path: props.context.path })
  })
  const Editor = defineComponent({
    props: ['field', 'modelValue', 'context'],
    emits: ['update:modelValue', 'validation'],
    setup:
      (props, { emit }) =>
      () =>
        h('cell-input', {
          value: props.modelValue,
          path: props.context.path,
          field: props.field,
          update: (next) => emit('update:modelValue', next),
          validate: (error) => emit('validation', error)
        })
  })
  const Component = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: (key) => key, locale: ref('en') }) },
    '@vueuse/core': { useElementSize: () => ({ width }), createReusableTemplate },
    'ant-design-vue': { Table, Button: 'button' },
    './ObjectDataView.vue': { default: Value, __esModule: true },
    './ObjectInputValue.vue': { default: Editor, __esModule: true }
  })('components/ObjectOverview/ObjectArrayInput.vue').default
  const { renderer, root } = createComponentRenderer()
  const field = { id: 'measurements', valueType: { type: 'array', elementType } }
  const app = renderer.createApp({
    setup: () => () =>
      h(Component, {
        field,
        modelValue: value.value,
        context: { path: ['measurements'] },
        'onUpdate:modelValue': (next) => (value.value = next),
        onValidation: (error) => errors.push(error)
      })
  })
  app.mount(root)
  t.after(() => app.unmount())
  const nodes = (type, parent = root) => walk(parent, (node) => node.type === type)
  const button = (name, parent) => nodes('button', parent).find((node) => textContent(node) === name)
  const click = async (name, parent) => {
    const target = button(name, parent)
    assert.ok(target && !target.props.disabled, name)
    target.props.onClick()
    await flush()
  }
  return { nodes, button, click, width, value, errors }
}

test('table cell semantics retain the segmented array index and property path', (t) => {
  const { nodes } = mountRows(t, [{ reading: 0 }])
  const cell = nodes('cell-value')[0]
  assert.deepEqual(cell.props.path, ['measurements', 0, 'reading'])
  assert.equal(cell.props.value, 0)
})

test('new simple rows replace empty previews, keep typed drafts and aggregate cell errors', async (t) => {
  const { click, nodes, button, value, errors } = mountRows(t, [])
  await click('addRow')
  const [number, boolean] = nodes('cell-input').map((node) => node.props)
  assert.equal(nodes('cell-value').length, 0)
  assert.equal(nodes('cell-input').length, 2)
  assert.equal(nodes('cell-input', nodes('tr')[0]).length, 2)
  assert.equal(button('edit'), undefined)
  assert.equal(button('removeItem'), undefined)
  assert.deepEqual(number.path, ['measurements', 0, 'reading'])
  assert.deepEqual(boolean.path, ['measurements', 0, 'passed'])
  number.update(0)
  boolean.update(false)
  number.validate('invalid reading')
  boolean.validate('invalid choice')
  number.validate(undefined)
  await flush()
  assert.deepEqual(value.value, [{ reading: 0, passed: false }])
  assert.equal(errors.at(-1), 'invalid choice')
  assert.equal(button('confirmRow').props.disabled, true)
  boolean.validate(undefined)
  await flush()
  assert.equal(errors.at(-1), undefined)
  await click('confirmRow')
  assert.equal(nodes('cell-input').length, 0)
  assert.deepEqual(
    nodes('cell-value').map((node) => node.props.value),
    [0, false]
  )
  await click('addRow')
  await click('cancel')
  assert.deepEqual(value.value, [{ reading: 0, passed: false }])
})

test('editing a later row stays in place across resize and cancel restores the original', async (t) => {
  const source = [{ reading: 1 }, { reading: 2, extra: 'retained' }]
  const { click, width, nodes, value } = mountRows(t, source)
  await click('edit', nodes('tr')[1])
  assert.equal(nodes('cell-input', nodes('tr')[0]).length, 0)
  nodes('cell-input')[0].props.update(7)
  await flush()
  width.value = 400
  await flush()
  assert.equal(nodes('table').length, 0)
  assert.equal(nodes('section').length, 2)
  assert.equal(nodes('cell-value').length, 1)
  assert.equal(nodes('cell-input').length, 1)
  const row = nodes('cell-input', nodes('section')[1])[0]
  assert.deepEqual(row.props.path, ['measurements', 1])
  assert.deepEqual(row.props.value, { reading: 7, extra: 'retained' })
  row.props.update({ ...row.props.value, passed: false })
  width.value = 900
  await flush()
  assert.deepEqual(
    nodes('cell-input').map((node) => node.props.value),
    [7, false]
  )
  await click('cancel')
  assert.deepEqual(value.value, source)
})

test('nested and semantic rows keep a single whole-row editor in the original table position', async (t) => {
  for (const element of [
    { type: 'object', properties: [reading, { id: 'notes', valueType: { type: 'array' } }] },
    { type: 'object', properties: [reading, passed], expands: { semanticTypes: ['measurement'] } }
  ]) {
    const { click, nodes } = mountRows(t, [{ reading: 0 }, { reading: 2 }], element)
    await click('edit')
    const first = nodes('tr')[0]
    assert.equal(nodes('td', first)[0].props.colSpan, 2)
    assert.equal(nodes('cell-value', first).length, 0)
    assert.equal(nodes('cell-input', first).length, 1)
    assert.deepEqual(nodes('cell-input')[0].props.field.valueType, element)
    assert.equal(nodes('cell-value', nodes('tr')[1]).length, 2)
    await click('cancel')
    assert.equal(nodes('cell-value').length, 4)
  }
})

test('scalar items use their original list position, even in a wide container', async (t) => {
  const { click, nodes, value } = mountRows(t, [true], { type: 'boolean' })
  await click('edit')
  assert.equal(nodes('cell-value').length, 0)
  nodes('cell-input')[0].props.update(false)
  await click('confirmRow')
  assert.deepEqual(value.value, [false])
  assert.equal(nodes('cell-value')[0].props.value, false)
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
