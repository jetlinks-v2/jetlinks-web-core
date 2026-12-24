<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Metadata 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-metadataeditor"></a>
## MetadataEditor

编辑完整物模型文档。单类型用 MetadataTypeEditor。

- 通用业务组件 · 待下沉 · [源码和类型](MetadataEditor.vue) · 全局 —
- 类型　`InstanceType<typeof MetadataEditor>['$props']`
- Props　`value?: MetadataDocument`、`scopeKey: string`、`sections?: readonly MetadataType[]`、`activeSection?: MetadataType`、`readonly?: boolean`、`sectionOptions?: Partial<Record<MetadataType, Partial<Omit<ThingModelContext, "kind" | "scope">>>>`
- Emits　`change()`、`save()`、`update:value(value: MetadataDocument)`、`update:activeSection(section: MetadataType)`
- Slots　—
- Expose　`validate`、`snapshot`、`accept`、`discard`、`replace`、`dirty`
- 使用注意　device-manager-ui 有深路径异步桥接，先核验其他对象、表单和注册消费者。未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/types/BusinessTypeDetails.vue L181](../../../../modules/jetlinks-ontology-ui/views/types/BusinessTypeDetails.vue#L181)（模块）

```ts
import { MetadataEditor } from '@jetlinks-web-core/components'
```

```vue
<MetadataEditor :scopeKey="scopeKey" />
```

<a id="ui-metadatafieldseditor"></a>
## MetadataFieldsEditor

维护物模型嵌套字段及校验。完整文档用 MetadataEditor。

- 通用业务组件 · 保留 · [源码和类型](MetadataFieldsEditor.vue) · 全局 —
- 类型　`InstanceType<typeof MetadataFieldsEditor>['$props']`
- Props　`value?: MetadataItem[]`、`kind?: MetadataType`、`readonly?: boolean`、`label?: string`、`purpose?: "fields" | "inputs"`、`unitOptions?: { value: string; label: string; symbol?: string | undefined; }[]`
- Emits　`update:value(value: MetadataItem[])`
- Slots　—
- Expose　`validate`、`add`
- 使用注意　涉及注入、异步扩展。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { MetadataFieldsEditor } from '@jetlinks-web-core/components'
```

```vue
<MetadataFieldsEditor :value="value" />
```

<a id="ui-metadatatypeeditor"></a>
## MetadataTypeEditor

编辑单个物模型数据类型。只读定义用 MetadataTypeView。

- 通用业务组件 · 保留 · [源码和类型](MetadataTypeEditor.vue) · 全局 —
- 类型　`InstanceType<typeof MetadataTypeEditor>['$props']`
- Props　`value?: MetadataValueType`、`kind?: MetadataType`、`readonly?: boolean`、`label?: string`、`unitOptions?: { value: string; label: string; symbol?: string | undefined; }[]`
- Emits　`update:value(value: MetadataValueType)`
- Slots　—
- Expose　`validate`
- 使用注意　涉及注入、异步扩展。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { MetadataTypeEditor } from '@jetlinks-web-core/components'
```

```vue
<MetadataTypeEditor :value="value" />
```

<a id="ui-metadatasectioneditor"></a>
## MetadataSectionEditor

编辑物模型属性、事件或功能分区。单项展示用 MetadataTypeView。

- 通用业务组件 · 保留 · [源码和类型](SectionEditor/index.vue) · 全局 —
- 类型　`InstanceType<typeof MetadataSectionEditor>['$props']`
- Props　`dataSource: MetadataItem[]`、`columns?: ThingModelColumn[]`、`context: ThingModelContext`
- Emits　`change()`、`save()`、`update:dataSource(value: MetadataItem[])`
- Slots　`toolbar`、`primary-action`、`import-options`、`more-options`、`type`、`source`、`actions`、`extension-settings`、`default`、`source-settings`
- Expose　`validate`、`accept`、`discard`、`close`、`replace`、`dirty`
- 使用注意　涉及注入、DOM/监听、计时、交互回调。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/index.vue L2](../../../../modules/device-manager-ui/components/ThingModelEditor/index.vue#L2)（模块）

```ts
import { MetadataSectionEditor } from '@jetlinks-web-core/components'
```

```vue
<MetadataSectionEditor :dataSource="dataSource" :context="context"><slot /></MetadataSectionEditor>
```

<a id="ui-metadatatypeview"></a>
## MetadataTypeView

只读呈现类型定义和约束。业务值展示用 ObjectDataView。

- 通用业务组件 · 保留 · [源码和类型](SectionEditor/ModelDefinition.vue) · 全局 —
- 类型　`InstanceType<typeof MetadataTypeView>['$props']`
- Props　`value?: Record<string, any>`、`unitOptions?: { value: string; label: string; symbol?: string | undefined; }[]`、`detailsOnly?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/ModelDefinition.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/ModelDefinition.vue#L3)（模块）

```ts
import { MetadataTypeView } from '@jetlinks-web-core/components'
```

```vue
<MetadataTypeView :value="value" />
```

<a id="ui-booleanitem"></a>
## BooleanItem

编辑布尔真值与假值映射。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Boolean/Item.vue) · 全局 —
- 类型　`InstanceType<typeof BooleanItem>['$props']`
- Props　`value?: Record<string, any>`、`name?: string`、`inline?: boolean`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Boolean/Item.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Boolean/Item.vue#L3)（模块）

```ts
import BooleanItem from '@jetlinks-web-core/components/Metadata/components/Boolean/Item.vue'
```

```vue
<BooleanItem :value="value" />
```

<a id="ui-itemcontext"></a>
## ItemContext

承载布尔映射输入上下文。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Boolean/ItemContext.vue) · 全局 —
- 类型　`InstanceType<typeof ItemContext>['$props']`
- Props　`value?: Record<string, any>`、`inline?: boolean`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/Boolean/ItemContext.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Boolean/ItemContext.vue#L3)（模块）

```ts
import ItemContext from '@jetlinks-web-core/components/Metadata/components/Boolean/ItemContext.vue'
```

```vue
<ItemContext :value="value" />
```

<a id="ui-booleanselect"></a>
## BooleanSelect

编辑物模型布尔映射的可选值。业务值输入用 MetadataValueItem。

- 通用业务组件 · 保留 · [源码和类型](components/BooleanSelect/index.vue) · 全局 —
- 类型　`InstanceType<typeof BooleanSelect>['$props']`
- Props　`size?: "small" | "middle" | "large"`、`status?: "" | "error" | "warning"`、`defaultValue?: RawValue | LabeledValue | RawValue[] | LabeledValue[]`、`mode?: "multiple" | "tags" | "SECRET_COMBOBOX_MODE_DO_NOT_USE"`、`bordered?: boolean`、`choiceTransitionName?: ""`、`placement?: "bottomLeft" | "bottomRight" | "topLeft" | "topRight"`、`autofocus?: boolean`、`inline?: boolean`、`trueLabel?: string`、`falseLabel?: string`、`trueValue?: string | number | boolean`、`falseValue?: string | number | boolean`、`allowUnset?: boolean`、`open?: boolean`、`id?: string`、`value?: string | number | boolean`、`children?: VueNode[]`、`placeholder?: any`、`disabled?: boolean`、`options?: DefaultOptionType[]`、`prefixCls?: string`、`tabindex?: number`、`fieldNames?: FieldNames`、`onFocus?: ((e: FocusEvent) => void)`、`onBlur?: ((e: FocusEvent) => void)`、`onKeydown?: ((e: KeyboardEvent) => void)`、`onClick?: ((e: MouseEvent) => void)`、`onSelect?: SelectHandler<RawValue | LabeledValue, DefaultOptionType>`、`onMouseenter?: ((e: MouseEvent) => void)`、`onMouseleave?: ((e: MouseEvent) => void)`、`virtual?: boolean`、`direction?: "ltr" | "rtl"`、`notFoundContent?: any`、`suffixIcon?: any`、`itemIcon?: any`、`transitionName?: string`、`popupClassName?: string`、`dropdownClassName?: string`、`listHeight?: number`、`onKeyup?: ((e: KeyboardEvent) => void)`、`onMousedown?: ((e: MouseEvent) => void)`、`animation?: string`、`getPopupContainer?: RenderDOMFunc`、`dropdownMatchSelectWidth?: number | boolean`、`showAction?: ("click" | "focus")[]`、`onDeselect?: SelectHandler<RawValue | LabeledValue, DefaultOptionType>`、`loading?: boolean`、`clearIcon?: any`、`allowClear?: boolean`、`onSearch?: ((value: string) => void)`、`dropdownStyle?: CSSProperties`、`dropdownRender?: DropdownRender`、`dropdownAlign?: AlignType`、`showSearch?: boolean`、`searchValue?: string`、`onInputKeyDown?: ((e: KeyboardEvent) => void)`、`removeIcon?: any`、`maxTagCount?: number | "responsive"`、`maxTagTextLength?: number`、`maxTagPlaceholder?: any`、`tokenSeparators?: string[]`、`tagRender?: ((props: CustomTagProps) => any)`、`optionLabelRender?: ((option: Record<string, any>) => any)`、`onClear?: (() => void)`、`defaultOpen?: boolean`、`onDropdownVisibleChange?: ((open: boolean) => void)`、`showArrow?: boolean`、`onPopupScroll?: ((e: UIEvent) => void)`、`menuItemSelectedIcon?: any`、`listItemHeight?: number`、`inputValue?: string`、`autoClearSearchValue?: boolean`、`filterOption?: boolean | FilterFunc<DefaultOptionType>`、`filterSort?: ((optionA: DefaultOptionType, optionB: DefaultOptionType) => number)`、`optionFilterProp?: string`、`optionLabelProp?: string`、`defaultActiveFirstOption?: boolean`、`labelInValue?: boolean`
- Emits　`change`、`update:value`
- Slots　`option`
- Expose　`focus`
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/BooleanSelect/index.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/BooleanSelect/index.vue#L3)（模块）

```ts
import { BooleanSelect } from '@jetlinks-web-core/components/Metadata'
```

```vue
<BooleanSelect :status="status" />
```

<a id="ui-dateitem"></a>
## DateItem

配置日期格式。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Date/Item.vue) · 全局 —
- 类型　`InstanceType<typeof DateItem>['$props']`
- Props　`name?: string`、`inline?: boolean`、`value?: string`
- Emits　`update:value`
- Slots　—
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/Date/Item.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Date/Item.vue#L3)（模块）

```ts
import DateItem from '@jetlinks-web-core/components/Metadata/components/Date/Item.vue'
```

```vue
<DateItem :name="name" />
```

<a id="ui-scaleitem"></a>
## ScaleItem

编辑浮点精度。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Double/ScaleItem.vue) · 全局 —
- 类型　`InstanceType<typeof ScaleItem>['$props']`
- Props　`value?: number`、`name?: string`、`inline?: boolean`
- Emits　`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Double/ScaleItem.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Double/ScaleItem.vue#L3)（模块）

```ts
import ScaleItem from '@jetlinks-web-core/components/Metadata/components/Double/ScaleItem.vue'
```

```vue
<ScaleItem :value="value" />
```

<a id="ui-editorlayer"></a>
## EditorLayer

承载物模型字段的编辑与校验层。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/EditorLayer.vue) · 全局 —
- 类型　`InstanceType<typeof EditorLayer>['$props']`
- Props　`label: string`、`validate?: (() => Promise<unknown>)`、`disabled?: boolean`、`inline?: boolean`
- Emits　`open(focus?: MetadataFieldFocus | undefined)`
- Slots　`display`、`default`
- Expose　`open`、`enter`、`reveal`
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/EditorLayer.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/EditorLayer.vue#L3)（模块）

