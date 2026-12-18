<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# PanelResizeHandle 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-panelresizehandle"></a>
## PanelResizeHandle

按尺寸限制拖动分隔条。常规分栏用 Splitter。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof PanelResizeHandle>['$props']`
- Props　`modelValue: number`、`container?: HTMLElement`、`side?: "left" | "right"`、`orientation?: "horizontal" | "vertical"`、`collapsed?: boolean`、`limits?: { min?: number | undefined; max?: number | undefined; contentMin?: number | undefined; initial?: number | undefined; }`
- Emits　`drag(value: PanelResizeDragEvent)`、`expand()`、`update:modelValue(value: number)`
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/rule-engine-manager-ui/components/Metric/MetricConfigEditor.vue L47](../../../../modules/rule-engine-manager-ui/components/Metric/MetricConfigEditor.vue#L47)（模块）

```ts
import { PanelResizeHandle } from '@jetlinks-web-core/components'
```

```vue
<PanelResizeHandle :modelValue="modelValue" />
```
