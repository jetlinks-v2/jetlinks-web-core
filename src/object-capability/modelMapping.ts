import { randomString } from '@jetlinks-web/utils'
import { isEqual } from 'lodash-es'
import type { Request } from '@jetlinks-web/core'
import type { DataCapabilityRequest } from '../data-capability/types'
import { objectCapabilitiesApi } from './api'
import { resolveReferenceNames } from './references'
import { objectUsageKey } from './usages'
import { businessTypePrefix, businessTypeProvider, fieldRequirement, mappingMemberKind, objectMemberKey, objectMembers, type ModelMemberRef } from './metadata'
import type { ObjectEventMetadata, ObjectMember, ObjectModel, ObjectPropertyMetadata, ObjectProviderModel, ObjectReference, ObjectValueType } from './types'

export const mappingKinds = ['property', 'event', 'action'] as const
export type MappingKind = typeof mappingKinds[number]
export type MappingMember = Pick<ObjectMember, 'name' | 'sourceName'> & {
  ref: ModelMemberRef
  metadata: ObjectMember['metadata'] | ObjectEventMetadata
}

export type MappingSource = { objectType: string; objectId: string; providerId: string; memberId: string; kind: string }
export type EventFields = Record<string, string[]>
type MappingChoice = {
  source: MappingSource; relationId?: string; mappingOnly?: boolean; inactive?: boolean
  fields?: EventFields; fixedInputs?: Record<string, unknown>
}
export type Mapping = MappingChoice & { id: string; memberId: string }
export type MappingSourceReference = ObjectReference & { relationId?: string; mappingKinds?: readonly string[]; mappingOnly?: boolean }
export type TemplateMapping = { id: string; memberId: string; source: Omit<MappingSource, 'objectId'>; fixedInputs?: Record<string, unknown> }
export type SourceLink = { objectType: string; objectId: string; relationId: string; mappingOnly?: boolean; templateBindingId: string; templateRevision: number }
export type Binding = {
  id?: string; templateOnly?: boolean; sourceLinks?: SourceLink[]
  objectType: string; objectId: string; businessTypeId: string; modelRevision: number; revision: number
  enabled: boolean; detached?: boolean; inherited?: boolean
  members: Mapping[]; effectiveMembers?: Mapping[]; productBindingId?: string; productRevision?: number
  productMappings?: TemplateMapping[]; customFields?: Record<string, unknown>
}
export type MappingTarget = { subject: ObjectReference; source?: MappingSourceReference; location?: string }
export type MappingRequest = DataCapabilityRequest & Pick<Request, 'put'>
export type MappingType = { id: string; name: string; revision?: number }

const endpoint = '/relation/type-bindings'

