<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import SkeletonText from '../../SkeletonText'
import { deviceObservationPoints, formatDeviceObservationValue, hasDeviceObservationData, readDeviceObservationSnapshot, type DeviceObservationSnapshot } from './observation'

const props = defineProps<{ value: unknown; live?: boolean }>()
const { t, locale } = useI18n({ useScope: 'local', messages: {
  zh: { receive: '接收速率', send: '发送速率', messages: '消息吞吐', messagesShort: '消息', messagesUnit: '条/秒', pending: '待处理', errors: '累计请求失败', errorsHint: '当前连接累计请求失败数', facts: '通信明细', offline: '暂无实时数据', incomplete: '部分数据未获取', unsupported: '暂不支持流量统计', unavailable: '数据暂不可用', waiting: '正在获取速率', sampleOnly: '速率需要连续采样' },
  en: { receive: 'Receive rate', send: 'Send rate', messages: 'Message throughput', messagesShort: 'Messages', messagesUnit: 'msg/s', pending: 'Pending', errors: 'Total failed requests', errorsHint: 'Total failed requests on current connections', facts: 'Connection details', offline: 'No live data', incomplete: 'Some data unavailable', unsupported: 'Traffic statistics unavailable', unavailable: 'Data unavailable', waiting: 'Loading rates', sampleOnly: 'Rates require consecutive samples' },
  ja: { receive: '受信速度', send: '送信速度', messages: 'メッセージ流量', messagesShort: 'メッセージ', messagesUnit: '件/秒', pending: '処理待ち', errors: '累積リクエスト失敗', errorsHint: '現在の接続での累積リクエスト失敗数', facts: '通信の詳細', offline: 'リアルタイムデータなし', incomplete: '一部データを取得できません', unsupported: '通信量の統計は利用できません', unavailable: 'データ利用不可', waiting: '速度を取得中', sampleOnly: '速度には連続サンプルが必要' },
} })
const history = shallowRef<DeviceObservationSnapshot[]>([])
watch(() => props.value, value => {
  const sample = readDeviceObservationSnapshot(value)
  if (!sample) { history.value = []; return }
  const previous = history.value.at(-1)
  if (previous && sample.sampledAt <= previous.sampledAt) return
  history.value = [...history.value.slice(-1), sample]
}, { immediate: true })
const sample = computed(() => history.value.at(-1))
const point = computed(() => deviceObservationPoints(history.value).at(-1))
const metrics = computed(() => (['receive', 'send', 'messages'] as const).map(key => ({ key,
  available: point.value?.[key] !== undefined || !!sample.value?.connections?.length && sample.value.connections.every(connection => connection[key] !== undefined),
  icon: key === 'receive' ? 'ArrowDownOutlined' : key === 'send' ? 'ArrowUpOutlined' : 'ThunderboltOutlined',
  text: point.value?.[key] === undefined ? undefined : formatDeviceObservationValue(point.value[key]!, key, String(locale.value), t('messagesUnit')),
})).filter(metric => metric.available))
const readable = computed(() => hasDeviceObservationData(sample.value) && metrics.value.length
  && (props.live || metrics.value.some(metric => metric.text !== undefined)))
const primary = computed(() => metrics.value.find(metric => metric.key === 'messages') || metrics.value[0])
const secondary = computed(() => metrics.value.filter(metric => metric !== primary.value))
const message = computed(() => !sample.value ? 'unavailable' : !sample.value.complete ? 'incomplete' : sample.value.online === false ? 'offline' : metrics.value.length ? 'sampleOnly' : 'unsupported')
const hasFacts = computed(() => !!(sample.value?.complete && sample.value.online && (sample.value.pending || sample.value.requestErrors)))
const [DefineReading, Reading] = createReusableTemplate<{ metric: (typeof metrics.value)[number]; primary?: boolean }>()
</script>

