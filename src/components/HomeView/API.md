<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# HomeView 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-homeview"></a>
## HomeView

切换设备、运维等首页视图。通用分段切换用 SwitchGroup。

- 通用业务组件 · 待下沉 · [源码和类型](index.vue) · 全局 —
- 类型　`InstanceType<typeof HomeView>['$props']`
- Props　`value?: string`
- Emits　`change`、`update:value`
- Slots　—
- Expose　—
- 使用注意　首页维护方确认已保存视图键后迁移。未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/home/components/InitHome/index.vue L6](../../../../modules/device-manager-ui/views/home/components/InitHome/index.vue#L6)（模块）

```ts
import HomeView from '@jetlinks-web-core/components/HomeView/index.vue'
```

```vue
<HomeView :value="value" />
```
