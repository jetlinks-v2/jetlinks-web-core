<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/Ellipsis 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-ellipsis"></a>
## Ellipsis

按行截断长文本并提供完整提示。必须全部可读的正文用普通排版，宽度自适应字号用 AutoFitText。

- 基础组件 · 保留 · [源码和类型](Ellipsis.vue) · 全局 `JEllipsis`
- 类型　`InstanceType<typeof Ellipsis>['$props']`
- Props　`tooltip?: boolean | Record<string, any>`、`expandTrigger?: string`、`lineClamp?: string | number`
- Emits　—
- Slots　`default`、`tooltip`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/application-center/ProjectApplication/components/ApplicationCard.vue L20](../../../../../modules/authentication-manager-ui/views/application-center/ProjectApplication/components/ApplicationCard.vue#L20)（模块）

```ts
import { Ellipsis } from '@jetlinks-web-core/components'
```

```vue
<Ellipsis :tooltip="tooltip"><slot /></Ellipsis>
```
