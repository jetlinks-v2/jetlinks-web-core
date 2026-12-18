<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# TitleComponent 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-titlecomponent"></a>
## TitleComponent

展示带 extra 槽的项目区块标题。有导航与操作的页头用 PageHeader。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `TitleComponent`
- 类型　`InstanceType<typeof TitleComponent>['$props']`
- Props　`style?: CSSProperties`、`data?: string`
- Emits　—
- Slots　`extra`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/Menu/Detail/BasicInfo/index.vue L4](../../../../modules/authentication-manager-ui/views/system/Menu/Detail/BasicInfo/index.vue#L4)（模块）

```ts
import { TitleComponent } from '@jetlinks-web-core/components'
```

```vue
<TitleComponent :data="title" />
```

<a id="ui-titlevalue"></a>
## TitleValue

紧凑呈现标题和值。多项属性用 KvGrid。

- 基础组件 · 保留 · [源码和类型](TitleValue.vue) · 全局 `TitleValue`
- 类型　`InstanceType<typeof TitleValue>['$props']`
- Props　`ellipsis?: boolean`、`title?: string`
- Emits　—
- Slots　`title`、`default`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { TitleValue } from '@jetlinks-web-core/components'
```

```vue
<TitleValue :ellipsis="ellipsis"><slot /></TitleValue>
```
