<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Image 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-image"></a>
## Image

展示带加载和失败处理的图片。可提交头像用 ImageUpload。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `Image`
- 类型　`InstanceType<typeof Image>['$props']`
- Props　`preview?: boolean`、`alt?: string`、`wrapperStyle?: CSSProperties`、`previewMask?: false | (() => any)`、`placeholder?: any`、`prefixCls?: string`、`onClick?: MouseEventHandler`、`height?: number`、`rootClassName?: string`、`onError?: OnErrorEventHandlerNonNull`、`width?: number`、`wrapperClassName?: string`、`src?: string`、`previewPrefixCls?: string`、`fallback?: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/system/Apply/index.vue L67](../../../../modules/authentication-manager-ui/views/system/Apply/index.vue#L67)（模块）

```ts
import { Image } from '@jetlinks-web-core/components'
```

```vue
<Image :src="url" :alt="label" />
```
