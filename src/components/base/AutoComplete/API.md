<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/AutoComplete 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-autocomplete"></a>
## AutoComplete

带搜索键和多选能力的输入补全。固定枚举用 a-select。

- 基础组件 · 保留 · [源码和类型](AutoComplete.vue) · 全局 `JAutoComplete`
- 类型　`InstanceType<typeof AutoComplete>['$props']`
- Props　`open?: boolean`、`size?: SizeType`、`value?: SelectValue`、`status?: "" | "error" | "warning"`、`multiple?: boolean`、`disabled?: boolean`、`virtual?: boolean`、`searchKey?: string`、`defaultValue?: SelectValue`、`mode?: "multiple" | "tags" | "SECRET_COMBOBOX_MODE_DO_NOT_USE"`、`bordered?: boolean`、`choiceTransitionName?: ""`、`placement?: "bottomLeft" | "bottomRight" | "topLeft" | "topRight"`、`autofocus?: boolean`、`dropdownMatchSelectWidth?: number | boolean`、`loading?: boolean`、`allowClear?: boolean`、`showSearch?: boolean`、`defaultOpen?: boolean`、`showArrow?: boolean`、`autoClearSearchValue?: boolean`、`filterOption?: boolean | FilterFunc<DefaultOptionType>`、`defaultActiveFirstOption?: boolean`、`labelInValue?: boolean`、`id?: string`、`children?: VueNode[]`、`placeholder?: any`、`options?: DefaultOptionType[]`、`prefixCls?: string`、`tabindex?: number`、`fieldNames?: FieldNames`、`onFocus?: ((e: FocusEvent) => void)`、`onBlur?: ((e: FocusEvent) => void)`、`onKeydown?: ((e: KeyboardEvent) => void)`、`onClick?: ((e: MouseEvent) => void)`、`onMouseenter?: ((e: MouseEvent) => void)`、`onMouseleave?: ((e: MouseEvent) => void)`、`direction?: "ltr" | "rtl"`、`notFoundContent?: any`、`suffixIcon?: any`、`itemIcon?: any`、`transitionName?: string`、`popupClassName?: string`、`dropdownClassName?: string`、`listHeight?: number`、`onKeyup?: ((e: KeyboardEvent) => void)`、`onMousedown?: ((e: MouseEvent) => void)`、`animation?: string`、`getPopupContainer?: RenderDOMFunc`、`showAction?: ("click" | "focus")[]`、`onDeselect?: SelectHandler<RawValue | LabeledValue, DefaultOptionType>`、`clearIcon?: any`、`onSearch?: ((value: string) => void)`、`dropdownStyle?: CSSProperties`、`dropdownRender?: DropdownRender`、`dropdownAlign?: AlignType`、`searchValue?: string`、`onInputKeyDown?: ((e: KeyboardEvent) => void)`、`removeIcon?: any`、`maxTagCount?: number | "responsive"`、`maxTagTextLength?: number`、`maxTagPlaceholder?: any`、`tokenSeparators?: string[]`、`tagRender?: ((props: CustomTagProps) => any)`、`optionLabelRender?: ((option: Record<string, any>) => any)`、`onClear?: (() => void)`、`onDropdownVisibleChange?: ((open: boolean) => void)`、`onPopupScroll?: ((e: UIEvent) => void)`、`menuItemSelectedIcon?: any`、`listItemHeight?: number`、`inputValue?: string`、`filterSort?: ((optionA: DefaultOptionType, optionB: DefaultOptionType) => number)`、`optionFilterProp?: string`、`optionLabelProp?: string`
- Emits　`change(value: unknown)`、`select(value: unknown, option: DefaultOptionType)`、`update:value(value: unknown)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/Metadata/components/Date/Item.vue L14](../../Metadata/components/Date/Item.vue#L14)（组件内部组合）

```ts
import { AutoComplete } from '@jetlinks-web-core/components'
```

```vue
<AutoComplete v-model:value="keyword" :options="options" />
```
