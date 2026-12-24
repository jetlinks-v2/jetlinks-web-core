<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/DragModal 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-dragmodal"></a>
## DragModal

显示可拖动、可调尺寸的窗口。普通确认用 JlConfirmDialog。

- 基础组件 · 保留 · [源码和类型](DragModal.vue) · 全局 `JDragModal`
- 类型　`InstanceType<typeof DragModal>['$props']`
- Props　`title?: string | boolean`、`height?: number`、`footer?: boolean`、`width?: number`、`dragRang?: number | [number, number]`、`bodyStyle?: Record<string, any>`
- Emits　`cancel`、`ok`、`heightChange`、`visibleChange`
- Slots　`default`、`footer`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/device-manager-ui/components/Metadata/components/Search/search.vue L2](../../../../../modules/device-manager-ui/components/Metadata/components/Search/search.vue#L2)（模块）

```ts
import { DragModal } from '@jetlinks-web-core/components'
```

```vue
<DragModal :title="title"><slot /></DragModal>
```