export function mappingMembers(type: string, providers: ObjectProviderModel[]): MappingMember[] {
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
export function targetMatch(row: { memberId: string; source: { kind: string } }, target: MappingMember) {
  return row.memberId === target.ref.id && mappingMemberKind(row.source.kind) === target.ref.kind
}

export function mappedMember(rows: Mapping[] | undefined, member: MappingMember) {
  return rows?.find(row => targetMatch(row, member))
}

export function templateTargets(model: ObjectModel, subjectType: string, businessTypeId: string) {
  return mappingMembers(subjectType, [businessTypeProvider(businessTypeId, model)])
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
  fixedInputs?: Record<string, unknown>,
) {
  const previous = mappedMember(binding.members, member)
  const members = [...binding.members]
  const index = previous ? members.indexOf(previous) : members.length
  if (selected) {
    if (!source?.id) throw new Error('invalidMapping')
    const { ref } = selected
    if (ref.type !== source.type || ref.kind !== member.ref.kind || ref.kind === 'query') throw new Error('invalidMapping')
    // 同一对象、同一用途下改选字段，沿用原有的关系依赖。
    const mappingOnly = previous && previous.relationId === source.relationId &&
      previous.source.objectType === source.type && previous.source.objectId === source.id
      ? previous.mappingOnly : source.mappingOnly
    members[index] = {
      id: previous?.id ?? randomString(),
      memberId: member.ref.id,
      ...mappingChoice(source, selected, fields),
      ...(source.relationId && mappingOnly !== undefined ? { mappingOnly } : {}),
      ...(fixedInputs && Object.keys(fixedInputs).length ? { fixedInputs } : {}),
    }
  } else {
    if (!previous) throw new Error('invalidMapping')
    members.splice(index, 1)
  }
  const { objectType, objectId, businessTypeId, modelRevision, productBindingId, productRevision } = binding
  return { objectType, objectId, businessTypeId, modelRevision, enabled: true, members, productBindingId, productRevision,
    ...(binding.sourceLinks && { sourceLinks: binding.sourceLinks }) }
}

export async function readMappingModel(http: MappingRequest, path: string, modelRevision: number, signal: AbortSignal) {
  const result = await http.get<ObjectModel>(path + '/values/_model', { modelRevision }, { signal })
  if (result.status !== 200 || !result.result) throw new Error('unavailable')
  return result.result
}

type ActiveSources = {
  modelRevision: number
  members: { memberId: string; source: Pick<MappingSource, 'kind' | 'objectType' | 'objectId'> }[]
}

/** 展示使用运行时核验过的来源，编辑仍读取包含待修配置的原应用。 */
export async function readActiveSources(http: MappingRequest, subject: ObjectReference, type: string, signal: AbortSignal) {
  const path = endpoint + '/' + [subject.type, subject.id, type].map(encodeURIComponent).join('/')
  const { status, result } = await http.get<ActiveSources>(path + '/_active-sources', undefined, { signal, hiddenError: true })
  if (status === 204 || (status === 200 && result == null)) return []
  if (status !== 200 || !Array.isArray(result?.members) || !Number.isSafeInteger(result.modelRevision) || result.modelRevision < 1) {
    throw new Error('unavailable')
  }
  if (!result.members.length) return []
  signal.throwIfAborted()
  const model = await readMappingModel(http, path, result.modelRevision, signal)
  return templateTargets(model, subject.type, type).flatMap(member => {
    const row = result.members.find(item => targetMatch(item, member))
    return row ? [{ member, source: row.source }] : []
  })
}

export async function readMapping(
  http: MappingRequest, target: MappingTarget, type: string, signal: AbortSignal, availableRevision?: number,
) {
  const { subject, source } = target
  const path = endpoint + '/' + [subject.type, subject.id, type].map(encodeURIComponent).join('/')
  const response = await http.get<Binding>(path, undefined, { signal })
  const binding = response.result
  if (response.status !== 200 || !binding?.enabled || binding.detached || binding.productMappings?.length
    || binding.businessTypeId !== type || binding.objectType !== subject.type || binding.objectId !== subject.id
    || !Array.isArray(binding.members)) throw new Error('unavailable')
  const current = await readMappingModel(http, path, binding.modelRevision, signal)
  // 只有从未配置过成员的空模型可预览新增项。保留应用头，保存时仍使用原修订做并发检查。
  const empty = !current.properties?.length && !current.functions?.length && !current.events?.length && !current.modules?.length
  const preview = empty && availableRevision && availableRevision > binding.modelRevision
    && !binding.inherited && !binding.productBindingId && !binding.sourceLinks?.length
    && !binding.members.length && !binding.effectiveMembers?.length
    && !Object.keys(binding.customFields ?? {}).length ? availableRevision : undefined
  const metadata = preview ? await readMappingModel(http, path, preview, signal) : current
  const members = templateTargets(metadata, subject.type, type)
  const sources = members.length && source ? await readMappingSources(http, source, signal) : []
  return { binding, members, sources, preview: members.length ? preview : undefined }
}

export async function readMappingCatalog(http: MappingRequest, source: ObjectReference, signal: AbortSignal) {
  const providers = (await objectCapabilitiesApi({ request: http }).models(source.type, source.id, signal))
    .filter(provider => !provider.providerId.startsWith(businessTypePrefix))
  const choices = mappingMembers(source.type, providers.filter(provider => provider.status !== 'unavailable'))
    .filter(item => item.ref.kind !== 'property' || item.metadata.expands?.objectSampleAccess === true)
  return { choices, incomplete: providers.some(provider => provider.status === 'unavailable') }
}

export async function readMappingSources(http: MappingRequest, source: ObjectReference, signal: AbortSignal) {
  return (await readMappingCatalog(http, source, signal)).choices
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
    const source = { type, id, name, relationId, ...(rows.some(row => row.mappingOnly) && { mappingOnly: true }) }
    const model = models.get(key) ?? readMappingSources(http, source, signal)
    models.set(key, model)
    return { source, members: await model }
  }
}

