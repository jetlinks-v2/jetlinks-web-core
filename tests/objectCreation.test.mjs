import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader()
const { isCreationRef, sameCreation } = load('object-capability/creation.ts')
const { objectMembers } = load('object-capability/metadata.ts')
const { objectPresentationRegistry } = load('object-capability/presentations.ts')
const ref = { objectType: 'inventory', providerId: 'warehouse', kind: 'action', memberId: 'receive' }

test('creation is an unbound, source-specific declaration outside the instance catalog', () => {
  assert.equal(isCreationRef(ref, 'inventory'), true)
  assert.equal(sameCreation(ref, { ...ref }), true)
  for (const patch of [{ providerId: 'other' }, { objectType: 'asset' }, { kind: 'query' }, { memberId: 'create' }, { objectId: 'D1' }]) {
    assert.equal(sameCreation(ref, { ...ref, ...patch }), false)
  }
  const member = { id: 'receive', expands: { objectCreate: true, functionKind: 'action' } }
  assert.deepEqual(objectMembers('inventory', [{ providerId: ref.providerId, name: 'Warehouse',
    metadata: { functions: [member] } }]), [])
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