```ts
import EditorLayer from '@jetlinks-web-core/components/Metadata/components/EditorLayer.vue'
```

```vue
<EditorLayer :label="label"><slot /></EditorLayer>
```

<a id="ui-editorpath"></a>
## EditorPath

定位嵌套字段编辑路径。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/EditorPath.vue) · 全局 —
- 类型　`InstanceType<typeof EditorPath>['$props']`
- Props　`entries: MetadataEditorEntry[]`
- Emits　`navigate(entry: MetadataEditorEntry)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/EditorPath.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/EditorPath.vue#L3)（模块）

```ts
import EditorPath from '@jetlinks-web-core/components/Metadata/components/EditorPath.vue'
```

```vue
<EditorPath :entries="entries" />
```

<a id="ui-editorpopover"></a>
## EditorPopover

组织字段原位编辑浮层。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/EditorPopover.vue) · 全局 —
- 类型　`InstanceType<typeof EditorPopover>['$props']`
- Props　`context?: string`
- Emits　`keydown(event: KeyboardEvent)`
- Slots　`default`
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/EditorPopover.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/EditorPopover.vue#L3)（模块）

```ts
import EditorPopover from '@jetlinks-web-core/components/Metadata/components/EditorPopover.vue'
```

```vue
<EditorPopover :context="context"><slot /></EditorPopover>
```

<a id="ui-enumitem"></a>
## EnumItem

维护枚举项集合。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Enum/Item.vue) · 全局 —
- 类型　`InstanceType<typeof EnumItem>['$props']`
- Props　`type?: boolean`、`value?: unknown[]`、`name?: string`、`inline?: boolean`
- Emits　`update:value`
- Slots　—
- Expose　`validate`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Enum/Item.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Enum/Item.vue#L3)（模块）

```ts
import EnumItem from '@jetlinks-web-core/components/Metadata/components/Enum/Item.vue'
```

```vue
<EnumItem :value="value" />
```

<a id="ui-itemcontent"></a>
## ItemContent

编辑枚举值和文案。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Enum/ItemContent.vue) · 全局 —
- 类型　`InstanceType<typeof ItemContent>['$props']`
- Props　`value?: Element[]`、`inline?: boolean`
- Emits　`change(value: Element[])`、`update:value(value: Element[])`
- Slots　—
- Expose　`validate`
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/Enum/ItemContent.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Enum/ItemContent.vue#L3)（模块）

```ts
import ItemContent from '@jetlinks-web-core/components/Metadata/components/Enum/ItemContent.vue'
```

```vue
<ItemContent :value="value" />
```

<a id="ui-fielddescription"></a>
## FieldDescription

呈现字段说明。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Object/FieldDescription.vue) · 全局 —
- 类型　`InstanceType<typeof FieldDescription>['$props']`
- Props　`record: MetadataItem`、`editing?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Object/FieldDescription.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Object/FieldDescription.vue#L3)（模块）

