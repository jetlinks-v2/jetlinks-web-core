<template>
  <WorkbenchCard :header="headerConfig" @title-click="emit('open-list')">
    <template #extra>
      <button type="button" class="wb2-btn wb2-btn--sm wb2-btn--ghost" @click="emit('open-config')">
        <AIcon type="PlusOutlined" aria-hidden="true" />
        <span>{{ $t('projectWorkbench.alarm.addConfig') }}</span>
      </button>
    </template>

    <WorkbenchStateView
      v-if="section.loading"
      :config="{ mode: 'loading', skeletonRows: 4 }"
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
      v-else-if="section.data.totalAll <= 0"
      :config="{
        mode: 'empty',
        icon: 'AlertOutlined',
        title: isFresh ? $t('projectWorkbench.alarm.freshEmptyTitle') : $t('projectWorkbench.alarm.emptyTitle'),
        description: isFresh ? $t('projectWorkbench.alarm.freshEmptyDesc') : '',
      }"
    >
      <template #actions>
        <button type="button" class="wb2-btn wb2-btn--sm" @click="emit('open-config')">
          {{ $t('projectWorkbench.alarm.configAction') }}
        </button>
      </template>
    </WorkbenchStateView>

    <template v-else>
      <WorkbenchMetricStrip :items="metrics" />

      <WorkbenchStateView
        v-if="section.data.pending <= 0"
        :config="{
          mode: 'ok',
          title: $t('projectWorkbench.alarm.allClearTitle'),
          description: $t('projectWorkbench.alarm.allClearDesc', { count: section.data.handled30d }),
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
    </template>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchListRow, { type WorkbenchListRowModel } from './WorkbenchListRow.vue'
import WorkbenchMetricStrip from './WorkbenchMetricStrip.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import { formatRelativeTime } from '../services/workbenchHelpers'
import type {
  WorkbenchAlarmItem,
  WorkbenchAlarmSummary,
  WorkbenchAsyncSection,
  WorkbenchMetricItem,
} from '../types'

defineOptions({ name: 'WorkbenchAlarmCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchAlarmSummary>
  isFresh: boolean
}>()

const emit = defineEmits<{
  'open-list': []
  'open-config': []
  'open-item': [item: WorkbenchAlarmItem]
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'AlertOutlined',
  title: $t('projectWorkbench.alarm.title'),
  clickable: true,
}))

const metrics = computed<WorkbenchMetricItem[]>(() => [
  { key: 'pending', label: $t('projectWorkbench.alarm.pending'), value: props.section.data.pending },
  {
    key: 'severe',
    label: $t('projectWorkbench.alarm.severe'),
    value: props.section.data.severe,
    tone: props.section.data.severe > 0 ? 'bad' : 'default',
  },
  { key: 'recent30d', label: $t('projectWorkbench.alarm.recent30d'), value: props.section.data.recent30d },
])

const timeLabels = computed(() => ({
  justNow: $t('projectWorkbench.time.justNow'),
  minutesAgo: (n: number) => $t('projectWorkbench.time.minutesAgo', { n }),
  hoursAgo: (n: number) => $t('projectWorkbench.time.hoursAgo', { n }),
  daysAgo: (n: number) => $t('projectWorkbench.time.daysAgo', { n }),
  never: '',
}))

const toRowModel = (item: WorkbenchAlarmItem): WorkbenchListRowModel => ({
  icon: 'AlertOutlined',
  tone: item.isSevere ? 'bad' : 'warn',
  title: item.name,
  subtitle: [item.levelLabel, item.targetName].filter(Boolean).join(' · '),
  meta: formatRelativeTime(item.alarmTime, Date.now(), timeLabels.value),
})
</script>
