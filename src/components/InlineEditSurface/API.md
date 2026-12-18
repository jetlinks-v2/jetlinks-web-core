<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# InlineEditSurface 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-inlineeditsurface"></a>
## InlineEditSurface

管理行内编辑层锚点、定位和焦点。独立编辑流程用 EditDialog。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof InlineEditSurface>['$props']`
- Props　`open?: boolean`、`label?: string`、`options?: InlineEditSurfaceOptions`
- Emits　—
- Slots　`display`、`default`
- Expose　`element`、`ready`
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/device-manager-ui/components/IotDeviceScopeCell.vue L2](../../../../modules/device-manager-ui/components/IotDeviceScopeCell.vue#L2)（模块）

```ts
import { InlineEditSurface } from '@jetlinks-web-core/components'
```

```vue
<InlineEditSurface :open="open"><slot /></InlineEditSurface>
```
