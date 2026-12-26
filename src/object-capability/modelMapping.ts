import { randomString } from '@jetlinks-web/utils'
import type { Request } from '@jetlinks-web/core'
import type { DataCapabilityRequest } from '../data-capability/types'
import { objectCapabilitiesApi } from './api'
import { resolveReferenceNames } from './references'
import { objectUsageKey } from './usages'
import { mappingMemberKind, objectMemberKey, objectMembers, type ModelMemberRef } from './metadata'
import type { ObjectEventMetadata, ObjectMember, ObjectModel, ObjectPropertyMetadata, ObjectProviderModel, ObjectReference } from './types'

export const mappingKinds = ['property', 'event', 'action'] as const
export type MappingKind = typeof mappingKinds[number]
export type MappingMember = Pick<ObjectMember, 'name' | 'sourceName'> & {
  ref: ModelMemberRef
  metadata: ObjectMember['metadata'] | ObjectEventMetadata
}

type MappingSource = { objectType: string; objectId: string; providerId: string; memberId: string; kind: string }
export type EventFields = Record<string, string[]>
type MappingChoice = { source: MappingSource; relationId?: string; inactive?: boolean; fields?: EventFields }
type Mapping = MappingChoice & { id: string; memberId: string }
export type MappingSourceReference = ObjectReference & { relationId?: string; mappingKinds?: readonly string[] }
type Binding = {
  objectType: string; objectId: string; businessTypeId: string; modelRevision: number; revision: number
  enabled: boolean; detached?: boolean; inherited?: boolean
  members: Mapping[]; effectiveMembers?: Mapping[]; productBindingId?: string; productRevision?: number
  productMappings?: unknown[]; customFields?: Record<string, unknown>
}
export type MappingTarget = { subject: ObjectReference; source?: MappingSourceReference; location?: string }
export type MappingRequest = DataCapabilityRequest & Pick<Request, 'put'>
export type MappingType = { id: string; name: string; revision?: number }

const endpoint = '/relation/type-bindings'
// 对应 ObjectTypeBinding.businessTypeKey，类型投影仅作目标，不能递归充当映射来源。
const businessTypePrefix = 'business-type:'

function mappingMembers(type: string, providers: ObjectProviderModel[]): MappingMember[] {
  const members: MappingMember[] = objectMembers(type, providers).filter(item => item.ref.kind !== 'query')
  for (const { providerId, name, metadata } of providers) {
    for (const event of metadata.events ?? []) {
      members.push({
        ref: { type, providerId, kind: 'event', id: event.id },
        name: event.name || event.id, sourceName: name, metadata: event,
      })
    }
  }
  return members
}

/** 同名属性、事件和动作属于不同命名空间。 */
export function mappedMember(rows: Mapping[] | undefined, member: MappingMember) {
  return rows?.find(row => row.memberId === member.ref.id && mappingMemberKind(row.source.kind) === member.ref.kind)
}

export function mappingChoice(source: MappingSourceReference, { ref }: MappingMember, fields?: EventFields): MappingChoice {
  return {
    ...(source.relationId ? { relationId: source.relationId } : {}),
    ...(fields ? { fields } : {}),
    source: { objectType: ref.type, objectId: source.id, providerId: ref.providerId, kind: ref.kind, memberId: ref.id },
  }
}

/** 保留旧映射 ID、其他成员以及已确认的模板修订。 */
export function mappingDraft(
  binding: Omit<Binding, 'revision'>,
  member: MappingMember,
  source?: MappingSourceReference,
  selected?: MappingMember,
  fields?: EventFields,
) {
  const previous = mappedMember(binding.members, member)
  const members = [...binding.members]
  const index = previous ? members.indexOf(previous) : members.length
  if (selected) {
    if (!source?.id) throw new Error('invalidMapping')
    const { ref } = selected
    if (ref.type !== source.type || ref.kind !== member.ref.kind || ref.kind === 'query') throw new Error('invalidMapping')
    members[index] = {
      id: previous?.id ?? randomString(),
      memberId: member.ref.id,
      ...mappingChoice(source, selected, fields),
    }
  } else {
    if (!previous) throw new Error('invalidMapping')
    members.splice(index, 1)
  }
  const { objectType, objectId, businessTypeId, modelRevision, productBindingId, productRevision } = binding
  return { objectType, objectId, businessTypeId, modelRevision, enabled: true, members, productBindingId, productRevision }
}

