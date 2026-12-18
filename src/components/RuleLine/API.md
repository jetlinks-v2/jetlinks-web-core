<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# RuleLine 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-ruleline"></a>
## RuleLine

排列规则标签、句子、动作和说明。条件数据编辑用 TermsCascader。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof RuleLine>['$props']`
- Props　`icon: string`、`title: string`、`color: string`、`layout?: "flow" | "aligned"`
- Emits　—
- Slots　`label`、`notice`、`sentence`、`default`、`extra`、`action`、`details`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { RuleLine } from '@jetlinks-web-core/components'
```

```vue
<RuleLine :icon="icon" :title="title" :color="color"><slot /></RuleLine>
```
