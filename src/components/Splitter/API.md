<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Splitter 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-splitter"></a>
## Splitter

按最小尺寸约束拖动两个面板。需要窄屏降级用 ResponsiveSplitter。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof Splitter>['$props']`
- Props　`orientation?: "horizontal" | "vertical"`、`size?: number`、`defaultSize?: string | number`、`min?: number`、`max?: number`、`endMin?: number`、`gutter?: number`、`resizable?: boolean`、`collapseOnDrag?: boolean`、`collapsed?: boolean`、`resizeLabel?: string`
- Emits　`resize(size: number)`、`update:collapsed(collapsed: boolean)`、`update:size(size: number)`
- Slots　`start`、`end`
- Expose　—
- 使用注意　涉及注入、DOM/监听。
- 引用　[modules/jetlinks-knowledge-ui/views/feedback/FeedbackRetestDrawer.vue L20](../../../../modules/jetlinks-knowledge-ui/views/feedback/FeedbackRetestDrawer.vue#L20)（模块）

```ts
import { Splitter } from '@jetlinks-web-core/components'
```

```vue
<Splitter :orientation="orientation" />
```

<a id="ui-responsivesplitter"></a>
## ResponsiveSplitter

窄屏下折叠或浮出分栏内容。固定桌面分栏用 Splitter。

- 基础组件 · 保留 · [源码和类型](ResponsiveSplitter.vue) · 全局 —
- 类型　`InstanceType<typeof ResponsiveSplitter>['$props']`
- Props　`orientation?: "horizontal" | "vertical"`、`size?: number`、`defaultSize?: string | number`、`min: number`、`endMin: number`、`gutter?: number`、`max?: number`、`resizable?: boolean`、`collapseOnDrag?: boolean`、`collapsed?: boolean`、`resizeLabel?: string`、`panelTitle?: string`
- Emits　`resize(value: number)`、`update:collapsed(value: boolean)`、`update:size(value: number)`
- Slots　`start`、`end`
- Expose　`toggle`、`close`、`compact`、`startId`、`collapsed`
- 使用注意　涉及DOM/监听。
- 引用　[modules/data-collector-ui/views/data-collect/index.vue L4](../../../../modules/data-collector-ui/views/data-collect/index.vue#L4)（模块）

```ts
import { ResponsiveSplitter } from '@jetlinks-web-core/components'
```

```vue
<ResponsiveSplitter :min="min" :endMin="endMin" />
```
