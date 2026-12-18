import { hasTermValue } from './termValue'
import type { ConditionFilterField, ConditionFilterTerm } from './types'
import {
  getConditionFilterDefaultTermType,
  getReadableTermTypeLabel,
  getTermTypeOption,
  isNullaryTermType,
  isRangeTermType,
  normalizeTermTypeOption
} from '../Search/Filter/setting'
import { getRecommendedConditionTermType, isConditionFieldArrayTermType, isNestedConditionTerm } from './schema'

/** 内联草稿与主编辑器共用选项、缺省值和标量转换。嵌套条件仅由主编辑器展开。 */
export const cloneValue = (value: ConditionFilterTerm['value']): ConditionFilterTerm['value'] => {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item))
  }

  if (value && typeof value === 'object') {
    return { ...value }
  }

  return value
}

export const getTermTypeOptions = (column?: ConditionFilterField) => {
  const search = column?.search

  if (!search) {
    return []
  }

  if (search.termOptions?.length) {
    return search.termOptions.map((option) =>
      normalizeTermTypeOption(
        typeof option === 'string' ? getTermTypeOption(option) || { label: option, value: option } : option
      )
    )
  }

  const filterKeys = search.termFilter || []
  const optionKeys = search.termTypeOptions || getConditionFilterDefaultTermType(search.type)

  return optionKeys
    .filter((item) => !filterKeys.includes(item))
    .map((value) => normalizeTermTypeOption(getTermTypeOption(value) || { label: value, value }))
}

export const getRecommendedTermType = (column?: ConditionFilterField) =>
  getRecommendedConditionTermType(column, getTermTypeOptions(column))

export const buildInitialValue = (
  termType?: string,
  value?: ConditionFilterTerm['value'],
  column?: ConditionFilterField
) => {
  if (isNullaryTermType(termType)) {
    return undefined
  }

  if (value !== undefined) {
    return cloneValue(value)
  }

  if (isConditionFieldArrayTermType(column?.search, termType)) {
    return ['btw', 'nbtw'].includes(termType || '') ? [undefined, undefined] : []
  }

  return undefined
}

export const convertValue = (
  column: ConditionFilterField | undefined,
  oldTermType?: string,
  newTermType?: string,
  currentValue?: ConditionFilterTerm['value']
) => {
  if (column?.search?.nestedFields?.length) {
    if (isNestedConditionTerm(column.search, newTermType)) {
      if (isNestedConditionTerm(column.search, oldTermType)) return cloneValue(currentValue)
      const first = column.search.nestedFields[0]
      return currentValue === undefined || currentValue === null || currentValue === ''
        ? []
        : [
            {
              column: first.dataIndex,
              termType: oldTermType || first.search?.defaultTermType || 'eq',
              value: cloneValue(currentValue)
            }
          ]
    }
    if (isNestedConditionTerm(column.search, oldTermType)) {
      const firstColumn = column.search.nestedFields[0].dataIndex
      currentValue = Array.isArray(currentValue)
        ? currentValue.find((item) => item.column === firstColumn)?.value
        : undefined
    }
  }
  return convertScalarValue(column, oldTermType, newTermType, currentValue)
}

export const convertScalarValue = (
  column: ConditionFilterField | undefined,
  oldTermType?: string,
  newTermType?: string,
  currentValue?: ConditionFilterTerm['value']
) => {
  if (!newTermType || oldTermType === newTermType) {
    return buildInitialValue(newTermType, currentValue, column)
  }

  if (isNullaryTermType(newTermType)) {
    return undefined
  }

  const expectsArrayValue = isConditionFieldArrayTermType(column?.search, newTermType)
  const isRangeType = ['btw', 'nbtw'].includes(newTermType)

  if (!expectsArrayValue) {
    return Array.isArray(currentValue) ? currentValue[0] : cloneValue(currentValue)
  }

  if (currentValue === undefined || currentValue === null || currentValue === '') {
    return isRangeType ? [undefined, undefined] : []
  }

  if (Array.isArray(currentValue)) {
    if (isRangeType) {
      return [currentValue[0], currentValue[1] ?? undefined]
    }

    return [...currentValue]
  }

  return isRangeType ? [currentValue, undefined] : [currentValue]
}

