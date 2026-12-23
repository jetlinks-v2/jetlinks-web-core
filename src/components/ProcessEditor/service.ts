import { selectionTargetType } from '@jetlinks-web-core/components/RelationSelector/path'
import { sourceScalarType } from '@jetlinks-web-core/data-capability/sourceSchema'
import type { ObjectProviderModel } from '@jetlinks-web-core/object-capability/types'
import { objectCapabilitiesApi } from '@jetlinks-web-core/object-capability/api'
import { inputField, matchesOperation, operationOptions, type Option } from './catalog'
import { SUBJECT, targetSpec, type Reading, type Operation, type OperationTarget } from './sequence'

export async function loadTargetTypes(signal: AbortSignal) {
  const types = await objectCapabilitiesApi({}).types(signal)
  return types.filter(item => item.expands?.catalogVisible !== false && (item.i18nName || item.name))
    .map(item => ({ value: item.id, label: item.i18nName || item.name }))
}

export type TriggerObject = Omit<OperationTarget, 'id' | 'related'> & { id?: string }

// 同一对象共用模型请求，旧步骤的兼容资格不能传递给同目标的新步骤。
const targetKey = ({ target, legacyAutomation }: Operation) =>
  JSON.stringify([targetSpec(target), target.subjectKey, target.subjectTypeKey, legacyAutomation])

class UnresolvedRelation extends Error {}

/** 预览只读当前可见的唯一终点，执行配置始终保留原起点和关系路径。 */
async function resolveTarget(target: OperationTarget, subject?: TriggerObject, signal?: AbortSignal) {
  const api = objectCapabilitiesApi({})
  const dynamic = target.id === SUBJECT
  if (dynamic && (target.type !== subject?.type || target.subjectKey !== subject?.subjectKey)) return
  let id = dynamic ? subject?.id : target.id
  const type = target.related === undefined ? target.type : selectionTargetType(target.related)
  if (!type) throw new Error('Invalid relation path')
  if (target.related) {
    if (id) {
      const result = await api.resolve({ ...targetSpec(target), objectId: id }, signal, 2)
      if (result.limited || result.objects.length !== 1 || result.objects[0].type !== type || !result.objects[0].id)
        throw new UnresolvedRelation('Expected one accessible target')
      id = result.objects[0].id
    }
  }
  return { type, id }
}

/** 只在一次校验内共享请求。属性和动作保留各自的成员约束。 */
export function targetReader(subject?: TriggerObject, signal?: AbortSignal) {
  const read = async (target: OperationTarget) => {
    const selected = await resolveTarget(target, subject, signal)
    return selected ? objectCapabilitiesApi({}).models(selected.type, selected.id, signal) : []
  }
  const requests = new Map<string, ReturnType<typeof read>>()
  const models = (target: OperationTarget) => {
    const key = JSON.stringify([targetSpec(target), target.subjectKey])
    const existing = requests.get(key)
    if (existing) return existing
    const pending = read(target)
    requests.set(key, pending)
    return pending
  }
  return {
    async actions(target: OperationTarget, legacy = false) {
      if (target.id === SUBJECT && target.subjectTypeKey !== subject?.subjectTypeKey) return []
      return operationOptions(await models(target), legacy)
    },
    async properties(target: OperationTarget, includeMetadata = false) {
      return propertyOptions(target, await models(target), includeMetadata)
    },
  }
}

function propertyOptions(target: OperationTarget, models: ObjectProviderModel[], includeMetadata: boolean) {
  return models.flatMap(model => model.status === 'unavailable' ? [] : (model.metadata.properties || []).flatMap(property => {
    const access = property.expands?.dataAccess
    if (property.expands?.objectSampleAccess !== true && (!access || typeof access !== 'object'
      || Array.isArray(access) || !Object.keys(access).length)) return []
    const valueType = sourceScalarType(property.valueType)
    if (!valueType || !model.providerId || !property.id) return []
    return [{ ...(includeMetadata && { metadata: inputField(property) }), object: targetSpec(target), memberProvider: model.providerId, property: property.id, valueType,
      label: property.name || property.id, unit: property.valueType.unit, rootName: target.name,
      ...(target.relationNames?.length && { relationNames: target.relationNames }),
      ...(target.id === SUBJECT && target.subjectKey ? { subjectKey: target.subjectKey } : {}) }]
  }))
}

/** 操作排序和参数不影响目标的能力目录。 */
export function targetSetKey(steps: Operation[]) {
  return JSON.stringify([...new Set(steps.map(targetKey))].sort())
}

export async function loadCatalogs(steps: Operation[], read = targetReader()) {
  const targets = new Map(steps.map(step => [targetKey(step), step]))
  return new Map(await Promise.all([...targets].map(async ([key, step]) => {
    try {
      return [key, await read.actions(step.target, step.legacyAutomation)] as const
    } catch (error) {
      // 无唯一终点时该路径没有可执行动作。目录请求失败仍交由宿主重试。
      if (error instanceof UnresolvedRelation) return [key, [] as Option[]] as const
      throw error
    }
  })))
}

export function groupIssue(steps: Operation[], catalogs: Map<string, Option[]>, reading: Reading | undefined, reliable: boolean) {
  for (const [index, step] of steps.entries()) {
    const options = catalogs.get(targetKey(step)) || []
    const option = options.find(item => item.provider === step.provider && item.capability === step.capability)
    const reason = !options.length && step.target.related ? 'checkRelation'
      : !option ? 'unavailableStep'
      : !matchesOperation(step, [option], reading) ? 'changedInput'
      : reliable && option.invalidLookup ? 'invalidLookup'
      : reliable && !option.reliable ? 'noRecovery' : undefined
    if (reason) return { reason, index: index + 1, name: step.name }
  }
}

export function matchesGroup(steps: Operation[], catalogs: Map<string, Option[]>, reading: Reading | undefined, reliable: boolean) {
  return !groupIssue(steps, catalogs, reading, reliable)
}
