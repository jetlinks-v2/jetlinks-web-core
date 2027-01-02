import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'
import type { ConditionFilterField, ConditionFieldQuickSuggestion } from './types'
import type { useConditionLookups } from './useConditionLookups'
import { convertValue, getTermTypeOptions, getRecommendedTermType, getTermTypeReadableText } from './termEditing'
import { getConditionValueField, isConditionFieldArrayTermType, isConditionFieldNullaryTermType } from './schema'
import { getConditionMatchRank, ConditionMatchRank } from './matching'

type FieldQuickSuggestion = ConditionFieldQuickSuggestion & { field?: ConditionFilterField }

export const normalizeQuickKeyword = (value?: string) => String(value || '').trim()
const previewQuickKeyword = (value?: string, maxLength = 20) => {
  const text = normalizeQuickKeyword(value)

  if (text.length <= maxLength) {
    return text
  }

  return `${text.slice(0, maxLength)}…`
}

export const getNormalizedFieldTokens = (column: ConditionFilterField) => {
  const matchTokens = Array.isArray(column.search?.matchTokens) ? column.search?.matchTokens || [] : []

  return [
    String(column.title || '')
      .trim()
      .toLowerCase(),
    String(column.dataIndex || '')
      .trim()
      .toLowerCase(),
    String(column.description || '')
      .trim()
      .toLowerCase(),
    ...matchTokens.map((item) =>
      String(item || '')
        .trim()
        .toLowerCase()
    )
  ].filter(Boolean)
}

export const getFieldSearchText = (column: ConditionFilterField) => {
  return getNormalizedFieldTokens(column).join(' ')
}

