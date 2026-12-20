<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Scrollbar 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-scrollbar"></a>
## Scrollbar

在受限高度内提供滚动条与定位。长数据虚拟渲染用 VirtualScroll。

- 基础组件 · 保留 · [源码和类型](Scrollbar.vue) · 全局 `JScrollbar`
- 类型　`InstanceType<typeof Scrollbar>['$props']`
- Props　`minSize?: number`、`height?: string | number`、`always?: boolean`、`maxHeight?: string | number`、`native?: boolean`、`wrapStyle?: StyleValue`、`wrapClass?: string | unknown[]`、`viewClass?: string | unknown[]`、`viewStyle?: string | Record<string, any> | unknown[]`、`noresize?: boolean`、`tag?: string`、`id?: string`、`role?: string`、`ariaLabel?: string`、`ariaOrientation?: string`
- Emits　`scroll({ scrollTop: number; scrollLeft: number; })`
- Slots　`default`
- Expose　`wrapRef`、`update`、`scrollTo`、`setScrollTop`、`setScrollLeft`、`handleScroll`
- 使用注意　涉及注入、DOM/监听。
- 引用　[modules/authentication-manager-ui/views/system/Apply/Save/index.vue L13](../../../../../modules/authentication-manager-ui/views/system/Apply/Save/index.vue#L13)（模块）

```ts
import { Scrollbar } from '@jetlinks-web-core/components'
```

```vue
<Scrollbar :minSize="minSize"><slot /></Scrollbar>
```
