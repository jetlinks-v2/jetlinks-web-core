<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# TermsCascader 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](readme.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-termscascader"></a>
## TermsCascader

编辑规则中的字段、操作符和值来源。列表查询用 ConditionFilter。

- 通用业务组件 · 保留 · [源码和类型](Terms.vue) · 全局 `TermsCascader`
- 类型　`InstanceType<typeof TermsCascader>['$props']`
- Props　`value?: Record<string, any>`、`fieldNames?: Record<string, any>`、`showValueType?: boolean`、`builtinOptions?: unknown[]`、`builtinOptionsMap?: Map<unknown, unknown>`、`typeOptionsNames?: Record<string, any>`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/data-collector-ui/views/data-collect/components/Config/AbnormalJudgment.vue L31](../../../../modules/data-collector-ui/views/data-collect/components/Config/AbnormalJudgment.vue#L31)（模块）

```ts
import { TermsCascader } from '@jetlinks-web-core/components'
```

```vue
<TermsCascader :value="value" />
```

<a id="ui-termscascadergroup"></a>
## TermsCascaderGroup

组合多个规则条件组。单条件用 TermsCascader。

- 通用业务组件 · 保留 · [源码和类型](TermsGroup.vue) · 全局 `TermsCascaderGroup`
- 类型　`InstanceType<typeof TermsCascaderGroup>['$props']`
- Props　`value?: TermItem[]`、`fieldNames?: Record<string, any>`、`showValueType?: boolean`、`builtinOptions?: unknown[]`、`builtinOptionsMap?: Map<unknown, unknown>`、`typeOptionsNames?: Record<string, any>`、`minItems?: number`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { TermsCascaderGroup } from '@jetlinks-web-core/components'
```

```vue
<TermsCascaderGroup :value="value" />
```

<a id="ui-termscascadergroupitem"></a>
## TermsCascaderGroupItem

维护一组规则条件的增删和逻辑连接。整组编辑用 TermsCascaderGroup。

- 通用业务组件 · 保留 · [源码和类型](TermsGroupItem.vue) · 全局 `TermsCascaderGroupItem`
- 类型　`InstanceType<typeof TermsCascaderGroupItem>['$props']`
- Props　`value?: TermItem[]`、`fieldNames?: Record<string, any>`、`showValueType?: boolean`、`builtinOptions?: unknown[]`、`builtinOptionsMap?: Map<unknown, unknown>`、`typeOptionsNames?: Record<string, any>`、`minItems?: number`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/data-collector-ui/views/data-collect/components/Config/DeadZone.vue L40](../../../../modules/data-collector-ui/views/data-collect/components/Config/DeadZone.vue#L40)（模块）

```ts
import { TermsCascaderGroupItem } from '@jetlinks-web-core/components'
```

```vue
<TermsCascaderGroupItem :value="value" />
```
