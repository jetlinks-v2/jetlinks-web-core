<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# AltchaCaptcha 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-altchacaptcha"></a>
## AltchaCaptcha

在打开的验证会话中执行挑战和预验证。传统图形校验用 Captcha。

- 通用业务组件 · 重构 · [源码和类型](index.vue) · 全局 `AltchaCaptcha`
- 类型　`InstanceType<typeof AltchaCaptcha>['$props']`
- Props　`config: AltchaCaptchaConfig`、`contextToken?: string`、`verifyKey?: string`、`open: boolean`
- Emits　`success(proof: AltchaCaptchaProof)`、`fail(error: Error)`、`expired()`、`ready()`
- Slots　—
- Expose　—
- 使用注意　包含 Worker、请求取消和过期隔离，成功 proof 由宿主提交。涉及请求/订阅、DOM/监听。
- 引用　[modules/visualization-manager-ui/deployment/player/bootstrap.ts L13](../../../../modules/visualization-manager-ui/deployment/player/bootstrap.ts#L13)（模块）

```ts
import { AltchaCaptcha } from '@jetlinks-web-core/components'
```

```vue
<AltchaCaptcha :config="config" :open="open" />
```