export async function readMapping(
  http: MappingRequest, target: MappingTarget, type: string, signal: AbortSignal, availableRevision?: number,
) {
  const { subject, source } = target
  const config = { signal }
  const path = endpoint + '/' + [subject.type, subject.id, type].map(encodeURIComponent).join('/')
  const response = await http.get<Binding>(path, undefined, config)
  const binding = response.result
  if (response.status !== 200 || !binding?.enabled || binding.detached || binding.productMappings?.length
    || binding.businessTypeId !== type || binding.objectType !== subject.type || binding.objectId !== subject.id
    || !Array.isArray(binding.members)) throw new Error('unavailable')
  async function model(revision: number) {
    const result = await http.get<ObjectModel>(path + '/values/_model', { modelRevision: revision }, config)
    if (result.status !== 200 || !result.result) throw new Error('unavailable')
    return result.result
  }
  const current = await model(binding.modelRevision)
  // 只有从未配置过成员的空模型可预览新增项。保留应用头，保存时仍使用原修订做并发检查。
  const empty = !current.properties?.length && !current.functions?.length && !current.events?.length && !current.modules?.length
  const preview = empty && availableRevision && availableRevision > binding.modelRevision
    && !binding.inherited && !binding.productBindingId && !binding.members.length && !binding.effectiveMembers?.length
    && !Object.keys(binding.customFields ?? {}).length ? availableRevision : undefined
  const metadata = preview ? await model(preview) : current
  const members = mappingMembers(subject.type, [{ providerId: businessTypePrefix + type, name: type, metadata, identity: false }])
  const sources = members.length && source ? await readMappingSources(http, source, signal) : []
  return { binding, members, sources, preview: members.length ? preview : undefined }
}

export async function readMappingSources(http: MappingRequest, source: ObjectReference, signal: AbortSignal) {
  const providers = await objectCapabilitiesApi({ request: http }).models(source.type, source.id, signal)
  return mappingMembers(source.type, providers.filter(provider =>
    provider.status !== 'unavailable' && !provider.providerId.startsWith(businessTypePrefix),
  )).filter(item => item.ref.kind !== 'property' || item.metadata.expands?.objectSampleAccess === true)
}

/** 一次回显共用名称和设备模型，监测与控制各自保留原关系。 */
export function savedMappingCatalogs(
  http: MappingRequest,
  binding: Binding,
  initial: MappingSourceReference | undefined,
  members: MappingMember[],
  signal: AbortSignal,
) {
  const active = (binding.effectiveMembers ?? binding.members).filter(row => !row.inactive && mappingMemberKind(row.source.kind))
  const api = objectCapabilitiesApi({ request: http })
  const items = active.map(({ source: { objectType: type, objectId: id } }) => ({
    type, id, name: initial?.type === type && initial.id === id ? initial.name : undefined,
  }))
  const names = resolveReferenceNames([{ items, limited: false }], (type, ids) => api.objects(type, ids, signal))
    .then(([resolved]) => new Map(resolved.items.map(item => [objectUsageKey(item), item.name])))
  const models = new Map<string, Promise<MappingMember[]>>()
  if (initial) models.set(objectUsageKey(initial), Promise.resolve(members))

  return async (kind: MappingKind) => {
    const rows = active.filter(row => mappingMemberKind(row.source.kind) === kind)
    const first = rows[0]?.source
    if (!first?.objectId || !first.objectType) return
    const { objectType: type, objectId: id } = first
    const relationId = rows[0].relationId
    if (rows.some(row => row.source.objectId !== id || row.source.objectType !== type || row.relationId !== relationId)) return names
    const key = objectUsageKey({ type, id })
    const name = (await names).get(key)
    if (!name || signal.aborted) return
    const source = { type, id, name, relationId }
    const model = models.get(key) ?? readMappingSources(http, source, signal)
    models.set(key, model)
    return { source, members: await model }
  }
}

export async function saveMapping(http: MappingRequest, revision: number, binding: ReturnType<typeof mappingDraft>) {
  // 保存已包含完整校验。历史应用沿用原模型修订，更新冲突由服务端按应用修订拒绝。
  const saved = await http.put<Binding>(endpoint, { binding, revision })
  if (saved.status !== 200 || saved.result?.revision !== revision + 1) {
    throw Object.assign(new Error('unavailable'), { status: saved.status })
  }
  return saved.result
}

