<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MenuAssetPermissionEditor 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-menuassetpermissioneditor"></a>
## MenuAssetPermissionEditor

在授权上下文中编辑菜单和资产范围。单个操作授权用 PermissionButton。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `MenuAssetPermissionEditor`
- 类型　`InstanceType<typeof MenuAssetPermissionEditor>['$props']`
- Props　`context: MenuAssetPermissionEditorContext`、`showAssetPermissions?: boolean`、`height?: string | number`、`leftWidth?: string | number`、`rightWidth?: string | number`、`columns?: any[]`、`ownerLabels?: Record<string, string>`、`readonly?: boolean`、`showAssetBatch?: boolean`
- Emits　—
- Slots　`menu-header-extra`、`column`、`asset-header-extra`、`asset-title-extra`、`asset-control`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/components/ApplicationRolePermissions/index.vue L10](../../../../modules/authentication-manager-ui/components/ApplicationRolePermissions/index.vue#L10)（模块）

```ts
import { MenuAssetPermissionEditor } from '@jetlinks-web-core/components'
```

```vue
<MenuAssetPermissionEditor :context="context" />
```

<a id="ui-fixedassetscope"></a>
## FixedAssetScope

展示固定的资产授权范围。完整授权用 MenuAssetPermissionEditor。

- 通用业务组件 · 保留 · [源码和类型](FixedAssetScope.vue) · 全局 —
- 类型　`InstanceType<typeof FixedAssetScope>['$props']`
- Props　`asset: VisibleAssetPermission`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/Template/Save/ConfigPane.vue L92](../../../../modules/authentication-manager-ui/views/application-center/Template/Save/ConfigPane.vue#L92)（模块）

```ts
import FixedAssetScope from '@jetlinks-web-core/components/MenuAssetPermissionEditor/FixedAssetScope.vue'
```

```vue
<FixedAssetScope :asset="asset" />
```
