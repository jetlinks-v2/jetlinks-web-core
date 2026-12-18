<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# AssetOwnershipCondition 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-assetdimensionpicker"></a>
## AssetDimensionPicker

用维度选择器选择授权目标。普通枚举用 a-select。

- 通用业务组件 · 保留 · [源码和类型](AssetDimensionPicker.vue) · 全局 —
- 类型　`InstanceType<typeof AssetDimensionPicker>['$props']`
- Props　`selector: AssetDimensionSelector`、`value: string[]`、`multiple: boolean`、`disabled?: boolean`
- Emits　`submit()`、`update:value(ids: string[])`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { AssetDimensionPicker } from '@jetlinks-web-core/components'
```

```vue
<AssetDimensionPicker :selector="selector" :value="value" :multiple="multiple" />
```

<a id="ui-assetownershipcondition"></a>
## AssetOwnershipCondition

把所属组织等资产维度转换为筛选条件。一般字段用 ConditionFilter。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `AssetOwnershipCondition`
- 类型　`InstanceType<typeof AssetOwnershipCondition>['$props']`
- Props　`value?: ConditionClause`、`options: AssetOwnershipOptions`、`resumeOnMount?: boolean`
- Emits　`change(value?: ConditionClause | undefined)`、`submit()`、`update:value(value?: ConditionClause | undefined)`、`display-change(display: AssetOwnershipDisplay)`
- Slots　—
- Expose　—
- 使用注意　依赖资产上下文与维度注册，范围不等于写权限。涉及请求/订阅、异步扩展。
- 引用　[jetlinks-web-core/src/components/AssetOwnershipCondition/field.ts L3](field.ts#L3)（组件内部组合）

```ts
import { AssetOwnershipCondition } from '@jetlinks-web-core/components'
```

```vue
<AssetOwnershipCondition :options="options" />
```
