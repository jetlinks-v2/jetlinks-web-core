import type { ConditionOptions, ExtensionCondition } from './schema'
import type { BusinessTypeSemantics } from '../object-capability/businessTypes'

export const membership = 'business-type-membership'
export interface TypeOption extends BusinessTypeSemantics { id: string; name: string }
export interface Selection { kind: string; values: string[]; match?: 'any' | 'all' }
const keysWithin = (value: object, allowed: string[]) => Object.keys(value).every(key => allowed.includes(key))
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim()

// Match jetlinks-core Applicability. Each selected type is a term, property values share one IN term.
const typeLimits = { count: 32, length: 128 }
const propertyLimits = { count: 128, length: 256 }

export function validSelection(kind: string, values: readonly string[]): boolean {
  if (!kind) return values.length === 0
  const limit = kind === membership ? typeLimits : propertyLimits
  return values.length > 0 && values.length <= limit.count &&
    values.every(value => text(value) && value.length <= limit.length)
}

/** Only the two losslessly editable shapes are projected. Other valid server expressions stay intact. */
export function selectionOf(rule: ExtensionCondition | null | undefined, options: ConditionOptions): Selection | undefined {
  if (rule == null) return { kind: '', values: [] }
  if (!keysWithin(rule, ['terms']) || !Array.isArray(rule.terms) || !rule.terms.length) return
  const values: string[] = []
  const join = rule.terms.length > 1 ? rule.terms[1]?.type ?? 'and' : 'or'
  if (join !== 'and' && join !== 'or') return
  for (const [index, term] of rule.terms.entries()) {
    if (!term || !keysWithin(term, ['column', 'termType', 'value', 'type']) || (term.type ?? 'and') !== (index ? join : 'and')) return
    if (term.termType === membership && term.column === 'id' && options.operators.includes(membership)) {
      const value = term.value as Record<string, unknown>
      if (!value || !keysWithin(value, ['businessTypeId', 'classificationScheme']) || !text(value.businessTypeId)
        || (value.classificationScheme !== undefined && (!text(value.classificationScheme) || value.classificationScheme.length > typeLimits.length))
        || values.includes(value.businessTypeId)) return
      values.push(value.businessTypeId)
    } else {
      if (rule.terms.length !== 1 || !text(term.column) || !options.properties.includes(term.column)) return
      if (term.termType === 'eq' && text(term.value)) return { kind: term.column, values: [term.value] }
      if (term.termType === 'in' && Array.isArray(term.value) && term.value.length && term.value.every(text))
        return { kind: term.column, values: [...term.value] }
      return
    }
  }
  return { kind: membership, values, ...(join === 'and' ? { match: 'all' as const } : {}) }
}

export function conditionOf({ kind, values, match }: Selection, types: readonly TypeOption[], original?: ExtensionCondition | null): ExtensionCondition | null {
  if (!kind) return null
  if (kind !== membership) return { terms: [{ column: kind, type: 'and', termType: values.length === 1 ? 'eq' : 'in',
    value: values.length === 1 ? values[0] : values }] }
  return { terms: values.map((businessTypeId, index) => {
    // Preserve an explicitly pinned scheme (or its absence) on retained options.
    const existing = original?.terms.find(item => (item.value as TypeOption & { businessTypeId?: string })?.businessTypeId === businessTypeId)
    const scheme = types.find(item => item.id === businessTypeId)?.classificationScheme
    return { column: 'id', termType: membership, type: index && match !== 'all' ? 'or' : 'and',
      value: existing?.value ?? { businessTypeId, ...(scheme ? { classificationScheme: scheme } : {}) } }
  }) }
}
