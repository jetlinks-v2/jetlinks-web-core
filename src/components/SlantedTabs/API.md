<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SlantedTabs 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-slantedtabs"></a>
## SlantedTabs

切换工作区标签并展示加载、失败、空态。简单页签用 a-tabs。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `SlantedTabs`
- 类型　`InstanceType<typeof SlantedTabs>['$props']`
- Props　`fill?: boolean`、`state?: SlantedTabsState`、`size?: "default" | "small" | "auto"`、`options?: SlantedTabOption[]`、`activeKey?: SlantedTabKey`、`flush?: boolean`、`preserveDisabledActive?: boolean`、`keyboard?: boolean`
- Emits　`change(key: SlantedTabKey)`、`update:activeKey(key: SlantedTabKey)`
- Slots　`tab`、`tab-extra`、`default`、`loading`、`error`、`empty`
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiGroup/components/LinkedSpecs.vue L3](../../../../modules/authentication-manager-ui/views/application-center/ApiGroup/components/LinkedSpecs.vue#L3)（模块）

```ts
import { SlantedTabs } from '@jetlinks-web-core/components'
```

```vue
<SlantedTabs :fill="fill"><slot /></SlantedTabs>
```
