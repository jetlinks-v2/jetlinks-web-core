<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# QuickFilterSidebar 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-quickfiltersidebar"></a>
## QuickFilterSidebar

把分组快捷项与 ConditionFilter 条件同步。自由组合条件用 ConditionFilter。

- 通用业务组件 · 拆分 · [源码和类型](index.vue) · 全局 `QuickFilterSidebar`
- 类型　`InstanceType<typeof QuickFilterSidebar>['$props']`
- Props　`title?: string`、`variant?: QuickFilterSidebarVariant`、`openKeys?: string[]`、`modelValue?: ConditionTerm[]`、`fields?: ConditionFieldSchema[]`、`sections?: QuickFilterSidebarSection[]`、`allowDeselect?: boolean`、`defaultOpenKeys?: string[]`
- Emits　`change(value: { terms: ConditionTerm[]; sectionKey: string; item: QuickFilterSidebarItem; })`、`select(sectionKey: string, item: QuickFilterSidebarItem)`、`update:modelValue(value: ConditionTerm[])`、`update:openKeys(value: string[])`、`toggleSection(sectionKey: string, opened: boolean)`、`headerAction(sectionKey: string, actionKey: string)`、`itemAction(sectionKey: string, actionKey: string, item: QuickFilterSidebarItem)`
- Slots　`item`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/ThirdPartyLogin/index.vue L7](../../../../modules/authentication-manager-ui/views/system/ThirdPartyLogin/index.vue#L7)（模块）

```ts
import { QuickFilterSidebar } from '@jetlinks-web-core/components'
```

```vue
<QuickFilterSidebar v-model="draft" :fields="fields" :sections="sections" />
```
