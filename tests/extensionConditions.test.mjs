import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const { membership, conditionOf, selectionOf, validSelection } = createDashboardLoader()('entity-extension/conditions.ts')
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

test('object discovery preserves provider and member scopes separately without evaluating them', () => {
  const { objectMembers } = createDashboardLoader()('object-capability/metadata.ts')
  const source = conditionOf({ kind: 'productId', values: ['p1'] }, [])
  const member = conditionOf({ kind: membership, values: ['campus'] }, types)
  const members = objectMembers('asset', [{ providerId: 'owner', name: 'Owner', identity: true, metadata: {
    expands: { appliesTo: source },
    properties: [{ id: 'notes', expands: { appliesTo: member }, valueType: { type: 'string' } }],
    functions: [{ id: 'schedule', expands: { functionKind: 'action', appliesTo: member } }],
  } }])
  assert.equal(members.length, 2)
  for (const current of members) {
    assert.deepEqual(current.sourceAppliesTo, source)
    assert.deepEqual(current.metadata.expands.appliesTo, member)
  }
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

test('type selections consume terms, property lists consume values', () => {
  assert.equal(validSelection('', []), true)
  assert.equal(validSelection(membership, []), false)
  assert.equal(validSelection('productId', ['  ']), false)
  for (const [kind, count, length] of [[membership, 32, 128], ['productId', 128, 256]]) {
    const values = Array.from({ length: count }, (_, index) => String(index))
    assert.equal(validSelection(kind, values), true)
    assert.equal(validSelection(kind, [...values, 'extra']), false)
    assert.equal(validSelection(kind, ['x'.repeat(length)]), true)
    assert.equal(validSelection(kind, ['x'.repeat(length + 1)]), false)
  }
})
