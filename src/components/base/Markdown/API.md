<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Markdown 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-markdown"></a>
## Markdown

按 source 和 markdown-it 插件处理历史正文。新正文优先 MarkdownPreview。

- 基础组件 · 兼容 · [源码和类型](Markdown.tsx) · 全局 `JMarkdown`
- 类型　`InstanceType<typeof Markdown>['$props']`
- Props　`anchor?: Record<string, any>`、`source?: string`、`html?: boolean`、`breaks?: boolean`、`emoji?: Record<string, any>`、`highlight?: Record<string, any>`、`langPrefix?: string`、`linkify?: boolean`、`plugins?: { plugin: PluginWithOptions<Record<string, unknown>>; options?: Record<string, unknown> | undefined; }[]`、`quotes?: string`、`tasklists?: Record<string, any>`、`toc?: Record<string, any>`、`typographer?: boolean`、`xhtmlOut?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　html 和自定义插件需调用方保证内容可信。未检测到内置请求、存储或订阅。
- 引用　[modules/data-collector-ui/views/DataCollect/Collector/Point/Save/Virtual/components/Actions.vue L40](../../../../../modules/data-collector-ui/views/DataCollect/Collector/Point/Save/Virtual/components/Actions.vue#L40)（模块）

```ts
import { Markdown } from '@jetlinks-web-core/components'
```

```vue
<Markdown :source="trustedSource" />
```
