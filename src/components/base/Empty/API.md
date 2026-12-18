<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Empty 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-empty"></a>
## Empty

渲染组件级空数据占位。带新增或搜索文案的列表用 CloudEmpty。

- 基础组件 · 保留 · [源码和类型](Empty.vue) · 全局 `JEmpty`
- 类型　`InstanceType<typeof Empty>['$props']`
- Props　`description?: string`、`image?: string`、`imageStyle?: CSSProperties`
- Emits　—
- Slots　`default`、`description`、`image`
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/data-collector-ui/views/data-collect/components/Point/Detail/HistoryData/DeadArea.vue L5](../../../../../modules/data-collector-ui/views/data-collect/components/Point/Detail/HistoryData/DeadArea.vue#L5)（模块）

```ts
import { Empty } from '@jetlinks-web-core/components'
```

```vue
<Empty :description="description" />
```
