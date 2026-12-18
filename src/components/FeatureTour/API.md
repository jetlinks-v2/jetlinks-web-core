<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# FeatureTour 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-featuretour"></a>
## FeatureTour

按作用域定位页面引导步骤。静态说明用 DocumentHelp。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof FeatureTour>['$props']`
- Props　`scope?: HTMLElement`、`steps: FeatureTourStep[]`、`disabled?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/device-manager-ui/views/device/Product/index.vue L63](../../../../modules/device-manager-ui/views/device/Product/index.vue#L63)（模块）

```ts
import { FeatureTour } from '@jetlinks-web-core/components'
```

```vue
<FeatureTour :steps="steps" />
```
