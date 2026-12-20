<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# PageRouteView 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-pagerouteview"></a>
## PageRouteView

协调路由视图、过渡与共享加载状态。业务页用 FullPage。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `PageRouteView`
- 类型　`InstanceType<typeof PageRouteView>['$props']`
- Props　`showRouteLoading?: boolean`、`skeletonVariant?: RouteSkeletonVariant`、`transition?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及路由、共享状态、注入。
- 引用　[modules/visualization-manager-ui/views/resource/index.vue L5](../../../../modules/visualization-manager-ui/views/resource/index.vue#L5)（模块）

```ts
import { PageRouteView } from '@jetlinks-web-core/components'
```

```vue
<PageRouteView :showRouteLoading="showRouteLoading" />
```
