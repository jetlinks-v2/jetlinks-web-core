import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const { businessSubjectTypes, isBusinessSubjectCandidate, isRecordType, isResourceEntry } =
  createDashboardLoader()('object-capability/objectSemantics.ts')

test('malformed roles are ineligible even with explicit scope or a dedicated entry', () => {
  for (const semanticTypes of ['record', {}, [null], ['resource', ' '], ['event', 1]]) {
    const type = { id: 'source', expands: { semanticTypes } }
    assert.equal(isResourceEntry(type), false)
    assert.equal(isRecordType(type), false)
    for (const scope of [undefined, [], ['source']]) {
      assert.equal(isBusinessSubjectCandidate(type, scope), false)
      assert.deepEqual(businessSubjectTypes([type], scope, 'source'), [])
    }
  }
})

test('explicit scope admits a valid record but cannot restore hidden or unavailable sources', () => {
  const record = { id: 'case', expands: { semanticTypes: ['record', 'custom:case'] } }
  const hidden = { id: 'internal', expands: { catalogVisible: false, semanticTypes: ['resource'] } }
  const own = { id: 'standalone', expands: { catalogVisible: false } }
  const sources = [record, hidden, own]
  assert.equal(isRecordType(record), true)
  assert.equal(isBusinessSubjectCandidate(record), false)
  assert.deepEqual(businessSubjectTypes(sources, ['case', 'internal', 'missing'], own.id), [record])
  assert.deepEqual(businessSubjectTypes(sources, ['case', own.id], own.id), [own, record])
  assert.deepEqual(businessSubjectTypes([record], [own.id], own.id), [])
  assert.deepEqual(businessSubjectTypes(sources, undefined, own.id), [own])
})

test('missing, empty and custom roles retain compatibility and mixed roles keep both uses', () => {
  const mixed = { id: 'mixed', expands: { semanticTypes: ['record', 'resource'] } }
  const types = [
    { id: 'legacy' },
    { id: 'empty', expands: { semanticTypes: [] } },
    { id: 'custom', expands: { semanticTypes: ['custom:asset'] } },
    mixed
  ]
  assert.deepEqual(businessSubjectTypes(types, [], 'other'), types)
  assert.deepEqual(types.filter(isResourceEntry), types)
  assert.deepEqual(types.filter(isRecordType), [mixed])
})
