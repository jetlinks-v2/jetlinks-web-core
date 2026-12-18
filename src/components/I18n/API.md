<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# I18n 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-i18ninputtrigger"></a>
## I18nInputTrigger

打开已有字段的翻译配置。完整多语字段用 I18nTextField。

- 通用业务组件 · 保留 · [源码和类型](I18nInputTrigger.vue) · 全局 —
- 类型　`InstanceType<typeof I18nInputTrigger>['$props']`
- Props　—
- Emits　`configure()`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/relations/RelationName.vue L11](../../../../modules/jetlinks-ontology-ui/views/relations/RelationName.vue#L11)（模块）

```ts
import { I18nInputTrigger } from '@jetlinks-web-core/components'
```

```vue
<I18nInputTrigger />
```

<a id="ui-i18ntextdialog"></a>
## I18nTextDialog

单独编辑多语言文本并确认。需要外层表单联动用 I18nTextField。

- 通用业务组件 · 保留 · [源码和类型](I18nTextDialog.vue) · 全局 —
- 类型　`InstanceType<typeof I18nTextDialog>['$props']`
- Props　`visible: boolean`、`title: string`、`data?: I18nTextMessages`、`displayValue?: string`、`fallbackMessages?: I18nTextMessages`、`maxLength?: number`、`textarea?: boolean`、`save?: ((messages: I18nTextMessages) => boolean | Promise<boolean>)`
- Emits　`confirm(value: I18nTextMessages)`、`update:visible(value: boolean)`
- Slots　—
- Expose　`commit`、`dirty`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/relations/RelationName.vue L15](../../../../modules/jetlinks-ontology-ui/views/relations/RelationName.vue#L15)（模块）

```ts
import { I18nTextDialog } from '@jetlinks-web-core/components'
```

```vue
<I18nTextDialog :visible="visible" :title="title" />
```

<a id="ui-i18ntexteditable"></a>
## I18nTextEditable

在详情中原位编辑多语言字段。普通文本用 InputEditable。

- 通用业务组件 · 保留 · [源码和类型](I18nTextEditable.vue) · 全局 —
- 类型　`InstanceType<typeof I18nTextEditable>['$props']`
- Props　`value?: string`、`field: string`、`label: string`、`placeholder?: string`、`i18nMessages?: Record<string, Record<string, string>>`、`disabled?: boolean`、`i18nMaxLength?: number`、`size?: "small" | "middle" | "large"`、`textStyle?: CSSProperties`、`textarea?: boolean`、`fitMinSize?: number`、`save?: ((change: { value: string; i18nMessages: I18nMessages; }) => boolean | Promise<boolean>)`、`saveFeedback?: boolean`、`editRequest?: number`、`mode?: "form" | "detail"`
- Emits　`change(value: { value: string; i18nMessages: Record<string, Record<string, string>>; })`、`update:value(value: string)`、`dirty-change(value: boolean)`、`update:i18nMessages(value: Record<string, Record<string, string>>)`
- Slots　—
- Expose　`edit`、`commit`
- 使用注意　涉及计时、交互回调。
- 引用　[modules/device-manager-ui/components/device-detail/DeviceDetailDescription.vue L4](../../../../modules/device-manager-ui/components/device-detail/DeviceDetailDescription.vue#L4)（模块）

```ts
import { I18nTextEditable } from '@jetlinks-web-core/components'
```

```vue
<I18nTextEditable :field="field" :label="label" />
```

<a id="ui-i18ntextfield"></a>
## I18nTextField

在表单中维护主文案与翻译集合。单语输入用 a-input。

- 通用业务组件 · 保留 · [源码和类型](I18nTextField.vue) · 全局 —
- 类型　`InstanceType<typeof I18nTextField>['$props']`
- Props　`value?: string`、`i18nMessages?: Record<string, Record<string, string>>`、`field: string`、`label: string`、`i18nMaxLength?: number`、`textarea?: boolean`、`disabled?: boolean`、`readonly?: boolean`
- Emits　`update:value(value: string)`、`update:i18nMessages(value: Record<string, Record<string, string>>)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/Template/components/ApplicationTemplateCreateDialog.vue L72](../../../../modules/authentication-manager-ui/views/application-center/Template/components/ApplicationTemplateCreateDialog.vue#L72)（模块）

```ts
import { I18nTextField } from '@jetlinks-web-core/components'
```

```vue
<I18nTextField :field="field" :label="label" />
```
