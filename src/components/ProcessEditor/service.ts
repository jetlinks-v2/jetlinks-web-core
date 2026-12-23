import type { ObjectCandidate } from '../../types/relation'
import { OBJECT_SELECTION_MAX_STEPS, selectionTargetType } from '@jetlinks-web-core/components/RelationSelector/path'
import { sourceScalarType } from '@jetlinks-web-core/data-capability/sourceSchema'
import type { ObjectProviderModel } from '@jetlinks-web-core/object-capability/types'
import { objectCapabilitiesApi } from '@jetlinks-web-core/object-capability/api'
import { resolveReferenceNames } from '../../object-capability/references'
import { isEqual } from 'lodash-es'
import { inputField, matchesValue, matchesOperation, operationOptions, type Option } from './catalog'
import { SUBJECT, targetSpec, type Reading, type Operation, type OperationTarget, type Control } from './sequence'

/** 从可用终点反向标记起点。每层只接纳上一层可达的类型，环路不会扩大可选范围。 */
export function targetScope(types: ObjectCandidate[], purpose: 'action' | 'reading') {
  const scope = new Map<string, ObjectCandidate & { distance: number; rootOnly?: boolean }>()
  for (const type of types) {
    const available = purpose === 'action' ? type.automatable || type.instanceActions : type.readings
    if (available) scope.set(type.id, { ...type, distance: 0 })
  }
  for (let distance = 1; distance <= OBJECT_SELECTION_MAX_STEPS; distance++) {
    const before = scope.size
    for (const type of types) {
      if (!scope.has(type.id) && type.relations.some(edge => scope.get(edge.targetType)?.distance === distance - 1)) {
        scope.set(type.id, { ...type, distance })
      }
    }
    if (scope.size === before) break
  }
  // 关联读数必须在类型上声明。仅实例提供的读数可以用于固定对象，不能让上游路径变为可选。
  if (purpose === 'reading') {
    for (const type of types) {
      if (type.instanceReadings && !type.readings) {
        scope.set(type.id, { ...type, distance: scope.get(type.id)?.distance ?? Infinity, rootOnly: true })
      }
    }
  }
  return scope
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
  const typeModels = new Map<string, ReturnType<typeof read>>()
  return {
    async references(steps: Operation[]) {
      // 只用保存的类型和标识重新查询。展示名不是目标仍然可见的凭据。
      const values = steps.map(step => ({ limited: false, items: step.args.flatMap(arg =>
        arg.referenceType && typeof arg.value === 'string' ? [{ type: arg.referenceType, id: arg.value }] : []) }))
      const api = objectCapabilitiesApi({})
      const resolved = await resolveReferenceNames(values, (type, ids) => api.objects(type, ids, signal))
      return resolved.findIndex(value => value.items.some(item => item.unavailable))
    },
    async conditions(target: OperationTarget) {
      if (target.id === SUBJECT && target.subjectTypeKey !== subject?.subjectTypeKey) return []
      let available: ObjectProviderModel[]
      try { available = await models(target) }
      catch (error) {
        if (error instanceof UnresolvedRelation) return []
        throw error
      }
      const fields = propertyOptions(target, available, true)
      // 关联来源先按终点类型描述，执行时再读取实例。仅实例私有的属性不能用作关联来源。
      if (target.related && fields.length) {
        const type = selectionTargetType(target.related)!
        if (!typeModels.has(type)) typeModels.set(type, objectCapabilitiesApi({}).models(type, undefined, signal))
        const declared = propertyOptions(target, await typeModels.get(type)!, false)
        return fields.filter(field => declared.some(item => item.memberProvider === field.memberProvider
          && item.property === field.property && item.valueType === field.valueType && item.unit === field.unit))
      }
      return fields
    },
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
    return [{ ...(includeMetadata && { metadata: inputField(property), providerName: model.name !== model.providerId ? model.name : undefined }),
      object: targetSpec(target), memberProvider: model.providerId, property: property.id, valueType,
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

export type ConditionField = Awaited<ReturnType<ReturnType<typeof targetReader>['conditions']>>[number]

function declaration(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// 订阅由提供方声明。metricUpdates 由服务端按属性加载，dataAccess.updates 随来源传递。
export function observation(field: ConditionField) {
  const expands = field.metadata?.expands
  const access = expands?.dataAccess
  const updates = !field.object.related && declaration(access) && declaration(access.updates) ? access.updates : undefined
  return { updates, live: !field.object.related && (!!updates || declaration(expands?.metricUpdates)) }
}

export function matchesCondition(step: Control, fields: ConditionField[]) {
  const field = fields.find(item => item.memberProvider === step.provider && item.property === step.property)
  if (!field || field.valueType !== step.type || (field.unit || '') !== (step.unit || '')) return false
  const { updates, live } = observation(field)
  return isEqual(step.updates, updates) && (step.kind !== 'wait' || !step.fresh || live)
    && !!field.metadata && matchesValue(step.value, field.metadata)
}
