<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MonacoEditor 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-monacoeditor"></a>
## MonacoEditor

提供代码、JSON 编辑与格式化。只读代码用 CodeBlock。

- 基础组件 · 保留 · [源码和类型](monacoEditor.vue) · 全局 `MonacoEditor`
- 类型　`InstanceType<typeof MonacoEditor>['$props']`
- Props　`language?: string`、`theme?: string`、`options?: Record<string, any>`、`codeTips?: unknown[]`、`registrationTips?: Record<string, any>`、`registrationTypescript?: Record<string, any>`、`blurFormat?: boolean`、`autoFormat?: boolean`、`readOnly?: boolean`、`init?: Function`、`modelValue?: string | number`
- Emits　`blur`、`change`、`focus`、`update:modelValue`、`errorChange`
- Slots　—
- Expose　`editorFormat`、`insert`
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Direct/AccessDebug.vue L125](../../../../modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Direct/AccessDebug.vue#L125)（模块）

```ts
import { MonacoEditor } from '@jetlinks-web-core/components'
```

```vue
<MonacoEditor v-model="code" language="json" />
```
