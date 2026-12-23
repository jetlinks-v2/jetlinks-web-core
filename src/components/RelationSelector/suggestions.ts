import { defaultNavigationReference, propertyReference } from '../../object-capability/references'
import { relationInfoStep, relationName, relationStepKey, relationValue } from './path'
import type { ObjectMember } from '../../object-capability/types'
import type {
  RelationInfo,
  RelationSelectorCatalog,
  RelationSelectorOptions,
  RelationSelectorOrigin,
  RelationStep
} from './types'

const suggestionLimit = 12
type Navigation = NonNullable<RelationSelectorOptions['navigation']>
export type Suggestion = { key: string; label: string; steps: RelationStep[]; ambiguous: boolean }

export function references(type: string, navigation?: Navigation): RelationInfo[] {
  return (navigation?.members ?? []).flatMap(member => {
    const ref = propertyReference(member)
    if (member.ref.type !== type || !ref) return []
    return [
      {
        relation: '',
        targetType: ref.targetType,
        name: member.name,
        reference: { providerId: member.ref.providerId, property: member.ref.id }
      }
    ]
  })
}

/** 关系前缀由服务端按目标查找。仅在末端推荐唯一明确的默认引用，其他引用仍可逐步选择。 */
export async function suggest(
  origin: RelationSelectorOrigin,
  options: RelationSelectorOptions,
  depth: number,
  api: RelationSelectorCatalog,
  catalog: (type: string) => Promise<RelationInfo[]>,
  typeName: (type: string) => string,
  active: () => boolean
) {
  const results: Suggestion[] = []
  let limited = false
  if (!options.navigation || !api.paths || !options.targetTypes?.length) return { results, limited }
  // 目录或预览可能只有部分可用。保留已验证的路径，不用失败的响应推断可达性。
  const unavailable = () => {
    limited = true
    return undefined
  }
  const bySource = new Map<string, ObjectMember[]>()
  for (const member of options.navigation.members) {
    const source = member.ref.type
    const group = bySource.get(source)
    if (group) group.push(member)
    else bySource.set(source, [member])
  }
  const { objectType, objectId, objectSource } = origin.root
  const id = objectId ?? (objectSource?.source === 'fixed' ? objectSource.value : undefined)
  for (const target of new Set(options.targetTypes)) {
    const goals = new Map<string, RelationStep | undefined>([[target, undefined]])
    for (const [source, members] of bySource) {
      if (source === target) continue
      const member = defaultNavigationReference(source, target, members)
      if (member)
        goals.set(source, {
          objectType: target,
          options: { reference: { providerId: member.ref.providerId, property: member.ref.id } }
        })
    }
    for (const [goal, tail] of goals) {
      const bound = depth - (tail ? 1 : 0)
      if (goal === objectType || bound < 1) continue
      if (!active()) return { results, limited }
      const candidates = await api.paths(objectType, goal, bound).catch(unavailable)
      if (!candidates) continue
      limited ||= candidates.limited
      for (const candidate of candidates.paths) {
        const steps = candidate.steps.map(relationInfoStep)
        if (tail) steps.push(tail)
        if (steps.length < 2 || steps.length > depth) continue
        if (results.length >= suggestionLimit || !active()) return { results, limited: true }
        const names = await Promise.all(
          steps.map(async (step, i) => {
            const rows = await catalog(i ? steps[i - 1].objectType : objectType)
            const row = rows.find(item => relationStepKey(relationInfoStep(item)) === relationStepKey(step))
            return row && relationName(row) + ' · ' + typeName(step.objectType)
          })
        ).catch(unavailable)
        if (!names || names.some(name => !name)) continue
        if (!active()) return { results, limited }
        let ambiguous = false
        if (id && api.resolve) {
          const preview = await api
            .resolve({ objectType, objectId: id, related: relationValue(origin, steps).related })
            .catch(unavailable)
          if (!preview?.objects.length) continue
          ambiguous = preview.limited || preview.objects.length > 1
        }
        results.push({ key: JSON.stringify(steps.map(relationStepKey)), label: names.join(' › '), steps, ambiguous })
      }
    }
  }
  return { results, limited }
}
