import { getDataCapabilityRequest } from '../data-capability/request'
import { parseJsonResponseWithPrecision } from '../utils/json'
import type { CapabilityContext } from '../data-capability/types'
import type { ObjectSpec } from '../types/relation'
import type { ObjectCreationModel, ObjectProviderModel, ObjectReference, ObjectAssociationEndpoint, ObjectAssociationPage } from './types'
import type { RelationObjectType, RelationObjectPage } from '../types/relation'
import type { ObjectUsageType, ObjectUsageMember, ObjectUsagePage, ObjectUsageScope } from './usages'
import type { BusinessTypeDefinition } from './businessTypes'

/** All calls retain the host's request identity, locale and deployment context. */
export function objectCapabilitiesApi(context: CapabilityContext) {
  const http = getDataCapabilityRequest(context)
  const part = encodeURIComponent
  async function read<T>(operation: Promise<unknown>): Promise<T> {
    const response = await operation as { status: number; result: T; message?: string }
    if (response.status !== 200) throw new Error(response.message || String(response.status))
    return response.result
  }
  const root = (object: ObjectReference) => `/relation/objects/${part(object.type)}/${part(object.id)}`
  const queryObjects = (type: string, query: Record<string, unknown>, signal?: AbortSignal) => read<RelationObjectPage>(http.post('/relation/objects/_query', { type, query }, { signal, hiddenError: true }))
  return {
    queryObjects,
    creation: (type: string, signal?: AbortSignal) => read<ObjectCreationModel>(
      http.get(`/relation/types/${part(type)}/creation`, undefined, { signal, hiddenError: true })),
    create: async (model: ObjectCreationModel, input: Record<string, unknown>, signal?: AbortSignal) => {
      const { objectType, memberId, providerId } = model.member
      const url = `/relation/types/${part(objectType)}/actions/${part(memberId)}?providerId=${part(providerId)}&contract=${part(model.contract)}`
      const response = await http.post(url, input, { signal, hiddenError: true }) as { status: number; success?: boolean; message?: string; result: unknown }
      if (response.status !== 200 || response.success === false) {
        throw Object.assign(new Error(response.message || String(response.status)), { status: response.status })
      }
      return response.result
    },
    businessTypes: (query: Record<string, unknown>, signal?: AbortSignal) =>
      read<BusinessTypeDefinition[]>(http.post('/ontology/object-types/_query', query, { signal, hiddenError: true })),
    businessTypeDeclarations: (signal?: AbortSignal) =>
      read<BusinessTypeDefinition[]>(http.get('/ontology/object-types/_declarations', undefined, { signal, hiddenError: true })),
    businessType: (id: string, signal?: AbortSignal) =>
      read<BusinessTypeDefinition>(http.get(`/ontology/object-types/${part(id)}`, undefined, { signal, hiddenError: true })),
    usageTypes: (usageId: string, cursor?: string, signal?: AbortSignal) =>
      read<ObjectUsagePage<ObjectUsageType>>(http.get('/ontology/object-usages/_types', { usageId, cursor, limit: 50 }, { signal, hiddenError: true })),
    usageObjects: (scope: ObjectUsageScope & { objectType: string; cursor?: string; keyword?: string }, signal?: AbortSignal) =>
      read<ObjectUsagePage<ObjectUsageMember>>(http.get('/ontology/object-usages/_objects', { ...scope, limit: 50 }, { signal, hiddenError: true })),
    associationEndpoints: (signal?: AbortSignal) => read<ObjectAssociationEndpoint[]>(http.get('/relation/object-associations', undefined, { signal, hiddenError: true })),
    associationReferences: (query: Record<string, unknown>, signal?: AbortSignal) => read<ObjectAssociationPage>(http.post('/relation/object-associations/_references', query, { signal, hiddenError: true })),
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
    command: (object: ObjectReference, providerId: string, command: string, input: Record<string, unknown>, query: boolean, signal?: AbortSignal) =>
      read<unknown[]>(http.post(`${root(object)}/commands/${part(command)}${query ? '/_query' : ''}`, input,
        { params: { providerId }, signal, hiddenError: true })),
    resolve: (spec: ObjectSpec, signal?: AbortSignal, limit?: number) => read<{ objects: ObjectReference[]; limited: boolean }>(
      http.post('/relation/objects/_resolve', spec, { signal, hiddenError: true, ...(limit === undefined ? {} : { params: { limit } }) })),
  }
}
