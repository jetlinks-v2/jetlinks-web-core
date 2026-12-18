<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# StreamList 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-streamlist"></a>
## StreamList

在虚拟列表末尾按需加载，提供重试与空态。有总数的分页表格用 ProTable。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `StreamList`
- 类型　`Parameters<typeof StreamList>[0]`
- Props　`data: T[]`、`itemHeight?: number`、`loading?: boolean`、`error?: unknown`、`hasMore?: boolean`
- Emits　`loadMore()`、`retry()`、`rangeChange(range: { start: number; end: number; })`
- Slots　`renderItem`、`initial`、`empty`、`error`
- Expose　`scrollTo`、`getScrollTop`
- 使用注意　涉及DOM/监听。
- 引用　[modules/device-manager-ui/views/device/metrics/navigation/MetricObjectNavigator.vue L12](../../../../modules/device-manager-ui/views/device/metrics/navigation/MetricObjectNavigator.vue#L12)（模块）

```ts
import { StreamList } from '@jetlinks-web-core/components'
```

```vue
<StreamList :data="rows" :loading="loading" :error="error" :has-more="hasMore" @load-more="loadMore" @retry="retry"><template #renderItem="row">{{ row }}</template></StreamList>
```
