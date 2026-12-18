<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Captcha 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-captcha"></a>
## Captcha

承载拼图、点选等图形验证。挑战凭证用 AltchaCaptcha 和 useCaptchaVerify。

- 通用业务组件 · 保留 · [源码和类型](Captcha.vue) · 全局 `Captcha`
- 类型　`InstanceType<typeof Captcha>['$props']`
- Props　`config?: Record<string, any>`、`open?: boolean`、`showDialog?: boolean`
- Emits　`close`、`error`、`success`、`fail`、`imageWidth`、`update:open`
- Slots　—
- Expose　—
- 使用注意　涉及请求/订阅、异步扩展。
- 引用　[modules/visualization-manager-ui/deployment/player/bootstrap.ts L12](../../../../modules/visualization-manager-ui/deployment/player/bootstrap.ts#L12)（模块）

```ts
import { Captcha } from '@jetlinks-web-core/components'
```

```vue
<Captcha :config="config" />
```
