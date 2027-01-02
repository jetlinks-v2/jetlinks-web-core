import { useConditionSubmission } from './useConditionSubmission'
import { useConditionLookups } from './useConditionLookups'
import { useConditionLabels } from './useConditionLabels'
import { hasTermValue as hasValue, isNilValue, matchesConditionSchema } from './termValue'
import type { PropType } from 'vue'
import {
  getTermKey,
  fieldSwitchRules,
  isDirectTextTerm,
  isPopupValueTerm,
  cloneValue,
  getTermTypeOptions,
  getRecommendedTermType,
  buildInitialValue,
  convertValue,
  getTermTypeReadableText
} from './termEditing'
import {
  getNormalizedFieldTokens,
  getFieldSearchText,
  normalizeQuickKeyword,
  useQuickSuggestion
} from './useQuickSuggestion'
import { useI18n } from 'vue-i18n'
import { randomString } from '@jetlinks-web/utils'
import { isConditionFieldNullaryTermType, resolveConditionFields } from './schema'
import { useConditionOverflow } from './useConditionOverflow'
import { useConditionFieldSuggestions } from './useConditionFieldSuggestions'
import { useConditionFields } from './useConditionFields'
import { ConditionMatchRank, getConditionMatchRank } from './matching'
import type {
  ConditionFilterChangePayload,
  ConditionFilterCommonField,
  ConditionFilterExpose,
  ConditionFilterField,
  ConditionFilterLegacySearchPayload,
  ConditionFilterSubmitOptions,
  ConditionFieldQuickSuggestion,
  ConditionFilterTerm,
  ConditionFieldResolver
} from './types'
import type { SearchItem } from '../Search/Filter/typing'
import {
  buildQueryFilter,
  buildWhereExpression,
  cloneTerms,
  encodeConditionFilterQuery,
  isConditionGroup,
  isSameTerms,
  restoreConditionTerms,
  parseWhereExpression
} from './utils'
import { ref, reactive, computed, watch, nextTick, toRaw, type ExtractPropTypes } from 'vue'

type TokenKind = 'logic' | 'field' | 'operator' | 'value'

type EditorMode = 'tail' | 'field' | 'value'

type FieldQuickSuggestion = ConditionFieldQuickSuggestion & { field?: ConditionFilterField }

export const conditionFilterProps = {
  compact: {
    type: Boolean,
    default: true
  },
  fields: {
    type: Array as PropType<ConditionFilterField[]>,
    default: () => []
  },
  columns: {
    type: Array as PropType<SearchItem[]>,
    default: () => []
  },
  modelValue: {
    type: Array as PropType<ConditionFilterTerm[]>,
    default: () => []
  },
  where: {
    type: String,
    default: ''
  },
  placeholder: {
    type: String,
    default: ''
  },
  commonFields: {
    type: Array as PropType<ConditionFilterCommonField[]>,
    default: () => []
  },
  disabled: {
    type: Boolean,
    default: false
  },
  resolveFields: Function as PropType<ConditionFieldResolver>,
  fieldContext: { type: [String, Number], default: '' }
}

