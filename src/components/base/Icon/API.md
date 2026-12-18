<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Icon 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-aicon"></a>
## AIcon

按 type 渲染 Ant 或平台字体图标。受控 SVG 资源用 SvgIcon。

- 基础组件 · 保留 · [源码和类型](icon.tsx) · 全局 `AIcon`
- 类型　`InstanceType<typeof AIcon>['$props']`
- Props　`type?: string`、`scriptUrl?: string | string[]`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　scriptUrl 可能加载外部字库，使用宿主已配置的来源。涉及注入。
- 引用　[modules/authentication-manager-ui/components/DocumentCenter/index.vue L9](../../../../../modules/authentication-manager-ui/components/DocumentCenter/index.vue#L9)（模块）

```ts
import { AIcon } from '@jetlinks-web-core/components'
```

```vue
<AIcon type="PlusOutlined" />
```
