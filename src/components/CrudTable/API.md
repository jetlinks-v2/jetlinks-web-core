<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CrudTable 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-crudtable"></a>
## CrudTable

按约定权限后缀把列表、编辑和删除接成旧式增删改查。新页面组合 ProTable、ConditionFilter 与 EditDialog。

- 通用业务组件 · 兼容 · [源码和类型](index.vue) · 全局 `CrudTable`
- 类型　`InstanceType<typeof CrudTable>['$props']`
- Props　`actions?: CrudAction[]`、`target?: string`、`status?: string | Function`、`mode?: string`、`statusNames?: Record<string, any>`、`columns?: unknown[]`、`rowKey?: string | Function`、`request?: Function`、`defaultParams?: Record<string, any>`、`gridColumns?: unknown[]`、`modeValue?: string`、`deleteRequest?: Function`、`statusText?: string | Function`、`imgUrl?: string | Function`、`schema?: unknown[]`、`updateRequest?: Function`、`handleRequestData?: Function`、`showView?: boolean`、`showEdit?: boolean`、`showDelete?: boolean`、`showAdd?: boolean`、`showSelect?: boolean`、`permission?: string`、`contentList?: Function`
- Emits　`itemClick(row: CrudRow)`
- Slots　`headerLeftRender`、`card`、`转发的列槽`
- Expose　`reload`、`selectedRowKeys`、`selectedRows`
- 使用注意　仅沿用已有 schema 和权限模型，避免追加领域分支。涉及注入。
- 引用　[modules/jetlinks-smart-park-ui/components/CrudTable/Example.vue L3](../../../../modules/jetlinks-smart-park-ui/components/CrudTable/Example.vue#L3)（模块）

```ts
import { CrudTable } from '@jetlinks-web-core/components'
```

```vue
<CrudTable :columns="columns" :request="loadPage" :permission="permissionPrefix" :schema="schema" />
```
