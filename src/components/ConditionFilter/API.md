<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ConditionFilter 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](readme.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-conditionfilter"></a>
## ConditionFilter

维护字段驱动的筛选草稿、查询表达式和条件摘要。旧 columns 历史回放保留 ProSearch，规则配置用 TermsCascader。

- 通用业务组件 · 拆分 · [源码和类型](ConditionFilter.vue) · 全局 `ConditionFilter`
- 类型　`InstanceType<typeof ConditionFilter>['$props']`
- Props　`placeholder?: string`、`disabled?: boolean`、`compact?: boolean`、`columns?: ConditionFieldSchema[]`、`modelValue?: ConditionTerm[]`、`fields?: ConditionFieldSchema[]`、`where?: string`、`commonFields?: ConditionFilterCommonField[]`、`fieldContext?: string | number`、`resolveFields?: ConditionFieldResolver`
- Emits　`change(value: ConditionFilterChangePayload)`、`search(value: ConditionFilterLegacySearchPayload)`、`update:modelValue(value: ConditionTerm[])`、`update:where(value: string)`
- Slots　`value-editor`
- Expose　`getTerms`、`getFilter`、`getWhere`、`getRouteQuery`、`setTerms`、`setFilter`、`setWhere`、`clear`
- 使用注意　编辑态 terms、where 与提交 filter.terms 分离。字段解析可重试，输入防抖，路由由调用方编解码。涉及请求/订阅、存储、注入、DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiApplication/components/LogDrawer.vue L11](../../../../modules/authentication-manager-ui/views/application-center/ApiApplication/components/LogDrawer.vue#L11)（模块）

```ts
import { ConditionFilter } from '@jetlinks-web-core/components'
```

```vue
<ConditionFilter v-model="draft" :fields="fields" @change="applyFilter" />
```

<a id="ui-conditionoptionpanel"></a>
## ConditionOptionPanel

在条件中选择可搜索、可分页的选项并补齐已选名称。简单枚举优先配置字段 options。

- 通用业务组件 · 保留 · [源码和类型](ConditionOptionPanel.vue) · 全局 —
- 类型　`InstanceType<typeof ConditionOptionPanel>['$props']`
- Props　`config?: ConditionOptionPanelConfig`、`value?: any`、`options?: any[]`、`keyword?: string`
- Emits　`submit(options?: { close?: boolean | undefined; allowEmpty?: boolean | undefined; } | undefined)`、`update:value(value: any)`
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听、计时、异步扩展。
- 引用　[modules/device-manager-ui/views/device/alarm/components/DeviceAlarmRecipients.vue L8](../../../../modules/device-manager-ui/views/device/alarm/components/DeviceAlarmRecipients.vue#L8)（模块）

```ts
import { ConditionOptionPanel } from '@jetlinks-web-core/components/ConditionFilter'
```

```vue
<ConditionOptionPanel v-model:value="selected" :options="options" />
```
