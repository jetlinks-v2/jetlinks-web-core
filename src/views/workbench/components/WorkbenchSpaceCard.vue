<template>
  <WorkbenchCard :header="headerConfig" @title-click="emit('open-space')">
    <template #extra>
      <button type="button" class="wb2-btn wb2-btn--sm wb2-btn--ghost" @click="emit('open-space')">
        <AIcon type="PlusOutlined" aria-hidden="true" />
        <span>{{ $t('projectWorkbench.space.createAction') }}</span>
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

    <div v-else-if="section.data.total <= 0" class="wb2-space-guide">
      <WorkbenchSpaceTreeIllustration />
      <div class="wb2-space-guide__text">
        <p>{{ $t('projectWorkbench.space.guideDesc') }}</p>
        <div class="wb2-space-guide__ops">
          <button type="button" class="wb2-btn wb2-btn--sm wb2-btn--primary" @click="emit('open-space')">
            {{ $t('projectWorkbench.space.manageAction') }}
          </button>
        </div>
      </div>
    </div>

    <template v-else>
      <WorkbenchMetricStrip :items="metrics" />

      <div class="wb2-list">
        <WorkbenchListRow
          v-for="item in visibleItems"
          :key="item.id"
          :row="toRowModel(item)"
          @click="emit('open-space')"
        />
      </div>

      <button
        v-if="section.data.items.length > 4"
        type="button"
        class="wb2-more-link"
        @click="emit('open-space')"
      >
        {{ $t('projectWorkbench.space.viewAll', { count: section.data.items.length }) }} ›
      </button>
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
import WorkbenchSpaceTreeIllustration from './WorkbenchSpaceTreeIllustration.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchAsyncSection,
  WorkbenchMetricItem,
  WorkbenchSpaceItem,
  WorkbenchSpaceSummary,
} from '../types'

defineOptions({ name: 'WorkbenchSpaceCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchSpaceSummary>
}>()

const emit = defineEmits<{
  'open-space': []
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'EnvironmentOutlined',
  title: $t('projectWorkbench.space.title'),
  clickable: true,
}))

const metrics = computed<WorkbenchMetricItem[]>(() => [
  {
    key: 'primary',
    label: props.section.data.primaryTypeLabel || $t('projectWorkbench.space.topNodes'),
    value: props.section.data.topCount,
  },
  {
    key: 'sub',
    label: $t('projectWorkbench.space.subNodes'),
    value: props.section.data.childBranchCount,
  },
  {
    key: 'total',
    label: $t('projectWorkbench.space.totalNodes'),
    value: props.section.data.total,
  },
])

const visibleItems = computed(() => props.section.data.items.slice(0, 4))

const toRowModel = (item: WorkbenchSpaceItem): WorkbenchListRowModel => ({
  icon: 'EnvironmentOutlined',
  title: item.name,
  subtitle: item.descendantCount > 0
    ? `${item.typeName} · ${$t('projectWorkbench.space.descendantCount', { count: item.descendantCount })}`
    : item.typeName,
  meta: item.childCount > 0 ? $t('projectWorkbench.space.childCount', { count: item.childCount }) : '',
})
</script>
