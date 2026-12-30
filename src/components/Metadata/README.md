# Metadata 定义编辑与展示

编辑 JetLinks 原始 metadata 定义，复用卡片、公共原位输入、字段树和逐层返回的编辑浮层。组件不发请求，不读取业务 store；保存、权限、继承、协议扩展及业务默认值由使用方提供。实际业务值的录入和展示继续使用 `FormRenderer / createMetadataForm` 或 `MetadataValueItem`。

语义分类、执行类别、值性质及数据类型在阅读态显示已知词汇的当前语言名称，编辑与保存仍使用原标识。数据类型名称复用既有类型词典，技术编辑候选保留类型代码；未知扩展标识原样显示，不据名称猜测语义。

`MetadataSemantics` 的 `compact` 仅在只读时将语义呈现为可展开摘要，展开后仍显示同一份完整声明；编辑态保持原有字段与提交范围。

从 `@jetlinks-web-core/components/Metadata` 按需导入；五个组合组件也由 `@jetlinks-web-core/components` 具名导出。宿主沿应用入口安装 Ant Design Vue、JetLinks 基础组件及 core locale，使用既有样式与主题。

| 组件 | 输入 | 职责 |
| --- | --- | --- |
| `MetadataEditor` | `v-model:value` 完整对象、必填 `scopeKey` | 选择并组合多个定义分区，维护完整草稿及保存基线 |
| `MetadataSectionEditor` | `v-model:dataSource` 数组、`context`、可选 `columns` | 单个分区；适合已经有页签与路由的宿主 |
| `MetadataFieldsEditor` | `v-model:value` 字段数组 | 对象字段、功能参数和事件字段的递归编辑；`purpose="inputs"` 显示参数的必填设置 |
| `MetadataTypeEditor` | `v-model:value` 原始 `valueType` | 独立编辑类型、约束、单位、枚举、对象和数组 |
| `MetadataTypeView` | `value` 原始 `valueType` | 只读类型、约束与结构树，不把示例当真实数据 |

字段与类型编辑器可接收 `kind`、`label`、`readonly` 和 `unitOptions`。`unitOptions` 的每项为 `{value,label,symbol?}`，保存字典 value，显示 label/符号。`MetadataTypeView` 支持同一份单位字典及 `detailsOnly`。公共类型包括 `MetadataDocument / MetadataItem / MetadataValueType / MetadataSection / MetadataSectionContext / MetadataColumn`。

## 完整模型与分区

```vue
<MetadataEditor
  ref="editor"
  v-model:value="metadata"
  :scope-key="modelId"
  :sections="['properties', 'functions']"
  :readonly="readonly"
  @save="save"
/>
```

`sections` 缺省为属性、功能、事件、标签，按传入顺序显示并去重。一个分区不显示内部页签，`[]` 不显示任何分区。关闭的分区、未知字段和 `expands` 保留原数据，不参与编辑或校验；切换分区保留草稿。`v-model:activeSection` 可由宿主接入导航，非法或已关闭的活动分区回退到首个开启项。

`sectionOptions` 按分区传入 `MetadataSectionContext` 中除 `kind/scope` 外的选项。全局 `readonly` 优先；分区可单独只读、限制新增和已有项编辑。`scopeKey` 必须随所编辑的对象变化，切换对象会重新建立草稿与编辑器实例。

`validate()` 校验所有开启且可编辑的分区，返回隔离的完整模型；未挂载的分区和深层字段也参与校验。对象允许不定义字段，已定义字段仍校验名称、标识、类型和重复项。枚举与布尔映射中的 `0/false` 保留原类型。未知类型与扩展数据不做转换；定义中的示例只用于展示。

保存由宿主执行，成功后接受请求发起时的同一份快照：

```ts
async function save() {
  const snapshot = await editor.value.validate()
  await saveMetadata(snapshot)
  editor.value.accept(snapshot)
}
```

`snapshot()` 接受当前原位字段并返回结构可用的草稿，允许同模型语义引用暂时不完整，供宿主逐个导入或补充成员；不保存、不推进基线。`validate()` 在同一会话快照上追加映射依赖诊断，核对观测时间、质量、有效期、引用名称与参与上下文等明确字段映射，错误包含字段和映射路径。宿主在最终保存前调用 `validate()`；不得在每次补充导入前要求完整模型，否则用户无法补齐依赖。`metadataMappingErrors(model)` 提供同规则的草稿诊断，不替代完整后端语义校验；编辑器与诊断共用 `semanticFieldPaths` 定义的映射位置。声明缺项不代表运行数据无效或没有权限。实际服务器保存仍由原 core/relation 校验兜底，运行时裁剪后的模型不调用该作者检查。

