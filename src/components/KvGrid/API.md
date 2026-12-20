<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# KvGrid 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-kvgrid"></a>
## KvGrid

按列组织详情键值内容。需要行列交叉分组用 MatrixGrid。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `KvGrid`
- 类型　`InstanceType<typeof KvGrid>['$props']`
- Props　`items?: KvEntry[]`、`cols?: 1 | 2 | 3 | "stacked"`、`cellLayout?: "stack" | "inline"`、`gap?: number`、`labelWidth?: string`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/link/AccessConfig/Outline/components/OutlineSection.vue L10](../../../../modules/device-manager-ui/views/link/AccessConfig/Outline/components/OutlineSection.vue#L10)（模块）

```ts
import { KvGrid } from '@jetlinks-web-core/components'
```

```vue
<KvGrid :items="items"><slot /></KvGrid>
```
