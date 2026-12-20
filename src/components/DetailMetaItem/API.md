<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# DetailMetaItem 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-detailmetaitem"></a>
## DetailMetaItem

按属性语义展示详情头的一项信息。大块属性表用 KvGrid。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `DetailMetaItem`
- 类型　`InstanceType<typeof DetailMetaItem>['$props']`
- Props　`kind: "id" | "description" | "tags" | "space" | "time" | "created" | "report" | "product" | "group" | "category" | "count" | "brand" | "model" | "access" | "version"`、`label: string`、`value?: string | number`、`tooltip?: string`、`multiline?: boolean`、`mergedTooltip?: boolean`、`groupStart?: boolean`、`showLabel?: boolean`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/Save/index.vue L32](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/Save/index.vue#L32)（模块）

```ts
import { DetailMetaItem } from '@jetlinks-web-core/components'
```

```vue
<DetailMetaItem :kind="kind" :label="label"><slot /></DetailMetaItem>
```
