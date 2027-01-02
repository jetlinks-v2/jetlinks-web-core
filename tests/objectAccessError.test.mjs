import assert from 'node:assert/strict'
import test from 'node:test'
import { createComponentLoader } from './helpers/componentRuntime.mjs'

const { objectAccessFailure } = createComponentLoader()('object-capability/accessError.ts')
test('public access failures distinguish unavailable sources, definitions and authorization', () => {
  const response = (status, code) => ({ response: { status, data: { code } } })
  assert.deepEqual(objectAccessFailure(response(503, 'error.relation.source_unavailable')), { kind: 'unavailable', retryable: true })
  assert.deepEqual(objectAccessFailure(response(404, 'error.relation.definition_missing')), { kind: 'missing', retryable: false })
  assert.deepEqual(objectAccessFailure(response(409, 'error.relation.definition_conflict')), { kind: 'conflict', retryable: false })
  assert.deepEqual(objectAccessFailure(response(409, 'error.ontology.binding_conflict')), { kind: 'conflict', retryable: false })
  assert.deepEqual(objectAccessFailure(response(403, 'error.relation.definition_missing')), { kind: 'forbidden', retryable: false })
  assert.deepEqual(objectAccessFailure({ code: 'ETIMEDOUT' }), { kind: 'timeout', retryable: true })
  assert.equal(objectAccessFailure(response(400, 'time_out')).kind, 'timeout')
  assert.equal(objectAccessFailure(response(403, 'time_out')).kind, 'forbidden')
  assert.equal(objectAccessFailure(response(400, 'bad_argument')).kind, 'failed')
  assert.equal(objectAccessFailure(response(404)).kind, 'failed', 'a bare 404 does not prove a source is offline or a semantic definition was removed')
  assert.equal(objectAccessFailure(undefined).kind, 'failed')
})
