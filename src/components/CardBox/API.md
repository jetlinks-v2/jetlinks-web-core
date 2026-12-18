<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CardBox 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-cardstatistic"></a>
## CardStatistic

展示统计值、图形和图例。多指标概览用 MetricCards。

- 通用业务组件 · 保留 · [源码和类型](CardStatistic.vue) · 全局 `CardStatistic`
- 类型　`InstanceType<typeof CardStatistic>['$props']`
- Props　`active?: boolean`、`disabled?: boolean`、`bordered?: boolean`、`backgroundOpacity?: number`、`data: CardStatisticData`
- Emits　`click(data: CardStatisticData, nativeEvent: MouseEvent | KeyboardEvent)`
- Slots　`label`、`value`、`chart`、`legend`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { CardStatistic } from '@jetlinks-web-core/components'
```

```vue
<CardStatistic :data="data" />
```

<a id="ui-cardstatus"></a>
## CardStatus

为一项对象显示头像、状态与描述。行内状态用 StatusTag。

- 通用业务组件 · 保留 · [源码和类型](CardStatus.vue) · 全局 `CardStatus`
- 类型　`InstanceType<typeof CardStatus>['$props']`
- Props　`active?: boolean`、`disabled?: boolean`、`bordered?: boolean`、`backgroundOpacity?: number`、`data: CardStatusData`
- Emits　`click(data: CardStatusData, nativeEvent: MouseEvent | KeyboardEvent)`
- Slots　`avatar`、`status`、`title`、`description`、`footer`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { CardStatus } from '@jetlinks-web-core/components'
```

```vue
<CardStatus :data="data" />
```

<a id="ui-cardsuggestion"></a>
## CardSuggestion

显示推荐说明和对应操作。通用详情分区用 SectionCard。

- 通用业务组件 · 保留 · [源码和类型](CardSuggestion.vue) · 全局 `CardSuggestion`
- 类型　`InstanceType<typeof CardSuggestion>['$props']`
- Props　`active?: boolean`、`disabled?: boolean`、`bordered?: boolean`、`backgroundOpacity?: number`、`data: CardSuggestionData`
- Emits　`click(data: CardSuggestionData, nativeEvent: MouseEvent | KeyboardEvent)`
- Slots　`title`、`action`、`description`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { CardSuggestion } from '@jetlinks-web-core/components'
```

```vue
<CardSuggestion :data="data" />
```

<a id="ui-cardsummary"></a>
## CardSummary

展示对象标题、标签和补充属性。自由排版用 EntityCard。

- 通用业务组件 · 保留 · [源码和类型](CardSummary.vue) · 全局 `CardSummary`
- 类型　`InstanceType<typeof CardSummary>['$props']`
- Props　`active?: boolean`、`disabled?: boolean`、`bordered?: boolean`、`backgroundOpacity?: number`、`data: CardSummaryData`
- Emits　`click(data: CardSummaryData, nativeEvent: MouseEvent | KeyboardEvent)`
- Slots　`avatar`、`title`、`status`、`subtitle`、`description`、`tags`、`meta`、`footer`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/list/components/IotAddDeviceLibraryCard.vue L2](../../../../modules/device-manager-ui/views/device/list/components/IotAddDeviceLibraryCard.vue#L2)（模块）

```ts
import { CardSummary } from '@jetlinks-web-core/components'
```

```vue
<CardSummary :data="data" />
```

<a id="ui-cardtoggle"></a>
## CardToggle

展示带开关的对象卡片。互斥视图切换用 SwitchGroup。

- 通用业务组件 · 保留 · [源码和类型](CardToggle.vue) · 全局 `CardToggle`
- 类型　`InstanceType<typeof CardToggle>['$props']`
- Props　`active?: boolean`、`disabled?: boolean`、`bordered?: boolean`、`backgroundOpacity?: number`、`checked?: boolean`、`data: CardToggleData`
- Emits　`click(data: CardToggleData)`、`update:checked(checked: boolean)`、`checkedChange(checked: boolean, data: CardToggleData)`
- Slots　`avatar`、`title`、`extra`、`subtitle`、`footer-leading`、`toggle`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { CardToggle } from '@jetlinks-web-core/components'
```

```vue
<CardToggle :data="data" />
```

<a id="ui-cardbox"></a>
## CardBox

展示台账卡片、状态、选中和配套动作。纯槽位卡用 EntityCard，选择控件用 CardSelect。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `CardBox`
- 类型　`InstanceType<typeof CardBox>['$props']`
- Props　`actions?: CardBoxAction[]`、`active?: boolean`、`value?: Record<string, any>`、`status?: string | number`、`disabled?: boolean`、`bordered?: boolean`、`statusNames?: Record<any, any>`、`backgroundOpacity?: number`、`showStatus?: boolean`、`showTool?: boolean`、`statusText?: string`、`actionLayout?: CardBoxActionLayout`、`primaryActionKey?: CardBoxActionKey`、`hasMark?: boolean`、`contentList?: { text?: string | undefined; value?: unknown; }[]`、`imgUrl?: string`
- Emits　`click(data: Record<string, any>)`
- Slots　`type`、`img`、`content`、`mark`、`bottom-tool`、`actions`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/Apply/index.vue L54](../../../../modules/authentication-manager-ui/views/system/Apply/index.vue#L54)（模块）

```ts
import { CardBox } from '@jetlinks-web-core/components'
```

```vue
<CardBox :value="row" :content-list="summary" @click="openDetail" />
```

<a id="ui-cardavatar"></a>
## CardAvatar

在 CardBox 卡片中呈现对象头像。通用图片用 a-avatar。

- 通用业务组件 · 保留 · [源码和类型](CardAvatar.vue) · 全局 —
- 类型　`InstanceType<typeof CardAvatar>['$props']`
- Props　`size?: "default" | "small"`、`avatar: CardAvatarData`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/visDashboard/Base/Applications/components/HomeView.vue L18](../../../../modules/authentication-manager-ui/visDashboard/Base/Applications/components/HomeView.vue#L18)（模块）

```ts
import CardAvatar from '@jetlinks-web-core/components/CardBox/CardAvatar.vue'
```

```vue
<CardAvatar :avatar="avatar" />
```
