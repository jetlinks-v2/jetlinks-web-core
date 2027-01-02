import { getDataCapabilityRequest } from '../data-capability/request'
import { parseJsonResponseWithPrecision } from '../utils/json'
import type { CapabilityContext } from '../data-capability/types'
import type { ObjectSpec } from '../types/relation'
import type { ObjectBindingCondition, ObjectProviderModel, ObjectReference, ObjectAssociationEndpoint, ObjectAssociationPage } from './types'
import type { ObjectCandidate, RelationObjectType, RelationObjectPage } from '../types/relation'
import type { ObjectUsageType, ObjectUsageMember, ObjectUsagePage, ObjectUsageScope } from './usages'
import type { BusinessTypeDefinition } from './businessTypes'
import type { ObjectCatalogEntry, ObjectCatalogField } from '../api/relation-objects'
import type { ObjectFunctionMetadata, ObjectQueryMember, ObjectQuerySource, ObjectQueryTarget, QuerySpec } from './types'

/** All calls retain the host's request identity, locale and deployment context. */
export function objectCapabilitiesApi(context: CapabilityContext = {}) {
  const http = getDataCapabilityRequest(context)
  const part = encodeURIComponent
  async function read<T>(operation: Promise<unknown>): Promise<T> {
    const response = await operation as { status: number; success?: boolean; result: T; message?: string; code?: string }
    if (response.status !== 200 || response.success === false) throw Object.assign(new Error(response.message || String(response.status)),
      { status: response.status, code: response.code })
    return response.result
  }
  const root = (object: ObjectReference) => `/relation/objects/${part(object.type)}/${part(object.id)}`
  const catalog = '/relation/objects/catalog'
  const instances = (type: string) => `${catalog}/${part(type)}/instances`
  const options = (signal?: AbortSignal) => ({ signal, hiddenError: true, transformResponse: parseJsonResponseWithPrecision })
  const queryObjects = (type: string, query: Record<string, unknown>, signal?: AbortSignal) => read<RelationObjectPage>(http.post('/relation/objects/_query', { type, query }, { signal, hiddenError: true }))
  return {
    queryObjects,
    describeObjects: (type: string, signal?: AbortSignal) =>
      read<QuerySpec>(http.get(`${instances(type)}/_describe`, undefined, options(signal))),
    queryInstances: (type: string, query: Record<string, unknown>, signal?: AbortSignal) =>
      read<RelationObjectPage>(http.post(`${instances(type)}/_query`, query, options(signal))),
    countInstances: (type: string, query: Record<string, unknown>, signal?: AbortSignal) =>
      read<number>(http.post(`${instances(type)}/_count`, query, options(signal))),
    streamInstances: (type: string, query: Record<string, unknown>, signal?: AbortSignal) =>
      read<RelationObjectPage['data']>(http.post(`${instances(type)}/_stream`, query, options(signal))),
    typeQueries: async (type: string, signal?: AbortSignal): Promise<ObjectQueryMember[]> => {
      const models = await read<ObjectProviderModel[]>(http.get(`${catalog}/${part(type)}/type-queries`, undefined, options(signal)))
      return models.flatMap(({ providerId, metadata }) => (metadata.functions ?? []).map(fn => ({
        member: { objectType: type, providerId, kind: 'query' as const, memberId: fn.id },
        metadata: fn,
      })))
    },
    instanceQueries: (object: ObjectReference, providerId?: string, signal?: AbortSignal) =>
      read<ObjectQueryMember[]>(http.get(`${instances(object.type)}/${part(object.id)}/queries`, { providerId }, options(signal))),
    describeQuery: (source: ObjectQuerySource, signal?: AbortSignal) =>
      read<ObjectFunctionMetadata>(http.post(`${catalog}/queries/_describe`, source, options(signal))),
    queryMember: <T = unknown>(source: ObjectQuerySource, signal?: AbortSignal) =>
      read<T[]>(http.post(`${catalog}/queries/_query`, source, options(signal))),
    queryFields: (target: ObjectQueryTarget, query: Record<string, unknown>, signal?: AbortSignal) =>
      read<ObjectCatalogEntry[]>(http.post(`${catalog}/queries/fields/_query/no-paging`, { ...target, query }, options(signal))),
    resolveQueryFields: (target: ObjectQueryTarget, columns: string[], signal?: AbortSignal) =>
      read<ObjectCatalogField[]>(http.post(`${catalog}/queries/fields/_describe`, { ...target, columns }, options(signal))),
    businessTypes: (query: Record<string, unknown>, signal?: AbortSignal) =>
      read<BusinessTypeDefinition[]>(http.post('/relation/object-types/_query', query, { signal, hiddenError: true })),
    businessTypeDeclarations: (signal?: AbortSignal) =>
      read<BusinessTypeDefinition[]>(http.get('/relation/object-types/_declarations', undefined, { signal, hiddenError: true })),
    businessType: (id: string, signal?: AbortSignal) =>
      read<BusinessTypeDefinition>(http.get(`/relation/object-types/${part(id)}`, undefined, { signal, hiddenError: true })),
    usageTypes: (usageId: string, cursor?: string, signal?: AbortSignal, limit = 50) =>
      read<ObjectUsagePage<ObjectUsageType>>(http.get('/relation/object-usages/_types', { usageId, cursor, limit }, { signal, hiddenError: true })),
    usageObjects: (scope: ObjectUsageScope & { objectType: string; cursor?: string; keyword?: string }, signal?: AbortSignal) =>
      read<ObjectUsagePage<ObjectUsageMember>>(http.get('/relation/object-usages/_objects', { ...scope, limit: 50 }, { signal, hiddenError: true })),
    associationEndpoints: (signal?: AbortSignal) => read<ObjectAssociationEndpoint[]>(http.get('/relation/object-associations', undefined, { signal, hiddenError: true })),
    associationReferences: (query: Record<string, unknown>, signal?: AbortSignal) => read<ObjectAssociationPage>(http.post('/relation/object-associations/_references', query, { signal, hiddenError: true })),
    candidates: (signal?: AbortSignal) => read<ObjectCandidate[]>(http.get('/relation/objects/candidates', undefined, { signal, hiddenError: true })),
    types: (signal?: AbortSignal) => read<RelationObjectType[]>(http.get('/relation/types', undefined, { signal, hiddenError: true })),
    /** Existing source query applies its own asset scope; do not add a provider access preflight. */
    objects: async (type: string, ids: string[], signal?: AbortSignal) => {
      const page = await queryObjects(type, { paging: true, pageIndex: 0, pageSize: ids.length, terms: [{ column: 'id', termType: 'in', value: ids }] }, signal)
      return page.data
    },
    models: async (type: string, id?: string, signal?: AbortSignal) => {
      const models = await read<ObjectProviderModel[]>(http.get(
        `/relation/objects/${part(type)}${id === undefined ? '' : `/${part(id)}`}/providers`, undefined, { signal, hiddenError: true, transformResponse: parseJsonResponseWithPrecision }))
      if (!models.some(source => source.identity && (!source.name || source.name === source.providerId))) return models
      try {
        const types = await read<RelationObjectType[]>(http.get('/relation/types', undefined, { signal, hiddenError: true }))
        const objectType = types.find(item => item.id === type)
        const label = objectType?.i18nName || objectType?.name
        return label ? models.map(source => source.identity && (!source.name || source.name === source.providerId)
          ? { ...source, name: label } : source) : models
      } catch { return models }
    },
    properties: (object: ObjectReference, providerId: string, keys: string[], signal?: AbortSignal) =>
      read<Array<{ property: string; value: unknown; providerId: string }>>(http.post(`${root(object)}/properties/_query`, { keys },
      { params: { providerId }, signal, hiddenError: true, transformResponse: parseJsonResponseWithPrecision })),
    command: (object: ObjectReference, providerId: string, command: string, input: Record<string, unknown>,
      query: boolean, signal?: AbortSignal, options?: { preservePrecision?: boolean }) =>
      read<unknown[]>(http.post(`${root(object)}/commands/${part(command)}${query ? '/_query' : ''}`, input,
        { params: { providerId }, signal, hiddenError: true,
          ...(query && options?.preservePrecision && { transformResponse: parseJsonResponseWithPrecision }) })),
    commandIfCurrent: (object: ObjectReference, providerId: string, command: string, input: Record<string, unknown>,
      { bindingId, bindingRevision }: ObjectBindingCondition, signal?: AbortSignal) =>
      read<unknown[]>(http.post(`${root(object)}/commands/${part(command)}/_if-current`, input,
        { params: { providerId, bindingId, bindingRevision }, signal, hiddenError: true })),
    resolve: (spec: ObjectSpec, signal?: AbortSignal, limit?: number) => read<{ objects: ObjectReference[]; limited: boolean }>(
      http.post('/relation/objects/_resolve', spec, { signal, hiddenError: true, ...(limit === undefined ? {} : { params: { limit } }) })),
  }
}
