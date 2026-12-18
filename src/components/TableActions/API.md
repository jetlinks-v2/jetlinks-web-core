<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# TableActions 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-tableactions"></a>
## TableActions

保留 common 行操作，其余收进更多菜单。批量操作用 BatchDropdown。

- 基础组件 · 保留 · [源码和类型](TableActions.ts) · 全局 `TableActions`
- 类型　`InstanceType<typeof TableActions>['$props']`
- Props　—
- Emits　—
- Slots　`default`、`trigger`
- Expose　—
- 使用注意　涉及注入、DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/index.vue L32](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/index.vue#L32)（模块）

```ts
import { TableActions } from '@jetlinks-web-core/components'
```

```vue
<TableActions><TableActionsItem common><a-button @click="edit">{{ editLabel }}</a-button></TableActionsItem></TableActions>
```

<a id="ui-tableactionsitem"></a>
## TableActionsItem

声明行操作是否常驻和何时收起面板。按钮授权用 PermissionButton。

- 基础组件 · 保留 · [源码和类型](TableActionsItem.ts) · 全局 `TableActionsItem`
- 类型　`InstanceType<typeof TableActionsItem>['$props']`
- Props　`common?: boolean`、`closeOnClick?: boolean`、`separated?: boolean`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　涉及注入、DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/index.vue L33](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/index.vue#L33)（模块）

```ts
import { TableActionsItem } from '@jetlinks-web-core/components'
```

```vue
<TableActions><TableActionsItem><a-button @click="edit">{{ editLabel }}</a-button></TableActionsItem></TableActions>
```
