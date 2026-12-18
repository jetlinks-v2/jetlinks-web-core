<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ComponentLibrary 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-componentlibrarycard"></a>
## ComponentLibraryCard

选择或拖拽组件库素材并预取预览。普通台账用 CardBox。

- 通用业务组件 · 保留 · [源码和类型](ComponentLibraryCard.vue) · 全局 —
- 类型　`InstanceType<typeof ComponentLibraryCard>['$props']`
- Props　`name?: string`、`thumbnail?: ComponentThumbnail`、`clickable?: boolean`、`disabled?: boolean`
- Emits　`dragend()`、`dragstart(event: DragEvent)`、`pick(event: MouseEvent)`、`prefetch()`
- Slots　`preview`、`overlay`、`actions`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/visualization-designer-ui/layout/LeftSider/components/CollapseCardList.vue L29](../../../../modules/visualization-designer-ui/layout/LeftSider/components/CollapseCardList.vue#L29)（模块）

```ts
import ComponentLibraryCard from '@jetlinks-web-core/components/ComponentLibrary/ComponentLibraryCard.vue'
```

```vue
<ComponentLibraryCard :name="name" />
```
