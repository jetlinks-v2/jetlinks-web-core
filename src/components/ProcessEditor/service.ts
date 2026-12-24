import type { ObjectCandidate } from '../../types/relation'
import { OBJECT_SELECTION_MAX_STEPS, relationSteps, findRelation, relationLabel, selectionTargetType } from '@jetlinks-web-core/components/RelationSelector/path'
import { sourceScalarType } from '@jetlinks-web-core/data-capability/sourceSchema'
import type { ObjectProviderModel } from '@jetlinks-web-core/object-capability/types'
import { objectCapabilitiesApi } from '@jetlinks-web-core/object-capability/api'
import { currentReference, resolveReferenceNames } from '../../object-capability/references'
import { isEqual } from 'lodash-es'
import { comparisonOperators, requiredInput, scalarLabel, inputField, matchesValue, matchesOperation, operationOptions, type Option } from './catalog'
import { SUBJECT, subjectKey, targetSpec, type Reading, type Operation, type OperationTarget, type Control, type Step } from './sequence'

export type TargetPurpose = 'action' | 'current' | 'reading'

/** 从可用终点反向标记起点。每层只接纳上一层可达的类型，环路不会扩大可选范围。 */
export function targetScope(types: ObjectCandidate[], purpose: TargetPurpose, goal?: string) {
  const scope = new Map<string, ObjectCandidate & { distance: number; rootOnly?: boolean }>()
  for (const type of types) {
    const available = purpose === 'action' ? type.automatable || type.instanceActions
      : type.readings || (purpose === 'current' && type.instanceReadings)
    if (available && (!goal || goal === type.id)) scope.set(type.id, { ...type, distance: 0 })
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
  if (purpose === 'reading' && !goal) {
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
const targetKey = ({ target, legacyAutomation, provider, capability }: Operation) =>
  JSON.stringify([targetSpec(target), subjectKey(target), target.subjectTypeKey, legacyAutomation, provider, capability])

/** Only offer destinations reachable from this root in the authorized, directed catalog. */
export function reachableTargets(root: string, scope: ReturnType<typeof targetScope>) {
  const seen = new Set([root])
  const result = new Set<string>()
  let level = [root]
  for (let depth = 0; level.length && depth < OBJECT_SELECTION_MAX_STEPS; depth++) {
    const next: string[] = []
    for (const type of level) {
      for (const { targetType } of scope.get(type)?.relations || []) {
        if (scope.get(targetType)?.distance === 0) result.add(targetType)
        if (!seen.has(targetType)) { seen.add(targetType); next.push(targetType) }
      }
    }
    level = next
  }
  return result
}

class UnresolvedRelation extends Error {}

/** 预览只读当前可见的唯一终点，执行配置始终保留原起点和关系路径。 */
async function resolveTarget(target: OperationTarget, path: (target: OperationTarget) => Promise<string[] | undefined>, subject?: TriggerObject, signal?: AbortSignal) {
  const api = objectCapabilitiesApi({})
  const dynamic = target.id === SUBJECT
  if (dynamic && (target.type !== subject?.type || subjectKey(target) !== subjectKey(subject))) return
  let id = dynamic ? subject?.id : target.id
  const type = target.related === undefined ? target.type : selectionTargetType(target.related)
  if (!type) throw new Error('Invalid relation path')
  if (target.related) {
    // 已知对象由受权解析接口验证整条路径。动态对象保存时也须核对有向声明。
    if (!id && !await path(target)) throw new UnresolvedRelation('Unavailable path')
    if (id) {
      const result = await api.resolve({ ...targetSpec(target), objectId: id }, signal, 2)
      if (result.limited || result.objects.length !== 1 || result.objects[0].type !== type || !result.objects[0].id)
        throw new UnresolvedRelation('Expected one accessible target')
      return result.objects[0]
    }
  }
  return { type, id }
}

/** 只在一次校验内共享请求。属性和动作保留各自的成员约束。 */
export function targetReader(subject?: TriggerObject, signal?: AbortSignal) {
  const api = objectCapabilitiesApi({})
  let graph: Promise<Map<string, ObjectCandidate>> | undefined
  async function path(target: OperationTarget) {
    if (!target.related) return
    graph ??= api.candidates(signal).then(types => new Map(types.map(type => [type.id, type])))
    const types = await graph, labels: string[] = []
    let from = target.type
    for (const step of relationSteps(targetSpec(target))) {
      const edge = findRelation(types.get(from)?.relations, step)
      const to = types.get(step.objectType)
      if (!edge || !to) return
      labels.push(relationLabel(edge, to.i18nName || to.name))
      from = step.objectType
    }
    return labels
  }
  const targets = new Map<string, ReturnType<typeof resolveTarget>>()
  function selected(target: OperationTarget) {
    const key = JSON.stringify([targetSpec(target), subjectKey(target), target.subjectTypeKey])
    if (!targets.has(key)) targets.set(key, resolveTarget(target, path, subject, signal))
    return targets.get(key)!
  }
  const requests = new Map<string, Promise<ObjectProviderModel[]>>()
  function load(type: string, id?: string) {
    const key = JSON.stringify([type, id])
    if (!requests.has(key)) requests.set(key, api.models(type, id, signal))
    return requests.get(key)!
  }
  async function models(target: OperationTarget) {
    const object = await selected(target)
    return object ? load(object.type, object.id) : []
  }
  // 当前关联属于动作的实际终点。既不从字段名猜测，也不把选择结果写回原始元数据。
  async function bind(option: Option, target: OperationTarget): Promise<Option | undefined> {
    const fields: Option['fields'] = []
    for (const field of option.fields) {
      const choices: typeof field.choices = []
      for (const input of field.choices) {
        const ref = input.expands?.reference
        if (!ref?.matchCurrent) { choices.push(input); continue }
        const current = await currentReference(api, await selected(target), ref, signal)
        if (current === undefined) return
        if (current) choices.push({ ...input, current })
        else if (requiredInput(input)) {
          choices.length = 0
          break
        }
      }
      if (choices.length) fields.push({ ...field, choices, required: field.required || (!field.nested && !!choices[0].current) })
      else if (field.required) return
    }
    return { ...option, fields }
  }
  async function properties(target: OperationTarget, includeMetadata = false) {
    try { return propertyOptions(target, await models(target), includeMetadata) }
    catch (error) {
      if (error instanceof UnresolvedRelation) return []
      throw error
    }
  }
  return {
    path, bind, selected,
    // 展示只按来源和成员标识投影本次语言，不重写模板或枚举原值。
    async present(step: Step): Promise<Step> {
      const [available, names] = await Promise.all([models(step.target), path(step.target)])
      const target = names ? { ...step.target, relationNames: names } : step.target
      if ('kind' in step) {
        const field = propertyOptions(target, available, true)
          .find(field => field.memberProvider === step.provider && field.property === step.property)
        return { ...step, target, name: field?.label || step.name,
          valueLabel: field?.metadata && scalarLabel(field.metadata.valueType, step.value) || step.valueLabel }
      }
      const option = operationOptions(available, step.legacyAutomation)
        .find(item => item.provider === step.provider && item.capability === step.capability)
      return localizedOperation(step, option, target)
    },
    async references(steps: Operation[]) {
      // 只用保存的类型和标识重新查询。展示名不是目标仍然可见的凭据。
      const values = steps.map(step => ({ limited: false, items: step.args.flatMap(arg =>
        arg.referenceType && typeof arg.value === 'string' ? [{ type: arg.referenceType, id: arg.value }] : []) }))
      const resolved = await resolveReferenceNames(values, (type, ids) => api.objects(type, ids, signal))
      return resolved.findIndex(value => value.items.some(item => item.unavailable))
    },
    async conditions(target: OperationTarget) {
      if (target.id === SUBJECT && target.subjectTypeKey !== subject?.subjectTypeKey) return []
      const fields = await properties(target, true)
      // 关联来源先按终点类型描述，执行时再读取实例。仅实例私有的属性不能用作关联来源。
      if (target.related && fields.length) {
        const type = selectionTargetType(target.related)!
        const declared = propertyOptions(target, await load(type), false)
        return fields.filter(field => declared.some(item => item.memberProvider === field.memberProvider
          && item.property === field.property && item.valueType === field.valueType && item.unit === field.unit))
      }
      return fields
    },
    async actions(target: OperationTarget, legacy = false) {
      if (target.id === SUBJECT && target.subjectTypeKey !== subject?.subjectTypeKey) return []
      return operationOptions(await models(target), legacy)
    },
    properties,
  }
}

export function localizedOperation(step: Operation, option?: Option, target = step.target): Operation {
  return { ...step, target, name: option?.name || step.name, args: step.args.map(arg => {
    const field = option?.fields.find(item => item.key === arg.path[0])?.choices.find(input => input.id === arg.path.at(-1))
    if (!field) return arg
    return { ...arg, name: field.name || arg.name, valueLabel: scalarLabel(field.valueType, arg.value) || arg.valueLabel }
  }) }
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

export function hasCurrentReference(option: Option) {
  return option.fields.some(field => field.choices.some(input => input.expands?.reference?.matchCurrent))
}

/** 调序和改值不影响目录，切换动作需要重新核对该动作的引用。 */
export function targetSetKey(steps: Operation[]) {
  return JSON.stringify([...new Set(steps.map(targetKey))].sort())
}

export async function loadCatalogs(steps: Operation[], read = targetReader()) {
  const targets = new Map(steps.map(step => [targetKey(step), step]))
  return new Map(await Promise.all([...targets].map(async ([key, step]) => {
    try {
      const options = await read.actions(step.target, step.legacyAutomation)
      const match = options.find(item => item.provider === step.provider && item.capability === step.capability)
      if (!match || !hasCurrentReference(match)) return [key, options] as const
      const bound = await read.bind(match, step.target)
      return [key, bound ? [bound] : [] as Option[]] as const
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
    && !!field.metadata && comparisonOperators(field.metadata).includes(step.operator) && matchesValue(step.value, field.metadata)
}
