<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CodeBlock 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-codeblock"></a>
## CodeBlock

显示代码和复制动作。编辑代码用 MonacoEditor。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `CodeBlock`
- 类型　`InstanceType<typeof CodeBlock>['$props']`
- Props　`variant?: "light" | "dark"`、`label?: string`、`content?: string`、`copyable?: boolean`、`copyTitle?: string`、`showCopyLabel?: boolean`、`inline?: boolean`、`wrap?: boolean`
- Emits　—
- Slots　`label`、`default`
- Expose　—
- 使用注意　复制需浏览器剪贴板权限。涉及计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Direct/AccessDebug.vue L36](../../../../modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Direct/AccessDebug.vue#L36)（模块）

```ts
import { CodeBlock } from '@jetlinks-web-core/components'
```

```vue
<CodeBlock :content="code" copyable />
```
