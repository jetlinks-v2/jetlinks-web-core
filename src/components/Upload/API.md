<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Upload 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-fileupload"></a>
## FileUpload

管理文件列表、上传进度、移除和下载。单图裁剪用 ImageUpload。

- 通用业务组件 · 保留 · [源码和类型](File/index.vue) · 全局 —
- 类型　`InstanceType<typeof FileUpload>['$props']`
- Props　`drag?: boolean`、`size?: number`、`value?: string | UploadFile<unknown>[]`、`multiple?: boolean`、`disabled?: boolean`、`accept?: string`、`beforeUpload?: ((file: FileType, FileList: FileType[]) => BeforeUploadValueType | Promise<BeforeUploadValueType>)`、`listType?: "text" | "picture" | "picture-card"`、`customRequest?: ((options: UploadRequestOption<any>) => void)`、`maxCount?: number`、`btnText?: string`、`types?: string[]`、`publicAccess?: boolean`、`isUpload?: boolean`
- Emits　`remove`、`change`、`update:value`、`uploadChange`
- Slots　`default`
- Expose　—
- 使用注意　涉及请求/订阅、DOM/监听、计时、下载/上传。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/ApplicationSettings.vue L8](../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/ApplicationSettings.vue#L8)（模块）

```ts
import { FileUpload } from '@jetlinks-web-core/components'
```

```vue
<FileUpload v-model:value="fileId" :max-count="1" />
```

<a id="ui-imageupload"></a>
## ImageUpload

选择图片并按配置裁剪或上传。通用文件用 FileUpload。

- 通用业务组件 · 合并 · [源码和类型](Image/ImageUpload.vue) · 全局 `ImageUpload`
- 类型　`InstanceType<typeof ImageUpload>['$props']`
- Props　`size?: number`、`value?: string`、`style?: CSSProperties`、`name?: string`、`disabled?: boolean`、`accept?: string`、`borderStyle?: CSSProperties`、`types?: string[]`、`cropperStyle?: CSSProperties`、`cropperTitle?: string`、`cropperProps?: Record<string, any>`
- Emits　`update:value(v: string)`、`cropVisibleChange(visible: boolean)`、`cropInteractBusy(busy: boolean)`
- Slots　`content`
- Expose　`abortCrop`
- 使用注意　裁剪共用 useCropUpload，关闭后忽略迟到结果。涉及下载/上传。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/Create/index.vue L29](../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/Create/index.vue#L29)（模块）

```ts
import { ImageUpload } from '@jetlinks-web-core/components'
```

```vue
<ImageUpload v-model:value="imageUrl" />
```

<a id="ui-proupload"></a>
## ProUpload

兼容旧 modelValue 单图上传与裁剪。新单图用 ImageUpload，文件列表用 FileUpload。

- 通用业务组件 · 兼容 · [源码和类型](index.vue) · 全局 `ProUpload`
- 类型　`InstanceType<typeof ProUpload>['$props']`
- Props　`size?: number`、`disabled?: boolean`、`accept?: string`、`modelValue?: string`、`imageSource?: FileReadSource`、`borderStyle?: Record<string, any>`、`types?: string[]`、`bgImage?: string`
- Emits　`change(data: string)`、`update:modelValue(data: string)`
- Slots　—
- Expose　—
- 使用注意　涉及下载/上传。
- 引用　[modules/data-collector-ui/views/edge/Device/Save/index.vue L16](../../../../modules/data-collector-ui/views/edge/Device/Save/index.vue#L16)（模块）

```ts
import { ProUpload } from '@jetlinks-web-core/components'
```

```vue
<ProUpload v-model="imageUrl" />
```

<a id="ui-cropper"></a>
## Cropper

裁剪图片后提交文件并返回地址。新上传用 ImageUpload。

- 通用业务组件 · 合并 · [源码和类型](Cropper.vue) · 全局 —
- 类型　`InstanceType<typeof Cropper>['$props']`
- Props　`title?: string`、`img?: string`
- Emits　`cancel`、`ok`
- Slots　—
- Expose　—
- 使用注意　涉及请求/订阅、下载/上传。
- 引用　[modules/authentication-manager-ui/views/system/Apply/Save/components/ApplyList/MUpload.vue L35](../../../../modules/authentication-manager-ui/views/system/Apply/Save/components/ApplyList/MUpload.vue#L35)（模块）

```ts
import Cropper from '@jetlinks-web-core/components/Upload/Cropper.vue'
```

```vue
<Cropper :title="title" />
```
