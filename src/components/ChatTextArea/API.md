<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ChatTextArea 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-chattextarea"></a>
## ChatTextArea

组合消息输入、粘贴拖放和分片附件。普通多行文字用 a-textarea。

- 通用业务组件 · 拆分 · [源码和类型](index.vue) · 全局 `ChatTextArea`
- 类型　`InstanceType<typeof ChatTextArea>['$props']`
- Props　`isLoading?: boolean`、`inputHeight?: number`、`uploadCategories?: string[]`、`textareaPlaceholder?: string`、`disabledWithValueTextareaPlaceholder?: string`、`originFiles?: FileWithUid[]`、`uploadedFiles?: FileWithUid[]`、`isClearAll?: boolean`、`defaultInput?: string`、`isInputDisabled?: boolean`
- Emits　`update:inputHeight(value: number)`、`update:inputMessage(value: string)`、`send`
- Slots　`leftOperate`、`rightOperate`
- Expose　—
- 使用注意　文件与发送事件由宿主接收，领域会话保留在聊天模块。涉及请求/订阅、计时。
- 引用　[modules/jetlinks-ai-training-ui/views/modelTraining/taskManagement/detail/components/Effect.vue L11](../../../../modules/jetlinks-ai-training-ui/views/modelTraining/taskManagement/detail/components/Effect.vue#L11)（模块）

```ts
import { ChatTextArea } from '@jetlinks-web-core/components'
```

```vue
<ChatTextArea :isLoading="isLoading" />
```
