import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader()
const { matchesCreation, supportsCreationInput } = load('object-capability/creation.ts')
const { objectPresentationRegistry } = load('object-capability/presentations.ts')
const ref = { objectType: 'inventory', providerId: 'warehouse', kind: 'action', memberId: 'receive' }
const model = { member: ref, metadata: { id: 'receive', expands: { objectCreate: true, functionKind: 'action' } },
  operation: { completion: 'completed' }, contract: 'current' }

test('a type action requires the declared purpose, exact source and no instance', () => {
  assert.equal(matchesCreation(ref, model), true)
  for (const patch of [{ providerId: 'other' }, { objectType: 'asset' }, { kind: 'query' }, { memberId: 'create' }, { objectId: 'D1' }]) {
    assert.equal(matchesCreation({ ...ref, ...patch }, model), false)
    assert.equal(matchesCreation(ref, { ...model, member: { ...ref, ...patch } }), false)
  }
  assert.equal(matchesCreation(ref, { ...model, contract: '' }), false)
  assert.equal(matchesCreation(ref, { ...model, metadata: { id: 'receive', expands: { functionKind: 'action' } } }), false)
})

test('omitted, conflicted and category-specific creation presentations are distinct', () => {
  const entry = { typeId: 'inventory', fields: [], create: { component: () => 'inbound' } }
  const special = { ...entry, businessTypes: ['imported'], create: { component: () => 'import' } }
  const read = (values, category) => objectPresentationRegistry(values, category).get('inventory')?.create
  assert.equal(read([special]), undefined)
  assert.equal(read([entry, special]), entry.create)
  assert.equal(read([special, entry], 'imported'), special.create)
  assert.equal(read([entry, { ...entry }]), null)
})

test('parameterless confirmation is supported, ambiguous and unrenderable inputs are blocked', () => {
  const field = { id: 'device', valueType: { type: 'string' }, expands: { reference: { targetType: 'equipment' } } }
  assert.equal(supportsCreationInput([]), true)
  assert.equal(supportsCreationInput([field]), true)
  assert.equal(supportsCreationInput([field, field]), false)
  assert.equal(supportsCreationInput([{ ...field, expands: { reference: {} } }]), false)
  for (const type of ['enum', 'array', 'object', 'unknown']) {
    assert.equal(supportsCreationInput([{ id: 'choice', valueType: { type } }]), false)
  }
})
