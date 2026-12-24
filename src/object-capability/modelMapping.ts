import { randomString } from '@jetlinks-web/utils'
import type { Request } from '@jetlinks-web/core'
import type { DataCapabilityRequest } from '../data-capability/types'
import { objectCapabilitiesApi } from './api'
import { objectCapabilityId, objectMembers } from './metadata'
import type { ObjectMember, ObjectModel, ObjectReference } from './types'

type MappingSource = { objectType: string; objectId: string; providerId: string; memberId: string; kind: string }
type Mapping = { id: string; memberId: string; source: MappingSource }
type Binding = {
  objectType: string; objectId: string; businessTypeId: string; modelRevision: number; revision: number
  enabled: boolean; detached?: boolean; inherited?: boolean
  members: Mapping[]; effectiveMembers?: Mapping[]; productBindingId?: string; productRevision?: number
  productMappings?: unknown[]
}
export type MappingTarget = { subject: ObjectReference; source?: ObjectReference }
export type MappingRequest = DataCapabilityRequest & Pick<Request, 'put'>
export type MappingType = { id: string; name: string }

const endpoint = '/relation/type-bindings'
// 对应 ObjectTypeBinding.businessTypeKey，类型投影仅作目标，不能递归充当映射来源。
const businessTypePrefix = 'business-type:'
const properties = new Set(['property', 'deviceProperty', 'metricOutput'])
const actions = new Set(['action', 'deviceFunction'])

/** 同名属性和动作属于不同命名空间。保留旧映射 ID、其他成员以及已确认的模板修订。 */
export function mappedMember(rows: Mapping[] | undefined, member: ObjectMember) {
  if (member.ref.kind === 'query') return
  const kinds = member.ref.kind === 'property' ? properties : actions
  return rows?.find(row => row.memberId === member.ref.id && kinds.has(row.source.kind))
}

export function mappingDraft(binding: Binding, member: ObjectMember, source?: ObjectReference, selected?: ObjectMember) {
  const previous = mappedMember(binding.members, member)
  const members = [...binding.members]
  const index = previous ? members.indexOf(previous) : members.length
  if (selected) {
    if (!source?.id) throw new Error('invalidMapping')
    const { ref } = selected
    if (ref.type !== source.type || ref.kind !== member.ref.kind || ref.kind === 'query') throw new Error('invalidMapping')
    members[index] = {
      id: previous?.id ?? randomString(), memberId: member.ref.id,
      source: { objectType: ref.type, objectId: source.id, providerId: ref.providerId, kind: ref.kind, memberId: ref.id },
    }
  } else {
    if (!previous) throw new Error('invalidMapping')
    members.splice(index, 1)
  }
  const { objectType, objectId, businessTypeId, modelRevision, productBindingId, productRevision } = binding
  return { objectType, objectId, businessTypeId, modelRevision, enabled: true, members, productBindingId, productRevision }
}

export async function readMapping(http: MappingRequest, target: MappingTarget, type: string, signal: AbortSignal) {
  const { subject, source } = target
  const config = { signal }
  const path = endpoint + '/' + [subject.type, subject.id, type].map(encodeURIComponent).join('/')
  const response = await http.get<Binding>(path, undefined, config)
  const binding = response.result
  if (response.status !== 200 || !binding?.enabled || binding.detached || binding.productMappings?.length
    || binding.businessTypeId !== type || binding.objectType !== subject.type || binding.objectId !== subject.id
    || !Array.isArray(binding.members)) throw new Error('unavailable')
  const api = objectCapabilitiesApi({ request: http })
  const [model, providers] = await Promise.all([
    http.get<ObjectModel>(path + '/values/_model', { modelRevision: binding.modelRevision }, config),
    source ? api.models(source.type, source.id, signal) : [],
  ])
  if (model.status !== 200 || !model.result) throw new Error('unavailable')
  const members = objectMembers(subject.type, [{ providerId: businessTypePrefix + type, name: type, metadata: model.result, identity: false }])
    .filter(item => item.ref.kind !== 'query')
  const sources = source ? objectMembers(source.type, providers.filter(provider =>
    provider.status !== 'unavailable' && !provider.providerId.startsWith(businessTypePrefix),
  )).filter(item => item.ref.kind === 'action'
    || (item.ref.kind === 'property' && item.metadata.expands?.objectSampleAccess === true)) : []
  return { binding, members, sources }
}

export async function saveMapping(http: MappingRequest, revision: number, binding: ReturnType<typeof mappingDraft>) {
  // 历史模型只能继续原应用，预览和提交必须核对同一个应用修订。
  const preview = await http.post(endpoint + '/_preview', { ...binding, revision })
  if (preview.status !== 200 && preview.status !== 204) throw new Error('invalidMapping')
  const saved = await http.put<Binding>(endpoint, { binding, revision })
  if (saved.status !== 200 || saved.result?.revision !== revision + 1) throw new Error('unavailable')
  return saved.result
}

/** 仅去掉明确不相符的候选，完整输入、输出及语义校验由服务端预览负责。 */
export function matchesMember(member: ObjectMember, candidate: ObjectMember) {
  if (member.ref.kind !== candidate.ref.kind) return false
  const expected = member.metadata
  const actual = candidate.metadata
  if ('valueType' in expected && 'valueType' in actual) {
    return expected.valueType?.type === actual.valueType?.type && (expected.valueType?.unit ?? null) === (actual.valueType?.unit ?? null)
  }
  if ('valueType' in expected || 'valueType' in actual) return false
  const inputs = actual.inputs ?? []
  return (expected.inputs?.length ?? 0) === inputs.length && inputs.every((input, index) =>
    input.id === expected.inputs?.[index]?.id && input.valueType?.type === expected.inputs?.[index]?.valueType?.type)
}

export const memberKey = (member: ObjectMember) => objectCapabilityId(member.ref)
