import type { CapabilitySchema } from '../data-capability/types'
import type { ObjectActionReference, ObjectFunctionMetadata, ObjectMember, ObjectMemberRef, ObjectModel, ObjectPropertyMetadata, ObjectProviderModel, ObjectValueType } from './types'

// 对应 ObjectTypeBinding.businessTypeKey，模型编辑和读数定位共用同一来源标识。
export const businessTypePrefix = 'business-type:'
export function businessTypeProvider(businessTypeId: string, metadata: ObjectModel): ObjectProviderModel {
  return { providerId: businessTypePrefix + businessTypeId, name: businessTypeId, metadata, identity: false }
}

/** 原始物模型可来自 JSON 或已解析的对象。保留成员扩展和声明顺序。 */
export function normalizeThingModelMetadata(value: unknown) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value) } catch { value = undefined }
  }
  const model = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const members = (items: unknown): Record<string, any>[] => Array.isArray(items) ? items : []
  return {
    properties: members(model.properties),
    functions: members(model.functions),
    events: members(model.events),
    tags: members(model.tags)
  }
}

/** 优先使用指定层的完整模型。该层没有任何成员时才解析另一层。 */
export function resolveThingModelMetadata(own: unknown, inherited: unknown, independent: boolean) {
  const preferred = normalizeThingModelMetadata(independent ? own : inherited)
  return Object.values(preferred).some(items => items.length)
    ? preferred
    : normalizeThingModelMetadata(independent ? inherited : own)
}

/** 统一来源和旧版设备、指标来源对应同一成员类别。未知来源不参与映射。 */
export function mappingMemberKind(kind: string) {
  switch (kind) {
    case 'property': case 'deviceProperty': case 'metricOutput': return 'property'
    case 'event': case 'deviceEvent': return 'event'
    case 'action': case 'deviceFunction': return 'action'
  }
}

// 对齐 DeviceFunctionMetadata.isReply，业务 output 可选，普通对象中的 success 没有回执语义。
const deviceReplyFields = {
  messageId: 'string', deviceId: 'string', functionId: 'string', timestamp: 'long',
  success: 'boolean', code: 'string', message: 'string',
}

export function isDeviceFunctionReply(output?: ObjectValueType) {
  return output?.type === 'object' && Object.entries(deviceReplyFields).every(([id, type]) =>
    output.properties?.some(field => field.id === id && field.valueType.type === type))
}

export function fieldRequirement(field: ObjectPropertyMetadata) {
  const property = field.expands?.required
  const type = field.valueType.expands?.required
  return { property, type, required: property === true || type === true }
}

/** 必填约束只用于输入，读取结果仍允许返回部分字段。 */
export function objectFieldsSchema(fields: ObjectPropertyMetadata[] | undefined, usage: 'input' | 'output'): CapabilitySchema {
  const required: string[] = []
  const properties = Object.fromEntries((fields ?? []).flatMap(field => {
    const schema = objectValueSchema(field.valueType, usage)
    if (!schema) return []
    if (usage === 'input') {
      schema.title = field.name || field.id
      if (fieldRequirement(field).required) required.push(field.id)
    }
    return [[field.id, schema]]
  }))
  return { type: 'object', properties, ...(required.length ? { required } : {}) }
}

/** Keep the original model alongside this execution-only conversion. */
export function objectValueSchema(type?: ObjectValueType, usage: 'input' | 'output' = 'output'): CapabilitySchema | undefined {
  if (!type) return undefined
  const base = { description: typeof type.description === 'string' ? type.description : undefined }
  switch (type.type) {
    case 'byte': case 'short': case 'int': case 'long': return { ...base, type: 'integer' }
    case 'float': case 'double': case 'number': return { ...base, type: 'number' }
    case 'boolean': return { ...base, type: 'boolean' }
    case 'object': return { ...base, ...objectFieldsSchema(type.properties, usage) }
    case 'array': return { ...base, type: 'array', items: objectValueSchema(type.elementType, usage) }
    case 'enum': {
      const values = type.elements?.map(item => item.value) || []
      const kinds = new Set(values.map(value => typeof value))
      const kind = kinds.size === 1 ? [...kinds][0] : undefined
      return kind === 'number' || kind === 'boolean' || kind === 'string' ? { ...base, type: kind, enum: values } : undefined
    }
    case 'password': return { ...base, type: 'string', sensitive: true }
    case 'string': case 'text': return { ...base, type: 'string' }
    default: return undefined
  }
}

export function actionMemberRef(ref: ObjectActionReference): ObjectMemberRef {
  return { type: ref.objectType, providerId: ref.providerId, id: ref.memberId, kind: ref.kind }
}

/** 创建入口属于类型，只有实例功能可以绑定到已选目标。 */
export function instanceFunctionKind(member: ObjectFunctionMetadata) {
  const kind = member.expands?.functionKind
  if (member.expands?.objectCreate == null && (kind === 'action' || kind === 'query')) return kind
}

export function objectMembers(type: string, providers: ObjectProviderModel[]): ObjectMember[] {
  return providers.flatMap(provider => [
    ...(provider.metadata.properties || []).map(metadata => ({
      ref: { type, providerId: provider.providerId, kind: 'property' as const, id: metadata.id },
      name: metadata.name || metadata.id, description: metadata.description, sourceName: provider.name, identitySource: provider.identity,
      ...(provider.metadata.expands?.appliesTo && { sourceAppliesTo: provider.metadata.expands.appliesTo }),
      metadata, sourceSemanticTypes: provider.metadata.expands?.semanticTypes, schema: objectValueSchema(metadata.valueType),
    })),
    ...(provider.metadata.functions || []).flatMap(metadata => {
      if (String(metadata.expands?.batchOnly).toLowerCase() === 'true') return []
      const kind = instanceFunctionKind(metadata)
      return !kind ? [] : [{
        ref: { type, providerId: provider.providerId, kind, id: metadata.id },
        name: metadata.name || metadata.id, description: metadata.description, sourceName: provider.name,
        ...(provider.metadata.expands?.appliesTo && { sourceAppliesTo: provider.metadata.expands.appliesTo }),
        metadata, schema: objectValueSchema(metadata.output),
      } satisfies ObjectMember]
    }),
  ])
}

/** 事件可参与映射，但不作为可执行的读写能力。 */
export type ModelMemberRef = Omit<ObjectMemberRef, 'kind'> & { kind: ObjectMemberRef['kind'] | 'event' }

export function objectMemberKey(ref: ModelMemberRef): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ type: ref.type, providerId: ref.providerId, kind: ref.kind, id: ref.id }))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export function objectCapabilityId(ref: ObjectMemberRef): string {
  return `object.${ref.kind === 'action' ? 'action' : 'read'}.${objectMemberKey(ref)}`
}
export function parseObjectCapabilityId(id: string): ObjectMemberRef {
  const key = id.split('.').slice(2).join('.').replaceAll('-', '+').replaceAll('_', '/')
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(key), char => char.charCodeAt(0)))) as ObjectMemberRef
}
export function sameObjectMember(a: ObjectMemberRef, b: ObjectMemberRef): boolean {
  return a.type === b.type && a.providerId === b.providerId && a.kind === b.kind && a.id === b.id
}
