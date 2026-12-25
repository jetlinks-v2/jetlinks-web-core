<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# RuntimeDiagnostics 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-devicesessionviewer"></a>
## DeviceSessionViewer

查询或展示设备会话状态及连接明细。通用指标用 RuntimeMetricsPanel。

紧凑模式下，单个服务节点的标识使用辅助文字样式，方便优先查看连接地址与流量。多个节点仍分别显示分组标题，完整诊断视图保持原样。

- 通用业务组件 · 保留 · [源码和类型](DeviceSessionViewer.vue) · 全局 —
- 类型　`InstanceType<typeof DeviceSessionViewer>['$props']`
- Props　`state?: ViewState`、`active?: boolean`、`access?: ActionAccess`、`detailsOnly?: boolean`、`deviceOptions?: DeviceSessionDeviceOption[]`、`deviceSearching?: boolean`、`nodeId?: string`、`deviceId?: string`、`queriedDeviceId?: string`、`remoteSearch?: boolean`、`resultDeviceId?: string`、`sessions?: DeviceSessionInfo[]`、`expandConnections?: boolean`
- Emits　`refresh()`、`query(deviceId: string)`、`search-device(keyword: string)`、`update:deviceId(value: string)`、`select-device(deviceId: string)`
- Slots　`filters`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/device-detail/DeviceConnectionPanel.vue L30](../../../../modules/device-manager-ui/components/device-detail/DeviceConnectionPanel.vue#L30)（模块）

```ts
import { DeviceSessionViewer } from '@jetlinks-web-core/components'
```

```vue
<DeviceSessionViewer :state="state" />
```

<a id="ui-flamegraphviewer"></a>
## FlameGraphViewer

展示采样快照、调用栈和热点。链路跨度用 TraceViewer。

- 通用业务组件 · 保留 · [源码和类型](FlameGraphViewer.vue) · 全局 —
- 类型　`InstanceType<typeof FlameGraphViewer>['$props']`
- Props　`snapshot?: JfrSnapshot`、`platformPrefixes?: string[]`、`minimumSamples?: number`、`active?: boolean`、`embedded?: boolean`
- Emits　—
- Slots　`sampling-details`、`empty`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[jetlinks-web-core/src/components/RuntimeDiagnostics/JvmDiagnosticPanel.vue L45](JvmDiagnosticPanel.vue#L45)（组件内部组合）

```ts
import { FlameGraphViewer } from '@jetlinks-web-core/components'
```

```vue
<FlameGraphViewer :snapshot="snapshot" />
```

<a id="ui-jvmdiagnosticpanel"></a>
## JvmDiagnosticPanel

组合 JVM 线程、采样、内存和报告。仅线程快照用 ThreadViewer。

- 通用业务组件 · 保留 · [源码和类型](JvmDiagnosticPanel.vue) · 全局 —
- 类型　`InstanceType<typeof JvmDiagnosticPanel>['$props']`
- Props　`nodeId: string`、`threads?: ThreadSnapshot[]`、`threadState?: ViewState`、`snapshot?: JfrSnapshot`、`samplingState: SamplingState`、`streamPhase?: "waiting" | "connecting" | "receiving"`、`elapsedSeconds?: number`、`access: JvmDiagnosticAccess`、`platformPrefixes?: string[]`、`activeTab?: JvmDiagnosticTab | "threads" | "memory"`、`minimumSamples?: number`、`active?: boolean`
- Emits　`start()`、`stop()`、`sample()`、`export-html()`、`capture-jfr()`、`heap-dump(value: { live: boolean; })`、`update:activeTab(value: JvmDiagnosticTab)`
- Slots　`memory`
- Expose　—
- 使用注意　涉及DOM/监听、异步扩展。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeDiagnostics.vue L27](../../../../modules/device-manager-ui/views/link/diagnostics/NodeDiagnostics.vue#L27)（模块）

```ts
import { JvmDiagnosticPanel } from '@jetlinks-web-core/components'
```

```vue
<JvmDiagnosticPanel :nodeId="nodeId" :samplingState="samplingState" :access="access" />
```

<a id="ui-logviewer"></a>
## LogViewer

按来源过滤、查看日志条目及堆栈。分布式调用用 TraceViewer。

- 通用业务组件 · 保留 · [源码和类型](LogViewer.vue) · 全局 —
- 类型　`InstanceType<typeof LogViewer>['$props']`
- Props　`filter?: string`、`entries?: LogEntry[]`、`config?: LogDisplayConfig`、`state?: ViewState`、`active?: boolean`、`loading?: boolean`、`emptyDescription?: string`、`files?: LogFile[]`、`embedded?: boolean`、`fileId?: string`、`following?: boolean`、`fileBusy?: boolean`、`isConsole?: boolean`、`loadingDirection?: string`、`updatedAt?: string | number`、`exportAccess?: ActionAccess`、`traceAccess?: ActionAccess`、`followAccess?: ActionAccess`、`hasPrevious?: boolean`、`hasNext?: boolean`、`truncated?: boolean`
- Emits　`filter(value: string)`、`next()`、`export()`、`file(value: string)`、`previous()`、`refresh()`、`trace(value: string)`、`follow(value: boolean)`、`update:config(config: LogDisplayConfig)`
- Slots　`file-prefix`、`file-selector`、`source`、`console-actions`
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeLogPanel.vue L6](../../../../modules/device-manager-ui/views/link/diagnostics/NodeLogPanel.vue#L6)（模块）

```ts
import { LogViewer } from '@jetlinks-web-core/components'
```

```vue
<LogViewer :filter="filter" />
```

<a id="ui-mbeanbrowser"></a>
## MBeanBrowser

按 MBean 元数据查看属性、查询与调用。摘要监视用 RuntimeMBeanOverview。

- 通用业务组件 · 保留 · [源码和类型](MBeanBrowser.vue) · 全局 —
- 类型　`InstanceType<typeof MBeanBrowser>['$props']`
- Props　`config?: MBeanDisplayConfig`、`state?: ViewState`、`active?: boolean`、`target?: string`、`busy?: boolean`、`beans?: MBeanDescriptor[]`、`detailState?: ViewState`、`resultState?: ViewState`、`invokeAccess?: ActionAccess`、`result?: any`、`selectedObject?: string`、`executeInvocation?: ((invocation: MBeanInvocation) => Promise<MBeanInvocationOutcome | undefined>)`
- Emits　`select(objectName: string)`、`refresh()`、`update:config(config: MBeanDisplayConfig)`、`invoke(invocation: MBeanInvocation)`
- Slots　—
- Expose　—
- 使用注意　涉及注入、DOM/监听、计时。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeDiagnostics.vue L32](../../../../modules/device-manager-ui/views/link/diagnostics/NodeDiagnostics.vue#L32)（模块）

```ts
import { MBeanBrowser } from '@jetlinks-web-core/components'
```

```vue
<MBeanBrowser :config="config" />
```

<a id="ui-runtimembeanextensions"></a>
## RuntimeMBeanExtensions

按注册的渲染器挂载诊断扩展。通用浏览用 MBeanBrowser。

- 通用业务组件 · 保留 · [源码和类型](RuntimeMBeanExtensions.vue) · 全局 —
- 类型　`InstanceType<typeof RuntimeMBeanExtensions>['$props']`
- Props　`entries?: MBeanOverviewEntry[]`、`active?: boolean`、`target?: string`、`busy?: boolean`
- Emits　`refresh()`、`inspect(objectName: string)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeOverview.vue L20](../../../../modules/device-manager-ui/views/link/diagnostics/NodeOverview.vue#L20)（模块）

```ts
import { RuntimeMBeanExtensions } from '@jetlinks-web-core/components'
```

```vue
<RuntimeMBeanExtensions :entries="entries" />
```

<a id="ui-runtimembeanoverview"></a>
## RuntimeMBeanOverview

展示 MBean 摘要、语义指标与历史。属性及操作明细用 MBeanBrowser。

- 通用业务组件 · 保留 · [源码和类型](RuntimeMBeanOverview.vue) · 全局 —
- 类型　`InstanceType<typeof RuntimeMBeanOverview>['$props']`
- Props　`config?: BufferDisplayConfig`、`state?: ViewState`、`history?: BufferHistorySample[]`、`compact?: boolean`、`beans?: MBeanDescriptor[]`、`showLifetime?: boolean`、`resetAccess?: ActionAccess`、`resetState?: ViewState`
- Emits　`reset(objectName: string)`、`settings()`、`refresh()`、`update:config(config: BufferDisplayConfig)`、`inspect(objectName: string)`
- Slots　`buffer-details`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeOverview.vue L11](../../../../modules/device-manager-ui/views/link/diagnostics/NodeOverview.vue#L11)（模块）

```ts
import { RuntimeMBeanOverview } from '@jetlinks-web-core/components'
```

```vue
<RuntimeMBeanOverview :config="config" />
```

<a id="ui-runtimemetricspanel"></a>
## RuntimeMetricsPanel

组合诊断指标、采样时间和历史趋势。静态数值摘要用 MetricCards。

- 通用业务组件 · 保留 · [源码和类型](RuntimeMetricsPanel.vue) · 全局 —
- 类型　`InstanceType<typeof RuntimeMetricsPanel>['$props']`
- Props　`state?: ViewState`、`options?: { label: string; value: string; }[]`、`compact?: boolean`、`expanded?: boolean`、`range?: TimeWindow`、`samples?: MetricSample[]`、`metrics?: MetricValue[]`、`charts?: MetricChart[]`、`initialChartKeys?: string[]`、`chartCapacity?: number`、`activeMetric?: string`、`historyState?: ViewState`
- Emits　`refresh()`、`range-change(range: TimeWindow)`、`metric(value: string)`、`update:expanded(value: boolean)`
- Slots　`summary`、`metrics`、`time`、`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeOverview.vue L14](../../../../modules/device-manager-ui/views/link/diagnostics/NodeOverview.vue#L14)（模块）

```ts
import { RuntimeMetricsPanel } from '@jetlinks-web-core/components'
```

```vue
<RuntimeMetricsPanel :state="state"><slot /></RuntimeMetricsPanel>
```

<a id="ui-samplingintervalcontrol"></a>
## SamplingIntervalControl

选择允许的诊断采样周期。绝对时间区间用 DashboardTimeSelect。

- 通用业务组件 · 保留 · [源码和类型](SamplingIntervalControl.vue) · 全局 —
- 类型　`InstanceType<typeof SamplingIntervalControl>['$props']`
- Props　`value: number`、`open?: boolean`、`disabled?: boolean`、`showInterval?: boolean`、`label?: string`
- Emits　`change(value: 1 | 2 | 5 | 10 | 60 | 30)`、`update:open(value: boolean)`
- Slots　`footer`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/device-manager-ui/components/device-detail/DeviceConnectionPanel.vue L7](../../../../modules/device-manager-ui/components/device-detail/DeviceConnectionPanel.vue#L7)（模块）

```ts
import { SamplingIntervalControl } from '@jetlinks-web-core/components'
```

```vue
<SamplingIntervalControl :value="value" />
```

<a id="ui-threadviewer"></a>
## ThreadViewer

筛选线程状态和堆栈快照。完整 JVM 工作区用 JvmDiagnosticPanel。

- 通用业务组件 · 保留 · [源码和类型](ThreadViewer.vue) · 全局 —
- 类型　`InstanceType<typeof ThreadViewer>['$props']`
- Props　`threads?: ThreadSnapshot[]`、`state?: ViewState`、`sampleAccess?: ActionAccess`、`embedded?: boolean`
- Emits　`sample()`
- Slots　`actions`、`empty`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/RuntimeDiagnostics/JvmDiagnosticPanel.vue L57](JvmDiagnosticPanel.vue#L57)（组件内部组合）

```ts
import { ThreadViewer } from '@jetlinks-web-core/components'
```

```vue
<ThreadViewer :threads="threads" />
```

<a id="ui-traceviewer"></a>
## TraceViewer

展示链路时间线与跨度详情。日志正文用 LogViewer。

- 通用业务组件 · 保留 · [源码和类型](TraceViewer.vue) · 全局 —
- 类型　`InstanceType<typeof TraceViewer>['$props']`
- Props　`active?: boolean`、`spans?: TraceSpan[]`、`nodeStatuses?: TraceNodeStatus[]`、`discoveryStatus?: string`、`complete?: boolean`、`selectedId?: string`、`focusNode?: string`、`state?: ViewState`、`logAccess?: ActionAccess`、`nodeAccess?: ActionAccess`
- Emits　`select(span?: TraceSpan | undefined)`、`node(span: TraceSpan)`、`refresh()`、`logs(span: TraceSpan)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/Tracing/TraceTabPanel.vue L28](../../../../modules/device-manager-ui/views/link/Tracing/TraceTabPanel.vue#L28)（模块）

```ts
import { TraceViewer } from '@jetlinks-web-core/components'
```

```vue
<TraceViewer :active="active" />
```

<a id="ui-bufferobservationhistory"></a>
## BufferObservationHistory

绘制缓存队列的观测历史。单队列详情用 BufferQueueDetail。

- 通用业务组件 · 保留 · [源码和类型](buffer/BufferObservationHistory.vue) · 全局 —
- 类型　`InstanceType<typeof BufferObservationHistory>['$props']`
- Props　`recording: BufferObservationRecording`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeBufferHistory.vue L43](../../../../modules/device-manager-ui/views/link/diagnostics/NodeBufferHistory.vue#L43)（模块）

```ts
import { BufferObservationHistory } from '@jetlinks-web-core/components/RuntimeDiagnostics'
```

```vue
<BufferObservationHistory :recording="recording" />
```

<a id="ui-bufferqueuedetail"></a>
## BufferQueueDetail

展示单个队列及其操作。多队列总览用 RuntimeMBeanOverview。

- 通用业务组件 · 保留 · [源码和类型](buffer/BufferQueueDetail.vue) · 全局 —
- 类型　`InstanceType<typeof BufferQueueDetail>['$props']`
- Props　`showOperations?: boolean`、`showObservation?: boolean`、`buffer: { objectName: string; name: string; pending: number | undefined; dead: number | undefined; wip: number | undefined; writerPending: number | undefined; written: string | undefined; attempted: string | undefined; observation: BufferObservation | undefined; error: string | undefined; }`
- Emits　`request-section(section: "operations")`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/diagnostics/NodeBufferHistory.vue L40](../../../../modules/device-manager-ui/views/link/diagnostics/NodeBufferHistory.vue#L40)（模块）

```ts
import { BufferQueueDetail } from '@jetlinks-web-core/components/RuntimeDiagnostics'
```

```vue
<BufferQueueDetail :buffer="buffer" />
```

<a id="ui-deviceobservationvalue"></a>
## DeviceObservationValue

呈现当前设备观测读数。完整会话用 DeviceSessionViewer。

- 通用业务组件 · 保留 · [源码和类型](device-sessions/DeviceObservationValue.vue) · 全局 —
- 类型　`InstanceType<typeof DeviceObservationValue>['$props']`
- Props　`value: unknown`、`live?: boolean`
- Emits　—
- Slots　`actions`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { DeviceObservationValue } from '@jetlinks-web-core/components/RuntimeDiagnostics'
```

```vue
<DeviceObservationValue :value="value" />
```

<a id="ui-devicesessionobservation"></a>
## DeviceSessionObservation

比较设备会话采样序列。单个数值用 DeviceObservationValue。

- 通用业务组件 · 保留 · [源码和类型](DeviceSessionObservation.vue) · 全局 —
- 类型　`InstanceType<typeof DeviceSessionObservation>['$props']`
- Props　`entries: DeviceObservationEntry[]`、`deviceOptions: DeviceSessionDeviceOption[]`、`deviceSearching: boolean`、`active: boolean`、`access: ActionAccess`、`unsupported?: boolean`、`waiting?: boolean`、`paused: boolean`、`interval: number`、`metrics: ("messages" | "send" | "pending" | "receive")[]`
- Emits　`remove(value: string)`、`add(id: string, label?: string | undefined)`、`refresh(id?: string | undefined)`、`update:interval(value: number)`、`load-more-devices()`、`search-device(value: string)`、`update:paused(value: boolean)`、`update:metrics(value: ("messages" | "send" | "pending" | "receive")[])`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/RuntimeMonitor/DeviceConnectionsWorkspace.vue L4](../../../../modules/device-manager-ui/views/link/RuntimeMonitor/DeviceConnectionsWorkspace.vue#L4)（模块）

```ts
import { DeviceSessionObservation } from '@jetlinks-web-core/components/RuntimeDiagnostics'
```

```vue
<DeviceSessionObservation :entries="entries" :deviceOptions="deviceOptions" :deviceSearching="deviceSearching" :active="active" :access="access" :paused="paused" :interval="interval" :metrics="metrics" />
```

<a id="ui-historymetriccharts"></a>
## HistoryMetricCharts

组合多条历史指标图及读数。通用单图用 Echarts。

- 通用业务组件 · 保留 · [源码和类型](history/HistoryMetricCharts.vue) · 全局 —
- 类型　`InstanceType<typeof HistoryMetricCharts>['$props']`
- Props　`compact?: boolean`、`range?: TimeWindow`、`charts?: MetricChart[]`、`tooltipFormatter?: ((parameters: unknown) => string)`
- Emits　`range-change(range: TimeWindow)`
- Slots　`readings`
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/device-manager-ui/views/link/diagnostics/overview/DeviceRuntimeTrend.vue L16](../../../../modules/device-manager-ui/views/link/diagnostics/overview/DeviceRuntimeTrend.vue#L16)（模块）

```ts
import { HistoryMetricCharts } from '@jetlinks-web-core/components/RuntimeDiagnostics'
```

```vue
<HistoryMetricCharts :compact="compact" />
```

<a id="ui-historyrangecontrol"></a>
## HistoryRangeControl

切换历史观测窗口。调整采样频率用 SamplingIntervalControl。

- 通用业务组件 · 保留 · [源码和类型](history/HistoryRangeControl.vue) · 全局 —
- 类型　`InstanceType<typeof HistoryRangeControl>['$props']`
- Props　`range: TimeWindow`
- Emits　`change(range: TimeWindow)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/ObjectOverview/ObjectDataExplorer.vue L64](../ObjectOverview/ObjectDataExplorer.vue#L64)（组件内部组合）

```ts
import { HistoryRangeControl } from '@jetlinks-web-core/components/RuntimeDiagnostics'
```

```vue
<HistoryRangeControl :range="range" />
```
