<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# FormItem 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-formitemorg"></a>
## FormItemOrg

按组织树选择部门，保留不可读的已有值。普通树用 AutoTree。

- 通用业务组件 · 合并 · [源码和类型](OrgList.vue) · 全局 `FormItemOrg`
- 类型　`Parameters<typeof FormItemOrg>[0]`
- Props　`value?: string | string[]`、`disabled?: boolean`、`extraProps?: ({ multiple?: boolean | undefined; disabled?: boolean | undefined; } & Record<string, unknown>)`、`extraData?: Resource[]`、`disabledData?: string[]`、`disabledShowTips?: string[]`、`showAdd?: boolean`
- Emits　`update:value`、`change(value, label, extra)`
- Slots　—
- Expose　—
- 使用注意　使用部门查询与 system/Department 新增回传。涉及请求/订阅、路由。
- 引用　[modules/authentication-manager-ui/views/system/Department/positions/Detail/AddUserDialog.vue L57](../../../../modules/authentication-manager-ui/views/system/Department/positions/Detail/AddUserDialog.vue#L57)（模块）

```ts
import { FormItemOrg } from '@jetlinks-web-core/components'
```

```vue
<FormItemOrg v-model:value="organizationIds" />
```

<a id="ui-formitemposition"></a>
## FormItemPosition

显示组织路径并选择职位。部门选择用 FormItemOrg。

- 通用业务组件 · 合并 · [源码和类型](Position.vue) · 全局 `FormItemPosition`
- 类型　`Parameters<typeof FormItemPosition>[0]`
- Props　`value?: string | string[]`、`disabled?: boolean`、`extraProps?: ({ multiple?: boolean | undefined; disabled?: boolean | undefined; } & Record<string, unknown>)`、`extraData?: Resource[]`、`disabledData?: string[]`、`disabledShowTips?: string[]`、`showAdd?: boolean`
- Emits　`update:value`、`change(value, label, extra)`
- Slots　—
- Expose　—
- 使用注意　使用职位查询与绑定职位权限。涉及请求/订阅、路由。
- 引用　[modules/authentication-manager-ui/views/system/Department/positions/Detail/AddUserDialog.vue L72](../../../../modules/authentication-manager-ui/views/system/Department/positions/Detail/AddUserDialog.vue#L72)（模块）

```ts
import { FormItemPosition } from '@jetlinks-web-core/components'
```

```vue
<FormItemPosition v-model:value="positionIds" />
```

<a id="ui-formitemrole"></a>
## FormItemRole

按角色分组选择授权项。勾选权限动作用 CheckboxGroup。

- 通用业务组件 · 合并 · [源码和类型](RoleList.vue) · 全局 `FormItemRole`
- 类型　`Parameters<typeof FormItemRole>[0]`
- Props　`value?: string | string[]`、`disabled?: boolean`、`extraProps?: ({ multiple?: boolean | undefined; disabled?: boolean | undefined; } & Record<string, unknown>)`、`extraData?: Resource[]`、`disabledData?: string[]`、`disabledShowTips?: string[]`、`showAdd?: boolean`
- Emits　`update:value`、`change(value, label, extra)`
- Slots　—
- Expose　—
- 使用注意　角色组不可选，新增使用 system/Role。涉及请求/订阅、路由。
- 引用　[modules/authentication-manager-ui/views/system/Department/positions/Detail/AddUserDialog.vue L49](../../../../modules/authentication-manager-ui/views/system/Department/positions/Detail/AddUserDialog.vue#L49)（模块）

```ts
import { FormItemRole } from '@jetlinks-web-core/components'
```

```vue
<FormItemRole v-model:value="roleIds" />
```
