<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# AMapComponent 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-amapcomponent"></a>
## AMapComponent

初始化高德地图并承载图层和错误引导。单点表单用 SelectAMap。

- 通用业务组件 · 保留 · [源码和类型](AMap.vue) · 全局 `AMapComponent`
- 类型　`InstanceType<typeof AMapComponent>['$props']`
- Props　`AMapUI?: string | boolean`、`class?: string`、`center?: unknown[]`、`style?: CSSProperties`
- Emits　`init`
- Slots　`default`、`error-guide`
- Expose　`setBounds`
- 使用注意　依赖运行配置及地图 SDK。涉及共享状态、DOM/监听、计时。
- 引用　[modules/device-manager-ui/views/device/DashBoard/components/Amap.vue L6](../../../../modules/device-manager-ui/views/device/DashBoard/components/Amap.vue#L6)（模块）

```ts
import { AMapComponent } from '@jetlinks-web-core/components'
```

```vue
<AMapComponent :AMapUI="AMapUI"><slot /></AMapComponent>
```

<a id="ui-pathsimplifier"></a>
## PathSimplifier

播放高德路线并控制轨迹导航。单位置用 SelectAMap。

- 通用业务组件 · 保留 · [源码和类型](PathSimplifier.vue) · 全局 `PathSimplifier`
- 类型　`InstanceType<typeof PathSimplifier>['$props']`
- Props　`visible?: boolean`、`reEventWhenUpdate?: boolean`、`onInit?: ((...args: any[]) => any)`、`zIndex?: number`、`extraOptions?: Record<string, any>`、`pathData?: PathDataItemType[]`
- Emits　—
- Slots　—
- Expose　`start`、`stop`、`pause`、`resume`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/device-manager-ui/views/device/Instance/Detail/Running/Property/Detail/PropertyAMap.vue L16](../../../../modules/device-manager-ui/views/device/Instance/Detail/Running/Property/Detail/PropertyAMap.vue#L16)（模块）

```ts
import { PathSimplifier } from '@jetlinks-web-core/components'
```

```vue
<PathSimplifier :visible="visible" />
```

<a id="ui-districtsearch"></a>
## DistrictSearch

按行政区编码加载高德地理边界。自有空间数据用 GeoJson。

- 通用业务组件 · 保留 · [源码和类型](DistrictSearch.vue) · 全局 —
- 类型　`InstanceType<typeof DistrictSearch>['$props']`
- Props　`subdistrict?: number`、`extensions?: string`、`level?: string`、`view?: boolean`、`styles?: Record<string, any>`、`adcode?: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/views/resources/Region/MapTool/map.vue L37](../../../../modules/device-manager-ui/views/resources/Region/MapTool/map.vue#L37)（模块）

```ts
import { DistrictSearch } from '@jetlinks-web-core/components/AMapComponent'
```

```vue
<DistrictSearch :subdistrict="subdistrict" />
```

<a id="ui-geojson"></a>
## GeoJson

在地图上展示调用方的 GeoJSON 图层。行政区域查询用 DistrictSearch。

- 通用业务组件 · 保留 · [源码和类型](GeoJson.vue) · 全局 —
- 类型　`InstanceType<typeof GeoJson>['$props']`
- Props　`view?: boolean`、`geo?: Record<string, any>`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/device-manager-ui/views/resources/Region/MapTool/map.vue L45](../../../../modules/device-manager-ui/views/resources/Region/MapTool/map.vue#L45)（模块）

```ts
import { GeoJson } from '@jetlinks-web-core/components/AMapComponent'
```

```vue
<GeoJson :view="view" />
```
