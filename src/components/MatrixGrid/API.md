<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MatrixGrid 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-matrixgrid"></a>
## MatrixGrid

按列组和行插槽绘制对照矩阵。管理查询用 ProTable。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `MatrixGrid`
- 类型　`InstanceType<typeof MatrixGrid>['$props']`
- Props　`rows: MatrixGridRow<unknown>[]`、`columns: MatrixGridColumn<unknown>[]`、`columnGroups?: MatrixGridColumnGroup<unknown>[]`、`expandedKeys?: string[] | ReadonlySet<string>`、`emptyDescription?: string`、`firstColumnWidth?: number`、`columnMinWidth?: number`、`rowHeight?: number`、`gridGap?: number`、`columnHeaderHeight?: number`、`columnGroupHeaderHeight?: number`、`groupRowPadding?: number`、`groupIndent?: number`、`virtual?: boolean`、`virtualOverscan?: number`、`fillViewport?: boolean`、`showFooter?: boolean`、`showGroupActions?: boolean`、`expandAllText?: string`、`collapseAllText?: string`
- Emits　`expand-all()`、`collapse-all()`、`toggle-row(key: string, row: MatrixGridRow<unknown>)`
- Slots　`corner`、`column-group-header`、`column-header`、`group-row`、`group-cell`、`row-header`、`cell`、`empty`、`footer`
- Expose　`getScrollElement`
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/edge-master-ui/components/GatewayPluginDistribution/PluginMatrix.vue L3](../../../../modules/edge-master-ui/components/GatewayPluginDistribution/PluginMatrix.vue#L3)（模块）

```ts
import { MatrixGrid } from '@jetlinks-web-core/components'
```

```vue
<MatrixGrid :rows="rows" :columns="columns" />
```
