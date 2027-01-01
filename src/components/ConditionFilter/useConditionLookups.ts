import { isRef, onUnmounted, reactive, watch } from 'vue'
import { dictionaryItems } from '../../api/condition-options'
import { findOptionPathByValue, normalizeOptionItemsByFields, resolveOptionDisplayFields } from './option-display'
import { useColumnItemOptionsContext, useColumnsMapContext } from '../Search/Filter/hooks/useSearchEngine'
import { isNilValue, hasTermValue } from './termValue'
import { getConditionValueField, isConditionFieldNullaryTermType } from './schema'
import type { ConditionFilterTerm, ConditionFilterField } from './types'

/** 每个筛选器独立管理静态、响应式及远程选项。回填路由时按值补查缺失的名称。 */
export function useConditionLookups() {
  let generation = 0
  const watchDisposers = new Map<string, () => void>()
  const columnsMap = reactive<Record<string, ConditionFilterField>>({})
  const optionsMap = reactive<Record<string, any[]>>({})
  const loadingMap = reactive<Record<string, boolean>>({})
  const selectedOptionsLoadingMap = reactive<Record<string, boolean>>({})
  useColumnsMapContext(columnsMap)
  useColumnItemOptionsContext(optionsMap)
  onUnmounted(() => {
    generation++
    watchDisposers.forEach((stop) => stop())
    watchDisposers.clear()
  })

  const getOptionList = (column?: ConditionFilterField) => {
    const key = column?.dataIndex
    if (!key) {
      return []
    }

    if (Array.isArray(optionsMap[key]) && optionsMap[key].length) {
      return optionsMap[key]
    }

    if (Array.isArray(column?.search?.options)) {
      return normalizeOptionItems(column?.search?.options || [], column)
    }

    return []
  }

  const normalizeOptionItems = (items: any[] = [], column?: ConditionFilterField) =>
    normalizeOptionItemsByFields(items, resolveOptionDisplayFields(column))

  const mergeOptionItems = (...groups: any[][]) => {
    const seen = new Set<string>()

    return normalizeOptionItems(groups.flat()).filter((item) => {
      const key = String(item?.value ?? item?.id ?? '')
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
  }

  const hasResolvedOptionValues = (column: ConditionFilterField | undefined, values: any[] = []) => {
    const normalizedValues = values.filter((value) => !isNilValue(value)).map((value) => String(value))

    if (!column?.dataIndex || !normalizedValues.length) {
      return false
    }

    const options = getOptionList(column)
    return normalizedValues.every((value) => !!findOptionPathByValue(options, value))
  }

  const getOptionLabel = (column: ConditionFilterField | undefined, value: any) => {
    const path = findOptionPathByValue(getOptionList(column), value)

    if (!path) {
      return String(value)
    }

    return path
      .map((option) => String(option.label ?? option.name ?? option.title ?? option.value ?? option.id))
      .join('/')
  }

  const syncColumnsContext = (columns: ConditionFilterField[]) => {
    generation++
    watchDisposers.forEach((stop) => stop())
    watchDisposers.clear()

    Object.keys(columnsMap).forEach((key) => {
      delete columnsMap[key]
    })

    Object.keys(optionsMap).forEach((key) => {
      delete optionsMap[key]
    })

    Object.keys(loadingMap).forEach((key) => {
      delete loadingMap[key]
    })

    Object.keys(selectedOptionsLoadingMap).forEach((key) => {
      delete selectedOptionsLoadingMap[key]
    })

    columns.forEach((item) => {
      columnsMap[item.dataIndex] = item
    })
  }

  const createOptionsLoader = async (column: ConditionFilterField | undefined, term?: ConditionFilterTerm) => {
    const key = column?.dataIndex
    const request = generation
    const rawOptions = column?.search?.options
    const loadSelectedOptions = column?.search?.optionPanel?.loadSelectedOptions

    if (!key) {
      return
    }

    if (column.search?.dictId) {
      if (loadingMap[key]) {
        return
      }

      loadingMap[key] = true
      try {
        const items = await dictionaryItems(column.search.dictId)
        if (request === generation) optionsMap[key] = normalizeOptionItems(items, column)
      } finally {
        if (request === generation) loadingMap[key] = false
      }

      return
    }

    if (Array.isArray(rawOptions)) {
      optionsMap[key] = mergeOptionItems(normalizeOptionItems(rawOptions, column))
    } else if (isRef(rawOptions)) {
      const watchKey = `${key}:ref`
      // 只订阅一次，后续仍需补齐路由未包含的已选名称。
      if (!watchDisposers.has(watchKey)) {
        const stop = watch(
          rawOptions,
          (val) => (optionsMap[key] = mergeOptionItems(optionsMap[key] || [], normalizeOptionItems(val || [], column))),
          { immediate: true }
        )

        watchDisposers.set(watchKey, stop)
      }
    } else if (typeof rawOptions === 'function' && !loadingMap[key]) {
      loadingMap[key] = true
      try {
        const items = await rawOptions()
        if (request !== generation) return
        optionsMap[key] = mergeOptionItems(normalizeOptionItems(items, column))
      } finally {
        if (request === generation) loadingMap[key] = false
      }
    }

    if (loadSelectedOptions && term && !getConditionValueField(column.search, term.termType) &&
      !isConditionFieldNullaryTermType(column.search, term.termType) && hasTermValue(term, () => column)) {
      const values = Array.isArray(term.value) ? term.value : [term.value]

      if (hasResolvedOptionValues(column, values) || selectedOptionsLoadingMap[key]) {
        return
      }

      // 路由只存值，远程选项字段即使没有静态 options 也必须补查名称以渲染筛选 Token。
      selectedOptionsLoadingMap[key] = true
      try {
        const selectedItems = await loadSelectedOptions(values)

        if (request === generation && Array.isArray(selectedItems) && selectedItems.length) {
          optionsMap[key] = mergeOptionItems(optionsMap[key] || [], normalizeOptionItems(selectedItems, column))
        }
      } finally {
        if (request === generation) selectedOptionsLoadingMap[key] = false
      }
    }
  }

  return { columnsMap, getOptionList, hasResolvedOptionValues, getOptionLabel, syncColumnsContext, createOptionsLoader }
}
