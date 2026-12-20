<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# IconBadge 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-iconbadge"></a>
## IconBadge

呈现带底色的图标或图片标识。纯字体图标用 AIcon。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `IconBadge`
- 类型　`InstanceType<typeof IconBadge>['$props']`
- Props　`image?: string | null`、`text?: string | null`、`icon?: string | null`、`alt?: string`、`size?: number`、`innerSize?: number`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/list/components/IotDeviceAssetTable.vue L34](../../../../modules/device-manager-ui/views/device/list/components/IotDeviceAssetTable.vue#L34)（模块）

```ts
import { IconBadge } from '@jetlinks-web-core/components'
```

```vue
<IconBadge :icon="icon" />
```
