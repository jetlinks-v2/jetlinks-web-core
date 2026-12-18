<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# AutoFitText 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-autofittext"></a>
## AutoFitText

量取宽度后缩放单段文本。允许截断时用 Ellipsis。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof AutoFitText>['$props']`
- Props　`text: string`、`minSize?: number`、`maxSize?: number | "inherit"`、`tooltip?: boolean`
- Emits　—
- Slots　—
- Expose　`preferredWidth`、`element`
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/workspace/ObjectNavigation.vue L6](../../../../modules/data-collector-ui/views/data-collect/components/workspace/ObjectNavigation.vue#L6)（模块）

```ts
import { AutoFitText } from '@jetlinks-web-core/components'
```

```vue
<AutoFitText :text="text" />
```
