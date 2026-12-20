<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/CardSelect 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-cardselect"></a>
## CardSelect

按 options 展示可选的标题和说明卡片。图标网格用 IconCardSelect，紧凑按钮用 CheckButton。

- 基础组件 · 合并 · [源码和类型](CardSelect.vue) · 全局 `JCardSelect`
- 类型　`InstanceType<typeof CardSelect>['$props']`
- Props　`value?: ChoiceValue`、`options?: Choice[]`、`multiple?: boolean`、`disabled?: boolean`、`layout?: string`、`column?: number`、`itemLayout?: string`
- Emits　`change(value, optionOrOptions)`、`select(value, optionOrOptions)`、`update:value(value)`
- Slots　`itemRender`
- Expose　—
- 使用注意　itemRender 接收 node。单选重复点击保持选中，先 select 再 change 再 update:value。涉及注入。
- 引用　[modules/data-collector-ui/views/data-collect/components/Config/StorageConfiguration.vue L23](../../../../../modules/data-collector-ui/views/data-collect/components/Config/StorageConfiguration.vue#L23)（模块）

```ts
import { CardSelect } from '@jetlinks-web-core/components'
```

```vue
<CardSelect v-model:value="choice" :options="options" />
```
