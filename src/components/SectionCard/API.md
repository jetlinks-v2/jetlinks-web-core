<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SectionCard 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-sectioncard"></a>
## SectionCard

展示详情分区标题、说明和操作区。需要实体卡交互用 EntityCard。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `SectionCard`
- 类型　`InstanceType<typeof SectionCard>['$props']`
- Props　`id?: string`、`title?: string`、`sub?: string`、`icon: string`、`iconBg?: string`、`iconColor?: string`
- Emits　—
- Slots　`title`、`sub`、`actions`、`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/DeviceBinding.vue L2](../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/DeviceBinding.vue#L2)（模块）

```ts
import { SectionCard } from '@jetlinks-web-core/components'
```

```vue
<SectionCard :title="title" icon="InfoCircleOutlined"><slot /></SectionCard>
```
