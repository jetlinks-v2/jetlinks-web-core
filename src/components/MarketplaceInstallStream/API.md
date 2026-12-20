<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MarketplaceInstallStream 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-marketplaceinstallstream"></a>
## MarketplaceInstallStream

显示市场资源安装步骤与输出。普通日志用 LogViewer。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `MarketplaceInstallStream`
- 类型　`InstanceType<typeof MarketplaceInstallStream>['$props']`
- Props　`rows?: MarketplaceInstallStreamRow[]`、`finished?: boolean`、`maxHeight?: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ai-ui/components/scene-package-install/ScenePackageInstallProgress.vue L12](../../../../modules/jetlinks-ai-ui/components/scene-package-install/ScenePackageInstallProgress.vue#L12)（模块）

```ts
import { MarketplaceInstallStream } from '@jetlinks-web-core/components'
```

```vue
<MarketplaceInstallStream :rows="rows" />
```
