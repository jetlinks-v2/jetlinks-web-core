import type { RelationInfo, RelationSelectorOrigin, RelationStep, VariableObjectSpec } from './types'

/** ObjectSelectionSpec.MAX_STEPS。仅约束使用有界对象选择的调用方。 */
export const OBJECT_SELECTION_MAX_STEPS = 4

/** 同时供已保存配置的解码和预览使用，拒绝空段、损坏的方向与超限路径。 */
export function selectionTargetType(related: unknown): string | undefined {
  let target: string | undefined
  for (let step = related, depth = 0; step !== undefined; depth++) {
    if (depth >= OBJECT_SELECTION_MAX_STEPS || !step || typeof step !== 'object' || Array.isArray(step)) return
    const { relation, objectType, options, next } = step as Record<string, unknown>
    if (typeof objectType !== 'string' || !objectType.trim()) return
    if (options && typeof options === 'object' && 'reference' in options) {
      const ref = options.reference as Record<string, unknown> | null
      if (relation !== undefined || ('reverse' in options && options.reverse === true) ||
        typeof ref?.providerId !== 'string' || !ref.providerId.trim() || typeof ref.property !== 'string' || !ref.property.trim()) return
    } else if (typeof relation !== 'string' || !relation.trim()) return
    if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options)
      || ('reverse' in options && typeof options.reverse !== 'boolean'))) return
    target = objectType
    step = next
  }
  return target
}

/** 编辑副本保留原 options，不将显示名、图标或样例对象写进执行配置。 */
export function relationSteps(value?: VariableObjectSpec): RelationStep[] {
  const steps: RelationStep[] = []
  for (let current = value?.related; current; current = current.next) {
    const { next: _next, ...step } = current
    steps.push({ ...step, ...(step.options ? { options: { ...step.options } } : {}) })
  }
  return steps
}

/** 仅在选到合法终点时，将编辑路径组装成既有的递归协议。 */
export function relationValue(origin: RelationSelectorOrigin, steps: RelationStep[]): VariableObjectSpec {
  const root = { ...origin.root }
  if (root.objectSource) root.objectSource = { ...root.objectSource }
  const related = steps.reduceRight<VariableObjectSpec['related']>((next, step) => ({
    ...step, ...(step.options ? { options: { ...step.options } } : {}), ...(next ? { next } : {}),
  }), undefined)
  return { ...root, ...(related ? { related } : {}) }
}

/** 根身份由调用方提供的 ID 或变量来源决定，不按显示名称匹配。 */
export function sameRelationOrigin(value: VariableObjectSpec, origin: RelationSelectorOrigin): boolean {
  const left = value.objectSource
  const right = origin.root.objectSource
  return value.objectType === origin.root.objectType && value.objectId === origin.root.objectId
    && (left?.source === 'upper' && right?.source === 'upper' ? left.upperKey === right.upperKey
      : left?.source === 'fixed' && right?.source === 'fixed' ? left.value === right.value : !left && !right)
}

/** 同一关系可以正反向到达相同类型，身份必须包含方向。 */
export function relationStepKey(step: RelationStep): string {
  const ref = step.options?.reference
  if (ref) return JSON.stringify([step.objectType, ref.providerId, ref.property])
  return JSON.stringify([step.objectType, step.relation, step.options?.reverse === true])
}

export const relationInfoStep = (info: Pick<RelationInfo, 'relation' | 'targetType' | 'reverse' | 'reference'>): RelationStep =>
  info.reference
    ? { objectType: info.targetType, options: { reference: { ...info.reference } } }
    : { objectType: info.targetType, relation: info.relation, ...(info.reverse ? { options: { reverse: true } } : {}) }

export const relationName = (info: RelationInfo): string => (
  info.reverse ? info.reverseName || info.name : info.name
)

export function findRelation(choices: readonly RelationInfo[] | undefined, step: RelationStep) {
  const key = relationStepKey(step)
  return choices?.find(info => relationStepKey(relationInfoStep(info)) === key)
}

export function relationLabel(info: RelationInfo, target?: string) {
  const label = relationName(info)
  return !target || target === info.targetType || label.endsWith(target) ? label : `${label} → ${target}`
}

export const acceptsRelationType = (type: string, targets?: string[]): boolean => (
  targets === undefined || targets.includes(type)
)
