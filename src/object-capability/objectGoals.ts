import type { ObjectAssociationReference, ObjectLink, ObjectReference } from './types'

export const goalUsage = 'business-goal'

export const goalSemantic = 'goal.applies'
const goalRoles = ['scope', 'subject', 'owner', 'assessed', 'contributor', 'responsible'] as const
type GoalRole = typeof goalRoles[number]
export const isGoalRole = (role: unknown): role is GoalRole => goalRoles.some(value => role === value)

type GoalLevel = 'scope' | 'subject' | 'contribution'
const isGoalLevel = (level: unknown): level is GoalLevel =>
  level === 'scope' || level === 'subject' || level === 'contribution'

export function goalRoleLabels(roles: GoalRole[], level?: GoalLevel) {
  const labels: string[] = []
  if (roles.includes('owner')) labels.push('goalRole_owner')
  if (roles.includes('assessed')) {
    // 同一对象既可能是范围根也可能是成员。优先使用来源明确给出的评价层次。
    const overall = level === 'scope' || (!level && roles.includes('scope') && !roles.includes('contributor'))
    labels.push(overall ? 'goalOverall' : 'goalRole_assessed')
  } else if (roles.includes('contributor')) labels.push('goalRole_contributor')
  else if (roles.includes('subject')) labels.push('goalRole_subject')
  else if (roles.includes('scope')) labels.push('goalRole_scope')
  if (roles.includes('responsible')) labels.push('goalRole_responsible')
  return labels
}
type GoalPhase = 'observing' | 'pending' | 'confirmed' | 'unavailable'
type GoalVerdict = 'achieved' | 'missed' | 'notApplicable' | 'undecided'

export interface GoalSummary {
  identity: string
  owner: ObjectReference
  key: string
  name: string
  role: GoalRole
  roles: GoalRole[]
  applicability?: 'current' | 'pending' | 'snapshot'
  requirement: string
  responsible?: string
  time?: string
  result?: {
    level: GoalLevel
    phase: GoalPhase
    verdict?: GoalVerdict
    checkedAt?: number
    periodStart?: number
    periodEnd?: number
    value?: string
    amount?: number
    unit?: string
  }
  evidence: ObjectReference[]
}

const text = (value: unknown) => typeof value === 'string' && value.trim() ? value : undefined
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object'
const reference = (value: unknown): value is ObjectReference => isRecord(value) && !!text(value.type) && !!text(value.id)
const same = (value: unknown, target: ObjectReference) => reference(value) && value.type === target.type && value.id === target.id

function readRoles(role: unknown, terms: ObjectLink['attributes']): GoalRole[] | undefined {
  const roles = terms?.roles ?? [role]
  if (isGoalRole(role) && Array.isArray(roles) && roles.every(isGoalRole) && roles.includes(role)) return roles
}

/** 普通关系展示和目标详情共用角色解释。未知来源的内部值不直接出现在标签中。 */
export function goalLinkLabels(link: ObjectLink) {
  if (link.semantic !== goalSemantic) return
  const terms = link.attributes
  if (terms?.applicability === 'pending') return ['goalPendingCheck']
  const roles = readRoles(link.role, terms)
  if (!roles) return ['goalAgreements']
  const level = isRecord(terms?.result) ? terms.result.level : undefined
  return goalRoleLabels(roles, isGoalLevel(level) ? level : undefined)
}

function readResult(value: unknown, revision: unknown): GoalSummary['result'] {
  if (value == null) return
  if (!isRecord(value)) throw new Error('Invalid goal result')
  const { level, phase, verdict, checkedAt, periodStart, periodEnd, amount, unit } = value
  if (!isGoalLevel(level) ||
    (phase !== 'observing' && phase !== 'pending' && phase !== 'confirmed' && phase !== 'unavailable') ||
    (verdict != null && verdict !== 'achieved' && verdict !== 'missed' && verdict !== 'notApplicable' && verdict !== 'undecided') ||
    (checkedAt != null && (typeof checkedAt !== 'number' || !Number.isFinite(checkedAt))) ||
    ((periodStart != null || periodEnd != null) && (typeof periodStart !== 'number' || typeof periodEnd !== 'number'
      || !Number.isFinite(periodStart) || !Number.isFinite(periodEnd) || periodStart >= periodEnd)) ||
    (phase === 'confirmed' && (!verdict || checkedAt == null || !text(revision) || !text(value.version))) ||
    (amount != null && (typeof amount !== 'number' || !Number.isFinite(amount))) ||
    (unit != null && (!text(unit) || amount == null)) ||
    ((phase === 'pending' || phase === 'unavailable') && (verdict != null || amount != null))) throw new Error('Invalid goal result')
  return { level, phase, verdict: verdict ?? undefined, checkedAt: checkedAt ?? undefined,
    periodStart: periodStart ?? undefined, periodEnd: periodEnd ?? undefined, value: text(value.value),
    amount: amount ?? undefined, unit: text(unit) }
}

/** Only explicit goal associations qualify. Duplicate paths to an item never add another commitment. */
export function goalSummaries(rows: ObjectAssociationReference[], target: ObjectReference, ownerType: string) {
  const items = new Map<string, GoalSummary>()
  for (const row of rows) {
    const { owner, link, name, id } = row
    const role = link?.role
    const terms = link?.attributes
    const requirement = text(terms?.requirement)
    if (row.usageId !== goalUsage || !reference(owner) || owner.type !== ownerType || !name || !text(id) ||
      !same(row.target, target) || !same(link?.related, target) || link?.semantic !== goalSemantic ||
      !isGoalRole(role) || !terms || !requirement ||
      (role === 'owner' && !same(owner, target)) || (link.evidence && !link.evidence.every(reference))) {
      throw new Error('Invalid goal association')
    }
    const roles = readRoles(role, terms)
    const applicability = terms.applicability ?? undefined
    if (!roles || (roles.includes('owner') && !same(owner, target))
      || (applicability !== undefined && applicability !== 'current' && applicability !== 'pending' && applicability !== 'snapshot')) {
      throw new Error('Invalid goal roles')
    }
    const result = readResult(terms.result, terms.revision)
    if ((result?.level === 'subject' && !roles.includes('subject') && !roles.includes('assessed'))
      || (result?.level === 'contribution' && !roles.includes('subject') && !roles.includes('contributor'))
      || (applicability === 'pending' && (link.evidence?.length || result?.value != null
        || result && result.phase !== 'pending' && result.phase !== 'unavailable'))) throw new Error('Invalid result scope')
    const identity = JSON.stringify([owner.type, owner.id, id])
    const previous = items.get(identity)
    const merged = [...new Set<GoalRole>([...(previous?.roles ?? []), ...roles])]
    items.set(identity, { identity, owner, key: id, name, role, roles: merged, applicability, requirement, responsible: text(terms.responsible),
      time: text(terms.time), result, evidence: link.evidence || [] })
  }
  return [...items.values()]
}