export function useQuickSuggestion({
  getOptionList,
  getOptionLabel
}: Pick<ReturnType<typeof useConditionLookups>, 'getOptionList' | 'getOptionLabel'>) {
  const { t: $t } = useI18n()
  const resolveQuickDateRangeValue = (rawKeyword: string) => {
    const keyword = normalizeQuickKeyword(rawKeyword)

    if (!keyword) {
      return undefined
    }

    const lowerKeyword = keyword.toLowerCase()
    const now = dayjs()
    const shortcutRanges: Record<string, [number, number]> = {
      today: [now.startOf('day').valueOf(), now.endOf('day').valueOf()],
      [$t('components.ConditionFilter.date.today').toLowerCase()]: [
        now.startOf('day').valueOf(),
        now.endOf('day').valueOf()
      ],
      yesterday: [now.subtract(1, 'day').startOf('day').valueOf(), now.subtract(1, 'day').endOf('day').valueOf()],
      [$t('components.ConditionFilter.date.yesterday').toLowerCase()]: [
        now.subtract(1, 'day').startOf('day').valueOf(),
        now.subtract(1, 'day').endOf('day').valueOf()
      ],
      thisweek: [now.startOf('week').valueOf(), now.endOf('week').valueOf()],
      [$t('components.ConditionFilter.date.thisWeek').toLowerCase()]: [
        now.startOf('week').valueOf(),
        now.endOf('week').valueOf()
      ],
      last7days: [now.subtract(6, 'day').startOf('day').valueOf(), now.endOf('day').valueOf()],
      [$t('components.ConditionFilter.date.last7Days').toLowerCase()]: [
        now.subtract(6, 'day').startOf('day').valueOf(),
        now.endOf('day').valueOf()
      ],
      thismonth: [now.startOf('month').valueOf(), now.endOf('month').valueOf()],
      [$t('components.ConditionFilter.date.thisMonth').toLowerCase()]: [
        now.startOf('month').valueOf(),
        now.endOf('month').valueOf()
      ]
    }

    if (shortcutRanges[lowerKeyword]) {
      return shortcutRanges[lowerKeyword]
    }

    const rangeParts = keyword
      .split(/\s*(?:~|～|至|—|–|,|，)\s*/)
      .map((item) => item.trim())
      .filter(Boolean)

    if (rangeParts.length === 2) {
      const startDate = dayjs(rangeParts[0])
      const endDate = dayjs(rangeParts[1])

      if (startDate.isValid() && endDate.isValid()) {
        return [startDate.startOf('day').valueOf(), endDate.endOf('day').valueOf()]
      }
    }

    const isTimestampKeyword = /^\d{13}$/.test(keyword)
    const isDateLikeKeyword = /^\d{4}[-/]\d{1,2}(?:[-/]\d{1,2})?(?:\s+\d{1,2}:\d{1,2}(?::\d{1,2})?)?$/.test(keyword)

    if (!isTimestampKeyword && !isDateLikeKeyword) {
      return undefined
    }

    const singleDate = isTimestampKeyword ? dayjs(Number(keyword)) : dayjs(keyword)

    if (singleDate.isValid()) {
      return [singleDate.startOf('day').valueOf(), singleDate.endOf('day').valueOf()]
    }

    return undefined
  }

  const resolveQuickSelectValue = (column: ConditionFilterField | undefined, rawKeyword: string, termType?: string) => {
    const keyword = normalizeQuickKeyword(rawKeyword).toLowerCase()

    if (!column || !keyword) {
      return undefined
    }

    const matched = getOptionList(column).filter((item: Record<string, any>) => {
      const label = String(item?.label ?? item?.name ?? item?.title ?? item?.value ?? item?.id ?? '').toLowerCase()
      const value = String(item?.value ?? item?.id ?? '').toLowerCase()
      return label.includes(keyword) || value.includes(keyword)
    })

    if (!matched.length) {
      return undefined
    }

    const exactMatched = matched.filter((item: Record<string, any>) => {
      const label = String(item?.label ?? item?.name ?? item?.title ?? item?.value ?? item?.id ?? '').toLowerCase()
      const value = String(item?.value ?? item?.id ?? '').toLowerCase()
      return label === keyword || value === keyword
    })

    const target = exactMatched.length === 1 ? exactMatched[0] : matched.length === 1 ? matched[0] : undefined

    if (!target) {
      return undefined
    }

    const targetValue = target.value ?? target.id

    return isConditionFieldArrayTermType(column.search, termType) ? [targetValue] : targetValue
  }

  const buildQuickSuggestionDescription = (column: ConditionFilterField, termType: string, rawKeyword: string) => {
    const readableLabel = getTermTypeReadableText(termType, column)
    const keywordPreview = previewQuickKeyword(rawKeyword)

    return keywordPreview ? `${readableLabel} ${keywordPreview}` : readableLabel
  }

  // 非空关键词按字段类型生成快捷条件；命中文本字段名时保留字段选择。
  const getFieldQuickSuggestion = (
    column: ConditionFilterField,
    rawKeyword: string
  ): FieldQuickSuggestion | undefined => {
    const search = column.search
    const keyword = normalizeQuickKeyword(rawKeyword)

    if (!search || !keyword) {
      return undefined
    }

    const optionValues = getTermTypeOptions(column).map((item) => item.value)
    const customSuggestion = search.resolveQuickSuggestion?.(keyword, column, {
      options: getTermTypeOptions(column)
    })

    if (customSuggestion) {
      return customSuggestion
    }

    const fallbackTermType = search.defaultTermType || optionValues[0] || 'eq'
    const recommendedTermType = getRecommendedTermType(column) || fallbackTermType
    if (isConditionFieldNullaryTermType(search, recommendedTermType) || getConditionValueField(search, recommendedTermType)) return
    const fieldText = getFieldSearchText(column)
    const keywordLower = keyword.toLowerCase()
    const keywordMatchedByField = fieldText.includes(keywordLower)
    const keywordLooksNumeric = /^-?\d+(\.\d+)?$/.test(keyword)

    if (['select', 'treeSelect', 'tree'].includes(search.type)) {
      const matchedValue = resolveQuickSelectValue(column, keyword, recommendedTermType)

      if (matchedValue !== undefined) {
        return {
          score: 680,
          termType: recommendedTermType,
          value: matchedValue,
          description: buildQuickSuggestionDescription(
            column,
            recommendedTermType,
            getOptionLabel(column, Array.isArray(matchedValue) ? matchedValue[0] : matchedValue)
          )
        }
      }

      const optionMatched = getOptionList(column).some(
        (item: Record<string, unknown>) =>
          getConditionMatchRank(keyword, [item.label, item.value]) !== ConditionMatchRank.None
      )
      if (!keywordMatchedByField && optionMatched) {
        return {
          score: 0,
          termType: recommendedTermType,
          panelKeyword: keyword,
          description: $t('components.ConditionFilter.fieldSelect.chooseMatchingValue')
        }
      }

      if (keywordMatchedByField) {
        return {
          score: 120,
          termType: recommendedTermType
        }
      }

      return undefined
    }

    if (['date', 'time', 'timeRange', 'rangePicker'].includes(search.type)) {
      const rangeValue = resolveQuickDateRangeValue(keyword)

      if (rangeValue) {
        const termType = optionValues.includes('btw') ? 'btw' : recommendedTermType

        return {
          score: 660,
          termType,
          value: rangeValue,
          description: buildQuickSuggestionDescription(column, termType, keyword)
        }
      }

      return keywordMatchedByField
        ? {
            score: 180,
            termType: recommendedTermType,
            description: buildQuickSuggestionDescription(column, recommendedTermType, keyword)
          }
        : undefined
    }

    if (search.type === 'number') {
      if (!keywordLooksNumeric) {
        return keywordMatchedByField
          ? {
              score: 180,
              termType: recommendedTermType,
              description: buildQuickSuggestionDescription(column, recommendedTermType, keyword)
            }
          : undefined
      }

      const termType = recommendedTermType

      return {
        score: 600,
        termType,
        value: convertValue(column, undefined, termType, search.parseNumber?.(keyword) ?? Number(keyword)),
        description: buildQuickSuggestionDescription(column, termType, keyword)
      }
    }

    if (search.type === 'string') {
      if (keywordMatchedByField) {
        return undefined
      }

      const termType = recommendedTermType

      return {
        score: 460,
        termType,
        value: convertValue(column, undefined, termType, keyword),
        description: buildQuickSuggestionDescription(column, termType, keyword)
      }
    }

    return keywordMatchedByField
      ? {
          score: 150,
          termType: recommendedTermType,
          description: buildQuickSuggestionDescription(column, recommendedTermType, keyword)
        }
      : undefined
  }

  return { getFieldQuickSuggestion }
}
