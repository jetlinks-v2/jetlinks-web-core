<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# IconValue 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-objecttypeicon"></a>
## ObjectTypeIcon

按业务对象类型选取预设图标。自由配置图标用 IconValueView。

- 通用业务组件 · 保留 · [源码和类型](ObjectTypeIcon.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectTypeIcon>['$props']`
- Props　`typeId?: string`、`size?: number`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/Department/components/LeftTree.vue L34](../../../../modules/authentication-manager-ui/views/system/Department/components/LeftTree.vue#L34)（模块）

```ts
import { ObjectTypeIcon } from '@jetlinks-web-core/components'
```

```vue
<ObjectTypeIcon />
```

<a id="ui-iconvalueeditor"></a>
## IconValueEditor

编辑图标类型、颜色或图片值。单个字体图标选择用 IconLibrary。

- 通用业务组件 · 保留 · [源码和类型](IconValueEditor.vue) · 全局 —
- 类型　`InstanceType<typeof IconValueEditor>['$props']`
- Props　`modelValue?: string | null`、`previewSize?: number`、`previewFallback?: string`、`roundPreview?: boolean`、`safeColors?: string[]`、`enableCropUpload?: boolean`、`cropperBodyStyle?: CSSProperties`、`imageCropperProps?: Record<string, unknown>`、`imageCardSize?: number`、`imageMimeTypes?: string[]`、`imageMaxMb?: number`、`imageAccept?: string`、`texts?: Partial<IconValueEditorTexts>`
- Emits　`update:modelValue(v: string)`、`cropVisibleChange(visible: boolean)`、`cropInteractBusy(busy: boolean)`、`libraryVisibleChange(visible: boolean)`
- Slots　`color`
- Expose　`abortCrop`
- 使用注意　涉及DOM/监听。
- 引用　[modules/authentication-manager-ui/views/application-center/Template/components/ApplicationTemplateIconEditor.vue L2](../../../../modules/authentication-manager-ui/views/application-center/Template/components/ApplicationTemplateIconEditor.vue#L2)（模块）

```ts
import { IconValueEditor } from '@jetlinks-web-core/components/IconValue'
```

```vue
<IconValueEditor v-model="icon" />
```

<a id="ui-iconvalueview"></a>
## IconValueView

按保存的图标值解析图形和回退文本。固定 SVG 用 SvgIcon。

- 通用业务组件 · 保留 · [源码和类型](IconValueView.vue) · 全局 —
- 类型　`InstanceType<typeof IconValueView>['$props']`
- Props　`value?: string | null`、`imageSource?: FileReadSource`、`size?: number`、`fallbackText?: string`、`round?: boolean`、`borderRadius?: number`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/Create/TemplateSelector.vue L16](../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/Create/TemplateSelector.vue#L16)（模块）

```ts
import { IconValueView } from '@jetlinks-web-core/components/IconValue'
```

```vue
<IconValueView :value="icon" />
```