```ts
import FieldDescription from '@jetlinks-web-core/components/Metadata/components/Object/FieldDescription.vue'
```

```vue
<FieldDescription :record="record" />
```

<a id="ui-fieldidentity"></a>
## FieldIdentity

编辑字段标识和名称。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Object/FieldIdentity.vue) · 全局 —
- 类型　`InstanceType<typeof FieldIdentity>['$props']`
- Props　`record: MetadataItem`、`fallbackName?: string`、`editable?: boolean`、`inputs?: boolean`、`editor?: { index: number; request: number; active: boolean; focus?: MetadataFieldFocus | undefined; drafts: Map<string, Record<string, unknown>>; rules: Record<"id" | "name" | "valueType", (RuleItem & RuleObject)[]>; }`
- Emits　`edit(event: MouseEvent, focus: MetadataFieldFocus)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Object/FieldIdentity.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Object/FieldIdentity.vue#L3)（模块）

```ts
import FieldIdentity from '@jetlinks-web-core/components/Metadata/components/Object/FieldIdentity.vue'
```

```vue
<FieldIdentity :record="record" />
```

<a id="ui-fieldsummary"></a>
## FieldSummary

概括字段类型和约束。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Object/FieldSummary.vue) · 全局 —
- 类型　`InstanceType<typeof FieldSummary>['$props']`
- Props　`record: MetadataItem`、`kind: MetadataType`、`readonly?: boolean`、`inputs?: boolean`、`fallbackName?: string`
- Emits　`edit(event: MouseEvent, focus: MetadataFieldFocus)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Object/FieldSummary.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Object/FieldSummary.vue#L3)（模块）

