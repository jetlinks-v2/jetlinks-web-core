<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# JlDrawerShell 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-jldrawershell"></a>
## JlDrawerShell

组织带头部、滚动区和底部的抽屉。短表单用 EditDialog，普通抽屉用 a-drawer。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `JlDrawerShell`
- 类型　`InstanceType<typeof JlDrawerShell>['$props']`
- Props　`open: boolean`、`maskClosable?: boolean`、`closable?: boolean`、`width?: number`、`fullscreen?: boolean`、`contentWrapperStyle?: CSSProperties`、`icon?: string`、`title?: string`、`sub?: string`、`iconColor?: string`、`iconBg?: string`、`hideHead?: boolean`、`formMode?: boolean`
- Emits　`submit()`、`update:open(v: boolean)`
- Slots　`icon`、`head`、`head-extra`、`default`、`foot`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/authentication-manager-ui/components/DocumentCenter/index.vue L13](../../../../modules/authentication-manager-ui/components/DocumentCenter/index.vue#L13)（模块）

```ts
import { JlDrawerShell } from '@jetlinks-web-core/components'
```

```vue
<JlDrawerShell v-model:open="open" :title="title"><slot /></JlDrawerShell>
```
