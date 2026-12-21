import dayjs, { type Dayjs } from 'dayjs'

export interface CalendarTag {
  id: string
  name: string
  i18nName?: string
  color?: string
}
export interface CalendarDay {
  date: string
  tags: CalendarTag[]
}
export interface CalendarEntry {
  date: string
  id: string
  name: string
}

/** 保留已清空的日期，服务端据此删除当天的全部标签。 */
export function groupCalendarEvents(entries: CalendarEntry[], original: CalendarDay[]): CalendarDay[] {
  const days = new Map<string, CalendarTag[]>()
  for (const { date, id, name } of entries) {
    if (!days.has(date)) days.set(date, [])
    days.get(date)?.push({ id, name })
  }
  for (const { date } of original) if (!days.has(date)) days.set(date, [])
  return [...days].map(([date, tags]) => ({ date, tags }))
}

export function datesBetween(start: Dayjs, end: Dayjs) {
  const dates: string[] = []
  for (let day = start; day.isBefore(end); day = day.add(1, 'day')) dates.push(day.format('YYYY-MM-DD'))
  return dates
}

/** 按原来选择的周期复制。空日清空目标，有标签的日期去重后超过五项则整日跳过。 */
export function repeatCalendarDays(events: CalendarEntry[], start: Dayjs, end: Dayjs, count: number) {
  const dates = datesBetween(start, end)
  if (!dates.length) return events
  const rows = [...events]
  const cleared = new Set<string>()
  for (let i = 0; i < count; i++) {
    const source = events.filter((entry) => entry.date === dates[i % dates.length])
    const date = dayjs(end).add(i, 'day').format('YYYY-MM-DD')
    if (!source.length) cleared.add(date)
    else {
      const current = events.filter((entry) => entry.date === date)
      const additions = source.filter((entry) => !current.some((item) => item.id === entry.id))
      if (current.length + additions.length <= 5) rows.push(...additions.map((entry) => ({ ...entry, date })))
    }
  }
  return rows.filter((entry) => !cleared.has(entry.date))
}
