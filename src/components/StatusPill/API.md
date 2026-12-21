<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# StatusPill 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-statuspill"></a>
## StatusPill

按草稿、审核、发布等固定生命周期显示状态。任意业务状态用 StatusTag。

- 通用业务组件 · 兼容 · [源码和类型](index.vue) · 全局 `StatusPill`
- 类型　`InstanceType<typeof StatusPill>['$props']`
- Props　`status: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/notify-manager-ui/views/system/MessageNotification/Channels/index.vue L45](../../../../modules/notify-manager-ui/views/system/MessageNotification/Channels/index.vue#L45)（模块）

```ts
import { StatusPill } from '@jetlinks-web-core/components'
```

```vue
<StatusPill :status="status" />
```
