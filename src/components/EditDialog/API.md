<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# EditDialog 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-editdialog"></a>
## EditDialog

用 schema 组织新增编辑弹窗并调用传入的提交函数。复杂多区表单用 JlDrawerShell 配合 FormRenderer。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `EditDialog`
- 类型　`InstanceType<typeof EditDialog>['$props']`
- Props　`title?: string`、`layout?: string`、`schema?: Values[]`、`data?: Values`、`request?: ((params: Values) => Promise<{ success: boolean; }>)`、`handleRequestData?: ((values: Values, original: Values) => Values)`
- Emits　`close()`、`save()`
- Slots　`按 schema 转发的字段槽`
- Expose　—
- 使用注意　涉及交互回调。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiApplication/components/CreateDialog.vue L2](../../../../modules/authentication-manager-ui/views/application-center/ApiApplication/components/CreateDialog.vue#L2)（模块）

```ts
import { EditDialog } from '@jetlinks-web-core/components'
```

```vue
<EditDialog :schema="schema" :data="draft" :request="save" @save="reload" @close="close" />
```
