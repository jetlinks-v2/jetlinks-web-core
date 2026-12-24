import dayjs from 'dayjs'
import type { ConditionFilterField } from './types'

/** 单值、范围与提示框共用日期精度和自然周边界。 */
export function conditionDateLabels($t: (key: string) => string) {
  const getDateDisplayFormat = (searchType?: string) => {
    if (searchType === 'time') {
      return 'HH:mm:ss'
    }

    if (searchType === 'date') {
      return 'YYYY-MM-DD'
    }

    return 'YYYY-MM-DD HH:mm'
  }

  const getDateTooltipFormat = (searchType?: string) => {
    if (searchType === 'time') {
      return 'HH:mm:ss'
    }

    if (searchType === 'date') {
      return 'YYYY-MM-DD HH:mm:ss'
    }

    return 'YYYY-MM-DD HH:mm'
  }

  const formatDateValue = (column: ConditionFilterField | undefined, value: dayjs.ConfigType) => {
    const searchType = column?.search?.type
    const dateValue = dayjs(value)

    if (!dateValue.isValid()) {
      return String(value)
    }

    return dateValue.format(getDateDisplayFormat(searchType))
  }

  const formatDateTooltipValue = (column: ConditionFilterField | undefined, value: dayjs.ConfigType) => {
    const searchType = column?.search?.type
    const dateValue = dayjs(value)

    if (!dateValue.isValid()) {
      return String(value)
    }

    return dateValue.format(getDateTooltipFormat(searchType))
  }

  const getWeekRange = (value = dayjs()) => {
    const current = value.startOf('day')
    const weekDay = current.day()
    const diff = weekDay === 0 ? 6 : weekDay - 1
    const start = current.subtract(diff, 'day').startOf('day')
    const end = start.add(6, 'day').endOf('day')
    return { start, end }
  }

  const isExactDateRange = (
    start: dayjs.Dayjs,
    end: dayjs.Dayjs,
    expectedStart: dayjs.Dayjs,
    expectedEnd: dayjs.Dayjs
  ) => {
    return start.valueOf() === expectedStart.valueOf() && end.valueOf() === expectedEnd.valueOf()
  }

  const getPresetDateRangeLabel = (start: dayjs.Dayjs, end: dayjs.Dayjs) => {
    const today = dayjs()
    const todayStart = today.startOf('day')
    const todayEnd = today.endOf('day')
    const yesterday = today.subtract(1, 'day')
    const yesterdayStart = yesterday.startOf('day')
    const yesterdayEnd = yesterday.endOf('day')
    const thisWeek = getWeekRange(today)
    const lastWeek = getWeekRange(today.subtract(7, 'day'))
    const thisMonthStart = today.startOf('month')
    const thisMonthEnd = today.endOf('month')
    const lastMonth = today.subtract(1, 'month')
    const lastMonthStart = lastMonth.startOf('month')
    const lastMonthEnd = lastMonth.endOf('month')
    const thisYearStart = today.startOf('year')
    const thisYearEnd = today.endOf('year')
    const recent7DaysStart = today.subtract(6, 'day').startOf('day')
    const recent30DaysStart = today.subtract(29, 'day').startOf('day')

    if (isExactDateRange(start, end, todayStart, todayEnd)) {
      return $t('components.ConditionFilter.date.today')
    }

    if (isExactDateRange(start, end, yesterdayStart, yesterdayEnd)) {
      return $t('components.ConditionFilter.date.yesterday')
    }

    if (isExactDateRange(start, end, thisWeek.start, thisWeek.end)) {
      return $t('components.ConditionFilter.date.thisWeek')
    }

    if (isExactDateRange(start, end, lastWeek.start, lastWeek.end)) {
      return $t('components.ConditionFilter.date.lastWeek')
    }

    if (isExactDateRange(start, end, thisMonthStart, thisMonthEnd)) {
      return $t('components.ConditionFilter.date.thisMonth')
    }

    if (isExactDateRange(start, end, lastMonthStart, lastMonthEnd)) {
      return $t('components.ConditionFilter.date.lastMonth')
    }

    if (isExactDateRange(start, end, thisYearStart, thisYearEnd)) {
      return $t('components.ConditionFilter.date.thisYear')
    }

    if (isExactDateRange(start, end, recent7DaysStart, todayEnd)) {
      return $t('components.ConditionFilter.date.last7Days')
    }

    if (isExactDateRange(start, end, recent30DaysStart, todayEnd)) {
      return $t('components.ConditionFilter.date.last30Days')
    }

    return undefined
  }

  const getDateRangeLabel = (
    column: ConditionFilterField | undefined,
    startValue: dayjs.ConfigType,
    endValue: dayjs.ConfigType
  ) => {
    const searchType = column?.search?.type
    const start = dayjs(startValue)
    const end = dayjs(endValue)

    if (!start.isValid() || !end.isValid()) {
      return undefined
    }

    const preset = getPresetDateRangeLabel(start, end)

    if (preset) {
      return preset
    }

    if (searchType === 'date') {
      if (start.isSame(end, 'day')) {
        return `${start.format('YYYY-MM-DD')}${$t('components.ConditionFilter.date.sameDaySuffix')}`
      }

      if (start.isSame(end, 'year')) {
        return `${start.format('MM-DD')} ~ ${end.format('MM-DD')}`
      }

      return `${start.format('YYYY-MM-DD')} ~ ${end.format('YYYY-MM-DD')}`
    }

    if (start.isSame(end, 'day')) {
      return `${start.format('MM-DD HH:mm')} ~ ${end.format('HH:mm')}`
    }

    if (start.isSame(end, 'year')) {
      return `${start.format('MM-DD HH:mm')} ~ ${end.format('MM-DD HH:mm')}`
    }

    return `${start.format('YYYY-MM-DD HH:mm')} ~ ${end.format('YYYY-MM-DD HH:mm')}`
  }

  return { formatDateValue, formatDateTooltipValue, getDateRangeLabel }
}
