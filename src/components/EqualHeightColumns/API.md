<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# EqualHeightColumns 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-equalheightcolumns"></a>
## EqualHeightColumns

组合等高主从栏、可折叠侧栏和各自工具栏。自由分割比例用 Splitter。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `EqualHeightColumns`
- 类型　`InstanceType<typeof EqualHeightColumns>['$props']`
- Props　`height?: SizeValue`、`gap?: SizeValue`、`leftWidth?: SizeValue`、`rightWidth?: SizeValue`、`align?: AlignItems`、`collapsible?: boolean`、`collapsed?: boolean`、`showLeft?: boolean`、`resizable?: boolean`、`resizeLimits?: { min?: number | undefined; max?: number | undefined; contentMin?: number | undefined; }`、`padding?: SizeValue`
- Emits　`resize(width: number)`、`update:collapsed(collapsed: boolean)`、`collapse-change(collapsed: boolean)`
- Slots　`left-header`、`left-toolbar`、`left`、`right-header`、`right-toolbar`、`right`
- Expose　—
- 使用注意　涉及注入、DOM/监听。
- 引用　[modules/authentication-manager-ui/views/application-center/Template/Save/ConfigPane.vue L22](../../../../modules/authentication-manager-ui/views/application-center/Template/Save/ConfigPane.vue#L22)（模块）

```ts
import { EqualHeightColumns } from '@jetlinks-web-core/components'
```

```vue
<EqualHeightColumns :height="height" />
```
