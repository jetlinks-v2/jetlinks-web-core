<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ObjectOverview 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-objectactions"></a>
## ObjectActions

展示业务对象可用动作。一般表格行用 TableActions。

- 通用业务组件 · 保留 · [源码和类型](ObjectActions.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectActions>['$props']`
- Props　`entries: ObjectContentEntry[]`、`disabled?: boolean`、`inline?: boolean`
- Emits　`choose(entry: ObjectContentEntry)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/ObjectOverview/ObjectContentGroup.vue L169](ObjectContentGroup.vue#L169)（组件内部组合）

```ts
import { ObjectActions } from '@jetlinks-web-core/components'
```

```vue
<ObjectActions :entries="entries" />
```

<a id="ui-objectassociationbrowser"></a>
## ObjectAssociationBrowser

浏览对象关联端点及关系记录。配置关系用 RelationSelector。

- 通用业务组件 · 保留 · [源码和类型](ObjectAssociationBrowser.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectAssociationBrowser>['$props']`
- Props　`object: ObjectReference`
- Emits　`open(object: ObjectReference)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { ObjectAssociationBrowser } from '@jetlinks-web-core/components'
```

```vue
<ObjectAssociationBrowser :object="object" />
```

<a id="ui-objectcapabilitypicker"></a>
## ObjectCapabilityPicker

从上下文提供的能力中选择成员。选对象用 ObjectNavigator。

- 通用业务组件 · 保留 · [源码和类型](ObjectCapabilityPicker.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectCapabilityPicker>['$props']`
- Props　`object?: VariableObjectSpec`、`contextObject?: ObjectReference`、`options: RelationSelectorOptions`、`kinds?: readonly ("property" | "action" | "query")[]`
- Emits　`select(selection: ObjectMemberSelection)`、`update:object(value?: VariableObjectSpec | undefined)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue L206](../../../../modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue#L206)（模块）

```ts
import { ObjectCapabilityPicker } from '@jetlinks-web-core/components'
```

```vue
<ObjectCapabilityPicker :options="options" />
```

<a id="ui-objectcontentgroup"></a>
## ObjectContentGroup

按节组合对象内容和动作。单值用 ObjectContentValue。

- 通用业务组件 · 保留 · [源码和类型](ObjectContentGroup.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectContentGroup>['$props']`
- Props　`title?: string`、`object?: ObjectReference`、`section?: ObjectSectionPresentation`、`entries: ObjectContentEntry[]`、`openOperation?: ((entry: ObjectContentEntry) => void)`、`preview?: boolean`、`appearance?: "card" | "section" | "embedded"`、`collapsible?: boolean`、`position?: ObjectReadingPosition`、`runtime: () => DataCapabilityRuntime`
- Emits　`open(object: ObjectReference)`、`add()`、`visible(selections: ObjectMemberSelection[])`、`position(position: ObjectReadingPosition)`、`retry()`、`operation(event: OperationEvent)`、`content-height(height: number)`
- Slots　`actions`、`footer`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue L119](../../../../modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue#L119)（模块）

```ts
import { ObjectContentGroup } from '@jetlinks-web-core/components'
```

```vue
<ObjectContentGroup :entries="entries" :runtime="runtime" />
```

<a id="ui-objectcontentvalue"></a>
## ObjectContentValue

渲染对象内容条目及其展示扩展。原始值和元数据用 ObjectDataView。

- 通用业务组件 · 保留 · [源码和类型](ObjectContentValue.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectContentValue>['$props']`
- Props　`entry: ObjectContentEntry`、`object?: ObjectReference`、`preview?: boolean`、`compact?: boolean`
- Emits　`open(object: ObjectReference)`、`action()`、`retry()`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue L135](../../../../modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue#L135)（模块）

```ts
import { ObjectContentValue } from '@jetlinks-web-core/components'
```

```vue
<ObjectContentValue :entry="entry" />
```

<a id="ui-objectdataexplorer"></a>
## ObjectDataExplorer

在对象运行时中展开数据探索。静态摘要用 ObjectReadingView。

- 通用业务组件 · 保留 · [源码和类型](ObjectDataExplorer.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectDataExplorer>['$props']`
- Props　`entry?: ObjectContentEntry`、`object?: ObjectReference`、`runtime: () => DataCapabilityRuntime`
- Emits　`close()`
- Slots　—
- Expose　—
- 使用注意　涉及异步扩展。
- 引用　[jetlinks-web-core/src/components/ObjectOverview/ObjectContentGroup.vue L214](ObjectContentGroup.vue#L214)（组件内部组合）

```ts
import { ObjectDataExplorer } from '@jetlinks-web-core/components'
```

```vue
<ObjectDataExplorer :runtime="runtime" />
```

<a id="ui-objectdatatools"></a>
## ObjectDataTools

设置数据成员的观察间隔和操作。简单采样用 SamplingIntervalControl。

- 通用业务组件 · 保留 · [源码和类型](ObjectDataTools.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectDataTools>['$props']`
- Props　`interval: number`、`members: ObjectMember[]`、`disabled?: boolean`、`compact?: boolean`、`runtime: () => DataCapabilityRuntime`
- Emits　`update:interval(value: number)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue L36](../../../../modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue#L36)（模块）

```ts
import { ObjectDataTools } from '@jetlinks-web-core/components'
```

```vue
<ObjectDataTools :interval="interval" :members="members" :runtime="runtime" />
```

<a id="ui-objectdataview"></a>
## ObjectDataView

按类型展示枚举、文件、地理位置和复合值。写入用 ObjectInputValue。

- 通用业务组件 · 重构 · [源码和类型](ObjectDataView.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectDataView>['$props']`
- Props　`value?: unknown`、`metadata?: ObjectValueType`、`context?: ObjectValueContext`、`state?: "ready" | "loading" | "failed"`、`compact?: boolean`、`emptyText?: string`、`defaultExpanded?: boolean`
- Emits　`open(object: ObjectReference)`、`retry()`
- Slots　—
- Expose　—
- 使用注意　递归字段沿用当前渲染器，空值和数值零分别展示。涉及注入。
- 引用　[modules/device-manager-ui/components/ObjectPropertySnapshots.vue L12](../../../../modules/device-manager-ui/components/ObjectPropertySnapshots.vue#L12)（模块）

```ts
import { ObjectDataView } from '@jetlinks-web-core/components'
```

```vue
<ObjectDataView :value="value" :metadata="metadata" />
```

<a id="ui-objectinputvalue"></a>
## ObjectInputValue

按对象字段协议编辑标量或复合值。只读用 ObjectDataView。

- 通用业务组件 · 重构 · [源码和类型](ObjectInputValue.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectInputValue>['$props']`
- Props　`field: ObjectPropertyMetadata`、`modelValue?: unknown`、`context?: ObjectValueContext`
- Emits　`update:modelValue(value: unknown)`、`validation(error: string | undefined)`
- Slots　—
- Expose　—
- 使用注意　数组行编辑使用父级作用域插槽，保留嵌套路径与校验。未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/types/ObjectTypeBindingEditor.vue L142](../../../../modules/jetlinks-ontology-ui/views/types/ObjectTypeBindingEditor.vue#L142)（模块）

```ts
import { ObjectInputValue } from '@jetlinks-web-core/components'
```

```vue
<ObjectInputValue :field="field" />
```

<a id="ui-objectlinkview"></a>
## ObjectLinkView

呈现关联边及端点交互。单端点用 ObjectReferenceDisplay。

- 通用业务组件 · 保留 · [源码和类型](ObjectLinkView.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectLinkView>['$props']`
- Props　`link: ObjectLink`、`roleLabel?: string`、`disabled?: boolean`、`interactive?: boolean`
- Emits　`open(object: ObjectReference)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/ObjectOverview/ObjectAssociationBrowser.vue L43](ObjectAssociationBrowser.vue#L43)（组件内部组合）

```ts
import { ObjectLinkView } from '@jetlinks-web-core/components'
```

```vue
<ObjectLinkView :link="link" />
```

<a id="ui-objectmembervalue"></a>
## ObjectMemberValue

按成员展示扩展显示对象值。无成员上下文用 ObjectDataView。

- 通用业务组件 · 保留 · [源码和类型](ObjectMemberValue.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectMemberValue>['$props']`
- Props　`value: unknown`、`object?: ObjectReference`、`member?: ObjectMember`、`metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata`、`presentation?: ObjectMemberPresentation`、`compact?: boolean`、`live?: boolean`、`emptyText?: string`、`defaultExpanded?: boolean`
- Emits　`open(object: ObjectReference)`
- Slots　`actions`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/list/components/DeviceLatestValues.vue L24](../../../../modules/device-manager-ui/views/device/list/components/DeviceLatestValues.vue#L24)（模块）

```ts
import { ObjectMemberValue } from '@jetlinks-web-core/components'
```

```vue
<ObjectMemberValue :value="value" />
```

<a id="ui-objectmodelview"></a>
## ObjectModelView

按对象模型组织成员视图。编辑模型文档用 MetadataEditor。

- 通用业务组件 · 保留 · [源码和类型](ObjectModelView.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectModelView>['$props']`
- Props　`models: ObjectProviderModel[]`
- Emits　—
- Slots　`context`、`actions`、`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue L215](../../../../modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue#L215)（模块）

```ts
import { ObjectModelView } from '@jetlinks-web-core/components'
```

```vue
<ObjectModelView :models="models"><slot /></ObjectModelView>
```

<a id="ui-objectoperationdialog"></a>
## ObjectOperationDialog

弹出当前对象的操作面板。页内执行用 ObjectOperationPanel。

- 通用业务组件 · 保留 · [源码和类型](ObjectOperationDialog.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectOperationDialog>['$props']`
- Props　`entry?: ObjectContentEntry`、`object?: ObjectReference`、`runtime: () => DataCapabilityRuntime`
- Emits　`close()`、`operation(event: OperationEvent)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue L213](../../../../modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue#L213)（模块）

```ts
import { ObjectOperationDialog } from '@jetlinks-web-core/components'
```

```vue
<ObjectOperationDialog :runtime="runtime" />
```

<a id="ui-objectoperationpanel"></a>
## ObjectOperationPanel

组合操作参数、执行状态和结果。独立参数编辑用 ObjectParameters。

- 通用业务组件 · 保留 · [源码和类型](ObjectOperationPanel.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectOperationPanel>['$props']`
- Props　`member: ObjectMember`、`object?: ObjectReference`、`binding?: PersistedOperationBinding`、`runtime: () => DataCapabilityRuntime`
- Emits　`close()`、`operation(event: OperationEvent)`、`busy(value: boolean)`（准备或执行中）
- Slots　`outcome({ completed, failed, failureKind, warning })` 可选。嵌入式宿主可用自己的反馈代替原始回执，保留关闭入口。失败分类来自 `objectAccessFailure`。未传时沿用默认结果和再次操作流程。
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/visDashboard/ObjectOverview/ObjectContents.vue L147](../../../../modules/jetlinks-ontology-ui/visDashboard/ObjectOverview/ObjectContents.vue#L147)（模块）

```ts
import { ObjectOperationPanel } from '@jetlinks-web-core/components'
```

```vue
<ObjectOperationPanel :member="member" :runtime="runtime" />
```

<a id="ui-objectoverview"></a>
## ObjectOverview

按对象身份装载概览视图和扩展。已有条目只读展示用 ObjectReadingView。

- 通用业务组件 · 保留 · [源码和类型](ObjectOverview.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectOverview>['$props']`
- Props　`object?: ObjectReference`、`store?: ObjectViewStore`、`viewId?: string`、`active?: boolean`
- Emits　`open(object: ObjectReference)`
- Slots　`title`、`actions`、`default`
- Expose　`beforeLeave`
- 使用注意　涉及交互回调。
- 引用　[jetlinks-web-core/src/views/data-capability/lab/ObjectCapabilityLab.vue L21](../../views/data-capability/lab/ObjectCapabilityLab.vue#L21)（宿主）

```ts
import { ObjectOverview } from '@jetlinks-web-core/components'
```

```vue
<ObjectOverview :object="object" />
```

<a id="ui-objectparameters"></a>
## ObjectParameters

收集并校验对象操作参数。普通表单用 FormRenderer。

- 通用业务组件 · 保留 · [源码和类型](ObjectParameters.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectParameters>['$props']`
- Props　`fields: ObjectPropertyMetadata[]`、`modelValue: Record<string, unknown>`、`object?: ObjectReference`、`member?: ObjectMember`、`readonly?: boolean`、`disabled?: boolean`、`options?: Record<string, { value: string; label: string; }[]>`、`optionsLoading?: boolean`
- Emits　`update:modelValue(value: Record<string, unknown>)`
- Slots　—
- Expose　`accept`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-space-ui/views/space/AreaManagement/components/SpaceAreaReference.vue L20](../../../../modules/jetlinks-space-ui/views/space/AreaManagement/components/SpaceAreaReference.vue#L20)（模块）

```ts
import { ObjectParameters } from '@jetlinks-web-core/components'
```

```vue
<ObjectParameters :fields="fields" :modelValue="modelValue" />
```

<a id="ui-objectreadingview"></a>
## ObjectReadingView

按视图布局展示已解析的对象内容。完整对象工作区用 ObjectOverview。

- 通用业务组件 · 保留 · [源码和类型](ObjectReadingView.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectReadingView>['$props']`
- Props　`entries: ObjectContentEntry[]`、`openOperation?: ((entry: ObjectContentEntry) => void)`、`object?: ObjectReference`、`sections?: ObjectSectionPresentation[]`、`labels?: Partial<Record<"actions" | "data" | "status" | "references" | "observations" | "related", string>>`、`preview?: boolean`、`runtime: () => DataCapabilityRuntime`、`layout?: ObjectReadingLayout`
- Emits　`open(object: ObjectReference)`、`visible(key: string, selections: ObjectMemberSelection[])`、`update:layout(layout: ObjectReadingLayout)`、`retry()`、`operation(event: OperationEvent)`
- Slots　`context`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/ObjectOverview/ObjectOverview.vue L153](ObjectOverview.vue#L153)（组件内部组合）

```ts
import { ObjectReadingView } from '@jetlinks-web-core/components'
```

```vue
<ObjectReadingView :entries="entries" :runtime="runtime" />
```

<a id="ui-objectreferencedisplay"></a>
## ObjectReferenceDisplay

展示对象引用并按配置允许定位。编辑引用用 ObjectReferenceSelect。

- 通用业务组件 · 保留 · [源码和类型](ObjectReferenceDisplay.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectReferenceDisplay>['$props']`
- Props　`value: ObjectReferenceValue`、`disabled?: boolean`、`interactive?: boolean`
- Emits　`open(object: ObjectReference)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue L138](../../../../modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue#L138)（模块）

```ts
import { ObjectReferenceDisplay } from '@jetlinks-web-core/components'
```

```vue
<ObjectReferenceDisplay :value="value" />
```

<a id="ui-objectreferenceselect"></a>
## ObjectReferenceSelect

编辑类型受限的对象引用。直接导航用 ObjectNavigator。

- 通用业务组件 · 保留 · [源码和类型](ObjectReferenceSelect.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectReferenceSelect>['$props']`
- Props　`reference: PropertyReferenceMapping`、`value?: string | null`、`disabled?: boolean`、`required?: boolean`、`label: string`、`selection?: ObjectUsageScope`
- Emits　`cancel()`、`select(item: (ObjectReference & { unavailable?: boolean | undefined; display?: { value: unknown; metadata: ObjectPropertyMetadata; } | undefined; displayUnavailable?: boolean | undefined; }) | null)`、`confirm()`、`update:value(value: string | null)`
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue L142](../../../../modules/jetlinks-ontology-ui/views/objects/ResourceInformation.vue#L142)（模块）

```ts
import { ObjectReferenceSelect } from '@jetlinks-web-core/components'
```

```vue
<ObjectReferenceSelect :reference="reference" :label="label" />
```

<a id="ui-objectselectoption"></a>
## ObjectSelectOption

展示对象选择候选行。普通下拉行用 SelectOption。

- 通用业务组件 · 保留 · [源码和类型](ObjectSelectOption.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectSelectOption>['$props']`
- Props　`type: string`、`row: RelationObjectData`、`display?: { value: unknown; metadata: ObjectPropertyMetadata; }`、`compact?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/AssetRelationEditor/RelationObjectCandidates.vue L89](../AssetRelationEditor/RelationObjectCandidates.vue#L89)（组件内部组合）

```ts
import { ObjectSelectOption } from '@jetlinks-web-core/components'
```

```vue
<ObjectSelectOption :type="type" :row="row" />
```
