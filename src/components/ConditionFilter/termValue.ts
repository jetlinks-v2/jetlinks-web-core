import { isConditionFieldNullaryTermType, isConditionFieldRangeTermType } from './schema'
import type { ConditionFilterField, ConditionFilterTerm } from './types'

export const isConditionGroup = (item?: ConditionFilterTerm): item is ConditionFilterTerm & { terms: ConditionFilterTerm[] } =>
  Array.isArray(item?.terms) && (!item.column || item.terms.length > 0)

export const isNilValue = (value: unknown) => {
  return value === undefined || value === null || value === ''
}

export const hasTermValue = (
  item?: ConditionFilterTerm,
  resolve?: (term: ConditionFilterTerm) => ConditionFilterField | undefined
): boolean => {
  if (isConditionGroup(item)) {
    return item.terms.some((child) => hasTermValue(child, resolve))
  }

  if (!item?.termType) {
    return false
  }

  const search = resolve?.(item)?.search
  if (isConditionFieldNullaryTermType(search, item.termType)) {
    return true
  }

  if (Array.isArray(item.value)) {
    if (isConditionFieldRangeTermType(search, item.termType)) {
      return item.value.length > 1 && !isNilValue(item.value[0]) && !isNilValue(item.value[1])
    }

    return item.value.some((val) => !isNilValue(val))
  }

  return !isNilValue(item.value)
}
