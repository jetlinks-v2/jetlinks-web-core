import { hasTermValue, isNilValue } from './termValue'
import type { ConditionFilterField, ConditionFilterTerm } from './types'
import {
  getConditionFilterDefaultTermType,
  getReadableTermTypeLabel,
  getTermTypeOption,
  normalizeTermTypeOption
} from '../Search/Filter/setting'
import {
  getConditionValueField,
  getRecommendedConditionTermType,
  isConditionFieldArrayTermType,
  isConditionFieldNullaryTermType,
  isConditionFieldRangeTermType,
  isNestedConditionTerm
} from './schema'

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
  if (isConditionFieldNullaryTermType(column?.search, termType)) {
    return undefined
  }

  if (value !== undefined) {
    return cloneValue(value)
  }

  if (isConditionFieldArrayTermType(column?.search, termType)) {
    return isConditionFieldRangeTermType(column?.search, termType) ? [undefined, undefined] : []
  }

  return undefined
}

export const convertValue = (
  column: ConditionFilterField | undefined,
  oldTermType?: string,
  newTermType?: string,
  currentValue?: ConditionFilterTerm['value']
) => {
  // 操作符独立声明的输入不能沿用其他操作符的值。旧字段级嵌套配置保留下方的标量转换。
  const independentInput = (type?: string) => getConditionValueField(column?.search, type) ||
    (column?.search?.nestedTermType !== type && isNestedConditionTerm(column?.search, type))
  if (oldTermType !== newTermType && (independentInput(oldTermType) || independentInput(newTermType))) {
    return buildInitialValue(newTermType, undefined, column)
  }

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

  if (isConditionFieldNullaryTermType(column?.search, newTermType)) {
    return undefined
  }

  const expectsArrayValue = isConditionFieldArrayTermType(column?.search, newTermType)
  const isRangeType = isConditionFieldRangeTermType(column?.search, newTermType)

  if (!expectsArrayValue) {
    return Array.isArray(currentValue) ? currentValue[0] : cloneValue(currentValue)
  }

  if (isNilValue(currentValue)) {
    return isRangeType ? [undefined, undefined] : []
  }

  if (Array.isArray(currentValue)) {
    if (isRangeType) {
      return [currentValue[0], currentValue[1] ?? undefined]
    }

    return isConditionFieldRangeTermType(column?.search, oldTermType)
      ? currentValue.filter(item => !isNilValue(item))
      : [...currentValue]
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

    if (isConditionFieldNullaryTermType(column.search, termType)) {
      return 'nullary'
    }

    const searchType = column.search.type
    if (isNestedConditionTerm(column.search, termType) || getConditionValueField(column.search, termType)) return 'component'
    const isArray = isConditionFieldArrayTermType(column.search, termType)

    if (searchType === 'string' && !isArray) {
      return 'text'
    }

    if (searchType === 'number') {
      return isArray ? (isConditionFieldRangeTermType(column.search, termType) ? 'number-range' : 'number-set') : 'number'
    }

    if (['select', 'tree', 'treeSelect'].includes(searchType)) {
      return isArray ? 'options-multiple' : 'options-single'
    }

    if (['date', 'time', 'timeRange', 'rangePicker'].includes(searchType)) {
      return isArray ? (isConditionFieldRangeTermType(column.search, termType) ? 'date-range' : 'date-set') : 'date'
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

    if (!term?.termType || !nextColumn?.search || !nextTermType || !hasTermValue(term, getTermColumn)) {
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
    !getConditionValueField(column.search, termType) &&
    !isNestedConditionTerm(column.search, termType) &&
    !isConditionFieldNullaryTermType(column.search, termType) &&
    !isConditionFieldArrayTermType(column.search, termType)
  )
}

export const isPopupValueTerm = (column?: ConditionFilterField, termType?: string) => {
  return !!column?.search && !!termType && !isConditionFieldNullaryTermType(column.search, termType) && !isDirectTextTerm(column, termType)
}
