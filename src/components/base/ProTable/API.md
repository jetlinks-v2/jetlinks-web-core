<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/ProTable 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-protable"></a>
## ProTable

管理分页请求、勾选及表格与卡片切换。简单静态行用 a-table，海量可视行用 VirtualTable。

- 基础组件 · 保留 · [源码和类型](ProTable.vue) · 全局 `JProTable`
- 类型　`InstanceType<typeof ProTable>['$props']`
- Props　`scroll?: false | { x?: string | number | boolean | undefined; y?: string | number | false | undefined; }`、`type?: "TREE" | "PAGE"`、`id?: string`、`size?: SizeType`、`title?: PanelRender<any>`、`locale?: TableLocale`、`components?: TableComponents<any>`、`sticky?: boolean | TableSticky`、`onChange?: ((pagination: TablePaginationConfig, filters: Record<string, FilterValue | null>, sorter: SorterResult<any> | SorterResult<...>[], extra: TableCurrentDataSource<...>) => void)`、`prefixCls?: string`、`onExpand?: ((expanded: boolean, record: any) => void)`、`height?: number`、`direction?: "ltr" | "rtl"`、`params?: ProTableQueryParams`、`mode?: "TABLE" | "CARD"`、`bordered?: boolean`、`getPopupContainer?: GetPopupContainer`、`loading?: boolean | Partial<ExtractPropTypes<{ prefixCls: StringConstructor; spinning: { type: BooleanConstructor; default: any; }; size: PropType<SpinSize>; wrapperClassName: StringConstructor; tip: VueTypeValidableDef<...>; delay: NumberConstructor; indicator: VueTypeValidableDef<...>; }>>`、`transformCellText?: TransformCellText<any>`、`pagination?: (Partial<ExtractPropTypes<{ total: NumberConstructor; defaultCurrent: NumberConstructor; disabled: { type: BooleanConstructor; default: boolean; }; ... 23 more ...; 'onUpdate:pageSize': { ...; }; }>> & { ...; })`、`footer?: PanelRender<any>`、`bodyStyle?: Record<string, any>`、`dataSource?: Row[]`、`columns?: Column[]`、`rowKey?: string | ((record: Row) => string | number)`、`rowSelection?: TableRowSelection<any>`、`tableLayout?: TableLayout`、`rowClassName?: string | RowClassName<any>`、`showHeader?: boolean`、`customRow?: GetComponentProps<any>`、`customHeaderRow?: GetComponentProps<ColumnType<any>[]>`、`expandFixed?: boolean | "left" | "right"`、`expandedRowKeys?: Key[]`、`defaultExpandedRowKeys?: Key[]`、`expandedRowRender?: ExpandedRowRender<any>`、`expandRowByClick?: boolean`、`expandIcon?: RenderExpandIcon<any>`、`onExpandedRowsChange?: ((expandedKeys: Key[]) => void)`、`onUpdate:expandedRowKeys?: ((expandedKeys: Key[]) => void)`、`defaultExpandAllRows?: boolean`、`showExpandColumn?: boolean`、`expandedRowClassName?: RowClassName<any>`、`childrenColumnName?: string`、`rowExpandable?: ((record: any) => boolean)`、`onResizeColumn?: ((w: number, col: ColumnType<any>) => void)`、`sortDirections?: SortOrder[]`、`showSorterTooltip?: boolean | Partial<ExtractPropTypes<{ title: VueTypeValidableDef<any>; trigger: PropType<TriggerType | TriggerType[]>; open: { type: BooleanConstructor; default: any; }; ... 22 more ...; 'onUpdate:open': PropType<...>; }>>`、`totalRequest?: ProTableRequest<number>`、`skeleton?: boolean`、`skeletonRows?: number`、`request?: ProTableRequest`、`defaultParams?: ProTableQueryParams`、`noPagination?: boolean`、`columnEmpty?: string`、`flush?: boolean`、`alertShow?: boolean`、`cardBodyClass?: string`、`gridColumns?: number[]`、`modeValue?: "TABLE" | "CARD"`、`expandColumnWidth?: number`、`indentSize?: number`、`expandIconColumnIndex?: number`、`dropdownPrefixCls?: string`
- Emits　`requestError(error: unknown)`
- Slots　`headerLeftRender`、`headerRightRender`、`alertRender`、`paginationRender`、`card`、`emptyText`、`列 key 或 dataIndex`
- Expose　`reload`、`dataSource`
- 使用注意　无数据加载时默认显示 6 行或 6 张卡片骨架，skeletonRows 可调数量，skeleton=false 或已有数据时使用 Spin。pageIndex 从 0 开始。传递 signal 以取消旧请求，监听 requestError，固定 terms 与查询条件分开。涉及注入、DOM/监听、交互回调。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiApplication/components/LogDrawer.vue L17](../../../../../modules/authentication-manager-ui/views/application-center/ApiApplication/components/LogDrawer.vue#L17)（模块）

```ts
import { ProTable } from '@jetlinks-web-core/components'
```

```vue
<ProTable :columns="columns" :request="loadPage" :params="query" @request-error="showError" />
```

<a id="ui-pagination"></a>
## Pagination

承载 ProTable 内部分页与插槽。页面独立分页用 CorePagination。

- 基础组件 · 兼容 · [源码和类型](Pagination.vue) · 全局 —
- 类型　`InstanceType<typeof Pagination>['$props']`
- Props　`size?: "default" | "small"`、`disabled?: boolean`、`responsive?: boolean`、`total?: number`、`pageSize?: number`、`hideOnSinglePage?: boolean`、`showSizeChanger?: boolean`、`pageSizeOptions?: (string | number)[]`、`buildOptionText?: ((opt: { value: any; }) => any)`、`showQuickJumper?: boolean | { goButton?: any; }`、`showTotal?: ((total: number, range: [number, number]) => any)`、`simple?: boolean`、`itemRender?: ((opt: { page: number; type: "page" | "prev" | "next" | "jump-prev" | "jump-next"; originalElement: any; }) => any)`、`showLessItems?: boolean`、`onShowSizeChange?: ((current: number, size: number) => void)`、`onUpdate:current?: ((current: number) => void)`、`onUpdate:pageSize?: ((size: number) => void)`、`pageIndex?: number`、`isShowContent?: boolean`、`totalLoading?: boolean`、`totalRequest?: ProTableRequest<number>`、`locale?: Record<string, any>`、`prefixCls?: string`、`defaultCurrent?: number`、`current?: number`、`defaultPageSize?: number`、`selectPrefixCls?: string`、`totalBoundaryShowSizeChanger?: number`、`selectComponentClass?: string`、`role?: string`
- Emits　`change`
- Slots　`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/components/PermissionSpecs.vue L39](../../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/components/PermissionSpecs.vue#L39)（模块）

```ts
import Pagination from '@jetlinks-web-core/components/base/ProTable/Pagination.vue'
```

```vue
<Pagination :responsive="responsive"><slot /></Pagination>
```
