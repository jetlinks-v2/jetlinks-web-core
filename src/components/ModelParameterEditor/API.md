<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ModelParameterEditor 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-modelparametereditor"></a>
## ModelParameterEditor

编辑模型参数和推理场景。通用字段用 FormRenderer。

- 通用业务组件 · 待下沉 · [源码和类型](index.vue) · 全局 `ModelParameterEditor`
- 类型　`InstanceType<typeof ModelParameterEditor>['$props']`
- Props　`locale?: Partial<ModelParameterLocale>`、`definition?: ParameterRecord`、`editing?: boolean`、`files?: ModelParameterFile[]`
- Emits　`update:definition(value: ParameterRecord)`
- Slots　`actions`
- Expose　`prepareForSave`、`hasChanges`
- 使用注意　随模型配置对齐文件与推理契约。未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ai-ui/views/machine-vision/Model/CreatePackage/QuickCreateDefinition.vue L3](../../../../modules/jetlinks-ai-ui/views/machine-vision/Model/CreatePackage/QuickCreateDefinition.vue#L3)（模块）

```ts
import { ModelParameterEditor } from '@jetlinks-web-core/components'
```

```vue
<ModelParameterEditor :locale="locale" />
```
