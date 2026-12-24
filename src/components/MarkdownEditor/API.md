<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MarkdownEditor 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-markdowneditor"></a>
## MarkdownEditor

编辑 Markdown、插入模板和上传附件。只读用 MarkdownPreview。

- 通用业务组件 · 拆分 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof MarkdownEditor>['$props']`
- Props　`modelValue?: string`、`rows?: number`、`placeholder?: string`、`emptyDescription?: string`、`disabled?: boolean`、`language?: string`、`theme?: "light" | "dark"`、`previewTheme?: string`、`codeTheme?: string`、`inputBoxWidth?: string`、`toolbars?: ToolbarNames[]`、`texts?: Partial<MarkdownEditorTexts>`、`showUploadFileToolbar?: boolean`、`readonly?: boolean`、`sectionTemplates?: SectionTemplate[]`、`domainHint?: string`、`sanitize?: ((html: string) => string)`
- Emits　`update:modelValue(value: string)`
- Slots　`toolbar-actions`、`toolbar-right`
- Expose　—
- 使用注意　调用文件接口，宿主决定输入来源与 sanitize。涉及请求/订阅、下载/上传。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/Create/TemplatePreview.vue L15](../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/Create/TemplatePreview.vue#L15)（模块）

```ts
import MarkdownEditor from '@jetlinks-web-core/components/MarkdownEditor'
```

```vue
<MarkdownEditor v-model="body" :sanitize="sanitize" />
```
