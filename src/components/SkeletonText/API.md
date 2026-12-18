<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SkeletonText 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-skeletontext"></a>
## SkeletonText

按文本行宽绘制加载占位。路由骨架用 PageRouteSkeleton。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof SkeletonText>['$props']`
- Props　`width?: string | number`、`height?: string | number`、`active?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/device-detail/DeviceConnectionContext.vue L3](../../../../modules/device-manager-ui/components/device-detail/DeviceConnectionContext.vue#L3)（模块）

```ts
import SkeletonText from '@jetlinks-web-core/components/SkeletonText'
```

```vue
<SkeletonText :width="width" />
```