```ts
import FieldSummary from '@jetlinks-web-core/components/Metadata/components/Object/FieldSummary.vue'
```

```vue
<FieldSummary :record="record" :kind="kind" />
```

<a id="ui-fieldtree"></a>
## FieldTree

递归展示对象子字段。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Object/FieldTree.vue) · 全局 —
- 类型　`InstanceType<typeof FieldTree>['$props']`
- Props　`value: MetadataItem[]`、`kind: MetadataType`、`readonly?: boolean`、`inputs?: boolean`
- Emits　`add(path: number[])`、`update:value(value: MetadataItem[])`、`edit(path: number[], target?: HTMLElement | undefined, focus?: MetadataFieldFocus | undefined)`、`configure(path: number[], trigger?: HTMLElement | undefined)`
- Slots　`details`
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/Object/FieldTree.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Object/FieldTree.vue#L3)（模块）

```ts
import FieldTree from '@jetlinks-web-core/components/Metadata/components/Object/FieldTree.vue'
```

```vue
<FieldTree :value="value" :kind="kind" />
```

<a id="ui-inlinefields"></a>
## InlineFields

增删、排序并校验嵌套字段。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Object/InlineFields.vue) · 全局 —
- 类型　`InstanceType<typeof InlineFields>['$props']`
- Props　`value?: MetadataItem[]`、`type: MetadataType`、`level?: number`、`purpose?: "fields" | "inputs"`
- Emits　`select(index: number | undefined)`、`update:value(value: MetadataItem[])`
- Slots　—
- Expose　`validate`、`add`、`editPath`、`configurePath`、`addPath`、`editAt`
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/Object/InlineFields.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Object/InlineFields.vue#L3)（模块）

