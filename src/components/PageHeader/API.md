<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# PageHeader 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-pageheader"></a>
## PageHeader

承载页面标题、说明、返回和操作。对象摘要用 DetailHeader。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `PageHeader`
- 类型　`InstanceType<typeof PageHeader>['$props']`
- Props　`variant?: "default" | "plain"`、`showBack?: boolean`、`title: string`、`description?: string`
- Emits　`back()`
- Slots　`description`、`actions`、`default`
- Expose　—
- 使用注意　涉及路由。
- 引用　[modules/authentication-manager-ui/views/resources/Dashboard/ResourceDashboardPage.vue L4](../../../../modules/authentication-manager-ui/views/resources/Dashboard/ResourceDashboardPage.vue#L4)（模块）

```ts
import { PageHeader } from '@jetlinks-web-core/components'
```

```vue
<PageHeader :title="title"><template #actions><slot name="actions" /></template></PageHeader>
```
