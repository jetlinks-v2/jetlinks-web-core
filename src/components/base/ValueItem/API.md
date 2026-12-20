<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/ValueItem 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-valueitem"></a>
## ValueItem

按 itemType 切换基础输入和日期等控件。有物模型枚举、精度和地理位置语义用 MetadataValueItem。

- 基础组件 · 保留 · [源码和类型](ValueItem.vue) · 全局 `JValueItem`
- 类型　`InstanceType<typeof ValueItem>['$props']`
- Props　`disabled?: boolean`、`mode?: "" | "multiple" | "tags" | "combobox"`、`modelValue?: string | number`、`itemType?: string`、`extraProps?: Record<string, any>`、`class?: string`、`style?: CSSProperties`、`placeholder?: string`、`options?: unknown[]`、`action?: string | ((file: FileType) => string) | ((file: FileType) => PromiseLike<string>)`、`headers?: Record<string, any>`、`valueFormat?: string`、`handleFileChange?: Function`
- Emits　`change(data: any, item?: any)`、`update:modelValue(data: string | number | boolean)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/components/Metadata/Base/components/Properties/OtherSetting.vue L106](../../../../../modules/device-manager-ui/views/device/components/Metadata/Base/components/Properties/OtherSetting.vue#L106)（模块）

```ts
import { ValueItem } from '@jetlinks-web-core/components'
```

```vue
<ValueItem v-model="value" item-type="int" />
```
