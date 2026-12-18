<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# RegisterComponents 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-registrycomponent"></a>
## RegistryComponent

按 pageCode 与 code 合并本地注册项和插槽。远程模块加载用 RemoteComponent。

- 通用业务组件 · 保留 · [源码和类型](index.ts) · 全局 `RegistryComponent`
- 类型　`InstanceType<typeof RegistryComponent>['$props']`
- Props　`activeKey?: string | number`、`code?: string`、`is?: string | Record<string, any>`、`pageCode?: string`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　依赖路由、注册表和稳定 key，保留扩展顺序。涉及路由、异步扩展。
- 引用　[modules/authentication-manager-ui/views/system/Basis/components/MapSettings.vue L2](../../../../modules/authentication-manager-ui/views/system/Basis/components/MapSettings.vue#L2)（模块）

```ts
import { RegistryComponent } from '@jetlinks-web-core/components'
```

```vue
<RegistryComponent :page-code="pageCode" code="actions"><slot /></RegistryComponent>
```
