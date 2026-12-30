import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import type { CalendarApi, CalendarOptions, EventApi, EventInput } from '@fullcalendar/core'
import interactionPlugin from '@fullcalendar/interaction'
import dayGridPlugin from '@fullcalendar/daygrid'
import zh from '@fullcalendar/core/locales/zh-cn'
import en from '@fullcalendar/core/locales/en-gb'
import ja from '@fullcalendar/core/locales/ja'
import { useI18n } from 'vue-i18n'
import dayjs, { type Dayjs } from 'dayjs'
import { onlyMessage } from '../../utils/shared/feedback'
import { queryEvents, saveEvents } from '../../api/system/calendar'
import { useMenuStore, useSystemStore } from '../../store'
import {
  datesBetween,
  groupCalendarEvents,
  repeatCalendarDays,
  type CalendarEntry,
  type CalendarDay,
  type CalendarTag
} from './calendarDates'

export type CalendarEvents = {
  selectDate: [range: { start: string; end: string; days: number }]
  resetRapid: []
}

export function useCalendarEvents(
  props: { selectable?: boolean | string; preview?: boolean },
  emit: import('vue').SetupContext<CalendarEvents>['emit']
) {
  const { t, locale } = useI18n()
  const system = useSystemStore()
  const menu = useMenuStore()
  const tags = inject<Ref<CalendarTag[]>>('tagsMap', ref([]))
  const current = ref(dayjs().format('YYYY-MM'))
  const showCalendar = ref(false)
  const eventsLoading = ref(true)
  const loadError = ref(false)
  const calendarEl = shallowRef<{ getApi: () => CalendarApi; $el: HTMLElement }>()
  const calendar = () => calendarEl.value?.getApi()
  const loadedRanges = new Set<string>()
  let pendingRange: string | undefined
  const original = ref<CalendarDay[]>([])
  const initial = ref<CalendarEntry[]>([])
  const entries = ref<CalendarEntry[]>([])
  const eventChange = computed(() => JSON.stringify(entries.value) !== JSON.stringify(initial.value))
  const choiceStart = ref<Dayjs>()
  const choiceEnd = ref<Dayjs>()
  const mouseX = ref(0)
  const mouseY = ref(0)
  const showTips = ref(false)
  const saving = ref(false)
  let version = 0
  const scope = new AbortController()
  const language = computed(() => {
    switch (locale.value.split(/[-_]/)[0]) {
      case 'en':
        return { fc: en, intl: 'en-US', weekday: 'short' as const }
      case 'ja':
        return { fc: ja, intl: 'ja-JP', weekday: 'narrow' as const }
      default:
        return { fc: zh, intl: 'zh-CN', weekday: 'narrow' as const }
    }
  })

  function redraw(updated?: Map<string, CalendarTag>) {
    const source: EventInput[] = entries.value.map(({ id, name, date }) => ({
      id,
      start: date,
      title: updated?.get(id)?.name ?? name,
      extendedProps: { tagColor: updated ? updated.get(id)?.color : system.calendarTagColor.get(id) }
    }))
    calendar()?.removeAllEvents()
    calendar()?.addEventSource(source)
  }

  async function load(from: string, to: string) {
    const request = version
    const response = await queryEvents(from, to)
    if (request !== version || scope.signal.aborted || !response.success) return false
    const days: CalendarDay[] = response.result
    for (const day of days) {
      if (original.value.some((item) => item.date === day.date)) continue
      original.value.push(day)
      for (const tag of day.tags) {
        const entry = { date: day.date, id: tag.id, name: tag.i18nName || tag.name }
        entries.value.push(entry)
        initial.value.push({ ...entry })
      }
    }
    return true
  }

  async function loadView(view: { activeStart: Date; activeEnd: Date }) {
    const from = dayjs(view.activeStart).format('YYYY-MM-DD')
    const to = dayjs(view.activeEnd).subtract(1, 'day').format('YYYY-MM-DD')
    const range = from + '/' + to
    if (pendingRange === range) return
    // 切回缓存月份也要让在途请求失效，避免迟到的错误覆盖当前视图。
    const request = ++version
    pendingRange = undefined
    loadError.value = false
    eventsLoading.value = !loadedRanges.has(range)
    if (!eventsLoading.value) return
    pendingRange = range
    try {
      if (!system.calendarTagColor.size) await system.queryTagsColor()
      if (request !== version) return
      const success = await load(from, to)
      if (request !== version) return
      if (success) {
        redraw()
        loadedRanges.add(range)
      } else {
        loadError.value = true
      }
    } catch {
      if (request === version) loadError.value = true
    } finally {
      if (request === version) {
        pendingRange = undefined
        eventsLoading.value = false
        showCalendar.value = true
      }
    }
  }

  function retryLoad() {
    const view = calendar()?.view
    if (view) return loadView(view)
  }

  function refresh() {
    version++
    pendingRange = undefined
    loadedRanges.clear()
    initial.value = []
    entries.value = []
    original.value = []
    return retryLoad()
  }

  async function saveCalendar() {
    if (saving.value || eventsLoading.value || loadError.value) return
    saving.value = true
    try {
      const result = await saveEvents(groupCalendarEvents(entries.value, original.value))
      if (result.success && !scope.signal.aborted) {
        onlyMessage(t('FullCalendar.index.397640-9'))
        await refresh()
      }
    } finally {
      saving.value = false
    }
  }

  function deleteEvent({ event }: { event: EventApi }) {
    const index = entries.value.findIndex((row) => row.date === event.startStr && row.id === event.id)
    if (index >= 0) entries.value.splice(index, 1)
    event.remove()
  }

  async function rapidAction(count: number) {
    const start = choiceStart.value,
      end = choiceEnd.value
    if (!start || !end || count <= 0) return
    if (!(await load(end.format('YYYY-MM-DD'), end.add(count - 1, 'day').format('YYYY-MM-DD')))) return
    entries.value = repeatCalendarDays(entries.value, start, end, count)
    redraw()
    onlyMessage(t('FullCalendar.index.397640-9'))
    emit('resetRapid')
  }

  // 只触碰当前实例中的日期节点，避免多份日历互相选中。
  function highlight(until?: Dayjs) {
    const root = calendarEl.value?.$el
    root?.querySelectorAll('.fc-day.selectedDate').forEach((el) => el.classList.remove('selectedDate'))
    if (!choiceStart.value || !until) return
    for (const date of datesBetween(choiceStart.value, until.add(1, 'day')))
      root?.querySelector(`.fc-day[data-date="${date}"]`)?.classList.add('selectedDate')
  }
  function reselection() {
    choiceStart.value = choiceEnd.value = undefined
    highlight()
  }

  const calendarOptions: CalendarOptions = {
    plugins: [interactionPlugin, dayGridPlugin],
    initialView: 'dayGridMonth',
    headerToolbar: false,
    events: [],
    unselectAuto: false,
    locale: language.value.fc,
    droppable: !props.selectable,
    height: props.preview ? '37.5rem' : 'auto',
    eventReceive({ event }) {
      if (eventsLoading.value || loadError.value) return event.remove()
      const day = entries.value.filter((row) => row.date === event.startStr)
      if (day.length >= 5 || day.some((item) => item.id === event.id)) {
        event.remove()
        if (day.length >= 5) onlyMessage(t('FullCalendar.index.397640-8'), 'error')
      } else entries.value.push({ date: event.startStr, name: event.title, id: event.id })
    },
    datesSet: ({ view }) => loadView(view),
    dateClick({ dateStr }) {
      if (!props.selectable) return
      const day = dayjs(dateStr)
      if (!choiceStart.value) {
        choiceStart.value = day
        highlight(day)
      } else if (!choiceEnd.value) {
        if (day.isBefore(choiceStart.value)) return onlyMessage(t('FullCalendar.index.397640-10'))
        choiceEnd.value = day.add(1, 'day')
        emit('selectDate', {
          start: choiceStart.value.format('YYYY.MM.DD'),
          end: day.format('YYYY.MM.DD'),
          days: choiceEnd.value.diff(choiceStart.value, 'day')
        })
      }
    },
    dayCellDidMount({ el, date }) {
      el.onmouseenter = () => {
        if (choiceStart.value && !choiceEnd.value)
          highlight(dayjs(date).isAfter(choiceStart.value) ? dayjs(date) : choiceStart.value)
      }
    },
    dayCellWillUnmount: ({ el }) => {
      el.onmouseenter = null
    },
    dayHeaderContent: ({ date }) => date.toLocaleDateString(language.value.intl, { weekday: language.value.weekday }),
    dayCellContent: ({ date }) => ({ html: '<div class="custom-day-cell">' + date.getDate() + '</div>' })
  }
  watch(
    () => props.selectable,
    (value) => {
      calendar()?.setOption('droppable', !value)
      if (!value) emit('resetRapid')
    }
  )
  watch(
    tags,
    (next, previous) => {
      if (!next || !previous || next.length > previous.length) return
      const map = new Map(next.map((item) => [item.id, item]))
      entries.value = entries.value.filter((item) => map.has(item.id))
      redraw(map)
    },
    { deep: true }
  )

  onMounted(async () => {
    await nextTick()
    const body = calendarEl.value?.$el.querySelector<HTMLElement>('.fc-view-harness')
    body?.addEventListener(
      'mousemove',
      (event) => {
        if (props.selectable) {
          showTips.value = true
          mouseX.value = event.clientX
          mouseY.value = event.clientY
        }
      },
      { signal: scope.signal }
    )
    body?.addEventListener(
      'mouseout',
      () => {
        showTips.value = false
      },
      { signal: scope.signal }
    )
  })
  onBeforeUnmount(() => {
    scope.abort()
    version++
  })
  function move(amount: number) {
    current.value = dayjs(current.value).add(amount, 'month').format('YYYY-MM')
    if (amount === 1) calendar()?.next()
    else calendar()?.prev()
  }
  return {
    current,
    showCalendar,
    eventsLoading,
    loadError,
    retryLoad,
    calendarEl,
    calendarOptions,
    choiceStart,
    choiceEnd,
    showTips,
    mouseX,
    mouseY,
    deleteEvent,
    eventChange,
    saving,
    saveCalendar,
    handleCustomPrev: () => move(-1),
    handleCustomNext: () => move(1),
    handleCustomToday: () => {
      current.value = dayjs().format('YYYY-MM')
      calendar()?.today()
    },
    changeDate: (date: unknown) => {
      if (typeof date === 'string') calendar()?.gotoDate(date)
    },
    gotoCalendar: () => menu.jumpPage('system/Calendar', {}),
    exposed: { refresh, rapidAction, reselection }
  }
}
