<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/CheckButton 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-checkbutton"></a>
## CheckButton

紧凑单选或多选，单选再次点击可清空。需要拦截用 GuardedCheckButton。

- 基础组件 · 合并 · [源码和类型](CheckButton.vue) · 全局 `JCheckButton`
- 类型　`InstanceType<typeof CheckButton>['$props']`
- Props　`value?: ChoiceValue`、`options?: Choice[]`、`multiple?: boolean`、`disabled?: boolean`
- Emits　`change(value, optionOrOptions)`、`select(value, optionOrOptions)`、`update:value(value)`
- Slots　—
- Expose　—
- 使用注意　全局名 JCheckButton。先 update:value 再 change 再 select，清空单选返回 undefined。涉及注入。
- 引用　[modules/authentication-manager-ui/views/system/Apply/Save/components/EditForm.vue L58](../../../../../modules/authentication-manager-ui/views/system/Apply/Save/components/EditForm.vue#L58)（模块）

```ts
import { CheckButton } from '@jetlinks-web-core/components'
```

```vue
<CheckButton v-model:value="choice" :options="options" />
```
