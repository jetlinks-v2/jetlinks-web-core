<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SplitterPane 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-splitterpane"></a>
## SplitterPane

组织分栏内的头、工具、滚动正文和页脚。通用页面块用 ContentPanel。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof SplitterPane>['$props']`
- Props　`padding?: string | number`、`scroll?: boolean`
- Emits　`scroll(event: Event)`
- Slots　`header`、`toolbar`、`default`、`footer`
- Expose　`body`
- 使用注意　涉及注入、DOM/监听。
- 引用　[modules/device-manager-ui/views/device/list/components/IotDeviceScopeSidebar.vue L2](../../../../modules/device-manager-ui/views/device/list/components/IotDeviceScopeSidebar.vue#L2)（模块）

```ts
import { SplitterPane } from '@jetlinks-web-core/components'
```

```vue
<SplitterPane :padding="padding"><slot /></SplitterPane>
```
