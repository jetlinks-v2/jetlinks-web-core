<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ConfirmModal 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-confirmmodal"></a>
## ConfirmModal

点击包裹的触发器后命令式确认。新受控对话框用 JlConfirmDialog。

- 通用业务组件 · 兼容 · [源码和类型](index.vue) · 全局 `ConfirmModal`
- 类型　`InstanceType<typeof ConfirmModal>['$props']`
- Props　`title?: string`、`onConfirm?: Record<string, unknown> | (() => unknown)`、`className?: string`、`show?: boolean`、`disabled?: boolean`、`toolTip?: Record<string, unknown>`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　调用 Modal.confirm，避免同时配置 PermissionButton.popConfirm。涉及交互回调。
- 引用　[modules/jetlinks-media-ui/views/Device/Channel/Live/shareLive.vue L73](../../../../modules/jetlinks-media-ui/views/Device/Channel/Live/shareLive.vue#L73)（模块）

```ts
import { ConfirmModal } from '@jetlinks-web-core/components'
```

```vue
<ConfirmModal :title="message" :on-confirm="submit"><a-button>{{ label }}</a-button></ConfirmModal>
```
