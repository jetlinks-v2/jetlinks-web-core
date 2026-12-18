<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# BatchImport 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-batchimport"></a>
## BatchImport

下载模板、上传 CSV 或 XLSX 并订阅导入进度。普通文件上传用 FileUpload，导出用 downloadBlob。

- 通用业务组件 · 重构 · [源码和类型](index.vue) · 全局 `BatchImport`
- 类型　`InstanceType<typeof BatchImport>['$props']`
- Props　`message?: string`、`width?: string | number`、`templateName?: string`、`request?: ((url: string) => Observable<Progress>)`、`downloadUrlBuilder?: ((type: "csv" | "xlsx") => Promise<BlobPart>)`、`beforeUpload?: ((file: FileType, FileList: FileType[]) => BeforeUploadValueType | Promise<BeforeUploadValueType>)`
- Emits　`close()`、`save()`
- Slots　`alert`、`content`
- Expose　—
- 使用注意　request 返回 Observable。完成触发 save，失败可重试，卸载取消订阅。涉及请求/订阅、DOM/监听、下载/上传、交互回调。
- 引用　[modules/authentication-manager-ui/views/system/Department/components/LeftTree.vue L117](../../../../modules/authentication-manager-ui/views/system/Department/components/LeftTree.vue#L117)（模块）

```ts
import { BatchImport } from '@jetlinks-web-core/components'
```

```vue
<BatchImport :request="importRows" :download-url-builder="templateFile" @save="reload" @close="close" />
```
