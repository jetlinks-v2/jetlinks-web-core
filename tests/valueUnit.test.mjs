import test from 'node:test'
import assert from 'node:assert/strict'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
const { createValueUnitRegistry } = createDashboardLoader()('hooks/useValueUnit.ts')

test('unit identity uses the platform dictionary, preserves unknowns and never converts values', async () => {
  let requests = 0
  const units = createValueUnitRegistry({
    get: async () => {
      requests++
      return {
        status: 200,
        result: [
          { id: 'celsiusDegrees', name: '摄氏度', description: '温度单位:摄氏度(℃)', symbol: '℃' },
          { id: 'seconds', symbol: 's' },
          { id: 'milliseconds', symbol: 'ms' },
          { id: 'unit-one', symbol: 'ambiguous' },
          { id: 'unit-two', symbol: 'ambiguous' }
        ]
      }
    }
  })
  assert.deepEqual(units.options.value, [])
  assert.equal(units.matches('s', 'ms'), undefined)
  await Promise.all([units.load(), units.load()])
  assert.equal(requests, 1)
  assert.deepEqual(units.options.value.slice(0, 2), [
    { value: 'celsiusDegrees', label: '摄氏度', symbol: '℃' },
    { value: 'seconds', label: 's', symbol: 's' }
  ])
  assert.equal(units.matches('°C', 'celsiusDegrees'), true)
  assert.equal(units.matches('℃', '°C'), true)
  assert.equal(units.matches('s', 'milliseconds'), false)
  assert.equal(units.matches('new-unit', 'seconds'), undefined)
  assert.equal(units.matches('ambiguous', 'unit-one'), undefined)
  assert.equal(units.format('milliseconds'), 'ms')
})


test('a failed unit dictionary read leaves custom units available and allows retry', async () => {
  let attempts = 0
  const units = createValueUnitRegistry({
    get: async () => ++attempts === 1 ? { status: 503 } : { status: 200, result: [{ id: 'percent', symbol: ' % ' }] }
  })
  await units.load()
  assert.deepEqual(units.options.value, [])
  assert.equal(units.format('件/批'), '件/批')
  await units.load()
  assert.deepEqual(units.options.value, [{ value: 'percent', label: '%', symbol: '%' }])
  assert.equal(attempts, 2)
})
