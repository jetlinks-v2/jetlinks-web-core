<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CheckboxGroup 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-checkboxgroup"></a>
## CheckboxGroup

为默认含 view 的权限项组织复选。普通多选用 a-checkbox-group。

- 通用业务组件 · 兼容 · [源码和类型](index.vue) · 全局 `CheckboxGroup`
- 类型　`InstanceType<typeof CheckboxGroup>['$props']`
- Props　`options?: CheckboxGroupOption[]`、`value?: CheckboxValueType[]`
- Emits　`change(value: CheckboxValueType[])`
- Slots　—
- Expose　—
- 使用注意　空 value 会回退 view，仅触发 change。未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/Department/components/AddDeviceOrProductDialog.vue L92](../../../../modules/authentication-manager-ui/views/system/Department/components/AddDeviceOrProductDialog.vue#L92)（模块）

```ts
import { CheckboxGroup } from '@jetlinks-web-core/components'
```

```vue
<CheckboxGroup :value="permissions" :options="actions" @change="setActions" />
```
