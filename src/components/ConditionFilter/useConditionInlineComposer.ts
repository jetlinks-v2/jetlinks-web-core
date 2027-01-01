import {
  cloneValue,
  getTermTypeOptions as termOptions,
  buildInitialValue,
  convertScalarValue as convertValue
} from './termEditing'
import type { PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { getReadableTermTypeLabel } from '../Search/Filter/setting'
import { useColumnsMap } from '../Search/Filter/hooks/useSearchEngine'
import type { SearchItem } from '../Search/Filter/typing'
import type { ConditionFilterField, ConditionFilterTerm } from './types'
import { getRecommendedConditionTermType, isConditionFieldNullaryTermType, resolveConditionFields } from './schema'
import { ref, computed, watch, nextTick, type ExtractPropTypes } from 'vue'

export const conditionInlineComposerProps = {
  fields: {
    type: Array as PropType<ConditionFilterField[]>,
    default: () => []
  },
  columns: {
    type: Array as PropType<SearchItem[]>,
    default: () => []
  },
  term: {
    type: Object as PropType<ConditionFilterTerm | undefined>,
    default: undefined
  },
  placeholder: {
    type: String,
    default: ''
  },
  disabled: {
    type: Boolean,
    default: false
  }
}

/** 管理内联字段草稿和切换操作符时的值转换。 */
export function useConditionInlineComposer(
  props: Readonly<ExtractPropTypes<typeof conditionInlineComposerProps>>,
  emit: {
    (e: 'submit', value: ConditionFilterTerm): void
    (e: 'cancel'): void
    (e: 'columnChange', value?: string): void
  }
) {
  const { t: $t } = useI18n()
  const columnsMap = useColumnsMap()
  const rootRef = ref()
  const draftColumn = ref<string>()
  const draftTermType = ref<string>()
  const draftValue = ref<any>()
  const resolvedFields = computed(() => resolveConditionFields(props.fields, props.columns))

  const currentColumn = computed(() => {
    if (!draftColumn.value) {
      return undefined
    }

    return columnsMap[draftColumn.value]
  })

  const currentSearchType = computed(() => currentColumn.value?.search?.type || 'string')
  const isDirectInputMode = computed(() => currentSearchType.value === 'string')
  const needsValueInput = computed(() => !isConditionFieldNullaryTermType(currentColumn.value?.search, draftTermType.value))
  const resolvedPlaceholder = computed(() => props.placeholder || $t('components.ConditionFilter.placeholder.add'))
  const valuePlaceholder = computed(
    () => currentColumn.value?.search?.componentProps?.placeholder || $t('components.ConditionFilter.placeholder.value')
  )

  const fieldOptions = computed(() => {
    return resolvedFields.value.map((item) => ({
      label: item.title,
      value: item.dataIndex
    }))
  })

  const getTermTypeOptions = (column?: ConditionFilterField) =>
    termOptions(column).map((option) => ({
      ...option,
      label: option.readableLabel || option.label || getReadableTermTypeLabel(option.value)
    }))

  const termTypeOptions = computed(() => getTermTypeOptions(currentColumn.value))
  const showTermType = computed(() => termTypeOptions.value.length > 1)

  const emitTerm = (payload?: Partial<ConditionFilterTerm>) => {
    const nextTerm: ConditionFilterTerm = {
      column: payload?.column ?? draftColumn.value,
      termType: payload?.termType ?? draftTermType.value,
      value: cloneValue(payload?.value ?? draftValue.value),
      key: props.term?.key,
      type: props.term?.type
    }

    emit('submit', nextTerm)
  }

  const syncFromProps = () => {
    const columnKey = props.term?.column
    const column = columnKey ? columnsMap[columnKey] : undefined
    const search = column?.search

    draftColumn.value = columnKey

    if (!search) {
      draftTermType.value = props.term?.termType
      draftValue.value = cloneValue(props.term?.value)
      return
    }

    const defaultTermType =
      props.term?.termType || getRecommendedConditionTermType(column, getTermTypeOptions(column)) || 'eq'

    draftTermType.value = defaultTermType
    draftValue.value = buildInitialValue(defaultTermType, props.term?.value ?? search.defaultValue, column)
  }

  const filterFieldOption = (input: string, option: { label?: unknown; value?: unknown } = {}) => {
    const text = `${option.label || ''}${option.value || ''}`.toLowerCase()
    return text.includes(
      String(input || '')
        .trim()
        .toLowerCase()
    )
  }

  const setDraftValue = (value: any) => {
    draftValue.value = cloneValue(value)
  }

  const onDirectInput = (event: Event) => {
    setDraftValue((event.target as HTMLInputElement)?.value)
  }

  const onColumnSelect = (value?: unknown) => {
    if (value != null && typeof value !== 'string') return
    if (!value) {
      draftColumn.value = undefined
      draftTermType.value = undefined
      draftValue.value = undefined
      emitTerm({
        column: undefined,
        termType: undefined,
        value: undefined
      })
      return
    }

    const column = columnsMap[value]
    const search = column?.search
    const nextTermType = getRecommendedConditionTermType(column, getTermTypeOptions(column)) || 'eq'
    const nextValue = buildInitialValue(nextTermType, search?.defaultValue, column)

    draftColumn.value = value
    draftTermType.value = nextTermType
    draftValue.value = nextValue

    emitTerm({
      column: value,
      termType: nextTermType,
      value: nextValue
    })
  }

  const onTermTypeChange = (value: unknown) => {
    if (typeof value !== 'string') return
    const nextValue = convertValue(currentColumn.value, draftTermType.value, value, draftValue.value)
    draftTermType.value = value
    draftValue.value = nextValue

    emitTerm({
      termType: value,
      value: nextValue
    })
  }

  const onApply = () => {
    emitTerm()
  }

  const focusValueInput = () => {
    nextTick(() => {
      const el = rootRef.value?.querySelector?.('.condition-inline-composer__value input')
      el?.focus?.()
    })
  }

  watch(
    () => draftColumn.value,
    (value) => {
      emit('columnChange', value)
    }
  )

  watch(
    () => [props.term?.column, props.term?.termType, props.term?.value],
    () => {
      syncFromProps()
    },
    { immediate: true, deep: true }
  )

  watch(
    () => [draftColumn.value, draftTermType.value, isDirectInputMode.value, needsValueInput.value],
    () => {
      if (isDirectInputMode.value && needsValueInput.value) {
        focusValueInput()
      }
    }
  )

  watch(
    () => draftValue.value,
    () => {
      if (!isDirectInputMode.value && needsValueInput.value && draftColumn.value && draftTermType.value) {
        emitTerm()
      }
    },
    { deep: true }
  )

  return {
    columnsMap,
    rootRef,
    draftColumn,
    draftTermType,
    draftValue,
    currentColumn,
    isDirectInputMode,
    needsValueInput,
    resolvedPlaceholder,
    valuePlaceholder,
    fieldOptions,
    getTermTypeOptions,
    termTypeOptions,
    showTermType,
    filterFieldOption,
    setDraftValue,
    onDirectInput,
    onColumnSelect,
    onTermTypeChange,
    onApply
  }
}
