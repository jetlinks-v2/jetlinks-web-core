<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/BadgeStatus 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-badgestatus"></a>
## BadgeStatus

把状态码按 statusNames 映射为徽点和文本。纯语义色用 StatusTag，枚举的 text 和 value 分开传。

- 基础组件 · 保留 · [源码和类型](Badge.vue) · 全局 `JBadgeStatus`
- 类型　`InstanceType<typeof BadgeStatus>['$props']`
- Props　`status?: string | number`、`statusNames?: Record<string, any>`、`text?: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiApplication/index.vue L46](../../../../../modules/authentication-manager-ui/views/application-center/ApiApplication/index.vue#L46)（模块）

```ts
import { BadgeStatus } from '@jetlinks-web-core/components'
```

```vue
<BadgeStatus :status="state.value" :status-names="colors" :text="state.text" />
```
