import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader({
  '../utils/json': { parseJsonResponseWithPrecision: value => value },
  '../data-capability/request': { getDataCapabilityRequest: context => context.request }
})
const { isBusinessTypeCatalogVisible } = load('object-capability/businessTypes.ts')

test('catalog visibility is independent of type kind, ownership, scheme, source, and identifier', () => {
  for (const typeKind of ['business', 'classification', 'propertyValue']) {
    for (const membershipMode of ['registry', 'application', 'property']) {
      const type = { id: 'space-any', typeKind, membershipMode, classificationScheme: 'space',
        nativeProperty: membershipMode === 'property' ? 'category' : undefined }
      assert.equal(isBusinessTypeCatalogVisible(type), true)
      assert.equal(isBusinessTypeCatalogVisible({...type,catalogVisible:null}), true)
      assert.equal(isBusinessTypeCatalogVisible({...type,catalogVisible:true}), true)
      assert.equal(isBusinessTypeCatalogVisible({...type,catalogVisible:false}), false)
    }
  }
})

test('list, declarations and detail return the full semantics even for hidden types', async () => {
  const type = { id: 'a/b', name: 'A', revision: 1, typeKind: 'classification', membershipMode: 'property',
    nativeProperty: 'category', catalogVisible: false }
  const calls = [], signal = new AbortController().signal
  const request = async (url, params, options) => {
    calls.push(url)
    assert.equal(options.signal, signal)
    return {status:200,result:url.endsWith('/a%2Fb') ? type : [type]}
  }
  const api = load('object-capability/api.ts').objectCapabilitiesApi({request:{get:request,post:request}})
  assert.deepEqual(await api.businessTypeDeclarations(signal), [type])
  assert.deepEqual(await api.businessTypes({},signal), [type])
  assert.deepEqual(await api.businessType(type.id,signal), type)
  assert.deepEqual(calls, [
    '/ontology/object-types/_declarations',
    '/ontology/object-types/_query',
    '/ontology/object-types/a%2Fb'
  ])
})
