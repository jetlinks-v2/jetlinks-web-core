<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Editable 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-formitemeditable"></a>
## FormItemEditable

为 Editable 补充 Ant Form 标签和校验。独立文本用 InputEditable。

- 通用业务组件 · 保留 · [源码和类型](FormItemEditable.vue) · 全局 `FormItemEditable`
- 类型　`InstanceType<typeof FormItemEditable>['$props']`
- Props　`value?: unknown`、`type?: EditorType`、`mode?: "form" | "detail"`、`allowCustom?: boolean`、`componentProps?: Record<string, unknown>`、`label?: string`、`rules?: RuleObject | RuleObject[]`、`name?: string | number | (string | number)[]`
- Emits　`change(value: unknown)`、`update:value(value: unknown)`
- Slots　`label`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { FormItemEditable } from '@jetlinks-web-core/components'
```

```vue
<FormItemEditable v-model:value="name" :label="label" />
```

<a id="ui-editable"></a>
## Editable

在单字段展示与输入之间切换并发出变更。带远程保存与失败恢复用 InlineEditForm。

- 通用业务组件 · 重构 · [源码和类型](index.vue) · 全局 `Editable`
- 类型　`InstanceType<typeof Editable>['$props']`
- Props　`value?: unknown`、`type?: EditorType`、`mode?: "form" | "detail"`、`allowCustom?: boolean`、`componentProps?: Record<string, unknown>`
- Emits　`change(value: unknown)`、`update:value(value: unknown)`
- Slots　`option`、`default`
- Expose　`edit`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/components/OperationsEditor.vue L34](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/components/OperationsEditor.vue#L34)（模块）

```ts
import { Editable } from '@jetlinks-web-core/components'
```

```vue
<Editable v-model:value="name" type="string" />
```

<a id="ui-inputeditable"></a>
## InputEditable

编辑文本、说明和备注并支持提交。多种字段类型用 Editable。

- 通用业务组件 · 保留 · [源码和类型](InputEditable.vue) · 全局 `InputEditable`
- 类型　`InstanceType<typeof InputEditable>['$props']`
- Props　`value?: string`、`disabled?: boolean`、`maxLength?: number`、`textarea?: boolean`、`placeholder?: string`、`textStyle?: CSSProperties`、`size?: "small" | "middle" | "large"`、`trigger?: "text" | "icon"`、`label?: string`、`error?: string`、`save?: ((value: string) => boolean | Promise<boolean>)`、`saveFeedback?: boolean`、`actionPlacement?: "inside" | "outside"`、`fitMinSize?: number`、`mode?: "form" | "detail"`
- Emits　`change(value: string)`、`update:value(value: string)`、`dirty-change(value: boolean)`
- Slots　`action`
- Expose　`edit`、`commit`、`dirty`
- 使用注意　涉及计时、交互回调。
- 引用　[modules/data-collector-ui/views/data-collect/components/Detail/Channel/index.vue L5](../../../../modules/data-collector-ui/views/data-collect/components/Detail/Channel/index.vue#L5)（模块）

```ts
import { InputEditable } from '@jetlinks-web-core/components'
```

```vue
<InputEditable v-model:value="name" />
```

<a id="ui-savefeedback"></a>
## SaveFeedback

呈现就地保存反馈。字段草稿用 InlineEditForm。

- 通用业务组件 · 保留 · [源码和类型](SaveFeedback.vue) · 全局 —
- 类型　`InstanceType<typeof SaveFeedback>['$props']`
- Props　`state: SaveFeedbackState`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/components/IotDeviceScopeCell.vue L4](../../../../modules/device-manager-ui/components/IotDeviceScopeCell.vue#L4)（模块）

```ts
import SaveFeedback from '@jetlinks-web-core/components/Editable/SaveFeedback.vue'
```

```vue
<SaveFeedback :state="state" />
```
