<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# EntityCard 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-entitycard"></a>
## EntityCard

以插槽布置实体图标、摘要、状态和操作。固定台账语义用 CardBox。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `EntityCard`
- 类型　`InstanceType<typeof EntityCard>['$props']`
- Props　`interactive?: boolean`、`title?: string`、`subtitle?: string`
- Emits　—
- Slots　`icon`、`title`、`badges`、`subtitle`、`action`、`body`、`footer`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/list/components/IotDeviceAssetCard.vue L2](../../../../modules/device-manager-ui/views/device/list/components/IotDeviceAssetCard.vue#L2)（模块）

```ts
import { EntityCard } from '@jetlinks-web-core/components'
```

```vue
<EntityCard :title="row.name"><template #body>{{ row.description }}</template></EntityCard>
```
