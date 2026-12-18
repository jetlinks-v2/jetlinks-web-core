<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# RemoteComponent 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-remotecomponent"></a>
## RemoteComponent

按远程模块名、组件名与超时动态加载。同一运行时插槽扩展用 RegistryComponent。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `RemoteComponent`
- 类型　`InstanceType<typeof RemoteComponent>['$props']`
- Props　`remoteName: string`、`componentName: string`、`remotePath?: string`、`componentProps?: Record<string, any>`、`componentEvents?: Record<string, (...args: any[]) => void>`、`timeout?: number`
- Emits　—
- Slots　`loading`、`empty`
- Expose　—
- 使用注意　涉及异步扩展。
- 引用　[modules/device-manager-ui/views/device/metrics/ObjectMetrics.vue L2](../../../../modules/device-manager-ui/views/device/metrics/ObjectMetrics.vue#L2)（模块）

```ts
import { RemoteComponent } from '@jetlinks-web-core/components'
```

```vue
<RemoteComponent :remote-name="remoteName" :component-name="componentName" :component-props="input" />
```
