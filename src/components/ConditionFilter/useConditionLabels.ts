import { reactive, computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { conditionDateLabels } from './dateLabels'
import { hasTermValue, isNilValue } from './termValue'
import { getTermKey, getTermTypeOptions, getResolvedTermTypeOption, getTermTypeReadableText } from './termEditing'
import { getTermTypeDescription } from '../Search/Filter/setting'
import { normalizeQuickKeyword } from './useQuickSuggestion'
import { getConditionValueField, getNestedConditionFields, isConditionFieldNullaryTermType, isConditionFieldRangeTermType, isNestedConditionTerm } from './schema'
import { enumValueText, isValueRecord, presentationValue, valueFieldName, valueFields } from '../../object-capability/valueDisplay'
import type { ObjectValueType } from '../../object-capability/types'
import { isConditionGroup, normalizeInputTerms } from './utils'
import { buildConditionSummary } from './summary'
import { durationText } from './duration'
import type { ConditionFilterField, ConditionFilterTerm } from './types'
import type { useConditionLookups } from './useConditionLookups'

type LabelContext = Pick<ReturnType<typeof useConditionLookups>, 'columnsMap' | 'getOptionLabel'> & {
  termsModel: Ref<ConditionFilterTerm[]>
  valuePanelTermKey: Ref<string | undefined>
}

/** 未提交的值仅用于当前面板预览，折叠摘要始终由已确定的条件生成。 */
export function useConditionLabels({ columnsMap, getOptionLabel, termsModel, valuePanelTermKey }: LabelContext) {
  const { t: $t, locale } = useI18n()
  const getTermColumn = (term?: ConditionFilterTerm) => (term?.column ? columnsMap[term.column] : undefined)
  const valueDraftMap = reactive<Record<string, ConditionFilterTerm | undefined>>({})
  const valuePanelKeywordMap = reactive<Record<string, string | undefined>>({})
  const logicCompactLabelMap = computed(() => ({
    and: $t('components.ConditionFilter.logic.andCompact'),
    or: $t('components.ConditionFilter.logic.orCompact')
  }))

  const getFieldLabel = (columnKey?: string) => {
    const column = columnKey ? columnsMap[columnKey] : undefined
    return column?.title || $t('components.ConditionFilter.fieldSelect.unavailable')
  }

  const countGroupLeaves = (term?: ConditionFilterTerm): number => {
    if (!term) {
      return 0
    }

    if (!isConditionGroup(term)) {
      return 1
    }

    return (term.terms || []).reduce((total, item) => total + countGroupLeaves(item), 0)
  }

  const getGroupLabel = (term?: ConditionFilterTerm) => {
    const total = countGroupLeaves(term)
    return total
      ? $t('components.ConditionFilter.group.withCount', { total })
      : $t('components.ConditionFilter.group.default')
  }

  const isLogicTypeSelected = (term: ConditionFilterTerm, value: string) => {
    return (term.type || 'and') === value
  }

  // 自定义编辑器已完整描述条件且只有一种操作时，省略重复的操作符。
  const showTermOperator = (term: ConditionFilterTerm) => {
    const column = getTermColumn(term)
    const options = getTermTypeOptions(column)
    return !(
      column?.search?.type === 'component' &&
      column.search.formatValuePreview &&
      !isConditionFieldNullaryTermType(column.search, term.termType) &&
      options.length === 1 &&
      options[0].value === term.termType
    )
  }

  const getTermTypeTooltip = (termType?: string, column?: ConditionFilterField) => {
    const option = getResolvedTermTypeOption(termType, column)
    return option?.description || getTermTypeDescription(termType)
  }

  const getValuePlaceholder = (term: ConditionFilterTerm) => {
    return (
      getTermColumn(term)?.search?.componentProps?.placeholder || $t('components.ConditionFilter.placeholder.value')
    )
  }

  const { formatDateValue, formatDateTooltipValue, getDateRangeLabel } = conditionDateLabels($t)

  const formatInputValue = (value: unknown, type?: ObjectValueType): string => {
    if (isNilValue(value)) return ''
    if (Array.isArray(value)) return value.map(item => formatInputValue(item, type?.elementType)).join('、')
    const text = enumValueText(value, type, locale.value)
    if (text !== undefined) return text
    if (isValueRecord(value)) {
      return valueFields(value, type).filter(item => !isNilValue(item.value)).map(item =>
        `${valueFieldName(item.metadata, locale.value, item.id)} ${formatInputValue(item.value, item.metadata?.valueType)}`
      ).join('、')
    }
    return String(value)
  }

  const formatScalarValue = (column: ConditionFilterField | undefined, value: any, term?: ConditionFilterTerm) => {
    if (value === '' && Array.isArray(term?.value)) return '""'
    if (isNilValue(value)) {
      return ''
    }

    if (column?.search?.formatValuePreview && term) {
      return column.search.formatValuePreview(value, term, column)
    }

    const searchType = column?.search?.type
    if (searchType === 'duration') return durationText(value, $t)

    if (['select', 'treeSelect', 'tree'].includes(searchType || '')) {
      return getOptionLabel(column, value)
    }

    if (['date', 'time', 'timeRange', 'rangePicker'].includes(searchType || '')) {
      return formatDateValue(column, value)
    }

    const unit = column?.search?.componentProps?.addonAfter
    if (searchType === 'number' && typeof unit === 'string' && unit) return `${String(value)} ${unit}`

    return String(value)
  }

  const getValueLabel = (term: ConditionFilterTerm, column = getTermColumn(term)): string => {
    const nestedFields = getNestedConditionFields(column?.search, term.termType)
    if (nestedFields?.length && Array.isArray(term.value)) {
      const fields = new Map(nestedFields.map((field) => [field.dataIndex, field]))
      return buildConditionSummary(normalizeInputTerms(term.value, nestedFields), {
        valid: (child) => hasTermValue(child, item => fields.get(item.column || '')),
        clause: (child) => {
          const field = fields.get(child.column || '')
          return `${field?.title || child.column} ${getTermTypeReadableText(child.termType, field)} ${getValueLabel(child, field)}`.trim()
        },
        logic: (type) => $t(`components.ConditionFilter.logic.${type}`)
      })
    }

    if (!term.termType || isConditionFieldNullaryTermType(column?.search, term.termType) || !hasTermValue(term, () => column)) {
      return ''
    }

    if (column?.search?.formatValuePreview) {
      return column.search.formatValuePreview(term.value, term, column)
    }

    const input = getConditionValueField(column?.search, term.termType)?.valueType
    if (input) return formatInputValue(presentationValue(term.value, input), input)

    if (Array.isArray(term.value)) {
      if (
        isConditionFieldRangeTermType(column?.search, term.termType) &&
        ['date', 'time', 'timeRange', 'rangePicker'].includes(column?.search?.type || '')
      ) {
        const [start, end] = term.value.filter((item) => !isNilValue(item))

        if (!isNilValue(start) && !isNilValue(end)) {
          const label = getDateRangeLabel(column, start, end)

          if (label) {
            return label
          }
        }
      }

      const values = term.value.filter((item) => item != null).map((item) => formatScalarValue(column, item, term))
      return isConditionFieldRangeTermType(column?.search, term.termType) ? values.join(' ~ ') : values.join('、')
    }

    return formatScalarValue(column, term.value, term)
  }

  const getValueTooltip = (term: ConditionFilterTerm) => {
    const displayTerm = getDisplayTerm(term)
    const column = getTermColumn(displayTerm)

    if (isNestedConditionTerm(column?.search, displayTerm.termType)) return getValueLabel(displayTerm, column)

    if (!displayTerm.termType || isConditionFieldNullaryTermType(column?.search, displayTerm.termType) || !hasTermValue(displayTerm, getTermColumn)) {
      return ''
    }

    if (column?.search?.formatValueTooltip) {
      return column.search.formatValueTooltip(displayTerm.value, displayTerm, column)
    }

    if (column?.search?.formatValuePreview || getConditionValueField(column?.search, displayTerm.termType)) return getValueLabel(displayTerm, column)

    if (Array.isArray(displayTerm.value)) {
      const values = displayTerm.value
        .filter((item) => item != null)
        .map((item) =>
          ['date', 'time', 'timeRange', 'rangePicker'].includes(column?.search?.type || '')
            ? formatDateTooltipValue(column, item)
            : formatScalarValue(column, item, displayTerm)
        )

      return isConditionFieldRangeTermType(column?.search, displayTerm.termType) ? values.join(' ~ ') : values.join('、')
    }

    if (['date', 'time', 'timeRange', 'rangePicker'].includes(column?.search?.type || '')) {
      return formatDateTooltipValue(column, displayTerm.value)
    }

    return formatScalarValue(column, displayTerm.value, displayTerm)
  }

  const setValueDraft = (termKey: string, draft?: ConditionFilterTerm) => {
    if (!termKey) {
      return
    }

    if (!draft) {
      delete valueDraftMap[termKey]
      return
    }

    valueDraftMap[termKey] = {
      ...draft,
      key: termKey
    }
  }

  const setValuePanelKeyword = (termKey: string, keyword?: string) => {
    if (!termKey) {
      return
    }

    const nextKeyword = normalizeQuickKeyword(keyword)

    if (!nextKeyword) {
      delete valuePanelKeywordMap[termKey]
      return
    }

    valuePanelKeywordMap[termKey] = nextKeyword
  }

  const getValuePanelKeyword = (termKey?: string) => {
    if (!termKey) {
      return ''
    }

    return valuePanelKeywordMap[termKey] || ''
  }

  const getDisplayTerm = (term: ConditionFilterTerm) => {
    const termKey = getTermKey(term)
    const draft = termKey ? valueDraftMap[termKey] : undefined

    if (!draft || valuePanelTermKey.value !== termKey) {
      return term
    }

    return {
      ...term,
      ...draft,
      key: termKey
    }
  }

  const getDisplayValueLabel = (term: ConditionFilterTerm) => getValueLabel(getDisplayTerm(term))
  const summarize = (terms: ConditionFilterTerm[]) =>
    buildConditionSummary(terms, {
      valid: term => hasTermValue(term, getTermColumn),
      logic: (type) => logicCompactLabelMap.value[type === 'or' ? 'or' : 'and'],
      clause: (term) => {
        const symbols: Record<string, string> = { eq: '=', not: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤' }
        const operator = showTermOperator(term)
          ? symbols[term.termType || ''] ||
            (['like', 'nlike'].includes(term.termType || '')
              ? $t(`components.ConditionFilter.summary.${term.termType}`)
              : getTermTypeReadableText(term.termType, getTermColumn(term)))
          : ''
        const value = getValueLabel(term)
        return [getFieldLabel(term.column), operator, value].filter(Boolean).join(' ')
      }
    })
  const summary = computed(() => summarize(termsModel.value))

  return {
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
  }
}
