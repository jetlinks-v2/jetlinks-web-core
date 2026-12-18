<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# DetailHeader 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-detailheader"></a>
## DetailHeader

承载单对象标题、返回、状态与操作。集合页用 PageHeader。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `DetailHeader`
- 类型　`InstanceType<typeof DetailHeader>['$props']`
- Props　`title: string`、`showBack?: boolean`、`backTitle?: string`、`variant?: "default" | "summary"`、`compact?: boolean`、`extraLabel?: string`、`extraKind?: "id" | "description" | "tags" | "space" | "time" | "created" | "report" | "product" | "group" | "category" | "count" | "brand" | "model" | "access" | "version"`、`metaLabel?: string`、`metaTitle?: string`、`metaEditable?: boolean`、`metaEditDisabled?: boolean`、`resourceType?: { icon: string; label: string; }`
- Emits　`back()`、`editMeta()`
- Slots　`leading`、`icon`、`title`、`titleExtra`、`status`、`observation`、`context`、`identifier`、`description`、`extra`、`actions`、`info`、`default`、`meta`、`auxiliary`
- Expose　—
- 使用注意　涉及路由、DOM/监听。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/Save/index.vue L18](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/Save/index.vue#L18)（模块）

```ts
import { DetailHeader } from '@jetlinks-web-core/components'
```

```vue
<DetailHeader :title="title"><slot /></DetailHeader>
```

<a id="ui-detailidentifier"></a>
## DetailIdentifier

呈现详情对象标识与补充槽。普通元信息用 DetailMetaItem。

- 通用业务组件 · 保留 · [源码和类型](Identifier.vue) · 全局 —
- 类型　`InstanceType<typeof DetailIdentifier>['$props']`
- Props　`value: string`、`label?: string`
- Emits　`copy()`
- Slots　`after`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/list/components/device-detail/IotDeviceDetailHeader.vue L7](../../../../modules/device-manager-ui/views/device/list/components/device-detail/IotDeviceDetailHeader.vue#L7)（模块）

```ts
import { DetailIdentifier } from '@jetlinks-web-core/components/DetailHeader'
```

```vue
<DetailIdentifier :value="value" />
```
