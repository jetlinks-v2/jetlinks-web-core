import { request } from '@jetlinks-web/core'
import type { RelatedObjectQuery, RelationObjectPage } from '../types/relation'

export interface ObjectCatalogEntry {
  id: string
  ownerKey: string
  thingType: string
  thingId: string
  providerId: string
  memberKey: string
  memberType: string
  semanticKey?: string
  definitionKey?: string
  name?: string
  i18nName?: string
  metadata: { valueType?: { type: string; unit?: string; elements?: Array<{ value: unknown; text?: string }>; [key: string]: unknown }; [key: string]: unknown }
  queryProvider?: string
  queryBinding?: { origin?: string; enabled?: boolean; [key: string]: unknown }
}

export interface ObjectCatalogField {
  reference: { column: string; key: string; semanticGroup: boolean }
  declaration: ObjectCatalogEntry
}

/** 查询声明索引；不会读取值表或装载所有 owner 的模型。 */
export const objectCatalogApi = {
  candidates: (query: Record<string, unknown>, signal?: AbortSignal) => read<ObjectCatalogEntry[]>(
    request.post('/relation/objects/catalog/_query/no-paging', query, { signal })),
  query: (query: Record<string, unknown>, signal?: AbortSignal) => read<{ data: ObjectCatalogEntry[]; total: number }>(
    request.post('/relation/objects/catalog/_query', query, { signal })),
  fields: (columns: string[], signal?: AbortSignal) => read<ObjectCatalogField[]>(
    request.post('/relation/objects/catalog/fields/_describe', columns, { signal })),
}

async function read<T = RelationObjectPage>(operation: Promise<unknown>): Promise<T> {
  const response = (await operation) as { status: number; result: T; message?: string }
  if (response.status !== 200) throw new Error(response.message || String(response.status))
  return response.result
}

/** 来源对象与关系的统一分页入口，保留来源授权及实例语义，不读取本体工作台接口。 */
export const relationObjectsApi = {
  objects: (type: string, query: Record<string, unknown>) =>
    read(request.post('/relation/objects/_query', { type, query })),
  related: (query: RelatedObjectQuery) => read(request.post('/relation/objects/related/_query', query))
}
