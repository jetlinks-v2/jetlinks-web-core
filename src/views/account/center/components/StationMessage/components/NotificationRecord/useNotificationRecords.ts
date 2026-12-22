import { computed, onUnmounted, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'
import { useRouterParams } from '@jetlinks-web/hooks'
import { onlyMessage } from '@jetlinks-web/utils'
import { useUserStore } from '@jetlinks-web-core/store/user'
import {
  changeNoticeReadState,
  getNoticeDataSource,
  queryNoticeRecords,
  useNoticeDataSourceChanges,
} from '@jetlinks-web-core/layout/components/noticeListHandler'
import { resolveNoticeTexts } from '@jetlinks-web-core/layout/components/noticeTextResolver'
import { buildQueryFilter, isSameTerms } from '@jetlinks-web-core/components/ConditionFilter/utils'
import type { NoticeRecord } from '@jetlinks-web-core/layout/components/noticeUtils'
import { useNotificationFields } from './useNotificationFields'
import { readNotificationDetail } from './components/alarmNotificationSummary'
import type { ConditionFilterChangePayload, ConditionFilterTerm } from '@jetlinks-web-core/components/ConditionFilter'
import type { MessageTypeRequest } from '../../useStationMessage'

export interface MessageProvider {
  provider: string
  name: string
  type?: { id: string; name: string }
}

export interface MessageFilterState {
  terms: ConditionFilterTerm[]
  params: { terms: ConditionFilterTerm[] }
}

interface MessageRecordProps {
  category: string
  children: MessageProvider[]
  savedFilter?: MessageFilterState
  requestedType?: MessageTypeRequest
}

/** 列表筛选、当前用户读写与外部通知定位共用既有消息接口。 */
export function useNotificationRecords(
  props: MessageRecordProps,
  saveFilter: (state: MessageFilterState) => void,
  typeFilterApplied: (sequence: number) => void = () => {},
) {
  const { t, locale } = useI18n()
  const user = useUserStore()
  const router = useRouterParams()
  const tableRef = ref<{ reload: () => void }>()
  const filterTerms = ref<ConditionFilterTerm[]>(props.savedFilter?.terms ?? [])
  const queryParams = ref<{ terms: ConditionFilterTerm[] }>(
    props.savedFilter?.params ?? { terms: [] },
  )
  const selectedIds = ref<string[]>([])
  const updating = ref(false)
  const failed = ref(false)
  const listFailed = ref(false)
  const viewVisible = ref(false)
  const viewItem = ref<NoticeRecord>()
  const { providerIds, providerGroups, contentTypeFilter, typeFilterKey, filterFields } =
    useNotificationFields(computed(() => props.children))
  let disposed = false
  let requestVersion = 0

  const quickStateFilter = computed(() =>
    filterTerms.value.find(term => term.column === 'state')?.value === 'unread' ? 'unread' : 'all')

  function applyFilter(terms: ConditionFilterTerm[], params = buildQueryFilter(terms, filterFields.value)) {
    filterTerms.value = terms
    // ConditionFilter 回显外部条件时也会发出 change，等价查询不再驱动表格请求。
    if (isSameTerms(queryParams.value.terms, params.terms)) return
    queryParams.value = params
    selectedIds.value = []
    saveFilter({ terms: terms.map(term => ({ ...term })), params })
  }

  function onFilterChange(payload: ConditionFilterChangePayload) {
    const terms = filterTerms.value
    const latest = terms.findLastIndex(term => term.column === 'state')
    if (latest !== terms.findIndex(term => term.column === 'state')) {
      applyFilter(terms.filter((term, index) => term.column !== 'state' || index === latest))
    } else {
      applyFilter(terms, payload.filter)
    }
  }

  function setQuickStateFilter(state: 'all' | 'unread') {
    const terms = filterTerms.value.filter(term => term.column !== 'state')
    if (state === 'unread') terms.push({ column: 'state', termType: 'eq', value: state, type: 'and' })
    applyFilter(terms)
  }

  function clearFilters() {
    selectedIds.value = []
    applyFilter([])
  }

  const rowClassName = (record: NoticeRecord) => stateOf(record) === 'unread' ? 'notification-record--unread' : ''
  // 窄屏优先露出标题和摘要，类型随表格横向滚动，保留所有列。
  const narrow = useMediaQuery('(max-width: 48rem)')
  const columns = computed(() => {
    const type = { title: t('NotificationRecord.index.803553-4'), dataIndex: 'topicProvider', key: 'topicProvider', scopedSlots: true, width: 140, ellipsis: true }
    const message = { title: t('PersonalCenter.messageTitle'), dataIndex: 'message', key: 'message', scopedSlots: true, ellipsis: true }
    return [
      { title: t('NotificationRecord.index.803553-7'), dataIndex: 'state', key: 'state', scopedSlots: true, width: 96 },
      ...(narrow.value ? [message, type] : [type, message]),
      { title: t(props.category === 'announcement' ? 'PersonalCenter.messagePublishDate' : 'PersonalCenter.messageTime'), dataIndex: 'notifyTime', key: 'notifyTime', scopedSlots: true, width: 168 },
      { title: t('NotificationRecord.index.803553-10'), dataIndex: 'action', key: 'action', scopedSlots: true, width: 136 },
    ]
  })

  const defaultParams = computed(() => ({
    sorts: [{ name: 'notifyTime', order: 'desc' }],
    terms: [{ column: 'topicProvider', termType: 'in', value: providerIds.value }],
  }))

  const rowSelection = computed(() => ({
    columnWidth: 40,
    selectedRowKeys: selectedIds.value,
    onChange: (keys: Array<string | number>) => { selectedIds.value = keys.map(String) },
  }))

  async function requestNotifications(params: Record<string, unknown>) {
    const current = ++requestVersion
    // 没有可访问的 provider 时不能发出无范围的消息查询。
    if (!providerIds.value.length) {
      listFailed.value = false
      return { success: true, status: 200, result: { data: [], total: 0, pageIndex: params.pageIndex, pageSize: params.pageSize } }
    }
    try {
      const response = await queryNoticeRecords(providerIds.value, params)
      const result = response?.result
      const records = Array.isArray(result) ? result : result?.data
      if (response?.success === false || !Array.isArray(records)) throw new Error('Notification query failed')
      const resolved = await resolveNoticeTexts(records)
      if (!disposed && current === requestVersion) {
        listFailed.value = false
      }
      return { ...response, result: Array.isArray(result) ? resolved : { ...result, data: resolved } }
    } catch (error) {
      if (!disposed && current === requestVersion) listFailed.value = true
      throw error
    }
  }

  function parseDetail(record: NoticeRecord) {
    // 列表优先使用已解析的详情，历史 JSON 交给弹窗共用的容错解析器。
    return readNotificationDetail(record.detail && typeof record.detail === 'object'
      ? { detail: record.detail } : record)
  }

  function detailText(detail: Record<string, unknown>, field: string) {
    const translations = detail.i18nMessages
    if (!translations || typeof translations !== 'object' || !(field in translations)) return ''
    const messages = (translations as Record<string, unknown>)[field]
    if (!messages || typeof messages !== 'object') return ''
    const language = String(locale.value || 'zh').replace('_', '-').toLowerCase()
    const labels = messages as Record<string, unknown>
    return String(labels[language] || labels[language.split('-')[0]] || '').trim()
  }

  function titleOf(record: NoticeRecord) {
    const detail = parseDetail(record)
    return detailText(detail, 'title')
      || String(detail?.title || record.title || record.topicName || record.message || '').trim()
  }

  function summaryOf(record: NoticeRecord) {
    const detail = parseDetail(record)
    const text = detailText(detail, 'summary') || String(detail?.summary || record.summary || record.message || '').trim()
    return text && text !== titleOf(record) ? text : ''
  }

  function typeOf(record: NoticeRecord) {
    if (props.category === 'announcement') {
      const detail = parseDetail(record)
      const value = record.type ?? detail?.type
      // 接收接口的顶层 type 优先，兼容历史枚举和详情快照，不回退成“公告”分类。
      return String(record.typeText || (typeof value === 'object' ? value?.text : '')
        || detail?.typeText || record.noticeTag
        || (typeof value === 'object' ? value?.value : value) || '')
    }
    const provider = props.children.find(item => item.provider === record.topicProvider)
    return provider?.type?.name || provider?.name || record.topicName || record.topicProvider || ''
  }

  function stateOf(record: NoticeRecord): string {
    return (typeof record.state === 'string' ? record.state : record.state?.value) || ''
  }

  function stateText(record: NoticeRecord) {
    if (typeof record.state === 'object' && record.state?.text) return record.state.text
    const state = stateOf(record)
    if (state === 'read') return t('NotificationRecord.index.803553-9')
    if (state === 'unread') return t('NotificationRecord.index.803553-8')
    return t('comm.table.empty-2')
  }

  function formatTime(value?: string | number) {
    if (!value || !dayjs(value).isValid()) return t('comm.table.empty-2')
    return dayjs(value).format('YYYY-MM-DD HH:mm')
  }

  function refresh() { tableRef.value?.reload?.() }

  async function mark(type: '_read' | '_unread', ids: string[], notify = true) {
    if (!ids.length || updating.value) return false
    updating.value = true
    failed.value = false
    try {
      const response = await changeNoticeReadState(providerIds.value, type, ids)
      if (response?.success === false || (response?.success !== true && response?.status !== 200)) throw new Error('Notification update failed')
      user.updateAlarm()
      if (!disposed) {
        selectedIds.value = []
        refresh()
        if (notify) onlyMessage(t(type === '_read' ? 'PersonalCenter.messageMarkedRead' : 'PersonalCenter.messageMarkedUnread'))
      }
      return true
    } catch {
      if (!disposed) failed.value = true
      return false
    } finally {
      if (!disposed) updating.value = false
    }
  }

  function markSelected(type: '_read' | '_unread') {
    return mark(type, [...selectedIds.value])
  }

  function toggleRead(record: NoticeRecord) {
    return mark(stateOf(record) === 'read' ? '_unread' : '_read', [record.id])
  }

  function view(record: NoticeRecord) {
    viewItem.value = record
    viewVisible.value = true
  }

  /** 独立接收源声明确认即已读时，只由详情确认按钮触发。 */
  async function confirmDetail() {
    const record = viewItem.value
    if (!record?.id || !getNoticeDataSource([String(record.topicProvider || '')])?.confirmOnDetail) return
    if (!await mark('_read', [record.id], false)) throw new Error('Notification update failed')
  }

  function acceptIncoming(record?: Record<string, unknown>) {
    if (typeof record?.id !== 'string' || typeof record.topicProvider !== 'string'
      || !providerIds.value.includes(record.topicProvider)) return
    if (!viewVisible.value || viewItem.value?.id !== record.id) {
      view({ ...record, id: record.id, topicProvider: record.topicProvider })
    }
    if (user.messageInfo?.id === record.id) user.messageInfo = {}
    if (router.params.value?.row?.id === record.id) router.clear?.()
  }

  watch(() => props.requestedType, request => {
    if (!request || request.category !== props.category) return
    // 来源跳转不代表内容类型；独立类型源继续由默认范围限定，避免回填旧 provider 条件。
    if (contentTypeFilter.value) {
      typeFilterApplied(request.sequence)
      return
    }
    const group = providerGroups.value.find(item => item.id === request.id)
    if (!group) return
    applyFilter([{ column: 'topicProvider', termType: 'eq', value: group.id, type: 'and' }], { terms: [
      { column: 'topicProvider', termType: 'in', value: group.providers, type: 'and' },
    ] })
    typeFilterApplied(request.sequence)
  }, { immediate: true })
  watch(locale, refresh)
  watch(() => user.messageInfo, acceptIncoming, { immediate: true })
  watch(() => router.params.value?.row, acceptIncoming, { immediate: true })
  watch(() => user.userInfo?.id, userId => {
    if (!userId) {
      requestVersion++
      return
    }
    refresh()
  })
  useNoticeDataSourceChanges(() => providerIds.value, refresh)
  onUnmounted(() => { disposed = true; requestVersion++ })

  return {
    locale, quickStateFilter, setQuickStateFilter, clearFilters,
    tableRef, rowClassName, filterTerms, queryParams, selectedIds, updating, failed, listFailed, viewVisible, viewItem,
    filterFields, typeFilterKey, columns, defaultParams, rowSelection, onFilterChange, requestNotifications,
    titleOf, summaryOf, typeOf, stateOf, stateText, formatTime, refresh, markSelected, toggleRead, view,
    confirmDetail,
  }
}
