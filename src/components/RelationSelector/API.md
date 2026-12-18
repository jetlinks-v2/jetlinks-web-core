<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# RelationSelector 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-relationselector"></a>
## RelationSelector

选择关系起点、方向和关联对象。只选对象用 ObjectNavigator。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof RelationSelector>['$props']`
- Props　`value?: VariableObjectSpec`、`disabled?: boolean`、`readonly?: boolean`、`options: RelationSelectorOptions`
- Emits　`change(value?: VariableObjectSpec | undefined)`、`update:value(value?: VariableObjectSpec | undefined)`
- Slots　—
- Expose　—
- 使用注意　涉及请求/订阅、注入。
- 引用　[jetlinks-web-core/src/views/relation-selector/lab/index.vue L31](../../views/relation-selector/lab/index.vue#L31)（宿主）

```ts
import { RelationSelector } from '@jetlinks-web-core/components'
```

```vue
<RelationSelector :options="options" />
```