export const getResolvedTermTypeOption = (termType?: string, column?: ConditionFilterField) => {
  const option = getTermTypeOptions(column).find((item) => item.value === termType)
  return option || getTermTypeOption(termType)
}

export const getTermTypeReadableText = (termType?: string, column?: ConditionFilterField) => {
  const option = getResolvedTermTypeOption(termType, column)
  return option?.readableLabel || option?.label || getReadableTermTypeLabel(termType)
}

export const getTermKey = (term: ConditionFilterTerm) => term.key || ''

/** 切换列时只在值域兼容的情况下复用用户输入。 */
export function fieldSwitchRules({
  getTermColumn,
  hasResolvedOptionValues
}: {
  getTermColumn: (term?: ConditionFilterTerm) => ConditionFilterField | undefined
  hasResolvedOptionValues: (column: ConditionFilterField | undefined, values: unknown[]) => boolean
}) {
  const getFieldValueKind = (column?: ConditionFilterField, termType?: string) => {
    if (!column?.search || !termType) {
      return 'unknown'
    }

    if (isNullaryTermType(termType)) {
      return 'nullary'
    }

    const searchType = column.search.type
    if (isNestedConditionTerm(column.search, termType)) return 'component'
    const isArray = isConditionFieldArrayTermType(column.search, termType)

    if (searchType === 'string' && !isArray) {
      return 'text'
    }

    if (searchType === 'number') {
      return isArray ? (isRangeTermType(termType) ? 'number-range' : 'number-set') : 'number'
    }

    if (['select', 'tree', 'treeSelect'].includes(searchType)) {
      return isArray ? 'options-multiple' : 'options-single'
    }

    if (['date', 'time', 'timeRange', 'rangePicker'].includes(searchType)) {
      return isArray ? (isRangeTermType(termType) ? 'date-range' : 'date-set') : 'date'
    }

    if (searchType === 'component') {
      return 'component'
    }

    return `${searchType}:${isArray ? 'array' : 'single'}`
  }

  const shouldKeepTermTypeOnFieldSwitch = (
    term: ConditionFilterTerm | undefined,
    nextColumn: ConditionFilterField | undefined
  ) => {
    const currentColumn = getTermColumn(term)

    if (!term?.termType || !currentColumn?.search?.type || !nextColumn?.search?.type) {
      return false
    }

    return currentColumn.search.type === nextColumn.search.type
  }

  // 切换选择型字段时必须确认目标值域，避免沿用旧字段的 ID 导致无效查询和原始值反显。
  const canReuseFieldValueOnSwitch = (
    term: ConditionFilterTerm | undefined,
    nextColumn: ConditionFilterField | undefined,
    nextTermType?: string
  ) => {
    const currentColumn = getTermColumn(term)

    if (!term?.termType || !nextColumn?.search || !nextTermType || !hasTermValue(term)) {
      return false
    }

    const currentKind = getFieldValueKind(currentColumn, term.termType)
    const nextKind = getFieldValueKind(nextColumn, nextTermType)

    if (
      ['unknown', 'nullary', 'component'].includes(currentKind) ||
      ['unknown', 'nullary', 'component'].includes(nextKind)
    ) {
      return false
    }

    if (currentKind !== nextKind) {
      return false
    }

    if (currentColumn?.dataIndex !== nextColumn.dataIndex && nextKind.startsWith('options-')) {
      const values = Array.isArray(term.value) ? term.value : [term.value]
      return hasResolvedOptionValues(nextColumn, values)
    }

    return true
  }

  return { shouldKeepTermTypeOnFieldSwitch, canReuseFieldValueOnSwitch }
}

export const isDirectTextTerm = (column?: ConditionFilterField, termType?: string) => {
  return (
    column?.search?.type === 'string' &&
    !!termType &&
    !isNestedConditionTerm(column.search, termType) &&
    !isNullaryTermType(termType) &&
    !isConditionFieldArrayTermType(column.search, termType)
  )
}

export const isPopupValueTerm = (column?: ConditionFilterField, termType?: string) => {
  return !!column?.search && !!termType && !isNullaryTermType(termType) && !isDirectTextTerm(column, termType)
}
