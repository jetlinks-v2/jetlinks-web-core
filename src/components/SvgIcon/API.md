<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# SvgIcon 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-svgicon"></a>
## SvgIcon

从构建时收集的 SVG 中按 type 渲染图形。字体图标用 AIcon。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `SvgIcon`
- 类型　`InstanceType<typeof SvgIcon>['$props']`
- Props　`type: string`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　模块仅贡献 icons 目录的资源，不加载模块实现。未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/views/system/Basis/components/BasisSection.vue L4](../../../../modules/authentication-manager-ui/views/system/Basis/components/BasisSection.vue#L4)（模块）

```ts
import { SvgIcon } from '@jetlinks-web-core/components'
```

```vue
<SvgIcon :type="type" />
```
