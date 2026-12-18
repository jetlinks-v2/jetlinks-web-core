<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# InlineEditForm 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-inlineeditform"></a>
## InlineEditForm

组织分组字段、异步保存、反馈和失败恢复。单文本用 InputEditable。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof InlineEditForm>['$props']`
- Props　`submit?: InlineEditSubmit`、`layout?: InlineEditFormLayout`、`disabled?: boolean`、`busy?: boolean`、`mode?: "form" | "detail"`、`messages: InlineEditMessages`、`groups: InlineEditGroup[]`
- Emits　`cancel(key: string)`、`change(key: string, value: unknown)`、`focus(key: string)`
- Slots　`editor`、`display`、`default`
- Expose　`editField`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/Product/Detail/DeviceAccess/index.vue L76](../../../../modules/device-manager-ui/views/device/Product/Detail/DeviceAccess/index.vue#L76)（模块）

```ts
import { InlineEditForm } from '@jetlinks-web-core/components'
```

```vue
<InlineEditForm :messages="messages" :groups="groups"><slot /></InlineEditForm>
```
