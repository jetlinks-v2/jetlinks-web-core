<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Echarts 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-echarts"></a>
## Echarts

按 option 管理图表渲染、尺寸和销毁。无需图形的数字用 MetricCards。

- 基础组件 · 保留 · [源码和类型](Echarts.vue) · 全局 `JEcharts`
- 类型　`InstanceType<typeof Echarts>['$props']`
- Props　`option?: ECBasicOption`、`dataOption?: ECBasicOption`、`library?: EChartsExtensionInstaller | EChartsExtension | (EChartsExtensionInstaller | EChartsExtension)[]`、`deferOffscreen?: boolean`、`events?: Readonly<Record<string, (params: unknown) => void>>`、`renderer?: EchartsRenderer`、`layoutProfile?: EchartsLayoutProfile`
- Emits　`error(error: unknown, stage: EchartsRenderErrorStage)`、`ready(instance: EChartsType)`、`dispose(instance: EChartsType)`
- Slots　—
- Expose　`getDataURL`
- 使用注意　模板名 JEcharts。按需注册 library，处理 error 与 dispose。涉及DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/project/Overview/private/PrivateOverviewWidget.vue L29](../../../../modules/authentication-manager-ui/views/project/Overview/private/PrivateOverviewWidget.vue#L29)（模块）

```ts
import { Echarts } from '@jetlinks-web-core/components'
```

```vue
<Echarts :option="option" @error="showError" />
```
