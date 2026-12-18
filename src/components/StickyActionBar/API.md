<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# StickyActionBar 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-stickyactionbar"></a>
## StickyActionBar

固定表单底部提示和主操作。页头动作用 PageActions。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `StickyActionBar`
- 类型　`InstanceType<typeof StickyActionBar>['$props']`
- Props　`hint?: string`、`position?: "bottom" | "inline" | "floating"`、`tone?: "default" | "info" | "inverse"`
- Emits　—
- Slots　`hint`、`default`
- Expose　`getElement`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/ResourcePickerDrawer.vue L78](../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/ResourcePickerDrawer.vue#L78)（模块）

```ts
import { StickyActionBar } from '@jetlinks-web-core/components'
```

```vue
<StickyActionBar :hint="hint"><slot /></StickyActionBar>
```
