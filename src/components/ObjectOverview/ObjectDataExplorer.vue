<script setup lang="ts">
import { computed, defineAsyncComponent, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import JlDrawerShell from '../JlDrawerShell/index.vue'
import FeatureTour from '../FeatureTour/index.vue'
import '../RuntimeDiagnostics/style.css'
import ObjectParameters from './ObjectParameters.vue'
import ObjectDataView from './ObjectDataView.vue'
import ObjectMemberValue from './ObjectMemberValue.vue'
import type { ObjectContentEntry } from '../../object-capability/types'
import type { DataCapabilityRuntime } from '../../data-capability/types'
import type { ObjectReference } from '../../object-capability/types'
import { useObjectDataQuery } from '../../object-capability/useObjectDataQuery'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ entry?: ObjectContentEntry; object?: ObjectReference; runtime: () => DataCapabilityRuntime | undefined }>()
const HistoryMetricCharts = defineAsyncComponent(() => import('../RuntimeDiagnostics/history/HistoryMetricCharts.vue'))
const HistoryRangeControl = defineAsyncComponent(() => import('../RuntimeDiagnostics/history/HistoryRangeControl.vue'))
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const { access, analysis, fields, objectTypes, typesBusy, typesFailed, valueType, range, mode, operation, intervalSeconds, input,
  busy, failed, hasMore, result, samples, charts, query, more, changeRange, changeMode, changeOperation, retry, retryTypes,
} = useObjectDataQuery(toRef(props, 'entry'), props.runtime)
const parameters = ref<InstanceType<typeof ObjectParameters>>()
const parameterOptions = computed(() => Object.fromEntries((analysis.value?.objectTypes || []).map(id => [id, objectTypes.value])))
function queryParameters() {
  if (parameters.value) {
    const values = parameters.value.accept()
    if (!values) return
    input.value = values
  }
  void query(false)
}
const display = ref<'chart' | 'table'>('chart')
const host = ref<HTMLElement>()
const tourSteps = computed(() => ['mode', 'range', 'operation', 'interval', 'query', 'display'].map(id => ({
  target: `[data-explorer-tour="${id}"]`, title: t(`tourexplorer_${id}Title`), description: t(`tourexplorer_${id}Description`)
})))
const showChart = computed(() => display.value === 'chart' && charts.value.length > 0)
const displays = computed(() => [
  { value: 'chart', label: t('chartView'), disabled: !charts.value.length },
  { value: 'table', label: t('tableView') }
])
const columns = computed(() => [
  { key: 'timestamp', title: t('recordedAt'), dataIndex: 'timestamp' },
  ...((result.value?.values.length || 0) > 1 ? [{ key: 'object', title: t('target'), dataIndex: 'object' }] : []),
  { key: 'value', title: props.entry?.member?.name || t('recordedValue'), dataIndex: 'value' }
])
const sampleKey = (_row: unknown, index?: number) => String(index)
function changeDisplay(value: unknown) { if (value === 'chart' || value === 'table') display.value = value }
const modes = computed(() => {
  const options: Array<{ value: 'history' | 'aggregate'; label: string }> = []
  if (access.value?.history) options.push({ value: 'history', label: t('history') })
  if (access.value?.aggregate) options.push({ value: 'aggregate', label: t('aggregate') })
  return options
})
</script>
<template>
  <JlDrawerShell :open="!!entry" :title="entry?.member?.name" :width="760" destroy-on-close @update:open="!$event && emit('close')">
    <section ref="host" class="object-data-explorer">
      <div v-if="access || analysis" class="object-data-explorer__tools">
        <FeatureTour :key="JSON.stringify([entry?.selection, mode])" :scope="host" :steps="tourSteps" />
        <a-radio-group v-if="access" data-explorer-tour="mode" :value="mode" :options="modes" option-type="button" @change="changeMode($event.target.value)" />
        <div data-explorer-tour="range"><HistoryRangeControl :range="range" @change="changeRange" /></div>
        <div v-if="access && mode === 'aggregate'" data-explorer-tour="operation"><a-select :value="operation" :aria-label="t('aggregation')"
          :options="access.operations.map(item => ({ value: item.id, label: item.name }))" @change="changeOperation" /></div>
        <label v-if="analysis || mode === 'aggregate'" data-explorer-tour="interval">
          {{ t('bucketInterval') }}
          <a-input-number v-model:value="intervalSeconds" :min="1" :precision="0" />
          {{ t('seconds') }}
        </label>
        <small v-if="mode === 'aggregate' && access?.groupByTime">{{ t('aggregationTimeZone', { zone: access.groupByTime.timeZone }) }}</small>
        <a-button v-if="access" data-explorer-tour="query" :loading="busy" @click="query(false)">{{ t('queryData') }}</a-button>
      </div>
      <template v-if="access">
        <template v-if="samples.length">
          <a-segmented data-explorer-tour="display" :value="showChart ? 'chart' : 'table'" :options="displays" :aria-label="t('dataDisplay')" @change="changeDisplay" />
          <HistoryMetricCharts v-if="showChart" :charts="charts" :range="range" compact @range-change="changeRange" />
          <a-table v-else :columns="columns" :data-source="samples" :row-key="sampleKey" :pagination="false" size="small">
            <template #bodyCell="{ column, record }">
              <time v-if="column.key === 'timestamp'">{{ new Date(record.timestamp).toLocaleString() }}</time>
              <span v-else-if="column.key === 'object'">{{ record.object.name || record.object.id }}</span>
              <ObjectDataView v-else :value="record.value" :metadata="valueType" :context="{ object: record.object || object, member: entry?.member, mode, readonly: true, field: mode === 'history' ? entry?.member?.metadata : undefined }" compact />
            </template>
          </a-table>
        </template>
        <a-empty v-else-if="!busy && !failed" :description="t('noHistory')" />
      </template>
      <template v-else>
        <a-alert v-if="typesFailed" type="warning" show-icon :message="t('queryOptionsFailed')">
          <template #action><a-button type="link" @click="retryTypes">{{ t('retry') }}</a-button></template>
        </a-alert>
        <ObjectParameters ref="parameters" v-model="input" :fields="fields" :object="object" :member="entry?.member" :options="parameterOptions" :options-loading="typesBusy" :disabled="busy" />
        <a-button type="primary" :loading="busy" @click="queryParameters">{{ t('queryData') }}</a-button>
        <template v-if="result">
          <div v-for="value in result.values" :key="JSON.stringify(value.object)">
            <small v-if="result.values.length > 1">{{ value.object.name || value.object.id }}</small>
            <ObjectMemberValue :value="value.value" :object="value.object" :context="{ mode: 'query' }" :metadata="value.metadata" :member="entry?.member" :presentation="entry?.presentation" default-expanded />
          </div>
        </template>
      </template>
      <a-alert v-if="failed" type="warning" show-icon :message="t('dataQueryFailed')"><template #action><a-button type="link" @click="retry">{{ t('retry') }}</a-button></template></a-alert>
      <a-alert v-if="result?.limited" type="info" :message="t('limited')" />
      <a-button v-if="access && mode === 'history' && hasMore && !failed" :loading="busy" @click="more">{{ t('showMore') }}</a-button>
      <a-spin v-if="busy && !result" />
    </section>
  </JlDrawerShell>
</template>
<style scoped>
.object-data-explorer { display:grid; gap:16px; min-width:0; }
.object-data-explorer__tools { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
.object-data-explorer__tools label { display:inline-flex; align-items:center; gap:6px; }
.object-data-explorer__tools .ant-input-number { width:100px; }
.object-data-explorer :deep(.ant-segmented) { justify-self:start; }
.object-data-explorer time,.object-data-explorer small { color:var(--ant-color-text-secondary, var(--ink-2)); }
</style>
