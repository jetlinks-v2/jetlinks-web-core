<template>
  <div class="chart" ref="chart"></div>
</template>

<script setup lang="ts">
import 'echarts'
import { ref, type CSSProperties } from 'vue'
import { useEcharts, type EchartsProps } from '../../../hooks/Echarts/useEcharts'

// 旧流量看板使用完整图表库、复数 options 与副标题点击协议。
const props = defineProps<{ options?: EchartsProps['option']; style?: CSSProperties }>()
const emit = defineEmits<{ subTitleClick: [] }>()
const chart = ref<HTMLDivElement>()
useEcharts(chart, {
  get option() { return props.options },
  events: {
    click(params) {
      if (params && typeof params === 'object' && 'componentType' in params && params.componentType === 'title')
        emit('subTitleClick')
    }
  }
})
</script>

<style scoped>
.chart {
  width: 100%;
  height: 100%;
}
</style>
