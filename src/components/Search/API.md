<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Search 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-prosearch"></a>
## ProSearch

为旧 columns 搜索接入历史记录、删除和重置。新列表用 ConditionFilter，历史弹窗只复用 AdvancedSearch。

- 通用业务组件 · 重构兼容 · [源码和类型](Search.vue) · 全局 `ProSearch`
- 类型　`InstanceType<typeof ProSearch>['$props']`
- Props　`class?: string`、`type?: string`、`style?: StyleValue`、`target?: string`、`columns?: JColumnsProps[]`、`noMargin?: boolean`
- Emits　`reset()`、`search(data: unknown)`
- Slots　—
- Expose　`reset`、`setValues`
- 使用注意　通过 searchHistory 读写用户设置，切换 target 后按新目标访问。涉及请求/订阅。
- 引用　[modules/data-collector-ui/views/data-collect/components/Point/Detail/Alarm/index.vue L3](../../../../modules/data-collector-ui/views/data-collect/components/Point/Detail/Alarm/index.vue#L3)（模块）

```ts
import { ProSearch } from '@jetlinks-web-core/components'
```

```vue
<ProSearch :columns="columns" :target="historyKey" @search="applyLegacy" />
```

<a id="ui-conditiondatevalueeditor"></a>
## ConditionDateValueEditor

编辑单个条件日期并规范化时间值。范围条件用 ConditionDateRangeValueEditor。

- 通用业务组件 · 保留 · [源码和类型](Filter/ValueComponents/DatePicker.vue) · 全局 —
- 类型　`InstanceType<typeof ConditionDateValueEditor>['$props']`
- Props　`value?: string | number`、`format?: string`、`pickerType?: string`、`shortcutMode?: "start" | "end"`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/Search/Filter/ValueItem.vue L221](Filter/ValueItem.vue#L221)（组件内部组合）

```ts
import { ConditionDateValueEditor } from '@jetlinks-web-core/components/ConditionFilter/value-editors'
```

```vue
<ConditionDateValueEditor :value="value" />
```

<a id="ui-conditiondaterangevalueeditor"></a>
## ConditionDateRangeValueEditor

编辑起止日期与快捷范围。一般表单用 a-range-picker。

- 通用业务组件 · 保留 · [源码和类型](Filter/ValueComponents/RangePicker.vue) · 全局 —
- 类型　`InstanceType<typeof ConditionDateRangeValueEditor>['$props']`
- Props　`value?: unknown[]`、`format?: string`、`shortcutMode?: string`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ai-ui/views/video/components/text-search/TextSearchFiltersPanel.vue L49](../../../../modules/jetlinks-ai-ui/views/video/components/text-search/TextSearchFiltersPanel.vue#L49)（模块）

```ts
import { ConditionDateRangeValueEditor } from '@jetlinks-web-core/components/ConditionFilter/value-editors'
```

```vue
<ConditionDateRangeValueEditor :value="value" />
```
