<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# TagManagerSidebar 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-tagmanagersidebar"></a>
## TagManagerSidebar

按 client 管理标签、分类和拖拽排序。只读筛选用 QuickFilterSidebar。

- 通用业务组件 · 拆分 · [源码和类型](index.vue) · 全局 `TagManagerSidebar`
- 类型　`InstanceType<typeof TagManagerSidebar>['$props']`
- Props　`permission?: string`、`texts?: Partial<TagManagerSidebarTexts>`、`selectedTagIds?: string[]`、`client: TagManagerSidebarClient`
- Emits　`change`、`refresh`、`update:selectedTagIds`
- Slots　—
- Expose　`refresh`
- 使用注意　权限前缀和操作 client 由宿主提供。涉及交互回调。
- 引用　[modules/saas-runtime-ui/views/device/product/Add/TemplatePicker.vue L13](../../../../modules/saas-runtime-ui/views/device/product/Add/TemplatePicker.vue#L13)（模块）

```ts
import { TagManagerSidebar } from '@jetlinks-web-core/components'
```

```vue
<TagManagerSidebar :client="client" />
```
