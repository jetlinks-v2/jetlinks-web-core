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
          { id: 'celsiusDegrees', symbol: '℃' },
          { id: 'seconds', symbol: 's' },
          { id: 'milliseconds', symbol: 'ms' },
          { id: 'unit-one', symbol: 'ambiguous' },
          { id: 'unit-two', symbol: 'ambiguous' }
        ]
      }
    }
  })
  assert.equal(units.matches('s', 'ms'), undefined)
  await Promise.all([units.load(), units.load()])
  assert.equal(requests, 1)
  assert.equal(units.matches('°C', 'celsiusDegrees'), true)
  assert.equal(units.matches('℃', '°C'), true)
  assert.equal(units.matches('s', 'milliseconds'), false)
  assert.equal(units.matches('new-unit', 'seconds'), undefined)
  assert.equal(units.matches('ambiguous', 'unit-one'), undefined)
  assert.equal(units.format('milliseconds'), 'ms')
})