function sameFields(expected: ObjectPropertyMetadata[] = [], actual: ObjectPropertyMetadata[] = []) {
  return expected.length === actual.length && expected.every((field, index) =>
    field.id === actual[index].id && field.valueType?.type === actual[index].valueType?.type)
}

/** 仅去掉明确不相符的候选，完整输入、输出及语义校验由服务端保存时执行。 */
export function matchesMember(member: MappingMember, candidate: MappingMember) {
  if (member.ref.kind !== candidate.ref.kind) return false
  const expected = member.metadata
  const actual = candidate.metadata
  if (member.ref.kind === 'action') {
    return sameFields('inputs' in expected ? expected.inputs : undefined, 'inputs' in actual ? actual.inputs : undefined)
  }
  const left = 'valueType' in expected ? expected.valueType : undefined
  const right = 'valueType' in actual ? actual.valueType : undefined
  if (left?.type !== right?.type || (left?.unit ?? null) !== (right?.unit ?? null)) return false
  if (member.ref.kind !== 'event') return true
  // 和 Things 一致，省略等级表示普通事件。同名的指标投影、原始通知和不同等级不能互换。
  return !!expected.expands?.metricUpdates === !!actual.expands?.metricUpdates
    && (expected.expands?.level ?? 'ordinary') === (actual.expands?.level ?? 'ordinary')
}

export function eventProperties(member: MappingMember) {
  return member.ref.kind === 'event' && 'valueType' in member.metadata && member.metadata.valueType?.type === 'object'
    ? member.metadata.valueType.properties ?? [] : []
}

export function fieldRequirement(field: ObjectPropertyMetadata) {
  const property = field.expands?.required
  const type = field.valueType.expands?.required
  return { property, type, required: property === true || type === true }
}

export function needsEventFields(target: MappingMember, source: MappingMember) {
  if (target.ref.kind !== 'event') return false
  const left = eventProperties(target)
  const right = eventProperties(source)
  return !sameFields(left, right) || left.some((field, i) => {
    // 直接绑定保留声明位置及显式 false，字段映射才按目标字段的实际必填性处理。
    const expected = fieldRequirement(field)
    const actual = fieldRequirement(right[i])
    return (field.valueType?.unit ?? '') !== (right[i].valueType?.unit ?? '')
      || expected.property !== actual.property || expected.type !== actual.type
  })
}

export const memberKey = (member: MappingMember) => objectMemberKey(member.ref)

export type MappingEdit = { source: MappingSourceReference; member: MappingMember; fields?: EventFields } | null

/** 一类对象只提交一个修订。未修改的成员（含当前无权读取的来源）逐项保留。 */
export function batchMappingDraft(binding: Binding, members: MappingMember[], changes: Map<string, MappingEdit>) {
  let draft
  for (const member of members) {
    const change = changes.get(memberKey(member))
    if (change === undefined) continue
    draft = mappingDraft(draft ?? binding, member, change?.source, change?.member, change?.fields)
  }
  return draft
}

/** 候选按来源定位，旧版的空关系与未指定等价。 */
export function sameMappingSource(a?: MappingChoice, b?: MappingChoice) {
  if (!a || !b) return a === b
  const left = a.source
  const right = b.source
  return (a.relationId ?? undefined) === (b.relationId ?? undefined)
    && !!a.inactive === !!b.inactive
    && left.objectType === right.objectType && left.objectId === right.objectId
    && left.providerId === right.providerId && left.memberId === right.memberId
    && (mappingMemberKind(left.kind) ?? left.kind) === (mappingMemberKind(right.kind) ?? right.kind)
}

/** 字段改选也参与撤销和版本冲突比较，字段顺序不影响结果。 */
export function sameMapping(a?: MappingChoice, b?: MappingChoice) {
  const entries = Object.entries(a?.fields ?? {})
  return sameMappingSource(a, b) && entries.length === Object.keys(b?.fields ?? {}).length
    && entries.every(([id, path]) => JSON.stringify(b?.fields?.[id]) === JSON.stringify(path))
}
