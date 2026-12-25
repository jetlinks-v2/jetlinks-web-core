import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import { getNoticeDataSource } from '@jetlinks-web-core/layout/components/noticeListHandler'
import type { ConditionFilterField, ConditionFilterTerm } from '@jetlinks-web-core/components/ConditionFilter'
import type { MessageProvider } from './useNotificationRecords'

/** 筛选器和快捷查询共用来源分组、类型选项与时间范围转换。 */
export function useNotificationFields(children: ComputedRef<MessageProvider[]>) {
  const { t } = useI18n()
  const providerIds = computed(() => children.value.map(item => item.provider))
  const contentTypeFilter = computed(() => getNoticeDataSource(providerIds.value)?.typeFilter)
  const typeFilterKey = computed(() => contentTypeFilter.value?.column || 'topicProvider')

  const providerGroups = computed(() => {
    const groups = new Map<string, { id: string; name: string; providers: string[] }>()
    for (const item of children.value) {
      const id = item.type?.id || item.provider
      const group = groups.get(id)
      if (group) group.providers.push(item.provider)
      else groups.set(id, { id, name: item.type?.name || item.name, providers: [item.provider] })
    }
    return [...groups.values()]
  })

  const filterFields = computed<ConditionFilterField[]>(() => [
    {
      title: t('PersonalCenter.messageContent'), dataIndex: 'message',
      search: { type: 'string', defaultTermType: 'like' },
    },
    {
      title: t('NotificationRecord.index.803553-4'), dataIndex: typeFilterKey.value,
      search: {
        type: 'select', defaultTermType: 'eq', termFilter: contentTypeFilter.value ? ['eq', 'in'] : ['eq'],
        options: contentTypeFilter.value?.options
          || providerGroups.value.map(item => ({ label: item.name, value: item.id })),
        // 独立接收源按真实内容类型查询；普通通知仍把分类展开为 provider。
        ...(!contentTypeFilter.value ? {
          handleTerms: (term: ConditionFilterTerm) => ({
            ...term, termType: 'in',
            value: providerGroups.value.find(item => item.id === String(term.value))?.providers || [],
          }),
        } : {}),
      },
    },
    {
      title: t('NotificationRecord.index.803553-7'), dataIndex: 'state',
      search: {
        type: 'select', defaultTermType: 'eq', termFilter: ['eq'],
        options: [
          { label: t('NotificationRecord.index.803553-8'), value: 'unread' },
          { label: t('NotificationRecord.index.803553-9'), value: 'read' },
        ],
      },
    },
    {
      title: t('PersonalCenter.messageFilterTime'), dataIndex: 'notifyTime',
      search: {
        type: 'select', defaultTermType: 'eq', termFilter: ['eq'],
        options: [
          { label: t('PersonalCenter.messageToday'), value: 'today' },
          { label: t('PersonalCenter.messageLast7Days'), value: '7' },
          { label: t('PersonalCenter.messageLast30Days'), value: '30' },
        ],
        handleTerms: (term: ConditionFilterTerm) => {
          // 原型时间选项映射为当前自然日范围，保留平台条件筛选的显示和清除方式。
          const today = dayjs().startOf('day')
          const days = term.value === 'today' ? 1 : Number(term.value)
          return {
            ...term, termType: 'btw',
            value: [today.subtract(days - 1, 'day').valueOf(), today.endOf('day').valueOf()],
          }
        },
      },
    },
  ])

  return { providerIds, providerGroups, contentTypeFilter, typeFilterKey, filterFields }
}
