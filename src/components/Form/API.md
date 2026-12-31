<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Form 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-formdesigner"></a>
## FormDesigner

配置动态表单字段布局和预览。填写既有表单用 FormRenderer。

- 通用业务组件 · 保留 · [源码和类型](FormDesigner.vue) · 全局 —
- 类型　`InstanceType<typeof FormDesigner>['$props']`
- Props　`sampleValues?: FormValues`、`previewable?: boolean`、`layout: FormLayout`、`fields: FormField[]`、`access?: Partial<Record<string, "hidden" | "write" | "read" | "masked" | "denied" | { display: "value" | "masked"; writable: boolean; filled?: boolean | undefined; }>>`、`libraryLabel?: string`、`renameField?: ((key: string, name: string, locale: string) => void)`
- Emits　`update:layout(layout: FormLayout)`、`sample-change(changes: FormValues)`
- Slots　`library`、`header`、`field-settings`
- Expose　`addField`、`select`
- 使用注意　涉及DOM/监听。
- 引用　[modules/jetlinks-ontology-ui/views/settings/ResourcePages.vue L156](../../../../modules/jetlinks-ontology-ui/views/settings/ResourcePages.vue#L156)（模块）

```ts
import { FormDesigner } from '@jetlinks-web-core/components'
```

```vue
<FormDesigner :layout="layout" :fields="fields" />
```

<a id="ui-formrenderer"></a>
## FormRenderer

解释字段和布局并管理校验、差异与提交。简单字段用 a-form，跨模块贡献式表单用 entity-form。

- 通用业务组件 · 保留 · [源码和类型](FormRenderer.vue) · 全局 —
- 类型　`InstanceType<typeof FormRenderer>['$props']`
- Props　`readonly?: boolean`、`hideSingleSectionTitle?: boolean`、`fieldLayout?: "stack" | "inline"`、`showActions?: boolean`、`submission?: FormSubmission`、`submit?: FormSubmit`、`values: FormValues`、`layout: FormLayout`、`validate?: FormValidate`、`fields: FormField[]`、`access?: Partial<Record<string, "hidden" | "write" | "read" | "masked" | "denied" | { display: "value" | "masked"; writable: boolean; filled?: boolean | undefined; }>>`
- Emits　`change(values: FormValues)`、`dirty-change(dirty: boolean)`、`saved(values: FormValues)`、`external-change(keys: string[])`
- Slots　`header`、`actions`、`value-${renderer || key}`。值插槽仅在字段可编辑时提供 `edit()`，自定义空值按钮可以调用它进入同一编辑流程。
- Expose　`collect`、`collectChanges`、`save`、`restore`、`saving`
- 使用注意　涉及DOM/监听、交互回调。
- 引用　[modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue L133](../../../../modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue#L133)（模块）

```ts
import { FormRenderer } from '@jetlinks-web-core/components'
```

```vue
<FormRenderer :layout="layout" :fields="fields" :values="values" :submit="submit" />
```

<a id="ui-formvalue"></a>
## FormValue

按字段定义显示遮罩或只读值。编辑表单用 FormRenderer。

- 通用业务组件 · 保留 · [源码和类型](FormValue.vue) · 全局 —
- 类型　`InstanceType<typeof FormValue>['$props']`
- Props　`masked?: boolean`、`denied?: boolean`、`value?: unknown`、`field: FormField`、`item: FormLayoutItem`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue L139](../../../../modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue#L139)（模块）

```ts
import { FormValue } from '@jetlinks-web-core/components/Form'
```

```vue
<FormValue :item="item" :field="field" :value="value" />
```