```ts
import InlineFields from '@jetlinks-web-core/components/Metadata/components/Object/InlineFields.vue'
```

```vue
<InlineFields :type="type" />
```

<a id="ui-structurelink"></a>
## StructureLink

定位复合结构配置。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Object/StructureLink.vue) · 全局 —
- 类型　`InstanceType<typeof StructureLink>['$props']`
- Props　`value?: any`
- Emits　`configure(event: MouseEvent)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/Object/StructureLink.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Object/StructureLink.vue#L3)（模块）

```ts
import StructureLink from '@jetlinks-web-core/components/Metadata/components/Object/StructureLink.vue'
```

```vue
<StructureLink :value="value" />
```

<a id="ui-stringitem"></a>
## StringItem

输入字符串长度约束。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/String/Item.vue) · 全局 —
- 类型　`InstanceType<typeof StringItem>['$props']`
- Props　`value?: number`、`name?: string`、`inline?: boolean`
- Emits　`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/Metadata/components/String/Item.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/String/Item.vue#L3)（模块）

```ts
import StringItem from '@jetlinks-web-core/components/Metadata/components/String/Item.vue'
```

```vue
<StringItem :value="value" />
```

<a id="ui-typeselect"></a>
## TypeSelect

在元数据编辑中选择数据类型。完整类型配置用 MetadataTypeEditor。

