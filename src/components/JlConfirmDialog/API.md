<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# JlConfirmDialog 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-jlconfirmdialog"></a>
## JlConfirmDialog

以 open 和 confirm、cancel 控制确认状态。只有一次行操作时优先 PermissionButton.popConfirm。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `JlConfirmDialog`
- 类型　`InstanceType<typeof JlConfirmDialog>['$props']`
- Props　`open: boolean`、`title?: string`、`message: string`、`confirmText?: string`、`cancelText?: string`、`tone?: "danger" | "info" | "warn"`
- Emits　`cancel()`、`confirm()`、`update:open(v: boolean)`
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/jetlinks-inspection-ui/views/patrol/components/config/PatrolItemLibrary.vue L109](../../../../modules/jetlinks-inspection-ui/views/patrol/components/config/PatrolItemLibrary.vue#L109)（模块）

```ts
import { JlConfirmDialog } from '@jetlinks-web-core/components'
```

```vue
<JlConfirmDialog v-model:open="open" :message="message" @confirm="submit" @cancel="close" />
```
