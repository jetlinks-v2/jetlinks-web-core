<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Title 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-title"></a>
## Title

按基础主题呈现简短标题和附加内容。页面导航用 PageHeader，旧版区块标题用 TitleComponent。

- 基础组件 · 兼容 · [源码和类型](title.vue) · 全局 `JTitle`
- 类型　`InstanceType<typeof Title>['$props']`
- Props　`style?: Record<string, any>`、`data?: string`
- Emits　—
- Slots　`extra`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ai-training-ui/views/modelTraining/taskManagement/repetitive/components/LeftForm.vue L46](../../../../../modules/jetlinks-ai-training-ui/views/modelTraining/taskManagement/repetitive/components/LeftForm.vue#L46)（模块）

```ts
import { Title } from '@jetlinks-web-core/components'
```

```vue
<Title :data="title" />
```