/** 维护编辑草稿、外部回填和查询提交，组件只组合条件条与操作区。 */
export function useConditionFilter(
  props: Readonly<ExtractPropTypes<typeof conditionFilterProps>>,
  emit: {
    (e: 'update:modelValue', value: ConditionFilterTerm[]): void
    (e: 'update:where', value: string): void
    (e: 'change', value: ConditionFilterChangePayload): void
    (e: 'search', value: ConditionFilterLegacySearchPayload): void
  }
) {
  const fieldBlurLock = ref(false)

  const { t: $t, locale } = useI18n()

  const resolvedPlaceholder = computed(() => props.placeholder || $t('components.ConditionFilter.placeholder.add'))

  const logicOptions = computed(() => [
    { label: $t('components.ConditionFilter.logic.and'), value: 'and' },
    { label: $t('components.ConditionFilter.logic.or'), value: 'or' }
  ])

  const rootRef = ref<HTMLElement>()
  const contentRef = ref<HTMLElement>()
  const overflowMoreRef = ref<HTMLElement>()

  const editorMode = ref<EditorMode>('tail')
  const editingTermKey = ref<string>()
  const fieldKeyword = ref('')
  const fieldComposing = ref(false)
  const valueKeyword = ref('')
  const fieldPanelActiveIndex = ref(-1)
  const fieldPanelOpen = ref(false)
  const nextTailFocusOpenState = ref<boolean>()
  const operatorPanelTermKey = ref<string>()
  const valuePanelTermKey = ref<string>()
  const valuePanelOpenVersion = ref(0)

  const {
    columnsMap,
    getOptionList,
    hasResolvedOptionValues,
    getOptionLabel,
    syncColumnsContext,
    createOptionsLoader
  } = useConditionLookups()
  const valueEditorSeedMap = reactive<Record<string, any>>({})
  const pendingEmptyRemovalKeys = new Set<string>()
  let keepEmptyValueOnBlur = false

  const baseFields = computed(() => resolveConditionFields(props.fields, props.columns))
  // 空草稿和无参操作都没有 value。只记住该条件第一次确认的语义，编辑或重绑后按新条件重新判断。
  const boundNullary = new WeakMap<ConditionFilterTerm, boolean>()
  const matchesEmpty = (term: ConditionFilterTerm, nullary: boolean) => {
    const raw = toRaw(term)
    if (!boundNullary.has(raw)) boundNullary.set(raw, nullary)
    return boundNullary.get(raw) === nullary
  }
  let pendingWhere: { expression: string; terms: ConditionFilterTerm[] } | undefined
  const readInput = (terms: ConditionFilterTerm[], where: string | undefined, fields: ConditionFilterField[]) => {
    pendingWhere = undefined
    if (!where?.trim()) return restoreConditionTerms(terms, fields)
    const parsed = parseWhereExpression(where, fields)
    if (!parsed.length) return restoreConditionTerms(terms, fields)
    const known = new Set(fields.map(field => field.dataIndex))
    const clauses = leaves(parsed)
    // where 只表达已提交条件，独立操作符不能在字段解析后降为未填草稿。
    for (const term of clauses) if (term.value === undefined) boundNullary.set(term, true)
    if (clauses.some(term => !known.has(term.column!))) {
      pendingWhere = { expression: where, terms: cloneTerms(parsed) }
    }
    return parsed
  }
  function leaves(terms: ConditionFilterTerm[]): ConditionFilterTerm[] {
    return terms.flatMap(term => isConditionGroup(term) ? leaves(term.terms) : [term])
  }
  const termsModel = ref<ConditionFilterTerm[]>(readInput(props.modelValue, props.where, baseFields.value))
  const fieldResolver = computed<ConditionFieldResolver | undefined>(() => {
    if (props.resolveFields) return props.resolveFields
    const resolvers = baseFields.value.flatMap((field) =>
      field.search?.resolveFields ? [field.search.resolveFields] : []
    )
    return resolvers.length
      ? async (columns, context) => (await Promise.all(resolvers.map((resolve) => resolve(columns, context)))).flat()
      : undefined
  })
  const {
    fields: resolvedFields,
    loading: fieldSchemasLoading,
    error: fieldResolutionError,
    register: registerField,
    reload: reloadFields
  } = useConditionFields(
    baseFields,
    termsModel,
    fieldResolver,
    computed(() => JSON.stringify([props.fieldContext, locale?.value]))
  )

  const searchColumns = computed(() => {
    return resolvedFields.value
      .map((column, index) => ({
        ...column,
        sortIndex: column.search?.sortIndex ?? index
      }))
      .filter((item) => item.search)
      .sort((a, b) => {
        const fixedSort = Number(Boolean(b.search?.fixed)) - Number(Boolean(a.search?.fixed))
        if (fixedSort !== 0) {
          return fixedSort
        }

        const firstSort = Number(Boolean(b.search?.first)) - Number(Boolean(a.search?.first))
        if (firstSort !== 0) {
          return firstSort
        }

        return a.sortIndex - b.sortIndex
      })
  })

  const commonFieldOrderMap = computed(() => {
    return props.commonFields.reduce((acc, item, index) => {
      const value = typeof item === 'string' ? item : item.value
      acc.set(value, index)
      return acc
    }, new Map<string, number>())
  })

  const orderedSearchColumns = computed(() => {
    return [...searchColumns.value].sort((a, b) => {
      const aOrder = commonFieldOrderMap.value.get(a.dataIndex)
      const bOrder = commonFieldOrderMap.value.get(b.dataIndex)

      if (aOrder !== undefined || bOrder !== undefined) {
        if (aOrder === undefined) {
          return 1
        }

        if (bOrder === undefined) {
          return -1
        }

        if (aOrder !== bOrder) {
          return aOrder - bOrder
        }
      }

      return (a.sortIndex || 0) - (b.sortIndex || 0)
    })
  })

  const { getFieldQuickSuggestion } = useQuickSuggestion({ getOptionList, getOptionLabel })

  const {
    entries: suggestionEntries,
    loading: fieldSuggestionsLoading,
    error: fieldSuggestionsError,
    hasMore: fieldSuggestionsHasMore,
    loadMore: loadMoreFields,
    remember: rememberField
  } = useConditionFieldSuggestions(
    orderedSearchColumns,
    fieldKeyword,
    fieldPanelOpen,
    fieldComposing,
    computed(() => cloneTerms(termsModel.value, { stripKey: true }))
  )

  const fieldOptions = computed<
    Array<ConditionFilterField & { optionKey?: string; quickSuggestion?: FieldQuickSuggestion }>
  >(() => {
    const keyword = normalizeQuickKeyword(fieldKeyword.value)
    const localFields = orderedSearchColumns.value.filter((field) => !field.search?.loadSuggestions)

    const remote = suggestionEntries.value.map(({ field, suggestion, recent }) => {
      const rank = getConditionMatchRank(keyword, [suggestion.title, suggestion.description || ''])
      return {
        ...field,
        title: suggestion.title,
        description: suggestion.description,
        optionKey: JSON.stringify([field.dataIndex, suggestion.key]),
        quickSuggestion: { ...suggestion, score: suggestion.score || 0 },
        fieldRank: rank,
        matchRank: rank,
        matchScore: suggestion.score || 0,
        recent
      }
    })
    const remoteColumns = new Set(
      suggestionEntries.value.filter((entry) => entry.suggestion.field).map((entry) => entry.field.dataIndex)
    )
    if (!keyword)
      return [
        ...remote.filter((field) => field.recent),
        ...localFields.filter((field) => !remoteColumns.has(field.dataIndex)),
        ...remote.filter((field) => !field.recent)
      ]
    const normalizedKeyword = keyword.toLowerCase()
    const local = localFields
      .map((item) => {
        const fieldRank = getConditionMatchRank(keyword, getNormalizedFieldTokens(item))
        const fieldMatched = getFieldSearchText(item).includes(normalizedKeyword)
        const rawQuickSuggestion = getFieldQuickSuggestion(item, keyword)
        const preferFieldOnly =
          fieldMatched &&
          (rawQuickSuggestion?.value === undefined ||
            (typeof rawQuickSuggestion.value === 'string' &&
              normalizeQuickKeyword(rawQuickSuggestion.value) === keyword))
        const quickSuggestion = preferFieldOnly ? undefined : rawQuickSuggestion
        if (!fieldMatched && !quickSuggestion) return undefined
        return {
          ...item,
          description: quickSuggestion?.description || item.description,
          quickSuggestion,
          fieldRank,
          matchRank: Math.min(
            fieldRank,
            getConditionMatchRank(
              keyword,
              getOptionList(item).flatMap((option: Record<string, unknown>) => [option.label, option.value])
            )
          ),
          matchScore: quickSuggestion?.score || 0
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== undefined)
    return [...local.filter((field) => !remoteColumns.has(field.dataIndex)), ...remote].sort((left, right) => {
      const matchSort = left.matchRank - right.matchRank || left.fieldRank - right.fieldRank
      if (matchSort !== 0) return matchSort
      if (left.matchRank !== ConditionMatchRank.None) return 0
      const scoreSort = Number(right?.matchScore || 0) - Number(left?.matchScore || 0)

      if (scoreSort !== 0) {
        return scoreSort
      }

      return 0
    })
  })

  const activeFieldOption = computed(() => {
    if (fieldPanelActiveIndex.value < 0) {
      return undefined
    }

    return fieldOptions.value[fieldPanelActiveIndex.value]
  })

  const payload = computed<ConditionFilterChangePayload>(() => {
    const filter = buildQueryFilter(termsModel.value, resolvedFields.value)
    const terms = cloneTerms(filter.terms, { stripKey: true })
    return {
      terms,
      filter: {
        terms
      },
      where: buildWhereExpression(termsModel.value, resolvedFields.value)
    }
  })

  const getTermColumn = (term?: ConditionFilterTerm) => term?.column ? columnsMap[term.column] : undefined
  const hasTermValue = (term: ConditionFilterTerm) => hasValue(term, getTermColumn)

  const fieldSchemasError = computed(() => fieldResolutionError.value || (!fieldSchemasLoading.value &&
    termsModel.value.some(term => !matchesConditionSchema(term, columnsMap, matchesEmpty))))
  const fieldsBlocked = computed(() => fieldSchemasLoading.value || fieldSchemasError.value)
  const { emitSearch, markSearchSource, confirmAutoSearch, startWatching } = useConditionSubmission({
    fieldsBlocked,
    termsModel,
    hasTermValue,
    payload,
    emit
  })

  const hasAnyTerms = computed(() => termsModel.value.length > 0)

  const getTermIndex = (termKey?: string) => {
    return termsModel.value.findIndex((item) => item.key === termKey)
  }

  const getNextTermKey = (termKey?: string) => {
    const index = getTermIndex(termKey)

    return index >= 0 ? termsModel.value[index + 1]?.key : undefined
  }

  const getTerm = (termKey?: string) => {
    const index = getTermIndex(termKey)
    return index === -1 ? undefined : termsModel.value[index]
  }

  const { shouldKeepTermTypeOnFieldSwitch, canReuseFieldValueOnSwitch } = fieldSwitchRules({
    getTermColumn,
    hasResolvedOptionValues
  })

  const {
    getFieldLabel,
    getGroupLabel,
    isLogicTypeSelected,
    showTermOperator,
    getTermTypeTooltip,
    getValuePlaceholder,
    getValueLabel,
    getValueTooltip,
    setValueDraft,
    setValuePanelKeyword,
    getValuePanelKeyword,
    getDisplayValueLabel,
    summary,
    logicCompactLabelMap,
    valueDraftMap,
    valuePanelKeywordMap
  } = useConditionLabels({ columnsMap, getOptionLabel, termsModel, valuePanelTermKey })

  const {
    expanded: compactExpanded,
    showSummary: compactSummary,
    focused: compactFocused,
    focusOut: compactFocusOut,
    finish: finishOverflow
  } = useConditionOverflow({
    enabled: () => props.compact,
    shell: rootRef,
    content: contentRef,
    more: overflowMoreRef,
    label: summary,
    panelsOpen: () => fieldPanelOpen.value || !!operatorPanelTermKey.value || !!valuePanelTermKey.value
  })
  function openCompactEditor() {
    compactFocused.value = true
    focusTailInput(false)
  }
  function finishCompactEditor() {
    if (editorMode.value === 'value') commitTextValue({ focusTail: false })
    confirmAutoSearch()
    setTailMode()
    finishOverflow()
  }
  function onCompactFocusIn(event: FocusEvent) {
    if (event.target !== overflowMoreRef.value) compactFocused.value = true
  }
  const fieldPanelVisible = computed(
    () => fieldPanelOpen.value && !valuePanelTermKey.value && !operatorPanelTermKey.value
  )

  /**
   * 兼容旧 Search 的默认筛选：defaultValue 可在清空后恢复，defaultOnceValue 仅首次注入。
   */
  const createDefaultTerms = (includeOnceValue: boolean) => {
    const terms = searchColumns.value
      .map((column) => {
        const search = column.search
        if (!search) {
          return undefined
        }

        const defaultValue =
          search.defaultValue !== undefined
            ? search.defaultValue
            : includeOnceValue
              ? search.defaultOnceValue
              : undefined

        if (defaultValue === undefined) {
          return undefined
        }

        const termType = search.defaultTermType || getRecommendedTermType(column) || 'eq'
        const term: ConditionFilterTerm = {
          column: column.dataIndex,
          termType,
          value: buildInitialValue(termType, defaultValue, column),
          key: randomString(10)
        }

        return hasTermValue(term) ? term : undefined
      })
      .filter(Boolean) as ConditionFilterTerm[]

    return terms.map((term, index) => ({
      ...term,
      type: index ? 'and' : undefined
    }))
  }

  const ensureTermOptionsLoaded = (terms: ConditionFilterTerm[] = termsModel.value) => {
    terms.forEach((term) => {
      if (isConditionGroup(term)) {
        ensureTermOptionsLoaded(term.terms || [])
        return
      }

      createOptionsLoader(getTermColumn(term), term)
    })
  }

  const syncInput = (terms: ConditionFilterTerm[] = [], where?: string) => {
    if (!where?.trim() && isSameTerms(termsModel.value, terms)) return
    // 重新解析期间缓存的旧字段只用于显示，不能决定新输入的值类型。
    const next = readInput(terms, where, fieldSchemasLoading.value || fieldResolutionError.value
      ? baseFields.value : resolvedFields.value)
    // 待解析的 false 与 "false" 暂时同值，仍需保留最新表达式对应的条件键。
    if (!pendingWhere && isSameTerms(termsModel.value, next)) return
    markSearchSource()
    termsModel.value = next
  }

  const focusEditorInput = () => {
    nextTick(() => {
      rootRef.value?.querySelector<HTMLInputElement>('.condition-filter__text-input')?.focus?.()
    })
  }

  const getActiveTextInput = () => {
    const activeElement = document.activeElement as HTMLElement | null

    if (!activeElement?.classList?.contains('condition-filter__text-input')) {
      return undefined
    }

    return activeElement
  }

  const isInlineEditorFocused = () => {
    return !!getActiveTextInput()
  }

  const setTailMode = (options?: { focus?: boolean; open?: boolean; keyword?: string }) => {
    if (valuePanelTermKey.value) {
      delete valueDraftMap[valuePanelTermKey.value]
      delete valueEditorSeedMap[valuePanelTermKey.value]
    }

    editorMode.value = 'tail'
    editingTermKey.value = undefined
    valueKeyword.value = ''
    fieldKeyword.value = options?.keyword ?? ''
    fieldPanelActiveIndex.value = 0
    fieldPanelOpen.value = options?.open ?? false
    operatorPanelTermKey.value = undefined
    valuePanelTermKey.value = undefined

    if (options?.focus) {
      nextTailFocusOpenState.value = options?.open ?? false
      focusEditorInput()
      return
    }

    nextTailFocusOpenState.value = undefined
  }

  const focusTailInput = (open = true) => {
    if (props.disabled) {
      return
    }

    setTailMode({
      focus: true,
      open
    })
  }

  const focusTermFieldChip = (termKey?: string) => {
    if (!termKey) {
      return
    }

    nextTick(() => {
      const termElement = Array.from(
        rootRef.value?.querySelectorAll<HTMLElement>('.condition-filter__term') || []
      ).find((item) => item.dataset.termKey === termKey)

      termElement?.querySelector<HTMLElement>('[data-condition-focusable="true"][data-token-kind="field"]')?.focus?.()
    })
  }

  const focusNextCondition = (termKey?: string) => {
    const nextTermKey = getNextTermKey(termKey)

    if (nextTermKey) {
      focusTermFieldChip(nextTermKey)
      return
    }

    focusTailInput(false)
  }

  const applyTermUpdate = (
    termKey: string,
    value: Partial<ConditionFilterTerm>,
    source: ConditionFilterSubmitOptions['source'] = 'commit'
  ) => {
    const index = getTermIndex(termKey)

    if (index === -1) {
      return
    }

    const current = termsModel.value[index]
    const nextItem: ConditionFilterTerm = {
      ...current,
      ...value,
      key: termKey,
      type: index ? current.type || 'and' : undefined
    }

    if (
      JSON.stringify({
        column: current.column,
        termType: current.termType,
        value: current.value,
        type: current.type
      }) ===
      JSON.stringify({
        column: nextItem.column,
        termType: nextItem.termType,
        value: nextItem.value,
        type: nextItem.type
      })
    ) {
      return
    }

    markSearchSource(source)
    termsModel.value.splice(index, 1, nextItem)
    delete valueDraftMap[termKey]
  }

  const startFieldEdit = (termKey: string) => {
    if (props.disabled) {
      return
    }

    editorMode.value = 'field'
    editingTermKey.value = termKey
    fieldKeyword.value = ''
    fieldPanelActiveIndex.value = 0
    valueKeyword.value = ''
    fieldPanelOpen.value = true
    operatorPanelTermKey.value = undefined
    valuePanelTermKey.value = undefined
    focusEditorInput()
  }

  const startValueEdit = (termKey: string, initialValue?: string) => {
    if (props.disabled) {
      return
    }

    const term = getTerm(termKey)
    const column = getTermColumn(term)

    if (!term || !isDirectTextTerm(column, term.termType)) {
      return
    }

    editorMode.value = 'value'
    editingTermKey.value = termKey
    fieldPanelOpen.value = false
    operatorPanelTermKey.value = undefined
    valuePanelTermKey.value = undefined
    valueKeyword.value = initialValue ?? (isNilValue(term.value) ? '' : String(term.value))
    focusEditorInput()
  }

  const activatePopupValueTerm = (termKey: string) => {
    nextTailFocusOpenState.value = false
    editorMode.value = 'tail'
    editingTermKey.value = undefined
    fieldKeyword.value = ''
    fieldPanelOpen.value = false
    operatorPanelTermKey.value = undefined
    valuePanelTermKey.value = termKey

    nextTick(() => {
      if (valuePanelTermKey.value === termKey) {
        fieldPanelOpen.value = false
      }
    })
  }

  const applyFieldSelection = (termKey: string, columnKey: string, selectedSuggestion?: FieldQuickSuggestion) => {
    const term = getTerm(termKey)
    const column = columnsMap[columnKey]
    const selectedFieldOption = fieldOptions.value.find((item) => item.dataIndex === columnKey) as
      (ConditionFilterField & { quickSuggestion?: FieldQuickSuggestion }) | undefined
    const quickSuggestion = selectedSuggestion || selectedFieldOption?.quickSuggestion

    if (!term || !column?.search) {
      return
    }

    const termOptions = getTermTypeOptions(column)
    const nextTermType =
      (quickSuggestion?.termType &&
        termOptions.some((item) => item.value === quickSuggestion.termType) &&
        quickSuggestion.termType) ||
      (shouldKeepTermTypeOnFieldSwitch(term, column) &&
        term.termType &&
        termOptions.some((item) => item.value === term.termType) &&
        term.termType) ||
      column.search.defaultTermType ||
      getRecommendedTermType(column) ||
      'eq'

    const nextValue =
      quickSuggestion?.draftValue !== undefined
        ? term.column === columnKey
          ? term.value
          : undefined
        : quickSuggestion?.value !== undefined
          ? cloneValue(quickSuggestion.value)
          : canReuseFieldValueOnSwitch(term, column, nextTermType)
            ? convertValue(column, term.termType, nextTermType, term.value)
            : buildInitialValue(nextTermType, column.search.defaultValue, column)

    const nextTerm = {
      ...term,
      column: columnKey,
      termType: nextTermType,
      value: nextValue
    }

    applyTermUpdate(termKey, {
      column: columnKey,
      termType: nextTermType,
      value: nextValue
    })

    createOptionsLoader(column, nextTerm)
    fieldKeyword.value = ''
    fieldPanelActiveIndex.value = 0
    fieldPanelOpen.value = false
    setValuePanelKeyword(termKey, quickSuggestion?.panelKeyword)

    if (quickSuggestion?.draftValue !== undefined) {
      valueEditorSeedMap[termKey] = cloneValue(quickSuggestion.draftValue)
      activatePopupValueTerm(termKey)
      return
    }

    if (hasTermValue(nextTerm)) {
      delete valuePanelKeywordMap[termKey]
      setTailMode({ focus: true })
      return
    }

    if (isDirectTextTerm(column, nextTermType)) {
      startValueEdit(termKey, quickSuggestion?.panelKeyword || (isNilValue(nextValue) ? '' : String(nextValue)))
      return
    }

    activatePopupValueTerm(termKey)
  }

  const onSelectField = async (optionKey: string) => {
    const option = fieldOptions.value.find((item) => (item.optionKey || item.dataIndex) === optionKey)
    const columnKey = option?.dataIndex || optionKey
    if (option) rememberField(columnKey)
    if (option && (option.quickSuggestion?.field || !columnsMap[columnKey])) {
      registerField(option.quickSuggestion?.field || option)
      await nextTick()
    }
    let termKey = editingTermKey.value

    if (editorMode.value !== 'field' || !termKey) {
      const nextTerm: ConditionFilterTerm = {
        key: randomString(10),
        type: termsModel.value.length ? 'and' : undefined
      }

      termsModel.value.push(nextTerm)
      termKey = nextTerm.key
    }

    if (!termKey) {
      return
    }

    applyFieldSelection(termKey, columnKey, option?.quickSuggestion)
  }

  const onChangeLogic = (index: number, type: string) => {
    if (!termsModel.value[index]) {
      return
    }

    markSearchSource()
    termsModel.value[index].type = type
  }

  const onTermTypeChange = (termKey: string, nextTermType: string) => {
    const term = getTerm(termKey)
    const column = getTermColumn(term)

    if (!term) {
      return
    }

    const nextValue = convertValue(column, term.termType, nextTermType, term.value)
    operatorPanelTermKey.value = undefined
    applyTermUpdate(termKey, {
      termType: nextTermType,
      value: nextValue
    })

    if (isConditionFieldNullaryTermType(column?.search, nextTermType)) {
      setTailMode({ focus: true })
      return
    }

    if (isDirectTextTerm(column, nextTermType)) {
      if (
        !hasTermValue({
          ...term,
          termType: nextTermType,
          value: nextValue
        })
      ) {
        startValueEdit(termKey, '')
        return
      }

      setTailMode({ focus: true })
      return
    }

    activatePopupValueTerm(termKey)
  }

  const onRemoveTerm = (termKey: string, options?: { focusTail?: boolean }) => {
    const index = getTermIndex(termKey)

    if (index === -1) {
      return
    }

    markSearchSource()
    termsModel.value.splice(index, 1)
    delete valueDraftMap[termKey]
    delete valueEditorSeedMap[termKey]
    delete valuePanelKeywordMap[termKey]
    pendingEmptyRemovalKeys.delete(termKey)

    if (termsModel.value[0]) {
      delete termsModel.value[0].type
    }

    if (editingTermKey.value === termKey || valuePanelTermKey.value === termKey) {
      setTailMode({ focus: options?.focusTail !== false })
    }
  }

  const removeTailToken = () => {
    const lastTerm = termsModel.value[termsModel.value.length - 1]

    if (!lastTerm?.key) {
      return
    }

    onRemoveTerm(lastTerm.key)
  }

  const commitTextValue = (options?: { focusTail?: boolean; allowEmpty?: boolean; focusNext?: boolean }) => {
    const termKey = editingTermKey.value
    const term = getTerm(termKey)

    if (!term || !termKey) {
      return
    }

    const nextValue = valueKeyword.value
    const shouldFocusNext = options?.focusNext

    if (!nextValue) {
      if (options?.allowEmpty) {
        applyTermUpdate(termKey, {
          value: undefined
        })

        setTailMode({ focus: !shouldFocusNext && options?.focusTail })

        if (shouldFocusNext) {
          focusNextCondition(termKey)
        }
        return
      }

      onRemoveTerm(termKey, {
        focusTail: !shouldFocusNext
      })

      if (shouldFocusNext) {
        focusNextCondition(termKey)
      }
      return
    }

    applyTermUpdate(termKey, {
      value: nextValue
    })

    setTailMode({ focus: !shouldFocusNext && options?.focusTail })

    if (shouldFocusNext) {
      focusNextCondition(termKey)
    }
  }

  const triggerSearch = () => {
    // 鼠标搜索保留输入焦点，在这里一次性确认草稿并查询，避免失焦先请求一次。
    if (editorMode.value === 'value') commitTextValue({ focusTail: true })
    emitSearch()
  }

  const onApplyPanelValue = (termKey: string, value: ConditionFilterTerm, options?: ConditionFilterSubmitOptions) => {
    const currentTerm = getTerm(termKey)
    delete valueDraftMap[termKey]
    delete valueEditorSeedMap[termKey]
    delete valuePanelKeywordMap[termKey]

    if (!hasTermValue(value)) {
      if (options?.allowEmpty) {
        if (options?.close === false && currentTerm && hasTermValue(currentTerm)) {
          pendingEmptyRemovalKeys.add(termKey)
        } else {
          pendingEmptyRemovalKeys.delete(termKey)
        }

        applyTermUpdate(
          termKey,
          {
            termType: value.termType,
            value: cloneValue(value.value)
          },
          options.source
        )

        if (options?.close === false) {
          valuePanelTermKey.value = termKey
          fieldPanelOpen.value = false
          editorMode.value = 'tail'
          editingTermKey.value = undefined
          return
        }

        setTailMode({ focus: true })
        return
      }

      onRemoveTerm(termKey)
      return
    }

    pendingEmptyRemovalKeys.delete(termKey)
    applyTermUpdate(termKey, value, options?.source)
    if (options?.source !== 'input') confirmAutoSearch()

    if (options?.close === false) {
      valuePanelTermKey.value = termKey
      fieldPanelOpen.value = false
      editorMode.value = 'tail'
      editingTermKey.value = undefined
      return
    }

    setTailMode({ focus: true })
  }

  const onClear = () => {
    markSearchSource()
    termsModel.value = createDefaultTerms(false)
    Object.keys(valueDraftMap).forEach((key) => {
      delete valueDraftMap[key]
    })
    Object.keys(valueEditorSeedMap).forEach((key) => delete valueEditorSeedMap[key])
    Object.keys(valuePanelKeywordMap).forEach((key) => {
      delete valuePanelKeywordMap[key]
    })
    setTailMode()
  }

  const onClearAll = () => {
    onClear()
  }

  const exposeApi: ConditionFilterExpose = {
    getTerms: () => cloneTerms(payload.value.terms, { stripKey: true }),
    getFilter: () => ({
      terms: cloneTerms(payload.value.filter.terms, { stripKey: true })
    }),
    getWhere: () => payload.value.where,
    getRouteQuery: () => fieldsBlocked.value ? undefined : encodeConditionFilterQuery(termsModel.value, resolvedFields.value),
    setTerms: (terms) => {
      syncInput(terms)
      setTailMode()
    },
    setFilter: (filter) => {
      syncInput(filter?.terms)
      setTailMode()
    },
    setWhere: (where) => {
      syncInput([], where)
      setTailMode()
    },
    clear: onClear
  }

  const getFocusableElements = () => {
    return Array.from(rootRef.value?.querySelectorAll<HTMLElement>('[data-condition-focusable="true"]') || []).filter(
      (item) => !item.hasAttribute('disabled')
    )
  }

  const resetFieldPanelActiveIndex = () => {
    fieldPanelActiveIndex.value = fieldOptions.value.length ? 0 : -1
  }

  const moveFieldPanelActiveIndex = (offset: number) => {
    if (!fieldOptions.value.length) {
      fieldPanelActiveIndex.value = -1
      return
    }

    const currentIndex = fieldPanelActiveIndex.value < 0 ? 0 : fieldPanelActiveIndex.value
    fieldPanelActiveIndex.value = Math.min(fieldOptions.value.length - 1, Math.max(0, currentIndex + offset))
  }

  const selectActiveFieldOption = () => {
    const option = activeFieldOption.value || fieldOptions.value[0]

    if (option) {
      onSelectField(option.optionKey || option.dataIndex)
    }
  }

  const onFieldOptionHover = (columnKey: string) => {
    const index = fieldOptions.value.findIndex((item) => (item.optionKey || item.dataIndex) === columnKey)

    if (index >= 0) {
      fieldPanelActiveIndex.value = index
    }
  }

  const focusSibling = (current: EventTarget | null, offset: number) => {
    const target = current as HTMLElement | null

    if (!target) {
      return
    }

    const elements = getFocusableElements()
    const index = elements.findIndex((item) => item === target)

    if (index === -1) {
      return
    }

    elements[index + offset]?.focus?.()
  }

  const isCursorAtStart = (event: KeyboardEvent) => {
    const target = event.target as HTMLInputElement
    return (target.selectionStart ?? 0) === 0 && (target.selectionEnd ?? 0) === 0
  }

  const onShellClick = () => {
    if (props.disabled) {
      return
    }

    focusTailInput(true)
  }

  const onTokenActivate = (termKey: string, kind: TokenKind, target?: EventTarget | null) => {
    const term = getTerm(termKey)

    if (!term) {
      return
    }

    if (kind === 'field') {
      startFieldEdit(termKey)
      return
    }

    if (kind === 'value') {
      const column = getTermColumn(term)

      if (isPopupValueTerm(column, term.termType)) {
        activatePopupValueTerm(termKey)
        return
      }

      startValueEdit(termKey)
      return
    }

    ;(target as HTMLElement | null)?.click?.()
  }

  const onTokenKeydown = (event: KeyboardEvent, termKey: string, kind: TokenKind) => {
    if (props.disabled) {
      return
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusSibling(event.currentTarget, -1)
      return
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault()
      focusSibling(event.currentTarget, 1)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      onTokenActivate(termKey, kind, event.currentTarget)
      return
    }

    if (!['Backspace', 'Delete'].includes(event.key)) {
      return
    }

    event.preventDefault()

    if (kind === 'value') {
      onRemoveTerm(termKey)
      return
    }

    onRemoveTerm(termKey)
  }

  const onTailFocus = () => {
    if (props.disabled) {
      return
    }

    editorMode.value = 'tail'
    editingTermKey.value = undefined
    valuePanelTermKey.value = undefined
    resetFieldPanelActiveIndex()
    fieldPanelOpen.value = nextTailFocusOpenState.value ?? true
    nextTailFocusOpenState.value = undefined
  }

  const onTailActivate = () => {
    if (props.disabled) {
      return
    }

    resetFieldPanelActiveIndex()
    fieldPanelOpen.value = true
  }

  const releaseFieldBlurLock = () => {
    requestAnimationFrame(() => {
      fieldBlurLock.value = false
    })
  }

  const onTailBlur = () => {
    fieldBlurLock.value = true
    fieldPanelOpen.value = false
    releaseFieldBlurLock()
  }

  const onTailInput = (event: Event) => {
    fieldKeyword.value = (event.target as HTMLInputElement)?.value || ''
    resetFieldPanelActiveIndex()
    fieldPanelOpen.value = true
  }

  const onTailKeydown = (event: KeyboardEvent) => {
    if (event.isComposing || fieldComposing.value) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!fieldOptions.value.length) {
        return
      }

      event.preventDefault()
      fieldPanelOpen.value = true
      if (!fieldPanelVisible.value || fieldPanelActiveIndex.value < 0) {
        resetFieldPanelActiveIndex()
        return
      }

      moveFieldPanelActiveIndex(event.key === 'ArrowDown' ? 1 : -1)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()

      selectActiveFieldOption()
      return
    }

    if (event.key === 'Escape') {
      fieldPanelOpen.value = false
      fieldKeyword.value = ''
      return
    }

    if (!isCursorAtStart(event) || fieldKeyword.value) {
      return
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusSibling(event.currentTarget, -1)
      return
    }

    if (event.key === 'Backspace') {
      event.preventDefault()
      removeTailToken()
    }
  }

  const onFieldInput = (event: Event) => {
    fieldKeyword.value = (event.target as HTMLInputElement)?.value || ''
    resetFieldPanelActiveIndex()
    fieldPanelOpen.value = true
  }

  const onFieldBlur = () => {
    fieldBlurLock.value = true
    fieldPanelOpen.value = false
    releaseFieldBlurLock()
  }

  const onFieldKeydown = (event: KeyboardEvent) => {
    if (event.isComposing || fieldComposing.value) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!fieldOptions.value.length) {
        return
      }

      event.preventDefault()
      fieldPanelOpen.value = true
      if (!fieldPanelVisible.value || fieldPanelActiveIndex.value < 0) {
        resetFieldPanelActiveIndex()
        return
      }

      moveFieldPanelActiveIndex(event.key === 'ArrowDown' ? 1 : -1)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()

      selectActiveFieldOption()
      return
    }

    if (event.key === 'Escape') {
      setTailMode({ focus: true })
      return
    }

    if (!isCursorAtStart(event) || fieldKeyword.value) {
      return
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusSibling(event.currentTarget, -1)
      return
    }

    if (event.key === 'Backspace' && editingTermKey.value) {
      event.preventDefault()
      onRemoveTerm(editingTermKey.value)
    }
  }

  const onValueInput = (event: Event) => {
    valueKeyword.value = (event.target as HTMLInputElement)?.value || ''
  }

  const onOperatorChipMouseDown = () => {
    if (editorMode.value === 'value') {
      keepEmptyValueOnBlur = true
    }
  }

  const shouldKeepEmptyTermOnValueBlur = (nextTarget: HTMLElement | null) => {
    if (!nextTarget) {
      return false
    }

    return !!nextTarget.closest?.(
      '.condition-filter__chip--operator, .condition-filter__chip--field, .condition-filter__chip--logic'
    )
  }

  const onValueBlur = (event: FocusEvent) => {
    if (editorMode.value !== 'value') {
      keepEmptyValueOnBlur = false
      return
    }

    const nextTarget = event.relatedTarget as HTMLElement | null
    const allowEmpty = keepEmptyValueOnBlur || shouldKeepEmptyTermOnValueBlur(nextTarget)
    keepEmptyValueOnBlur = false

    commitTextValue({ allowEmpty })
  }

  const onValueKeydown = (event: KeyboardEvent) => {
    if (event.isComposing) return

    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      commitTextValue({ focusNext: true })
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      commitTextValue({ focusTail: true })
      return
    }

    if (event.key === 'Escape') {
      setTailMode({ focus: true })
      return
    }

    if (!isCursorAtStart(event) || valueKeyword.value) {
      return
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusSibling(event.currentTarget, -1)
      return
    }

    if (event.key === 'Backspace' && editingTermKey.value) {
      event.preventDefault()
      onRemoveTerm(editingTermKey.value)
    }
  }

  const onFieldPanelOpenChange = (visible: boolean) => {
    if (visible && valuePanelTermKey.value) {
      fieldPanelOpen.value = false
      return
    }

    if (!visible && (fieldBlurLock.value || isInlineEditorFocused())) {
      return
    }

    fieldPanelOpen.value = visible

    if (visible) {
      resetFieldPanelActiveIndex()
      operatorPanelTermKey.value = undefined
    }

    if (!visible && editorMode.value === 'field') {
      setTailMode()
    }
  }

  const onOperatorPanelOpenChange = (termKey: string, visible: boolean) => {
    if (visible) {
      operatorPanelTermKey.value = termKey
      fieldPanelOpen.value = false
      valuePanelTermKey.value = undefined
      editorMode.value = 'tail'
      editingTermKey.value = undefined
      return
    }

    if (operatorPanelTermKey.value === termKey) {
      operatorPanelTermKey.value = undefined
    }
  }

  const onValuePanelOpenChange = (termKey: string, visible: boolean) => {
    if (visible) {
      valuePanelOpenVersion.value += 1
      activatePopupValueTerm(termKey)
      return
    }

    const draft = valueDraftMap[termKey]
    const currentTerm = getTerm(termKey)
    if (valueEditorSeedMap[termKey] !== undefined && currentTerm && !hasTermValue(currentTerm)) {
      onRemoveTerm(termKey)
      return
    }
    delete valueEditorSeedMap[termKey]

    if (pendingEmptyRemovalKeys.has(termKey) && currentTerm && !hasTermValue(currentTerm)) {
      pendingEmptyRemovalKeys.delete(termKey)
      onRemoveTerm(termKey)
      return
    }

    if (draft && !hasTermValue(draft)) {
      if (currentTerm && hasTermValue(currentTerm)) {
        onRemoveTerm(termKey)
        return
      }

      onApplyPanelValue(termKey, draft, { close: true, allowEmpty: true })
      return
    }

    if (valuePanelTermKey.value === termKey) {
      valuePanelTermKey.value = undefined
    }

    delete valueDraftMap[termKey]
    delete valuePanelKeywordMap[termKey]
    // 关闭输入面板意味着确认当前值，不再等待连续输入的定时任务。
    confirmAutoSearch()
  }

  const onClearTermValue = (termKey: string) => {
    onRemoveTerm(termKey)
  }

  const onFieldCompositionStart = () => {
    fieldComposing.value = true
  }
  const onFieldCompositionEnd = (event: CompositionEvent) => {
    fieldComposing.value = false
    onFieldInput(event)
  }

  watch(suggestionEntries, (_, previous) => {
    if (!previous.length) resetFieldPanelActiveIndex()
  })

  watch(
    searchColumns,
    (columns) => {
      syncColumnsContext(columns)
      const next = restoreConditionTerms(termsModel.value, resolvedFields.value)
      if (!isSameTerms(termsModel.value, next)) termsModel.value = next
      if (pendingWhere && !fieldSchemasLoading.value && !fieldResolutionError.value) {
        // 按原条件的 key 只回填未改动的值。删除、改组或新增条件不应阻止其他字段恢复类型。
        const original = leaves(pendingWhere.terms)
        const parsed = leaves(parseWhereExpression(pendingWhere.expression, resolvedFields.value))
        if (original.length === parsed.length) {
          const byKey = new Map(original.map((term, index) => [term.key, index]))
          for (const term of leaves(termsModel.value)) {
            const index = byKey.get(term.key)
            if (index !== undefined && isSameTerms([term], [original[index]])) term.value = parsed[index].value
          }
        }
        pendingWhere = undefined
      }
      ensureTermOptionsLoaded()
    },
    { immediate: true, deep: true }
  )
  if (!props.where?.trim() && !termsModel.value.length) termsModel.value = createDefaultTerms(true)

  // 仅忽略当前条件自己的回写。等待字段期间，新的外部输入仍可替换之前的查询。
  watch(
    [() => props.modelValue, () => props.where],
    ([terms, where], [, previousWhere]) => {
      if (where === previousWhere) syncInput(terms)
      else if (fieldsBlocked.value || where !== payload.value.where) syncInput(terms, where)
    },
    { deep: true }
  )

  watch(
    [termsModel, fieldsBlocked],
    () => {
      ensureTermOptionsLoaded()
      // 只暂缓尚未按声明解析的 where。用户编辑的结构化草稿仍需同步给宿主。
      if (pendingWhere) return
      const terms = cloneTerms(termsModel.value, { stripKey: true })
      if (!isSameTerms(props.modelValue, terms)) emit('update:modelValue', terms)
    },
    // 等本轮外部字段与模型都回填后再同步，避免用旧草稿覆盖宿主的新绑定。
    { immediate: true, deep: true, flush: 'post' }
  )

  watch(
    () => fieldsBlocked.value ? undefined : payload.value.where,
    (where) => {
      if (where === undefined) return
      emit('update:where', where)
    },
    { immediate: true }
  )

  startWatching()

  return {
    $t,
    resolvedPlaceholder,
    logicOptions,
    logicCompactLabelMap,
    termsModel,
    rootRef,
    contentRef,
    overflowMoreRef,
    editorMode,
    editingTermKey,
    fieldKeyword,
    fieldComposing,
    valueKeyword,
    fieldPanelActiveIndex,
    fieldPanelOpen,
    operatorPanelTermKey,
    valuePanelTermKey,
    valuePanelOpenVersion,
    columnsMap,
    valueEditorSeedMap,
    fieldSchemasLoading,
    fieldSchemasError,
    reloadFields,
    fieldSuggestionsLoading,
    fieldSuggestionsError,
    fieldSuggestionsHasMore,
    loadMoreFields,
    fieldOptions,
    activeFieldOption,
    hasAnyTerms,
    getTermKey,
    getTerm,
    getTermColumn,
    getTermTypeOptions,
    isPopupValueTerm,
    getFieldLabel,
    getGroupLabel,
    isLogicTypeSelected,
    getTermTypeReadableText,
    showTermOperator,
    getTermTypeTooltip,
    getValuePlaceholder,
    hasResolvedOptionValues,
    getOptionLabel,
    getValueLabel,
    getValueTooltip,
    setValueDraft,
    getValuePanelKeyword,
    getDisplayValueLabel,
    summary,
    compactExpanded,
    compactSummary,
    compactFocusOut,
    openCompactEditor,
    finishCompactEditor,
    onCompactFocusIn,
    fieldPanelVisible,
    createOptionsLoader,
    startFieldEdit,
    startValueEdit,
    activatePopupValueTerm,
    applyFieldSelection,
    onSelectField,
    onChangeLogic,
    onTermTypeChange,
    onRemoveTerm,
    triggerSearch,
    onApplyPanelValue,
    onClearAll,
    exposeApi,
    selectActiveFieldOption,
    onFieldOptionHover,
    onShellClick,
    onTokenKeydown,
    onTailFocus,
    onTailActivate,
    onTailBlur,
    onTailInput,
    onTailKeydown,
    onFieldInput,
    onFieldBlur,
    onFieldKeydown,
    onValueInput,
    onOperatorChipMouseDown,
    onValueBlur,
    onValueKeydown,
    onFieldPanelOpenChange,
    onOperatorPanelOpenChange,
    onValuePanelOpenChange,
    onClearTermValue,
    onFieldCompositionStart,
    onFieldCompositionEnd
  }
}