- 通用业务组件 · 保留 · [源码和类型](components/Type/index.vue) · 全局 —
- 类型　`InstanceType<typeof TypeSelect>['$props']`
- Props　`filter?: unknown[]`、`size?: "small" | "middle" | "large"`、`value?: Record<string, any>`、`status?: "" | "error" | "warning"`、`defaultValue?: RawValue | LabeledValue | RawValue[] | LabeledValue[]`、`mode?: "multiple" | "tags" | "SECRET_COMBOBOX_MODE_DO_NOT_USE"`、`bordered?: boolean`、`choiceTransitionName?: ""`、`placement?: "bottomLeft" | "bottomRight" | "topLeft" | "topRight"`、`autofocus?: boolean`、`inline?: boolean`、`drafts?: Map<unknown, unknown>`、`open?: boolean`、`id?: string`、`children?: VueNode[]`、`placeholder?: any`、`disabled?: boolean`、`options?: DefaultOptionType[]`、`onChange?: ((value: SelectValue, option: DefaultOptionType | DefaultOptionType[]) => void)`、`prefixCls?: string`、`tabindex?: number`、`fieldNames?: FieldNames`、`onFocus?: ((e: FocusEvent) => void)`、`onBlur?: ((e: FocusEvent) => void)`、`onKeydown?: ((e: KeyboardEvent) => void)`、`onClick?: ((e: MouseEvent) => void)`、`onSelect?: SelectHandler<RawValue | LabeledValue, DefaultOptionType>`、`onMouseenter?: ((e: MouseEvent) => void)`、`onMouseleave?: ((e: MouseEvent) => void)`、`virtual?: boolean`、`direction?: "ltr" | "rtl"`、`notFoundContent?: any`、`suffixIcon?: any`、`itemIcon?: any`、`transitionName?: string`、`popupClassName?: string`、`dropdownClassName?: string`、`listHeight?: number`、`onKeyup?: ((e: KeyboardEvent) => void)`、`onMousedown?: ((e: MouseEvent) => void)`、`animation?: string`、`getPopupContainer?: RenderDOMFunc`、`dropdownMatchSelectWidth?: number | boolean`、`showAction?: ("click" | "focus")[]`、`onDeselect?: SelectHandler<RawValue | LabeledValue, DefaultOptionType>`、`loading?: boolean`、`clearIcon?: any`、`allowClear?: boolean`、`onSearch?: ((value: string) => void)`、`dropdownStyle?: CSSProperties`、`dropdownRender?: DropdownRender`、`dropdownAlign?: AlignType`、`showSearch?: boolean`、`searchValue?: string`、`onInputKeyDown?: ((e: KeyboardEvent) => void)`、`removeIcon?: any`、`maxTagCount?: number | "responsive"`、`maxTagTextLength?: number`、`maxTagPlaceholder?: any`、`tokenSeparators?: string[]`、`tagRender?: ((props: CustomTagProps) => any)`、`optionLabelRender?: ((option: Record<string, any>) => any)`、`onClear?: (() => void)`、`defaultOpen?: boolean`、`showArrow?: boolean`、`onPopupScroll?: ((e: UIEvent) => void)`、`menuItemSelectedIcon?: any`、`listItemHeight?: number`、`inputValue?: string`、`autoClearSearchValue?: boolean`、`filterOption?: boolean | FilterFunc<DefaultOptionType>`、`filterSort?: ((optionA: DefaultOptionType, optionB: DefaultOptionType) => number)`、`optionFilterProp?: string`、`optionLabelProp?: string`、`defaultActiveFirstOption?: boolean`、`labelInValue?: boolean`、`emptyLabel?: string`
- Emits　`update:value`、`valueChange`、`dropdownVisibleChange`
- Slots　—
- Expose　`focus`
- 使用注意　涉及注入、DOM/监听、计时。
- 引用　[modules/device-manager-ui/components/Metadata/components/Type/index.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Type/index.vue#L3)（模块）

```ts
import { TypeSelect } from '@jetlinks-web-core/components/Metadata'
```

```vue
<TypeSelect :filter="filter" />
```

<a id="ui-parameters"></a>
## Parameters

按类型解析参数编辑器。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/Type/Parameters.vue) · 全局 —
- 类型　`InstanceType<typeof Parameters>['$props']`
- Props　`value: Record<string, any>`、`kind: MetadataType`、`level?: number`、`purpose?: "fields" | "inputs"`、`structure?: boolean`
- Emits　`configure(event: MouseEvent)`
- Slots　—
- Expose　`validate`、`editPath`、`configurePath`、`addPath`
- 使用注意　涉及注入、异步扩展。
- 引用　[modules/device-manager-ui/components/Metadata/components/Type/Parameters.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/Type/Parameters.vue#L3)（模块）

```ts
import Parameters from '@jetlinks-web-core/components/Metadata/components/Type/Parameters.vue'
```

```vue
<Parameters :value="value" :kind="kind" />
```

<a id="ui-unitselect"></a>
## UnitSelect

选择属性计量单位。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](components/UnitSelect/index.vue) · 全局 —
- 类型　`InstanceType<typeof UnitSelect>['$props']`
- Props　`size?: string`、`name?: string`、`rules?: unknown[]`、`inline?: boolean`、`value?: string | number`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/Metadata/components/UnitSelect/index.vue L3](../../../../modules/device-manager-ui/components/Metadata/components/UnitSelect/index.vue#L3)（模块）

```ts
import UnitSelect from '@jetlinks-web-core/components/Metadata/components/UnitSelect/index.vue'
```

```vue
<UnitSelect :name="name" />
```

<a id="ui-functionsignature"></a>
## FunctionSignature

展示功能签名和输入输出。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](SectionEditor/FunctionSignature.vue) · 全局 —
- 类型　`InstanceType<typeof FunctionSignature>['$props']`
- Props　`record: MetadataItem`、`editing: ThingModelEditingState`、`editable: boolean`、`popoverOpen?: boolean`
- Emits　`open(focus: ThingModelFocus, anchor?: HTMLElement | undefined)`、`identifier-editing(value: boolean)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/FunctionSignature.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/FunctionSignature.vue#L3)（模块）

```ts
import FunctionSignature from '@jetlinks-web-core/components/Metadata/SectionEditor/FunctionSignature.vue'
```

```vue
<FunctionSignature :record="record" :editing="editing" :editable="editable" />
```

<a id="ui-modelitemcontrols"></a>
## ModelItemControls

组织物模型项操作。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](SectionEditor/ModelItemControls.vue) · 全局 —
- 类型　`InstanceType<typeof ModelItemControls>['$props']`
- Props　`record: MetadataItem`、`index: number`、`context: ThingModelContext`、`editable: boolean`、`field: "type" | "source"`、`editing: ThingModelEditingState`
- Emits　`open(focus: "source")`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/ModelItemControls.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/ModelItemControls.vue#L3)（模块）

```ts
import ModelItemControls from '@jetlinks-web-core/components/Metadata/SectionEditor/ModelItemControls.vue'
```

```vue
<ModelItemControls :record="record" :index="index" :context="context" :editable="editable" :field="field" :editing="editing" />
```

<a id="ui-modelitemfields"></a>
## ModelItemFields

编辑属性、事件或功能的字段。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](SectionEditor/ModelItemFields.vue) · 全局 —
- 类型　`InstanceType<typeof ModelItemFields>['$props']`
- Props　`record: MetadataItem`、`index: number`、`context: ThingModelContext`、`editable: boolean`、`editing: ThingModelEditingState`、`register: (validate: () => Promise<unknown>) => () => void`
- Emits　`focus(focus: ThingModelFocus)`
- Slots　`source-settings`
- Expose　—
- 使用注意　涉及注入、异步扩展。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/ModelItemFields.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/ModelItemFields.vue#L3)（模块）

```ts
import ModelItemFields from '@jetlinks-web-core/components/Metadata/SectionEditor/ModelItemFields.vue'
```

```vue
<ModelItemFields :record="record" :index="index" :context="context" :editable="editable" :editing="editing" :register="register" />
```

<a id="ui-thingmodelgroup"></a>
## ThingModelGroup

按分区组织模型项。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](SectionEditor/ThingModelGroup.vue) · 全局 —
- 类型　`InstanceType<typeof ThingModelGroup>['$props']`
- Props　`group: ThingModelGroup`、`context: ThingModelContext`、`state: { grouped: boolean; expanded: boolean; filtering: boolean; sortable: boolean; editable: boolean; editRequest?: number | undefined; }`
- Emits　`remove()`、`toggle()`、`add()`、`move(event: KeyboardEvent)`、`rename(name: string, messages: Record<string, Record<string, string>>)`
- Slots　`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/ThingModelGroup.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/ThingModelGroup.vue#L3)（模块）

