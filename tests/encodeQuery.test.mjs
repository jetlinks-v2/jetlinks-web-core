import assert from 'node:assert/strict'
import test from 'node:test'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const { encodeQuery, paramsEncodeQuery } = createModuleLoader()('utils/encodeQuery.ts')

test('empty filters do not consume an index or hide false and zero', () => {
  assert.deepEqual(encodeQuery({
    current: 0,
    terms: { missing: null, empty: [], active: false, count: 0 },
    sorts: { name: 'ascend' },
  }), {
    current: 0,
    'terms[0].column': 'active', 'terms[0].value': false,
    'terms[1].column': 'count', 'terms[1].value': 0,
    'sorts[0].name': 'name', 'sorts[0].order': 'asc',
  })
})

test('device exports retain nested conditions, value lists and ordered sorts', () => {
  assert.deepEqual(paramsEncodeQuery({
    current: 0,
    terms: [{ terms: [{ column: 'id', termType: 'in', value: ['A', 'B'] }] }],
    sorts: [{ name: 'createTime', order: 'desc' }],
  }), {
    current: 0,
    'terms[0].terms[0].column': 'id',
    'terms[0].terms[0].termType': 'in',
    'terms[0].terms[0].value': 'A,B',
    'sorts[0].name': 'createTime', 'sorts[0].order': 'desc',
  })
})
