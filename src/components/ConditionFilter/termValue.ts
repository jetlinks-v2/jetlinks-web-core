import { isNullaryTermType } from '../Search/Filter/setting'
import type { ConditionFilterTerm } from './types'
import { isConditionGroup } from './utils'

export const isNilValue = (value: unknown) => {
  return value === undefined || value === null || value === ''
}

export const hasTermValue = (item?: ConditionFilterTerm): boolean => {
  if (isConditionGroup(item)) {
    return Array.isArray(item.terms) && item.terms.some((child) => hasTermValue(child))
  }

  if (!item?.termType) {
    return false
  }

  if (isNullaryTermType(item.termType)) {
    return true
  }

  if (Array.isArray(item.value)) {
    if (['btw', 'nbtw'].includes(item.termType)) {
      return item.value.length > 1 && !isNilValue(item.value[0]) && !isNilValue(item.value[1])
    }

    return item.value.some((val) => !isNilValue(val))
  }

  return !isNilValue(item.value)
}
