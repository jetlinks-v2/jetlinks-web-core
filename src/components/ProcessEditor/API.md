<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ProcessEditor 调用契约

比较语句由 ProcessComparison 组织比较词和值，按语言排列，支持原位输入和宿主提供的数据选择。比较词来自字段能力。宿主保留来源、取值时机和草稿提交边界，未选定的关系路径不写回。

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-objecttargetpicker"></a>
## ObjectTargetPicker

从当前对象或固定对象选择直接目标或关联对象。只选单一引用用 ObjectReferenceSelect，已有起点只选关系用 RelationSelector。

- 通用业务组件 · 保留 · [源码和类型](ObjectTargetPicker.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectTargetPicker>['$props']`
- Props　`initial?: OperationTarget`、`target?: TriggerObject`、`inline?: boolean`
- Emits　`change(target?: OperationTarget | undefined)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/rule-engine-manager-ui/views/SceneLinkage/editor/operations/ConditionOperand.vue L49](../../../../modules/rule-engine-manager-ui/views/SceneLinkage/editor/operations/ConditionOperand.vue#L49)（模块）

```ts
import { ObjectTargetPicker } from '@jetlinks-web-core/components'
```

```vue
<ObjectTargetPicker :target="currentObject" :initial="savedTarget" @change="setTarget" />
```

<a id="ui-processeditor"></a>
## ProcessEditor

按对象声明配置动作、条件分支及等待时限，确认后只更新宿主草稿。立即调用单个操作用 ObjectOperationPanel。

- 通用业务组件 · 保留 · [源码和类型](ProcessEditor.vue) · 全局 —
- 类型　`InstanceType<typeof ProcessEditor>['$props']`
- Props　`prefix?: string`、`unitLabel?: UnitLabel`、`editor: { blocks: ComputedRef<Step[] | undefined>; parent: ShallowRef<Step[] | undefined, Step[] | undefined>; kind: Ref<"wait" | "action" | "branch", "wait" | ... 1 more ... | "branch">; ... 24 more ...; setValidity: (seconds?: number | ... 1 more ... | undefined) => void; }`
- Emits　—
- Slots　`before`、`tools`
- Expose　—
- 使用注意　用 useProcessEditor 管理草稿，保存前先以 finishEditing 接收完整步骤，再以 validate 复核最新对象能力。未检测到内置请求、存储或订阅。
- 引用　[modules/rule-engine-manager-ui/views/SceneLinkage/editor/index.vue L36](../../../../modules/rule-engine-manager-ui/views/SceneLinkage/editor/index.vue#L36)（模块）

```ts
import { ProcessEditor } from '@jetlinks-web-core/components'
```

```vue
<ProcessEditor :editor="editor" />
```

<a id="ui-processphrase"></a>
## ProcessPhrase

共用句子中可编辑、可移除的词组，保留词组与连接词的断行关系。需要单独保存字段用 InlineEditForm。

- 通用业务组件 · 保留 · [源码和类型](ProcessPhrase.vue) · 全局 —
- 类型　`InstanceType<typeof ProcessPhrase>['$props']`
- Props　`text: string`、`prefix?: string`、`suffix?: string`、`expanded?: boolean`、`readonly?: boolean`、`disabled?: boolean`、`removable?: boolean`
- Emits　`remove()`、`edit()`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/rule-engine-manager-ui/views/SceneLinkage/editor/index.vue L43](../../../../modules/rule-engine-manager-ui/views/SceneLinkage/editor/index.vue#L43)（模块）

```ts
import { ProcessPhrase } from '@jetlinks-web-core/components'
```

```vue
<ProcessPhrase :text="label" @edit="edit" />
```
