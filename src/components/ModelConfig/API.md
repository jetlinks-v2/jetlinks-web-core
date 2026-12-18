<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ModelConfig 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-modelconfig"></a>
## ModelConfig

组织模型文件、清单和参数配置工作区。单独参数用 ModelParameterEditor。

- 通用业务组件 · 待下沉 · [源码和类型](index.vue) · 全局 `ModelConfig`
- 类型　`InstanceType<typeof ModelConfig>['$props']`
- Props　`model: Record<string, any>`、`formatDetails?: FormatDetail[][]`、`locale?: Partial<LocaleText>`、`files?: ModelFile[]`、`filesLoading?: boolean`、`availableFormats?: FormatDetail[]`、`formatLoading?: boolean`、`showAddFile?: boolean`、`showManifest?: boolean`、`extraConfigTabs?: ExtraConfigTab[]`、`batchUploadOwners?: string[]`、`customCreateVisible?: CustomCreateVisible`
- Emits　`load-files`、`save-config`、`add-file`、`batch-add-file`、`add-file-close`、`save-file`、`replace-file`、`preview-file`、`delete-file`
- Slots　`definition-content`、`extra-config-content`、`add-file-custom-create-option`、`add-file-custom-create-content`、`model-add-file-dialog`、`add-file-dialog`
- Expose　—
- 使用注意　jetlinks-ai-ui 持有业务保存契约，保留其他部署的扩展插槽。涉及存储、DOM/监听、计时、交互回调。
- 引用　[modules/jetlinks-ai-ui/views/machine-vision/Model/ModelConfig/index.vue L110](../../../../modules/jetlinks-ai-ui/views/machine-vision/Model/ModelConfig/index.vue#L110)（模块）

```ts
import { ModelConfig } from '@jetlinks-web-core/components'
```

```vue
<ModelConfig :model="model" />
```

<a id="ui-addfilemodal"></a>
## AddFileModal

编辑模型文件路径、格式和来源。业务入口用 ModelConfig。

- 通用业务组件 · 拆分 · [源码和类型](AddFileModal.vue) · 全局 —
- 类型　`InstanceType<typeof AddFileModal>['$props']`
- Props　`open?: boolean`、`inline?: boolean`、`hideInlineCancel?: boolean`、`showInlineModelCancel?: boolean`、`preserveDraft?: boolean`、`availableFormats?: FileOwnerFormatOption[]`、`editableExtensions?: string[]`、`selectedOwner?: string`、`defaultPathAppend?: string`、`existingFiles?: ExistingModelFile[]`、`showBatchUpload?: boolean`、`showCustomCreate?: boolean`、`locale: Record<string, string>`、`customCreateAction?: (() => void)`、`modelSource?: { key: string; name: string; suffix: string; originalName: string; format?: string[] | undefined; path?: string | undefined; ownerLabel: string; metadata?: { businessType: string; algorithmModel: string; modelFormat: string; } | undefined; }`
- Emits　`confirm(payload: AddFilePayload)`、`update:open(value: boolean)`、`remove-model-source()`、`batch-confirm(payload: BatchAddFilePayload)`
- Slots　`custom-create-option`、`create-actions`、`custom-create-content`、`upload-actions`、`empty-content`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ai-ui/views/machine-vision/Model/CreatePackage/QuickCreateDialog.vue L50](../../../../modules/jetlinks-ai-ui/views/machine-vision/Model/CreatePackage/QuickCreateDialog.vue#L50)（模块）

```ts
import AddFileModal from '@jetlinks-web-core/components/ModelConfig/AddFileModal.vue'
```

```vue
<AddFileModal :locale="locale" />
```

<a id="ui-modelconfigactions"></a>
## ModelConfigActions

排列模型配置的编辑与保存操作。工作区用 ModelConfig。

- 通用业务组件 · 保留 · [源码和类型](workspace/ModelConfigActions.vue) · 全局 —
- 类型　`InstanceType<typeof ModelConfigActions>['$props']`
- Props　`workspace: ConfigActionState`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ai-ui/views/machine-vision/Model/CreatePackage/QuickCreateDefinition.vue L5](../../../../modules/jetlinks-ai-ui/views/machine-vision/Model/CreatePackage/QuickCreateDefinition.vue#L5)（模块）

```ts
import ModelConfigActions from '@jetlinks-web-core/components/ModelConfig/workspace/ModelConfigActions.vue'
```

```vue
<ModelConfigActions :workspace="workspace" />
```
