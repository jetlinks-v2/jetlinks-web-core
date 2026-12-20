<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/EditTable 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-edittable"></a>
## EditTable

用行键跟踪可编辑表格及校验。只读分页用 ProTable，多区段表单用 FormRenderer。

- 基础组件 · 保留 · [源码和类型](EditTable.vue) · 全局 `JEditTable`
- 类型　`InstanceType<typeof EditTable>['$props']`
- Props　`scroll?: ({ x?: string | number | true | undefined; y?: string | number | undefined; } & { scrollToFirstRowOnChange?: boolean | undefined; })`、`id?: string`、`size?: SizeType`、`title?: PanelRender<any>`、`style?: Record<string, any>`、`components?: TableComponents<any>`、`sticky?: boolean | TableSticky`、`locale?: TableLocale`、`onChange?: ((pagination: TablePaginationConfig, filters: Record<string, FilterValue | null>, sorter: SorterResult<any> | SorterResult<...>[], extra: TableCurrentDataSource<...>) => void)`、`prefixCls?: string`、`onExpand?: ((expanded: boolean, record: any) => void)`、`height?: number`、`direction?: "ltr" | "rtl"`、`bordered?: boolean`、`getPopupContainer?: GetPopupContainer`、`loading?: boolean | Partial<ExtractPropTypes<{ prefixCls: StringConstructor; spinning: { type: BooleanConstructor; default: any; }; size: PropType<SpinSize>; wrapperClassName: StringConstructor; tip: VueTypeValidableDef<...>; delay: NumberConstructor; indicator: VueTypeValidableDef<...>; }>>`、`transformCellText?: TransformCellText<any>`、`pagination?: false | TablePaginationConfig`、`footer?: PanelRender<any>`、`searchColumns?: unknown[]`、`serial?: boolean | Record<string, any>`、`validateRowKey?: boolean`、`readonly?: boolean`、`dataSource?: Record<string, any>[]`、`columns?: ColumnsType`、`cellHeight?: number`、`disableMenu?: boolean`、`rowKey?: string`、`openGroup?: boolean`、`rowSelection?: Record<string, any>`、`tableLayout?: TableLayout`、`rowClassName?: string | RowClassName<any>`、`showHeader?: boolean`、`customRow?: GetComponentProps<any>`、`customHeaderRow?: GetComponentProps<ColumnType<any>[]>`、`expandFixed?: boolean | "left" | "right"`、`expandedRowKeys?: Key[]`、`defaultExpandedRowKeys?: Key[]`、`expandedRowRender?: ExpandedRowRender<any>`、`expandRowByClick?: boolean`、`expandIcon?: RenderExpandIcon<any>`、`onExpandedRowsChange?: ((expandedKeys: Key[]) => void)`、`onUpdate:expandedRowKeys?: ((expandedKeys: Key[]) => void)`、`defaultExpandAllRows?: boolean`、`showExpandColumn?: boolean`、`expandedRowClassName?: RowClassName<any>`、`childrenColumnName?: string`、`rowExpandable?: ((record: any) => boolean)`、`onResizeColumn?: ((w: number, col: ColumnType<any>) => void)`、`sortDirections?: SortOrder[]`、`showSorterTooltip?: boolean | Partial<ExtractPropTypes<{ title: VueTypeValidableDef<any>; trigger: PropType<TriggerType | TriggerType[]>; open: { type: BooleanConstructor; default: any; }; ... 22 more ...; 'onUpdate:open': PropType<...>; }>>`、`expandColumnWidth?: number`、`indentSize?: number`、`expandIconColumnIndex?: number`、`dropdownPrefixCls?: string`
- Emits　`scrollDown`、`rightMenuClick`、`editChange`、`searchVisibleChange`、`groupDelete`、`groupEdit`
- Slots　`extra`、`bodyExtra`、`列 dataIndex`、`转发的表格插槽`
- Expose　`validate`、`tableWrapper`、`scrollToById`、`scrollToByIndex`、`getTableWrapperRef`、`getGroupActive`
- 使用注意　涉及注入、计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/Point/BatchSave/components/PointEditTable.vue L22](../../../../../modules/data-collector-ui/views/data-collect/components/Point/BatchSave/components/PointEditTable.vue#L22)（模块）

```ts
import { EditTable } from '@jetlinks-web-core/components'
```

```vue
<EditTable :columns="columns" :data-source="rows" />
```

<a id="ui-edittableformitem"></a>
## EditTableFormItem

在 EditTable 中定位并校验单元格。独立表单用 a-form-item。

- 基础组件 · 保留 · [源码和类型](FormItem.vue) · 全局 `JEditTableFormItem`
- 类型　`InstanceType<typeof EditTableFormItem>['$props']`
- Props　`name?: string | (string | number)[]`、`required?: boolean`、`rules?: any[]`
- Emits　`change()`
- Slots　`default`
- Expose　`validate`、`validateRules`、`showErrorTip`、`hideErrorTip`
- 使用注意　涉及注入、DOM/监听、计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/Point/BatchSave/components/PointEditTable.vue L44](../../../../../modules/data-collector-ui/views/data-collect/components/Point/BatchSave/components/PointEditTable.vue#L44)（模块）

```ts
import { EditTableFormItem } from '@jetlinks-web-core/components'
```

```vue
<EditTableFormItem :name="fieldName" :rules="rules"><slot /></EditTableFormItem>
```
