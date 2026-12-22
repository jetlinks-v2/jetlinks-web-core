<template>
  <WorkbenchCard :header="headerConfig" @hide="emit('hide')">
    <template #extra>
      <span class="wb2-subtle-meta">{{ $t('projectWorkbench.activity.range30d') }}</span>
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
      v-else-if="section.data.total <= 0"
      :config="{
        mode: 'empty',
        icon: 'LineChartOutlined',
        title: $t('projectWorkbench.activity.emptyTitle'),
        description: $t('projectWorkbench.activity.emptyDesc'),
      }"
    />

    <template v-else>
      <div class="wb2-activity__big">
        <b>{{ formatCount(section.data.total) }}</b>
        <small>
          {{ $t('projectWorkbench.activity.alarmSummary', { today: formatCount(section.data.today) }) }}
        </small>
      </div>

      <div
        class="wb2-activity__chart"
        role="img"
        :aria-label="$t('projectWorkbench.activity.chartAria')"
      >
        <Echarts :option="chartOption" :library="chartLibrary" />
      </div>
    </template>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { theme } from 'ant-design-vue'
import { escape } from 'lodash-es'
import { BarChart } from 'echarts/charts'
import { AxisPointerComponent, GridComponent, TooltipComponent } from 'echarts/components'
import type { EChartsCoreOption } from 'echarts/core'
import Echarts from '../../../components/Echarts/Echarts.vue'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchActivitySummary,
  WorkbenchAsyncSection,
} from '../types'

defineOptions({ name: 'WorkbenchActivityCard' })

const chartLibrary = [BarChart, GridComponent, TooltipComponent, AxisPointerComponent]

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchActivitySummary>
}>()

const emit = defineEmits<{
  hide: []
  retry: []
}>()

const { t: $t } = useI18n()
const { token } = theme.useToken()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'LineChartOutlined',
  title: $t('projectWorkbench.activity.title'),
  hideable: true,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.activity') }),
}))

const formatCount = (value: number): string => Math.round(value).toLocaleString('en-US')

const withAlpha = (color: string, alpha: number): string => {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    const raw = hex[1]
    const full = raw.length === 3 ? raw.split('').map(ch => ch + ch).join('') : raw
    const r = parseInt(full.slice(0, 2), 16)
    const g = parseInt(full.slice(2, 4), 16)
    const b = parseInt(full.slice(4, 6), 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  const rgb = color.trim().match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i)
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`
  return color
}

const formatTooltip = (raw: unknown): string => {
  const entry = (Array.isArray(raw) ? raw[0] : raw) as { dataIndex?: unknown } | undefined
  const index = typeof entry?.dataIndex === 'number' ? entry.dataIndex : -1
  const bucket = props.section.data.days[index]
  if (!bucket) return ''
  const dateText = index === props.section.data.days.length - 1
    ? `${bucket.label} · ${$t('projectWorkbench.activity.axisToday')}`
    : bucket.label
  const countText = $t('projectWorkbench.activity.tooltipCount', { count: formatCount(bucket.count) })
  return `<div style="min-width:108px;font-variant-numeric:tabular-nums"><div style="font-size:12px;line-height:18px;color:${token.value.colorTextSecondary}">${escape(dateText)}</div><div style="font-size:13px;line-height:20px;font-weight:600;color:${token.value.colorText};margin-top:2px">${escape(countText)}</div></div>`
}

const chartOption = computed<EChartsCoreOption>(() => {
  const days = props.section.data.days
  const lastIndex = days.length - 1
  const tickSet = new Set(
    lastIndex <= 0
      ? [0]
      : [
        0,
        Math.floor(lastIndex / 4),
        Math.floor((lastIndex * 2) / 4),
        Math.floor((lastIndex * 3) / 4),
        lastIndex,
      ],
  )
  const primary = token.value.colorPrimary || '#1677ff'
  const labels = days.map((item, index) => (
    index === lastIndex ? $t('projectWorkbench.activity.axisToday') : item.label
  ))

  return {
    animation: false,
    textStyle: {
      fontFamily: token.value.fontFamily,
      fontSize: 11,
      color: token.value.colorTextTertiary,
    },
    grid: {
      top: 10,
      right: 10,
      bottom: 4,
      left: 4,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: token.value.colorBgElevated,
      borderColor: token.value.colorBorderSecondary,
      borderWidth: 1,
      padding: [8, 10],
      extraCssText: 'box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08); border-radius: 8px;',
      axisPointer: {
        type: 'line',
        lineStyle: {
          color: withAlpha(primary, 0.28),
          width: 1,
          type: 'dashed',
        },
      },
      formatter: formatTooltip,
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: token.value.colorSplit } },
      axisTick: {
        show: true,
        alignWithLabel: true,
        length: 3,
        lineStyle: { color: token.value.colorBorderSecondary },
      },
      axisLabel: {
        color: token.value.colorTextTertiary,
        fontSize: 11,
        margin: 8,
        interval: (index: number) => tickSet.has(index),
        showMinLabel: true,
        showMaxLabel: true,
        hideOverlap: true,
      },
    },
    yAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      splitNumber: 2,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: token.value.colorTextTertiary,
        fontSize: 11,
        margin: 8,
        formatter: (value: number) => formatCount(value),
      },
      splitLine: {
        lineStyle: {
          type: 'dashed',
          color: token.value.colorSplit,
        },
      },
    },
    series: [
      {
        type: 'bar',
        data: days.map(item => item.count),
        barWidth: '52%',
        barMaxWidth: 22,
        itemStyle: {
          borderRadius: [4, 4, 2, 2],
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: primary },
              { offset: 1, color: withAlpha(primary, 0.45) },
            ],
          },
        },
        emphasis: {
          itemStyle: { color: primary },
        },
      },
    ],
  }
})
</script>
