<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SwitchGroup 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-switchgroup"></a>
## SwitchGroup

以带计数的按钮组切换一个视图。多选用 a-checkbox-group。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `SwitchGroup`
- 类型　`InstanceType<typeof SwitchGroup>['$props']`
- Props　`disabled?: boolean`、`options?: SwitchGroupOption[]`、`ariaLabel?: string`、`modelValue?: SwitchGroupValue`
- Emits　`change(value: SwitchGroupValue, option: SwitchGroupOption)`、`update:modelValue(value: SwitchGroupValue)`
- Slots　`option`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/shared/BusinessGraph.vue L16](../../../../modules/jetlinks-ontology-ui/views/shared/BusinessGraph.vue#L16)（模块）

```ts
import { SwitchGroup } from '@jetlinks-web-core/components'
```

```vue
<SwitchGroup v-model="mode" :options="modes" />
```
