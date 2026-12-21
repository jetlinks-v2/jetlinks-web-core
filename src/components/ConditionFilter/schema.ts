import type { SearchItem } from '../Search/Filter/typing'
import { isArrayTermType } from '../Search/Filter/setting'
import type { ConditionFieldSchema, ConditionTermOption } from './types'

export const isNestedConditionTerm = (search: ConditionFieldSchema['search'], termType?: string) =>
  !!search?.nestedFields?.length && !!search.nestedTermType && termType === search.nestedTermType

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

/**
 * 旧 Search 可通过 isBtw 为字段扩展数组值操作符；新筛选编辑器也应使用同一判定。
 */
export const isConditionFieldArrayTermType = (field: ConditionFieldSchema['search'] | undefined, termType?: string) => {
  return isArrayTermType(termType) || Boolean(termType && field?.isBtw?.includes(termType))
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
