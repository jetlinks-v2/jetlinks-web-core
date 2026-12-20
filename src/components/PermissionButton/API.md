<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# PermissionButton 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-permissionbutton"></a>
## PermissionButton

按宿主授权禁用操作并承载提示或二次确认。只做动作排列用 TableActions，不能替代后端鉴权。

- 通用业务组件 · 保留 · [源码和类型](index.ts) · 全局 `JPermissionButton`
- 类型　`InstanceType<typeof PermissionButton>['$props']`
- Props　`danger?: boolean`、`disabled?: boolean`、`loading?: boolean | { delay?: number | undefined; }`、`ghost?: boolean`、`block?: boolean`、`htmlType?: ButtonHTMLType`、`hasPermission?: string | boolean | string[]`、`type?: ButtonType`、`size?: SizeType`、`title?: string`、`target?: string`、`tooltip?: PermissionTooltipConfig | null`、`prefixCls?: string`、`onClick?: MouseEventHandler | MouseEventHandler[]`、`onMousedown?: MouseEventHandler | MouseEventHandler[]`、`shape?: ButtonShape`、`href?: string`、`popConfirm?: PermissionPopConfirmConfig | null`、`noPermissionTitle?: string`、`popConfirmBefore?: ((...args: any[]) => unknown)`
- Emits　—
- Slots　`button`、`default`、`icon`
- Expose　—
- 使用注意　hasPermission 缺省允许。自定义 button 插槽必须自行落实禁用，确认回调内提交。涉及注入、DOM/监听、交互回调。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/components/OperationsEditor.vue L3](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/components/OperationsEditor.vue#L3)（模块）

```ts
import { PermissionButton } from '@jetlinks-web-core/components'
```

```vue
<PermissionButton :has-permission="canEdit" @click="edit">{{ editLabel }}</PermissionButton>
```
