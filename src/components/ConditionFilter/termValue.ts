import { isConditionFieldArrayTermType, isConditionFieldNullaryTermType, isConditionFieldRangeTermType } from './schema'
import type { ConditionFilterField, ConditionFilterTerm } from './types'

export const isConditionGroup = (item?: ConditionFilterTerm): item is ConditionFilterTerm & { terms: ConditionFilterTerm[] } =>
  Array.isArray(item?.terms) && (!item.column || item.terms.length > 0)

export const isNilValue = (value: unknown) => {
  return value === undefined || value === null || value === ''
}

export const isCompleteArrayValue = (value: unknown, range: boolean, allowEmptyString = false) =>
  Array.isArray(value) && (range ? value.length === 2 : value.length > 0) &&
  value.every(item => (allowEmptyString && item === '') ||
    (!isNilValue(item) && (typeof item !== 'number' || Number.isFinite(item))))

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
    if (isConditionFieldArrayTermType(search, item.termType)) {
      const range = isConditionFieldRangeTermType(search, item.termType)
      // 已保存的文本集合可明确包含空串。编辑器仍需区分尚未填写的输入框。
      return isCompleteArrayValue(item.value, range, !range && (!search || search.type === 'string'))
    }

    return item.value.some((val) => !isNilValue(val))
  }

  return !isNilValue(item.value)
}