export async function saveMapping(http: MappingRequest, revision: number, binding: Omit<Binding, 'revision'>, options?: { bindSources: boolean }) {
  // 保存已包含完整校验。历史应用沿用原模型修订，更新冲突由服务端按应用修订拒绝。
  const saved = await http.put<Binding>(endpoint, { binding, revision, ...options })
  if (saved.status !== 200 || saved.result?.revision !== revision + 1) {
    throw Object.assign(new Error('unavailable'), { status: saved.status })
  }
  return saved.result
}

export function sameFields(expected: ObjectPropertyMetadata[] = [], actual: ObjectPropertyMetadata[] = []) {
  return expected.length === actual.length && expected.every((field, index) =>
    field.id === actual[index].id && field.valueType?.type === actual[index].valueType?.type)
}

export function widensNumber(target: string, source: string) {
  return (target === 'long' && source === 'int') || (target === 'double' && (source === 'int' || source === 'float'))
}

function readingAccess(expands: Record<string, unknown> | undefined, target: boolean) {
  if (expands?.writable === true) return false
  const access = expands?.accessMode
  if (access == null) return target ? expands?.readOnly === true : expands?.readOnly !== false
  const modes = Array.isArray(access) ? access : [access]
  return modes.length > 0 && modes.every(mode => ['read', 'report', 'r', 'u', 'ru'].includes(mode))
}

// 仅新增明确只读的候选，不换算单位也不舍入来源读数。
function numericReading(target: ObjectValueType, source: ObjectValueType,
                        expected?: Record<string, unknown>, actual?: Record<string, unknown>) {
  const { type: to, scale: limit, round = 'HALF_UP', ...limits } = target
  const { type: from, scale, round: rounding = 'HALF_UP', ...bounds } = source
  if (to === from) {
    if (to === 'int' || to === 'long' || (limit ?? null) === (scale ?? null)) return true
  } else if (!widensNumber(to, from)) return false
  const digits = scale ?? (from === 'int' || from === 'long' ? 0 : undefined)
  if (digits != null && (typeof digits !== 'number' || !Number.isInteger(digits) || digits < 0)) return false
  if (limit != null && (typeof limit !== 'number' || !Number.isInteger(limit) || digits == null || digits > limit)) return false
  return readingAccess(expected, true) && readingAccess(actual, false) &&
    expected?.numericRepresentation === actual?.numericRepresentation && round === rounding && isEqual(limits, bounds)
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
  if ((left?.unit ?? null) !== (right?.unit ?? null)) return false
  if (member.ref.kind === 'property' && left && right && ['int', 'long', 'float', 'double'].includes(left.type)) {
    return numericReading(left, right, expected.expands, actual.expands)
  }
  if (left?.type !== right?.type) return false
  if (member.ref.kind !== 'event') return true
  // 和 Things 一致，省略等级表示普通事件。同名的指标投影、原始通知和不同等级不能互换。
  return !!expected.expands?.metricUpdates === !!actual.expands?.metricUpdates
    && (expected.expands?.level ?? 'ordinary') === (actual.expands?.level ?? 'ordinary')
}

export function eventProperties(member: MappingMember) {
  return member.ref.kind === 'event' && 'valueType' in member.metadata && member.metadata.valueType?.type === 'object'
    ? member.metadata.valueType.properties ?? [] : []
}

export { fieldRequirement }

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

/** 事件投影和功能固定参数参与覆盖、控制确认与版本冲突比较，键顺序不影响结果。 */
export function sameMapping(a?: MappingChoice, b?: MappingChoice) {
  return sameMappingSource(a, b) && isEqual(a?.fields ?? {}, b?.fields ?? {}) && isEqual(a?.fixedInputs ?? {}, b?.fixedInputs ?? {})
}
