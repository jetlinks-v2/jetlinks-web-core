import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader()
const { normalizeThingModelMetadata, resolveThingModelMetadata } = load('object-capability/metadata.ts')
const { isKeyMetricProperty } = load('object-capability/valueDisplay.ts')

test('raw models retain every member kind and resolve inheritance without merging levels', () => {
  const base = { properties: [{ id: 'pressure', expands: { unit: 'Pa' } }] }
  const empty = { properties: [], functions: [], events: [], tags: [] }
  for (const value of [undefined, null, '{', 'null', { properties: {} }]) {
    assert.deepEqual(normalizeThingModelMetadata(value), empty)
    assert.deepEqual(resolveThingModelMetadata(value, base, true), { ...empty, ...base })
  }
  for (const key of Object.keys(empty)) {
    const own = { [key]: [{ id: 'member' }] }
    assert.deepEqual(resolveThingModelMetadata(JSON.stringify(own), base, true), { ...empty, ...own })
    assert.deepEqual(resolveThingModelMetadata(own, JSON.stringify(base), false), { ...empty, ...base })
    assert.deepEqual(resolveThingModelMetadata(own, null, false), { ...empty, ...own })
  }
})

test('explicit primary takes precedence over old overview markers', () => {
  for (const key of ['focus', 'focused', 'attention', 'concern', 'keyMetric', 'isKeyMetric', 'showInOverview']) {
    const expands = { [key]: '1' }
    assert.equal(isKeyMetricProperty({ expands }), true)
    assert.equal(isKeyMetricProperty({ expands: { ...expands, presentation: { primary: false } } }), false)
  }
  assert.equal(isKeyMetricProperty({ isKeyMetric: true, expands: {} }), true)
  assert.equal(isKeyMetricProperty({ presentation: { primary: true } }), true)
  assert.equal(isKeyMetricProperty({ expands: { attention: 'warning' } }), false)
})
