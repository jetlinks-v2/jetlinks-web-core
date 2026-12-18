<template>
  <div class="echarts-item" :style="{ backgroundColor: data?.componentProps?.background }" />
</template>

<script setup lang="ts">
import { useSystemGauge, systemGaugeProps } from './useSystemGauge'

defineProps(systemGaugeProps)
const { exposed } = useSystemGauge()
defineExpose(exposed)
</script>

<style scoped>
.echarts-item {
  display: flex;
  height: 9.375rem;
  padding: var(--space-4);
  background-color: var(--bg);
  border: 1px solid var(--line-strong);
  border-radius: 0.125rem;
}
.echarts-item .echarts-item-left {
  display: flex;
  flex-direction: column;
  width: 45%;
}
.echarts-item .echarts-item-right {
  width: 55%;
}
.echarts-item .echarts-item-title {
  margin-bottom: var(--space-2);
  color: color-mix(in srgb, var(--ink-1) 60%, transparent);
  font-size: var(--fs-16);
}
.echarts-item .echarts-item-value {
  font-weight: bold;
  font-size: var(--fs-36);
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-align: left;
  text-overflow: ellipsis;
}
.echarts-item .echarts-item-bottom {
  position: relative;
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  justify-content: center;
  height: 0;
  padding-left: var(--space-3);
}
.echarts-item .echarts-item-bottom::before {
  position: absolute;
  top: 50%;
  left: 0;
  width: 0.25rem;
  height: 0.75rem;
  background-color: var(--err);
  transform: translateY(-50%);
  content: ' ';
}</style>