<template>
  <DefineReading v-slot="{ metric, primary: main }">
    <a-tooltip :title="`${t(metric.key)} · ${metric.text || t('waiting')}`">
      <span class="device-observation-value__metric" :class="{ 'device-observation-value__metric--primary': main }" :aria-label="`${t(metric.key)} ${metric.text || t('waiting')}`">
        <AIcon :type="metric.icon" aria-hidden="true" /><span v-if="main" class="device-observation-value__label">{{ t(metric.key === 'messages' ? 'messagesShort' : metric.key) }}</span>
        <span v-if="metric.text" class="device-observation-value__number">{{ metric.text }}</span><SkeletonText v-else :width="36" :height="12" />
      </span>
    </a-tooltip>
  </DefineReading>
  <div class="device-observation-value" :class="{ 'device-observation-value--actions': $slots.actions || hasFacts, 'device-observation-value--single': !readable || !secondary.length }">
    <div class="device-observation-value__heading">
      <Reading v-if="readable && primary" :metric="primary" :primary="true" />
      <span v-else class="device-observation-value__muted"><AIcon v-if="message === 'incomplete'" type="ExclamationCircleOutlined" />{{ t(message) }}</span>
    </div>
      <div v-if="$slots.actions || hasFacts" class="device-observation-value__actions">
        <a-popover v-if="hasFacts" trigger="click" placement="bottomRight">
          <template #content><dl class="device-observation-value__facts"><div v-if="sample?.pending"><dt>{{ t('pending') }}</dt><dd>{{ sample.pending.toLocaleString(locale) }}</dd></div><div v-if="sample?.requestErrors" :title="t('errorsHint')"><dt>{{ t('errors') }}</dt><dd>{{ sample.requestErrors.toLocaleString(locale) }}</dd></div></dl></template>
          <button class="device-observation-value__details" type="button" :aria-label="t('facts')" :title="t('facts')"><AIcon type="InfoCircleOutlined" /></button>
        </a-popover>
        <slot name="actions" />
      </div>
    <div v-if="readable && secondary.length" class="device-observation-value__rates"><Reading v-for="metric in secondary" :key="metric.key" :metric="metric" /></div>
  </div>
</template>

<style scoped>
.device-observation-value { min-width:0; min-height:40px; display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:22px 18px; align-items:center; color:var(--jet-theme-text-secondary); font-size:12px; font-variant-numeric:tabular-nums; }
.device-observation-value--actions { grid-template-columns:minmax(0,1fr) auto; column-gap:8px; }
.device-observation-value__heading { grid-column:1; grid-row:1; display:flex; align-items:center; min-width:0; height:22px; }
.device-observation-value--single .device-observation-value__heading { grid-row:1 / -1; }
.device-observation-value__rates { grid-column:1; grid-row:2; display:flex; align-items:center; gap:12px; min-width:0; height:18px; }
.device-observation-value__rates > .device-observation-value__metric { flex:0 1 auto; }
.device-observation-value__metric { display:inline-flex; align-items:center; gap:4px; max-width:100%; min-width:0; white-space:nowrap; }
.device-observation-value__metric--primary { flex:1; }
.device-observation-value__label { overflow:hidden; text-overflow:ellipsis; flex:0 1 auto; }
.device-observation-value__number { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.device-observation-value__metric--primary .device-observation-value__number { flex:none; color:var(--jet-theme-text-primary); font-size:13px; font-weight:500; }
.device-observation-value__metric > .anticon { flex:none; font-size:12px; }
.device-observation-value__actions { grid-column:2; grid-row:1 / -1; display:inline-flex; align-items:center; gap:6px; }
.device-observation-value__details { display:inline-flex; align-items:center; justify-content:center; border:0; padding:2px; background:transparent; color:var(--jet-theme-text-secondary); cursor:pointer; }
.device-observation-value__details:is(:hover,:focus-visible) { color:var(--jet-theme-primary); }
.device-observation-value__details:focus-visible { outline:2px solid var(--jet-theme-primary); outline-offset:2px; }
.device-observation-value__facts { margin:0; display:grid; gap:8px; }.device-observation-value__facts > div { display:flex; gap:20px; justify-content:space-between; }.device-observation-value__facts dt { color:var(--jet-theme-text-secondary); }.device-observation-value__facts dd { margin:0; font-variant-numeric:tabular-nums; }
.device-observation-value__muted { display:inline-flex; align-items:center; gap:4px; min-width:0; font-size:12px; }
</style>
