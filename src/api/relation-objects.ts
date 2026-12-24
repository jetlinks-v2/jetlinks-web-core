import { request } from '@jetlinks-web/core'
import type { ChangeObjectRelations, ObjectRelationContext, RelationOperation } from '../types/object-relation'
import type { RelatedObjectQuery, RelationObjectPage } from '../types/relation'

export interface ObjectCatalogEntry {
  id: string
  ownerKey: string
  thingType: string
  definitionScope?: 'object' | 'type'
  thingId: string | null
  memberKey: string
  memberType: string
  semanticKey?: string
  name?: string
  i18nName?: string
  metadata: { valueType?: { type: string; unit?: string; elements?: Array<{ value: unknown; text?: string; textI18n?: Record<string, string> }>; [key: string]: unknown }; [key: string]: unknown }
  objectName?: string
  memberId: string
  sourceKey?: string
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
  const response = (await operation) as { status: number; success?: boolean; result: T; message?: string }
  if (response.status !== 200 || response.success === false) throw new Error(response.message || String(response.status))
  return response.result
}

/** 来源对象与关系的统一分页入口，保留来源授权及实例语义，不读取本体工作台接口。 */
export const relationObjectsApi = {
  change: (change: ChangeObjectRelations, config?: Parameters<typeof request.post>[2]) =>
    read<void>(request.post('/relation/objects/related/_change', change, config)),
  objects: (type: string, query: Record<string, unknown>) =>
    read(request.post('/relation/objects/_query', { type, query })),
  related: (query: RelatedObjectQuery, config?: Parameters<typeof request.post>[2]) =>
    read(request.post('/relation/objects/related/_query', query, config))
}

/** 关系身份与方向以选中行的声明为准。整组换绑还需要来源核对原集合。 */
export async function changeRelatedSelection(
  { subject, relation, maintenance, reverse = false }: ObjectRelationContext,
  ids: string[], operation: RelationOperation, config?: Parameters<typeof request.post>[2],
) {
  if (operation === 'transfer' || !maintenance[reverse ? 'reverse' : 'forward']?.includes(operation)) {
    throw new Error('Unsupported relation operation')
  }
  if (!ids.length) return
  return relationObjectsApi.change({
    subjectType: subject.typeId, relationId: relation.id, relatedType: relation.targetType, reverse,
    operation, items: [{ subjectId: subject.id, relatedIds: [...new Set(ids)] }],
  }, config)
}
