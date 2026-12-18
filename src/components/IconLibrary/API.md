<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# IconLibrary 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-iconlibrary"></a>
## IconLibrary

从图标库选择图标。仅展示已有值用 IconValueView。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `IconLibrary`
- 类型　`InstanceType<typeof IconLibrary>['$props']`
- Props　`type?: string`、`size?: "default" | "small"`、`zIndex?: number`、`disabled?: boolean`、`label?: string`、`save?: ((value: string) => boolean | Promise<boolean>)`
- Emits　`change`、`visibleChange`、`update:type`
- Slots　—
- Expose　—
- 使用注意　涉及交互回调。
- 引用　[modules/device-manager-ui/visDashboard/Control/SwitchList/Config.vue L7](../../../../modules/device-manager-ui/visDashboard/Control/SwitchList/Config.vue#L7)（模块）

```ts
import { IconLibrary } from '@jetlinks-web-core/components'
```

```vue
<IconLibrary v-model:type="icon" />
```
