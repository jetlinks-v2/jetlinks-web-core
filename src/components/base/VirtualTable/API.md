<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/VirtualTable 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-virtualtable"></a>
## VirtualTable

对受控行和树表做可视窗口渲染与展开定位。数据请求和页码交给 ProTable 或页面 hook。

- 基础组件 · 保留 · [源码和类型](Table.tsx) · 全局 `JVirtualTable`
- 类型　`InstanceType<typeof VirtualTable>['$props']`
- Props　`scroll?: ({ x?: string | number | true | undefined; y?: string | number | undefined; } & { scrollToFirstRowOnChange?: boolean | undefined; })`、`id?: string`、`size?: SizeType`、`title?: PanelRender<any>`、`components?: TableComponents<any>`、`sticky?: boolean | TableSticky`、`locale?: TableLocale`、`onChange?: ((pagination: TablePaginationConfig, filters: Record<string, FilterValue | null>, sorter: SorterResult<any> | SorterResult<...>[], extra: TableCurrentDataSource<...>) => void)`、`prefixCls?: string`、`virtual?: boolean | { itemHeight?: number | ((index: number) => number) | undefined; overscan?: number | undefined; threshold?: number | undefined; }`、`direction?: "ltr" | "rtl"`、`bordered?: boolean`、`getPopupContainer?: GetPopupContainer`、`loading?: boolean | Partial<ExtractPropTypes<{ prefixCls: StringConstructor; spinning: { type: BooleanConstructor; default: any; }; size: PropType<SpinSize>; wrapperClassName: StringConstructor; tip: VueTypeValidableDef<...>; delay: NumberConstructor; indicator: VueTypeValidableDef<...>; }>>`、`transformCellText?: TransformCellText<any>`、`pagination?: false | TablePaginationConfig`、`footer?: PanelRender<any>`、`dataSource?: any[]`、`columns?: ColumnsType<any>`、`rowKey?: string | GetRowKey<any>`、`rowSelection?: TableRowSelection<any>`、`tableLayout?: TableLayout`、`rowClassName?: string | RowClassName<any>`、`showHeader?: boolean`、`customRow?: GetComponentProps<any>`、`customHeaderRow?: GetComponentProps<ColumnType<any>[]>`、`expandFixed?: boolean | "left" | "right"`、`expandedRowKeys?: Key[]`、`defaultExpandedRowKeys?: Key[]`、`expandedRowRender?: ExpandedRowRender<any>`、`expandRowByClick?: boolean`、`expandIcon?: RenderExpandIcon<any>`、`onUpdate:expandedRowKeys?: ((expandedKeys: Key[]) => void)`、`defaultExpandAllRows?: boolean`、`showExpandColumn?: boolean`、`expandedRowClassName?: RowClassName<any>`、`childrenColumnName?: string`、`rowExpandable?: ((record: any) => boolean)`、`onResizeColumn?: ((w: number, col: ColumnType<any>) => void)`、`sortDirections?: SortOrder[]`、`showSorterTooltip?: boolean | Partial<ExtractPropTypes<{ title: VueTypeValidableDef<any>; trigger: PropType<TriggerType | TriggerType[]>; open: { type: BooleanConstructor; default: any; }; ... 22 more ...; 'onUpdate:open': PropType<...>; }>>`、`expandColumnWidth?: number`、`indentSize?: number`、`expandIconColumnIndex?: number`、`dropdownPrefixCls?: string`
- Emits　`expandedRowsChange`、`expand`
- Slots　`Ant Table 透传槽`
- Expose　`scrollTo`、`scrollToIndex`、`expand`、`collapse`、`toggle`、`expandAll`、`collapseAll`、`expandTo`、`isExpanded`
- 使用注意　需要稳定 rowKey 和有界 scroll.y，virtual 的高度与实际行高匹配。涉及DOM/监听、计时。
- 引用　[modules/device-manager-ui/views/device/list/unified/UnifiedDeviceResults.vue L75](../../../../../modules/device-manager-ui/views/device/list/unified/UnifiedDeviceResults.vue#L75)（模块）

```ts
import { VirtualTable } from '@jetlinks-web-core/components'
```

```vue
<VirtualTable :columns="columns" :data-source="rows" row-key="id" :scroll="{ y: 480 }" :virtual="{ itemHeight: 48 }" />
```
