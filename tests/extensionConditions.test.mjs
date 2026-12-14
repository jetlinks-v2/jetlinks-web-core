import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const { membership, conditionOf, selectionOf } = createDashboardLoader()('entity-extension/conditions.ts')
const options = { operators: [membership], properties: ['productId'] }
const types = ['community', 'campus'].map(id => ({ id, name: id, classificationScheme: 'space' }))
test('business-type picker emits ordered alternatives and preserves the applied scheme', () => {
  const input = { kind: membership, values: ['community', 'campus'] }
  const scope = conditionOf(input, types)
  assert.deepEqual(scope.terms.map(term => term.type), ['and', 'or'])
  assert.deepEqual(scope.terms[0].value, { businessTypeId: 'community', classificationScheme: 'space' })
  assert.deepEqual(selectionOf(scope, options), input)
  assert.deepEqual(conditionOf(input, [], scope), scope)
  assert.equal(selectionOf(scope, { ...options, operators: [] }), undefined)
  scope.terms[1].type = 'and'
  assert.deepEqual(selectionOf(scope, options), { ...input, match: 'all' })
  assert.deepEqual(conditionOf({ ...input, match: 'all' }, types), scope)
  scope.terms.push({ ...scope.terms[0], type: 'or', value: { businessTypeId: 'other' } })
  assert.equal(selectionOf(scope, options), undefined)
})
test('allowlisted properties round-trip, explicit reset is distinct from unsupported expressions', () => {
  for (const values of [['one'], ['one', 'two']]) {
    const input = { kind: 'productId', values }
    assert.deepEqual(selectionOf(conditionOf(input, []), options), input)
  }
  assert.equal(conditionOf({ kind: '', values: [] }, []), null)
  for (const scope of [{ terms: [] }, { filter: { test: true } }, { terms: [{ terms: [] }] },
    { terms: [{ column: 'other', termType: 'eq', value: '1' }] },
    { terms: [{ column: 'productId', termType: 'eq', value: 1 }] }]) assert.equal(selectionOf(scope, options), undefined)
})
