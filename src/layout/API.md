<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# layout 调用契约

[按场景选型](../components/README.md) · [调用与迁移风险](../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-fullpage"></a>
## FullPage

根据祖先间距和视口提供整页可用高度。局部容器用 ContentPanel。

- 布局 · 保留 · [源码和类型](FullPage.vue) · 全局 `FullPage`
- 类型　`InstanceType<typeof FullPage>['$props']`
- Props　`padding?: number`、`margin?: string`、`fixed?: boolean`、`flex?: boolean`、`extraHeight?: number`、`showScroll?: boolean`、`transparentBackground?: boolean`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　由 layout 维护尺寸监听，只让一个容器负责滚动。涉及DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/index.vue L7](../../../modules/authentication-manager-ui/views/application-center/ApiGroup/index.vue#L7)（模块）

```ts
import { FullPage } from '@jetlinks-web-core/components'
```

```vue
<FullPage :padding="padding"><slot /></FullPage>
```
