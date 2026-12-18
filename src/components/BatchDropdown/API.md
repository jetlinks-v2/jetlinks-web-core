<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# BatchDropdown 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-batchdropdown"></a>
## BatchDropdown

按权限和勾选状态组织批量操作。单行更多菜单用 TableActions。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `BatchDropdown`
- 类型　`InstanceType<typeof BatchDropdown>['$props']`
- Props　`actions?: BatchActionsType[]`、`isCheck?: boolean`
- Emits　`change`、`update:isCheck`
- Slots　`item-extra`
- Expose　`reload`
- 使用注意　读取授权上下文，执行传入动作，页面维护选中行。涉及共享状态。
- 引用　[modules/authentication-manager-ui/views/system/DocumentManagement/index.vue L32](../../../../modules/authentication-manager-ui/views/system/DocumentManagement/index.vue#L32)（模块）

```ts
import { BatchDropdown } from '@jetlinks-web-core/components'
```

```vue
<BatchDropdown :actions="actions" v-model:isCheck="checked" />
```
