<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CardSelect 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-iconcardselect"></a>
## IconCardSelect

图标、副标题和方向可配的选择网格。普通选择优先 CardSelect 和 itemRender。

- 基础组件 · 合并 · [源码和类型](CardSelect.vue) · 全局 —
- 类型　`InstanceType<typeof IconCardSelect>['$props']`
- Props　`type?: "horizontal" | "vertical"`、`float?: "left" | "right"`、`options?: IconCardOption[]`、`column?: number`、`noColumn?: boolean`、`showImage?: boolean`、`showSubLabel?: boolean`、`allowClear?: boolean`、`value?: ChoiceValue`、`multiple?: boolean`、`disabled?: boolean`
- Emits　`change(value, optionOrOptions)`、`select(value, key, selected)`、`update:value(value)`
- Slots　`title`、`subLabel`、`image`
- Expose　—
- 使用注意　单选 allowClear 默认关闭。select 参数依次为当前值、点击键和是否选中。未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { IconCardSelect } from '@jetlinks-web-core/components'
```

```vue
<IconCardSelect v-model:value="choice" :options="icons" allow-clear />
```

<a id="ui-radiobutton"></a>
## RadioButton

兼容旧区域表单的按钮单选。新交互用 SwitchGroup。

- 基础组件 · 兼容 · [源码和类型](RadioButton.vue) · 全局 —
- 类型　`InstanceType<typeof RadioButton>['$props']`
- Props　`value?: string | number`、`options?: Choice[]`、`columns?: number`
- Emits　`select`、`update:value`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/resources/Region/Save/index.vue L31](../../../../modules/device-manager-ui/views/resources/Region/Save/index.vue#L31)（模块）

```ts
import RadioButton from '@jetlinks-web-core/components/CardSelect/RadioButton.vue'
```

```vue
<RadioButton :value="value" />
```
