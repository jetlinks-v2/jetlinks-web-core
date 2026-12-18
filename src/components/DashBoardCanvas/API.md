<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# DashBoardCanvas 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-dashboardwidgetrenderer"></a>
## DashboardWidgetRenderer

按卡片定义挂载单个已发现的仪表盘组件。需要编排布局用 DashBoardCanvas。

- 通用业务组件 · 保留 · [源码和类型](components/WidgetRenderer.vue) · 全局 —
- 类型　`InstanceType<typeof DashboardWidgetRenderer>['$props']`
- Props　`widget: DashboardWidget`、`definition?: DashboardComponentDefinition`、`previewMode: boolean`
- Emits　—
- Slots　`loading`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/resources/Dashboard/components/ResourceDeviceMap.vue L8](../../../../modules/authentication-manager-ui/views/resources/Dashboard/components/ResourceDeviceMap.vue#L8)（模块）

```ts
import { DashboardWidgetRenderer } from '@jetlinks-web-core/components/DashBoardCanvas'
```

```vue
<DashboardWidgetRenderer :widget="widget" :previewMode="previewMode" />
```

<a id="ui-dashboardcanvas"></a>
## DashBoardCanvas

按目录和网格配置编排仪表盘卡片。固定单卡用 DashboardWidgetRenderer。

- 通用业务组件 · 保留 · [源码和类型](DashBoardCanvas.vue) · 全局 —
- 类型　`InstanceType<typeof DashBoardCanvas>['$props']`
- Props　`modelValue: DashboardValue`、`dataContext?: CapabilityContext`、`catalog: DashboardCatalog`、`editable?: boolean`、`showSettings?: boolean`、`layoutEditable?: boolean`、`storageKey?: string`、`legacyStorageKeys?: readonly string[]`、`previewMode?: boolean`、`scrollMode?: "canvas" | "page"`、`resolveImage?: ((fileId: string) => string)`
- Emits　`update:modelValue(value: DashboardValue)`
- Slots　`widget`
- Expose　`openComponents`
- 使用注意　允许拖动时由宿主区分用户和项目存储键。涉及存储、DOM/监听。
- 引用　[modules/authentication-manager-ui/views/project/Overview/PrivateOverviewLayout.vue L7](../../../../modules/authentication-manager-ui/views/project/Overview/PrivateOverviewLayout.vue#L7)（模块）

```ts
import { DashBoardCanvas } from '@jetlinks-web-core/components/DashBoardCanvas'
```

```vue
<DashBoardCanvas :modelValue="modelValue" :catalog="catalog" />
```

<a id="ui-guide"></a>
## Guide

展示画布卡片配置引导。跨页面引导用 FeatureTour。

- 通用业务组件 · 保留 · [源码和类型](runtime/Guide.vue) · 全局 —
- 类型　`InstanceType<typeof Guide>['$props']`
- Props　`title?: string`、`english?: string`
- Emits　—
- Slots　`title`、`extra`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/rule-engine-manager-ui/visDashboard/AlarmCenter/AlertStats/AlertStats.vue L6](../../../../modules/rule-engine-manager-ui/visDashboard/AlarmCenter/AlertStats/AlertStats.vue#L6)（模块）

```ts
import { Guide } from '@jetlinks-web-core/components/DashBoardCanvas/runtime'
```

```vue
<Guide :title="title" />
```

<a id="ui-timeselect"></a>
## TimeSelect

在画布运行时选择卡片时间区间。独立页面用 DashboardTimeSelect。

- 通用业务组件 · 保留 · [源码和类型](runtime/TimeSelect.vue) · 全局 —
- 类型　`InstanceType<typeof TimeSelect>['$props']`
- Props　`type?: string`、`quickBtn?: boolean`、`quickBtnList?: QuickBtnItem[]`
- Emits　`change(data: Record<string, any>)`
- Slots　—
- Expose　`handleBtnChange`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/rule-engine-manager-ui/visDashboard/AlarmCenter/AlertStats/AlertStats.vue L35](../../../../modules/rule-engine-manager-ui/visDashboard/AlarmCenter/AlertStats/AlertStats.vue#L35)（模块）

```ts
import { TimeSelect } from '@jetlinks-web-core/components/DashBoardCanvas/runtime'
```

```vue
<TimeSelect :quickBtn="quickBtn" />
```
