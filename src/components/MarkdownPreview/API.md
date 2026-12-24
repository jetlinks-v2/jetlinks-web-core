<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MarkdownPreview 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-markdownpreview"></a>
## MarkdownPreview

按 content 清洗并展示只读 Markdown。依赖历史插件的 source 内容保留 Markdown。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof MarkdownPreview>['$props']`
- Props　`content: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/Instance/Detail/DeviceAccess/InstanceAccessGuide.vue L80](../../../../modules/device-manager-ui/views/device/Instance/Detail/DeviceAccess/InstanceAccessGuide.vue#L80)（模块）

```ts
import { MarkdownPreview } from '@jetlinks-web-core/components'
```

```vue
<MarkdownPreview :content="body" />
```
