<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# DocumentHelp 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-documenthelp"></a>
## DocumentHelp

按帮助埋点、文档或正文打开帮助浮层。纯正文用 MarkdownPreview。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `DocumentHelp`
- 类型　`InstanceType<typeof DocumentHelp>['$props']`
- Props　`description?: string`、`document?: string`、`code?: string`、`helpKey?: string`、`icon?: string`、`iconColor?: string`、`placement?: TooltipPlacement`、`width?: string | number`
- Emits　—
- Slots　`content`、`default`
- Expose　—
- 使用注意　依赖帮助注册表和当前语言，远程正文统一清洗。涉及请求/订阅、注入、DOM/监听。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiApplication/components/PermissionDrawer.vue L14](../../../../modules/authentication-manager-ui/views/application-center/ApiApplication/components/PermissionDrawer.vue#L14)（模块）

```ts
import { DocumentHelp } from '@jetlinks-web-core/components'
```

```vue
<DocumentHelp :code="pageCode" :help-key="helpKey" />
```

<a id="ui-helpmarkdownpreview"></a>
## HelpMarkdownPreview

提供帮助浮窗的文章头和关闭入口。普通正文用 MarkdownPreview。

- 通用业务组件 · 兼容 · [源码和类型](MarkdownPreview.vue) · 全局 —
- 类型　`InstanceType<typeof HelpMarkdownPreview>['$props']`
- Props　`content: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及注入、DOM/监听。
- 引用　[modules/authentication-manager-ui/views/system/DocumentManagement/index.vue L41](../../../../modules/authentication-manager-ui/views/system/DocumentManagement/index.vue#L41)（模块）

```ts
import HelpMarkdownPreview from '@jetlinks-web-core/components/DocumentHelp/MarkdownPreview.vue'
```

```vue
<HelpMarkdownPreview :content="content" />
```
