<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SegmentPanel 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-segmentpanel"></a>
## SegmentPanel

在内容面板头部用分段选择器切换内容。只需选择值用 SwitchGroup。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `SegmentPanel`
- 类型　`InstanceType<typeof SegmentPanel>['$props']`
- Props　`title?: string`、`options?: SegmentPanelOption[]`、`modelValue?: SegmentPanelValue`
- Emits　`change(value: SegmentPanelValue)`、`update:modelValue(value: SegmentPanelValue)`
- Slots　`title`、`segmented`、`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Direct/AccessDebug.vue L70](../../../../modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Direct/AccessDebug.vue#L70)（模块）

```ts
import { SegmentPanel } from '@jetlinks-web-core/components'
```

```vue
<SegmentPanel :title="title"><slot /></SegmentPanel>
```
