<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CheckButton 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-guardedcheckbutton"></a>
## GuardedCheckButton

在栅格按钮切换前执行异步校验。需要再次点击取消单选用 CheckButton 的具名导出。

- 基础组件 · 合并 · [源码和类型](CheckButton.vue) · 全局 `CheckButton`
- 类型　`InstanceType<typeof GuardedCheckButton>['$props']`
- Props　`class?: string`、`style?: CSSProperties`、`columns?: number`、`beforeChange?: ((key: ChoiceKey) => boolean | void | Promise<boolean | void>)`、`value?: ChoiceValue`、`options?: Choice[]`、`multiple?: boolean`、`disabled?: boolean`
- Emits　`change(value, optionOrOptions)`、`select(value, optionOrOptions)`、`update:value(value)`
- Slots　`label`
- Expose　—
- 使用注意　全局名 CheckButton。beforeChange 返回 false 时阻止变更，禁用不回写 options。涉及注入、交互回调。
- 引用　[modules/data-collector-ui/views/edge/Batch/task/Remote/index.vue L24](../../../../modules/data-collector-ui/views/edge/Batch/task/Remote/index.vue#L24)（模块）

```ts
import { GuardedCheckButton } from '@jetlinks-web-core/components'
```

```vue
<GuardedCheckButton v-model:value="choice" :options="options" :before-change="canSwitch" />
```
