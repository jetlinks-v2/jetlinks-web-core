# FormItem 使用说明

公开名为 FormItemOrg、FormItemPosition 和 FormItemRole，对应历史 OrgList、Position、RoleList。三项共用 DirectoryField，数据源、权限后缀和新增回传由 [useDirectoryField](useDirectoryField.ts) 配置。[契约与示例](API.md)列出真实导入路径。

#### Props

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `value` | 选中值 | `string \| string[]` | - |
| `extraProps` | 透传查询组件配置 | `object` | {} |
| `extraData` | 补充展示数据 | `array` | [] |
| `disabledData` | 禁用或无权限数据 | `array` | [] |
| `showAdd` | 显示新增入口 | `boolean` | true |
| `disabled` | 禁用 | `boolean` | false |

#### 事件

| 事件 | 说明 | 回调参数 |
| --- | --- | --- |
| `update:value` | 值变化 | `(value)` |
| `change` | 值变化 | `(value, label, extra)` |

#### 用法

~~~vue
<FormItemOrg v-model:value="orgId" :extra-data="legacyOrgs" />
<FormItemPosition v-model:value="positionId" :extra-props="{ multiple: true }" />
<FormItemRole v-model:value="roleIds" :extra-props="{ multiple: true }" />
~~~

#### Rules

- 三项均绑定 value。组织与职位可用 extraProps 覆盖 TreeSelect，角色维持旧多选。创建后追加选中值需要 extraProps.multiple。
- extraData 用于编辑时保留无权限但已选中的展示项；权限判断由组件及传入数据共同完成。
