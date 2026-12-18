<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SelectAMap 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-selectamap"></a>
## SelectAMap

在地图上选择经纬度。只展示地图用 AMapComponent。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `SelectAMap`
- 类型　`InstanceType<typeof SelectAMap>['$props']`
- Props　`point?: string`
- Emits　`change(data: string)`、`update:point(data: string)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/Instance/Detail/Function/components/Simple.vue L80](../../../../modules/device-manager-ui/views/device/Instance/Detail/Function/components/Simple.vue#L80)（模块）

```ts
import { SelectAMap } from '@jetlinks-web-core/components'
```

```vue
<SelectAMap v-model:point="point" />
```
