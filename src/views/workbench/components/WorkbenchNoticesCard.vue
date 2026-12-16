<template>
  <WorkbenchCard :header="headerConfig" @title-click="emit('open-center')">
    <template #extra>
      <button
        v-if="section.data.unreadTotal > 0"
        type="button"
        class="wb2-link-btn"
        :disabled="markingAll"
        @click="emit('mark-all-read')"
      >
        {{ $t('projectWorkbench.notices.markAllRead') }}
      </button>
    </template>

    <WorkbenchStateView
      v-if="section.loading"
      :config="{ mode: 'loading', skeletonRows: 3 }"
    />

    <WorkbenchStateView
      v-else-if="section.error"
      :config="{
        mode: 'error',
        title: $t('projectWorkbench.common.loadFailedTitle'),
        description: section.error,
        actionLabel: $t('projectWorkbench.common.retry'),
      }"
      @retry="emit('retry')"
    />

    <WorkbenchStateView
      v-else-if="!section.data.items.length"
      :config="{
        mode: 'ok',
        title: $t('projectWorkbench.notices.emptyTitle'),
      }"
    />

    <div v-else class="wb2-list">
      <WorkbenchListRow
        v-for="item in section.data.items"
        :key="item.id"
        :row="toRowModel(item)"
        @click="emit('open-item', item)"
      />
    </div>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchListRow, { type WorkbenchListRowModel } from './WorkbenchListRow.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import { formatShortMonthDayTime } from '../services/workbenchHelpers'
import type {
  WorkbenchAsyncSection,
  WorkbenchNoticeItem,
  WorkbenchNoticeSummary,
} from '../types'

defineOptions({ name: 'WorkbenchNoticesCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchNoticeSummary>
  markingAll: boolean
}>()

const emit = defineEmits<{
  'open-center': []
  'open-item': [item: WorkbenchNoticeItem]
  'mark-all-read': []
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'BellOutlined',
  title: $t('projectWorkbench.notices.title'),
  count: props.section.data.unreadTotal,
  clickable: true,
}))

const toRowModel = (item: WorkbenchNoticeItem): WorkbenchListRowModel => {
  const timeText = formatShortMonthDayTime(item.notifyTime)
  const isAlarm = /告警|alarm/i.test(item.category)
  const isSevere = /严重|紧急|critical|severe/i.test(item.title)
  return {
    icon: isAlarm ? 'AlertOutlined' : 'BellOutlined',
    tone: isSevere ? 'bad' : 'default',
    title: item.title,
    subtitle: [item.category, timeText].filter(Boolean).join(' · '),
  }
}
</script>
