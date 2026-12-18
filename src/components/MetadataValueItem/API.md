<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MetadataValueItem 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-metadatavalueitem"></a>
## MetadataValueItem

按元数据精度、枚举、布尔映射和类型编辑值。通用类型输入用 ValueItem。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `MetadataValueItem`
- 类型　`InstanceType<typeof MetadataValueItem>['$props']`
- Props　`item?: Record<string, any>`、`modelValue?: string | number | boolean | Record<string, any> | unknown[]`
- Emits　`change`、`update:modelValue`
- Slots　—
- Expose　—
- 使用注意　涉及下载/上传。
- 引用　[modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Detail/CredentialPanel.vue L40](../../../../modules/authentication-manager-ui/views/application-center/ThirdPartyApplication/Detail/CredentialPanel.vue#L40)（模块）

```ts
import { MetadataValueItem } from '@jetlinks-web-core/components'
```

```vue
<MetadataValueItem v-model="value" :item="field" />
```
