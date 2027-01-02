import type { SearchItem } from '../Search/Filter/typing'
import { isArrayTermType, isNullaryTermType, isRangeTermType } from '../Search/Filter/setting'
import type { ConditionFieldSchema, ConditionTermOption } from './types'

export const isNestedConditionTerm = (search: ConditionFieldSchema['search'], termType?: string) =>
  !!getNestedConditionFields(search, termType)?.length

export const getRecommendedConditionTermType = (field: ConditionFieldSchema | undefined, options: ConditionTermOption[]) => {
  const search = field?.search
  if (!field || !search) return undefined

  const pick = (...values: string[]) => values.find(value => options.some(option => option.value === value))
  if (search.defaultTermType && pick(search.defaultTermType)) return search.defaultTermType
  if (typeof search.recommendTermType === 'function') {
    return search.recommendTermType(field, { options }) || options[0]?.value
  }
  if (typeof search.recommendTermType === 'string') return pick(search.recommendTermType) || options[0]?.value

  let recommended: string | undefined
  if (['date', 'time', 'timeRange', 'rangePicker'].includes(search.type)) {
    recommended = pick('btw', 'gte', 'lte', 'eq')
  } else if (['select', 'treeSelect', 'tree'].includes(search.type)) {
    recommended = search.optionPanel?.multiple === true ? pick('in', 'eq', 'not') : pick('eq', 'in', 'not')
  } else if (search.type === 'number' || search.type === 'duration') {
    recommended = pick('gt', 'gte', 'eq', 'btw', 'lt', 'lte')
  } else if (search.type === 'string') {
    recommended = pick('like', 'eq', 'not')
  }
  return recommended || options[0]?.value
}

const termOption = (search: ConditionFieldSchema['search'], termType?: string) => {
  const option = search?.termOptions?.find(item => typeof item !== 'string' && item.value === termType)
  return typeof option === 'object' ? option : undefined
}

export const getConditionValueField = (search: ConditionFieldSchema['search'], termType?: string) =>
  termOption(search, termType)?.valueField

export const getNestedConditionFields = (search: ConditionFieldSchema['search'], termType?: string) =>
  termOption(search, termType)?.nestedFields ?? (termType && termType === search?.nestedTermType ? search.nestedFields : undefined)

/** 优先使用字段声明。旧 Search 仍可通过 isBtw 扩展数组值操作符。 */
export const conditionOperand = (search: ConditionFieldSchema['search'], termType?: string) => {
  const declared = termType && search?.operands?.[termType]
  if (declared) return declared
  if (isNullaryTermType(termType)) return 'none'
  if (isRangeTermType(termType)) return 'range'
  return isArrayTermType(termType) || (termType && search?.isBtw?.includes(termType)) ? 'list' : 'single'
}

export const isConditionFieldNullaryTermType = (search: ConditionFieldSchema['search'], termType?: string) =>
  conditionOperand(search, termType) === 'none'

export const isConditionFieldRangeTermType = (search: ConditionFieldSchema['search'], termType?: string) =>
  conditionOperand(search, termType) === 'range'

export const isConditionFieldArrayTermType = (search: ConditionFieldSchema['search'], termType?: string) => {
  const shape = conditionOperand(search, termType)
  return shape === 'list' || shape === 'range'
}

const cloneFieldSchema = (field: ConditionFieldSchema): ConditionFieldSchema => {
  const search = field.search
  return {
    ...field,
    search: search
      ? {
          ...search,
          // 旧 Search 的 format 是日期组件参数；保留显式 componentProps.format 的优先级。
          componentProps: search.componentProps || search.format
            ? { ...(search.format ? { format: search.format } : {}), ...search.componentProps }
            : search.componentProps,
          optionPanel: search.optionPanel ? { ...search.optionPanel } : search.optionPanel,
        }
      : search,
  }
}

export const adaptSearchItemToConditionField = (item?: SearchItem): ConditionFieldSchema | undefined => {
  if (!item) {
    return undefined
  }

  return cloneFieldSchema(item)
}

export const adaptSearchItemsToConditionFields = (items: SearchItem[] = []): ConditionFieldSchema[] => {
  return items.map(item => adaptSearchItemToConditionField(item)).filter(Boolean) as ConditionFieldSchema[]
}

export const resolveConditionFields = (
  fields: ConditionFieldSchema[] = [],
  columns: SearchItem[] = [],
): ConditionFieldSchema[] => {
  if (fields.length) {
    return fields.map(cloneFieldSchema)
  }

  return adaptSearchItemsToConditionFields(columns)
}
