<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# VirtualScroll 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-virtualscroll"></a>
## VirtualScroll

按行高渲染可视列表并测量展开项。需要表头、列和树展开用 VirtualTable。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `VirtualScroll`
- 类型　`Parameters<typeof VirtualScroll>[0]`
- Props　`data: T[]`、`itemHeight?: number`、`endPadding?: number`、`expandedKey?: string | number`
- Emits　`rangeChange(range: { start: number; end: number; })`、`reachBottom()`、`horizontalScroll(left: number)`
- Slots　`renderItem`、`expandedItem`、`footer`
- Expose　`getScrollTop`、`scrollTo`
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/workspace/PointCollection.vue L18](../../../../modules/data-collector-ui/views/data-collect/components/workspace/PointCollection.vue#L18)（模块）

```ts
import { VirtualScroll } from '@jetlinks-web-core/components'
```

```vue
<VirtualScroll :data="rows" :item-height="48"><template #renderItem="row">{{ row }}</template></VirtualScroll>
```