失败不调用 `accept`，保留草稿及错误。保存期间继续编辑时，旧快照只推进保存基线，不清除后续修改；切换对象后拒绝旧作用域的校验回执。`dirty` 暴露是否有未保存修改。`replace(metadata)` 将开启的可编辑分区替换为待保存草稿；`discard()` 放弃修改。同一作用域的新外部数据不会覆盖脏草稿，会提示重新加载。

## 单分区与业务策略

```vue
<MetadataSectionEditor
  ref="editor"
  v-model:data-source="properties"
  :context="{
    kind: 'properties', scope: modelId, readonly,
    canAdd, canEditExisting, immutableIds,
    unitOptions,
  }"
/>
```

`context` 的必需字段如示例；`immutableIds` 为会话开始时已存在的标识，用于区分新增与更新权限，名称并不表示禁止编辑标识。可选策略：

- `isInherited(item)`、`inheritedLabel/inheritedHint`：宿主声明继承与说明；不根据 `isProduct` 或路由推断。
- `showFavorite`、`showAccessModes`：宿主明确启用关注和读写/上报设置。
- `sourceOptions`、`eventLevelOptions`、`unitOptions`：宿主提供业务候选；没有来源或等级候选时不显示相应控件。
- `createItem(kind)`、`copyItem(item)`、`onSourceChange(item,source)`：宿主提供新增、复制及来源变化策略，组件仍负责克隆、排序和权限判断。

单分区公开 `validate/accept/discard/replace/restoreItem/jumpToError/jumpNextError/close/dirty/dirtyCount/validationSummary`，保存对象为本分区数组，并支持外部传入 `saving` 与 `saveStatus`（`idle | saving | saved | error`）驱动工具栏 5 态反馈与保存中展开卡锁定。`columns` 可附加既有宿主校验规则：当列规则已包含显式 `required`、`validator` 或 `asyncValidator` 时不再用列名覆盖错误文案，字段错误在原位输入框下方直接以 12px 提示展示，并在工具栏下方提供可点击错误汇总导航条（当前展开卡本身有错时原地停留高亮，不来回跳滚）。工具栏主保存区与错误汇总条标记 `data-editor-dismiss-ignore`，`useEditorDismiss` 同时支持 `locked` 锁定态，使点击保存与 `Ctrl/⌘+S` 行为一致且保存成功原地保展。`save` 事件接入 Ctrl/⌘+S；宿主负责复用保存按钮、放弃修改二次确认与未保存离开确认。

可组合插槽：`primary-action`、`import-options`、`more-options`、兼容的 `toolbar`，以及 `source-settings`、`extension-settings`、`actions`。只有需要替换默认呈现时才使用 `type/source/default`。逐项插槽提供 `record`，并按用途提供 `index/editable/editing/register/saving/actionsTarget/statusTarget/identifierEditing/onExtensionEditing`（同一条目允许 `ModelItemFields` 与 `extension-settings` 分别注册校验器并携带 `field/message`）；`ThingModelContext` 可提供 `inheritedActionLabel/onInheritedAction` 用于只读继承条目的快捷跳转；完整模型组合额外提供 `section`。

## 独立结构编辑

```vue
<MetadataFieldsEditor ref="fields" v-model:value="definition.inputs" purpose="inputs" />
<MetadataTypeEditor ref="type" v-model:value="definition.output" :unit-options="units" />
<MetadataTypeView :value="definition.output" :unit-options="units" />
```

独立字段和类型编辑器只发出隔离的草稿，没有请求或保存基线。`validate()` 返回完整字段数组或类型，字段编辑器还提供 `add()`；宿主负责模型级取消与保存。递归编辑沿同一字段树、类型约束和路径状态，不另建 JSON Schema 编辑器。

大模型复用逐行快照和共享视口观察器，视口附近及已访问的卡片挂载重内容。轻卡片占位、完整草稿回传和保存校验仍有线性开销，不是固定 DOM 数量的虚拟列表。读取状态没有排序控件，查看和编辑共用悬浮表面。

默认物模型成员详情与嵌套字段不展示抽象语义配置区。已有 `semanticId/semanticTypes`、`semanticRole/valueKind`、`functionKind` 及时间、质量路径等扩展在编辑和保存时原样保留；组件不按名称推断类别、不自动补写语义，保存及权限仍由宿主负责。

## 历史弹层兼容

旧参数弹层的视口遮罩、嵌套层级、全屏及资源清理见 [历史物模型弹层](legacy-popover.md)。业务模块继续复用同一份 `useMask`。
