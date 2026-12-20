<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Dashboard 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-dashboardtimeselect"></a>
## DashboardTimeSelect

选择快捷时间区间并发出起止时间。单日期用 a-date-picker。

- 通用业务组件 · 保留 · [源码和类型](components/TimeSelect.vue) · 全局 `JDashboardTimeSelect`
- 类型　`InstanceType<typeof DashboardTimeSelect>['$props']`
- Props　`type?: string`、`quickBtn?: boolean`、`quickBtnList?: BtnOptions[]`
- Emits　`change(data: Record<string, any>)`
- Slots　—
- Expose　—
- 使用注意　初始化触发 change，避免页面同时发起首轮查询。未检测到内置请求、存储或订阅。
- 引用　[modules/data-collector-ui/views/data-collect/components/Detail/Echarts/Header.vue L5](../../../../modules/data-collector-ui/views/data-collect/components/Detail/Echarts/Header.vue#L5)（模块）

```ts
import { DashboardTimeSelect } from '@jetlinks-web-core/components'
```

```vue
<DashboardTimeSelect @change="changeRange" />
```

<a id="ui-charts"></a>
## Charts

渲染历史仪表盘 options 并转出副标题点击。新图表用 Echarts。

- 通用业务组件 · 兼容 · [源码和类型](components/Charts.vue) · 全局 —
- 类型　`InstanceType<typeof Charts>['$props']`
- Props　`options?: ECBasicOption`、`style?: CSSProperties`
- Emits　`subTitleClick()`
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/network-card-manager-ui/views/TrafficPoolManagement/Detail/DataOverview/Alarm.vue L16](../../../../modules/network-card-manager-ui/views/TrafficPoolManagement/Detail/DataOverview/Alarm.vue#L16)（模块）

```ts
import { Charts } from '@jetlinks-web-core/components/Dashboard'
```

```vue
<Charts :options="options" />
```

<a id="ui-gaugecard"></a>
## GaugeCard

兼容历史系统监控订阅与手动刷新。新诊断用 RuntimeMetricsPanel。

- 通用业务组件 · 兼容 · [源码和类型](GaugeCard.vue) · 全局 —
- 类型　`InstanceType<typeof GaugeCard>['$props']`
- Props　`data?: { type?: string | undefined; componentProps?: { background?: string | undefined; } | undefined; }`
- Emits　—
- Slots　—
- Expose　`refreshManual`
- 使用注意　原模板没有可见图表，勿新增引用。涉及请求/订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { GaugeCard } from '@jetlinks-web-core/components/Dashboard'
```

```vue
<GaugeCard :data="data" />
```
