import { defineAsyncComponent } from 'vue'
import './style.css'
export const SamplingIntervalControl = defineAsyncComponent(() => import('./SamplingIntervalControl.vue'))
export { diagnosticSamplingIntervals, defaultDiagnosticSamplingInterval, isDiagnosticSamplingInterval, normalizeDiagnosticSamplingInterval } from './samplingInterval'
export type { DiagnosticSamplingInterval } from './samplingInterval'
export const RuntimeMetricsPanel = defineAsyncComponent(() => import('./RuntimeMetricsPanel.vue'))
export const HistoryMetricCharts = defineAsyncComponent(() => import('./history/HistoryMetricCharts.vue'))
export const HistoryRangeControl = defineAsyncComponent(() => import('./history/HistoryRangeControl.vue'))
export { createHistoryWindow, historyRangeSeconds, defaultHistoryRangeSeconds } from './history/range'
export const RuntimeMBeanOverview = defineAsyncComponent(() => import('./RuntimeMBeanOverview.vue'))
export const BufferObservationHistory = defineAsyncComponent(() => import('./buffer/BufferObservationHistory.vue'))
export const BufferQueueDetail = defineAsyncComponent(() => import('./buffer/BufferQueueDetail.vue'))
export { bufferObservationMetrics, readBufferObservation, readBufferObservationRecording } from './buffer/observation'
export type { BufferObservation, BufferObservationMetric, BufferObservationRecording } from './buffer/observation'
export const RuntimeMBeanExtensions = defineAsyncComponent(() => import('./RuntimeMBeanExtensions.vue'))
export const ThreadViewer = defineAsyncComponent(() => import('./ThreadViewer.vue'))
export const DeviceSessionViewer = defineAsyncComponent(() => import('./DeviceSessionViewer.vue'))
export const DeviceSessionObservation = defineAsyncComponent(() => import('./DeviceSessionObservation.vue'))
export { appendDeviceObservation, deviceObservationSample, deviceObservationPoints, deviceObservationActivity, deviceObservationCurrentPoint, formatDeviceObservationValue, deviceObservationColors, deviceObservationMetrics, readDeviceObservationSnapshot, hasDeviceObservationData } from './device-sessions/observation'
export { default as DeviceObservationValue } from './device-sessions/DeviceObservationValue.vue'
export type { DeviceObservationEntry, DeviceObservationMetric, DeviceObservationSample, DeviceObservationSnapshot, DeviceObservationPoint } from './device-sessions/observation'
export const JvmDiagnosticPanel = defineAsyncComponent(() => import('./JvmDiagnosticPanel.vue'))
export const FlameGraphViewer = defineAsyncComponent(() => import('./FlameGraphViewer.vue'))
export const MBeanBrowser = defineAsyncComponent(() => import('./MBeanBrowser.vue'))
export const TraceViewer = defineAsyncComponent(() => import('./TraceViewer.vue'))
export const LogViewer = defineAsyncComponent(() => import('./LogViewer.vue'))
export { registerMBeanRenderer, mbeanOverviewRenderers } from './registry'
export { useMBeanRendererContext } from './mbean/context'
export { createFlameGraphHtml } from './flameGraphHtml'
export type { FlameExportOptions } from './flameGraphHtml'
export { createJvmDiagnosticReport } from './jvmDiagnosticReport'
export { createJvmDiagnosticHtml } from './jvmDiagnosticHtml'
export type { JvmDiagnosticHtmlOptions } from './jvmDiagnosticHtml'
export type { JvmDiagnosticExport, JvmDiagnosticReportLabels } from './jvmDiagnosticReport'
export { nanosText, nanosBetween, traceRows } from './utils'
export { bufferHistoryPoints, bufferThroughputPoints, createBufferHistoryProjection } from './buffer/history'
export type { BufferHistoryPoint, BufferThroughputPoint } from './buffer/history'
export { bufferCounterTotal } from './buffer/counters'
export { formatDeviceSessionDuration, formatDeviceSessionTimestamp, deviceSessionElapsed } from './deviceSessionPresentation'
export type * from './types'