```ts
import ThingModelGroup from '@jetlinks-web-core/components/Metadata/SectionEditor/ThingModelGroup.vue'
```

```vue
<ThingModelGroup :group="group" :context="context" :state="state"><slot /></ThingModelGroup>
```

<a id="ui-thingmodelrow"></a>
## ThingModelRow

显示单个物模型条目。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](SectionEditor/ThingModelRow.vue) · 全局 —
- 类型　`InstanceType<typeof ThingModelRow>['$props']`
- Props　`state: { key: string; item: MetadataItem; active: boolean; visited: boolean; editable: boolean; sortable: boolean; filtering: boolean; error: string; focus: ThingModelFocus; request: number; dirty: boolean; existing: boolean; }`、`context: ThingModelContext`
- Emits　`remove()`、`close()`、`copy()`、`keydown(value: KeyboardEvent)`、`open(field: ThingModelFocus)`、`move(value: KeyboardEvent)`、`star()`
- Slots　`type`、`source`、`default`、`extension-settings`、`actions`
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/ThingModelRow.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/ThingModelRow.vue#L3)（模块）

```ts
import ThingModelRow from '@jetlinks-web-core/components/Metadata/SectionEditor/ThingModelRow.vue'
```

```vue
<ThingModelRow :state="state" :context="context"><slot /></ThingModelRow>
```

