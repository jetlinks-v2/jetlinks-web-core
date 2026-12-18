<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SelectableListCard 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-selectablelistcard"></a>
## SelectableListCard

为已有列表行提供键盘和鼠标选中反馈。管理选项集合用 CardSelect。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `SelectableListCard`
- 类型　`InstanceType<typeof SelectableListCard>['$props']`
- Props　`active?: boolean`、`disabled?: boolean`
- Emits　`click(nativeEvent: MouseEvent | KeyboardEvent)`
- Slots　`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/AgentChildMapping/AgentChildMappingTab.vue L131](../../../../modules/device-manager-ui/views/device/AgentChildMapping/AgentChildMappingTab.vue#L131)（模块）

```ts
import { SelectableListCard } from '@jetlinks-web-core/components'
```

```vue
<SelectableListCard :active="active"><slot /></SelectableListCard>
```
