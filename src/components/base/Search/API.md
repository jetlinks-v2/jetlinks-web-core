<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Search 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-advancedsearch"></a>
## AdvancedSearch

按旧列定义编辑分组条件并接收历史回调。新筛选用 ConditionFilter，旧历史接线用 ProSearch。

- 基础组件 · 兼容 · [源码和类型](Advanced/index.vue) · 全局 `JAdvancedSearch`
- 类型　`InstanceType<typeof AdvancedSearch>['$props']`
- Props　`type?: string`、`target?: string`、`columns?: JColumnsProps[]`、`request?: ((data: any, target: string) => Promise<any>)`、`historyRequest?: ((target: string) => Promise<any>)`、`deleteRequest?: ((target: string, id: string) => Promise<any>)`、`deleteKey?: string`、`defaultValues?: Record<string, any>`、`saveButton?: boolean`
- Emits　`reset`、`search`
- Slots　`footerRender`
- Expose　`setValues`、`reset`
- 使用注意　useRouteQuery 可能更新路由，target 必须稳定。涉及注入。
- 引用　[modules/data-collector-ui/views/data-collect/Left/SaveChannel/GateWayDeviceModal.vue L11](../../../../../modules/data-collector-ui/views/data-collect/Left/SaveChannel/GateWayDeviceModal.vue#L11)（模块）

```ts
import { AdvancedSearch } from '@jetlinks-web-core/components'
```

```vue
<AdvancedSearch :columns="columns" :target="historyKey" @search="applyLegacy" />
```
