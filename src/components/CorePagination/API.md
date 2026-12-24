<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CorePagination 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-corepagination"></a>
## CorePagination

把独立页码、总量和未知总量模式统一到表格分页。ProTable 自带分页时不要叠加。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `CorePagination`
- 类型　`InstanceType<typeof CorePagination>['$props']`
- Props　`current?: number`、`pageSize?: number`、`total?: number`、`totalKnown?: boolean`、`pageSizeOptions?: string[]`、`showSizeChanger?: boolean`、`size?: "default" | "small"`、`disabled?: boolean`
- Emits　`change(page: number, size: number)`、`update:current(page: number)`、`update:pageSize(size: number)`
- Slots　—
- Expose　—
- 使用注意　current 从 1 开始，请求 pageIndex 从 0 开始。未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/Menu/index.vue L103](../../../../modules/authentication-manager-ui/views/system/Menu/index.vue#L103)（模块）

```ts
import { CorePagination } from '@jetlinks-web-core/components'
```

```vue
<CorePagination v-model:current="current" v-model:pageSize="pageSize" :total="total" />
```
