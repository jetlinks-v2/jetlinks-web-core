import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp, reactive, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader()
const { useTableContent } = load('components/base/ProTable/hooks/useTableContent.ts')
const { PROTABLE_ROW_SELECTION_KEY } = load('components/base/ProTable/hooks/useTableSelection.ts')

function table(props = {}) {
  const state = reactive({ type: 'PAGE', dataSource: [], ...props })
  const app = createApp({}).provide(PROTABLE_ROW_SELECTION_KEY, ref())
  const { tableBindings } = app.runWithContext(() => useTableContent(state, {}))
  return { state, tableBindings }
}

for (const scroll of [undefined, false, {}, { x: '100%' }, { y: '100%' }, { x: true, y: false }, { x: 0 }]) {
  test('empty table omits fallback scrolling for ' + JSON.stringify(scroll), () => {
    const { tableBindings } = table(scroll === undefined ? {} : { scroll })
    assert.equal(tableBindings.value.scroll, undefined)
    assert.equal(tableBindings.value.pagination, false)
  })
}

for (const [scroll, expected] of [
  [{ x: 1400 }, { x: 1400 }],
  [{ y: 400 }, { y: 400 }],
  [{ x: 'max-content', y: '100%' }, { x: 'max-content' }],
  [{ x: '100%', y: 400 }, { y: 400 }],
  [{ x: true, y: '40vh' }, { y: '40vh' }],
  [{ x: 1400, y: 400 }, { x: 1400, y: 400 }]
]) {
  test('empty table keeps only explicit dimensions for ' + JSON.stringify(scroll), () => {
    const { tableBindings } = table({ scroll })
    assert.deepEqual(tableBindings.value.scroll, expected)
    assert.equal(tableBindings.value.pagination, false)
  })
}

test('filtering and restoring rows toggles only the page table defaults', () => {
  const { state, tableBindings } = table({ scroll: {}, dataSource: [{ id: 1 }] })
  assert.deepEqual(tableBindings.value.scroll, { x: '100%', y: '100%' })
  state.dataSource = []
  assert.equal(tableBindings.value.scroll, undefined)
  state.scroll = { x: 1400 }
  assert.deepEqual(tableBindings.value.scroll, { x: 1400 })
  state.dataSource = [{ id: 2 }]
  assert.deepEqual(tableBindings.value.scroll, { x: 1400, y: '100%' })
  assert.equal(tableBindings.value.class['j-table-scroll'], true)
  state.scroll = { x: false, y: 400 }
  assert.deepEqual(tableBindings.value.scroll, { x: undefined, y: 400 })
  assert.equal(tableBindings.value.class['j-table-scroll'], false)
  state.scroll = false
  assert.deepEqual(tableBindings.value.scroll, { x: undefined, y: undefined })
})

test('TREE keeps explicit dimensions without adding page defaults, class or pagination', () => {
  const { state, tableBindings } = table({ type: 'TREE', scroll: {} })
  assert.equal(tableBindings.value.scroll, undefined)
  state.scroll = { x: 'max-content', y: 400 }
  assert.deepEqual(tableBindings.value.scroll, state.scroll)
  assert.equal('pagination' in tableBindings.value, false)
  assert.equal('class' in tableBindings.value, false)
  state.dataSource = [{ id: 1 }]
  state.scroll = { y: 400 }
  assert.deepEqual(tableBindings.value.scroll, { x: undefined, y: 400 })
  assert.equal('pagination' in tableBindings.value, false)
  assert.equal('class' in tableBindings.value, false)
})