<a id="ui-thingmodeltoolbar"></a>
## ThingModelToolbar

提供分区工具栏。设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor。

- 通用业务组件 · 兼容 · [源码和类型](SectionEditor/ThingModelToolbar.vue) · 全局 —
- 类型　`InstanceType<typeof ThingModelToolbar>['$props']`
- Props　`context: ThingModelContext`、`state: { search: string; count: number; total: number; filtering: boolean; fullscreen: boolean; empty: boolean; dirty: boolean; }`
- Emits　`search(value: string)`、`add()`、`addGroup()`、`fullscreen()`
- Slots　`import-options`、`toolbar`、`more-options`、`primary-action`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/device-manager-ui/components/ThingModelEditor/ThingModelToolbar.vue L3](../../../../modules/device-manager-ui/components/ThingModelEditor/ThingModelToolbar.vue#L3)（模块）

```ts
import ThingModelToolbar from '@jetlinks-web-core/components/Metadata/SectionEditor/ThingModelToolbar.vue'
```

```vue
<ThingModelToolbar :context="context" :state="state" />
```

<a id="ui-metadatatableformitem"></a>
## MetadataTableFormItem

校验元数据表格中的一个字段。普通表格用根导出 EditTableFormItem。

- 通用业务组件 · 兼容 · [源码和类型](TableFormItem.vue) · 全局 —
- 类型　`InstanceType<typeof MetadataTableFormItem>['$props']`
- Props　`required?: boolean`、`name?: string | unknown[]`
- Emits　`change`
- Slots　`default`
- Expose　—
- 使用注意　涉及注入、DOM/监听、计时。
- 引用　[modules/device-manager-ui/components/Metadata/TableFormItem.vue L3](../../../../modules/device-manager-ui/components/Metadata/TableFormItem.vue#L3)（模块）

```ts
import { EditTableFormItem as MetadataTableFormItem } from '@jetlinks-web-core/components/Metadata'
```

```vue
<MetadataTableFormItem :required="required"><slot /></MetadataTableFormItem>
```
