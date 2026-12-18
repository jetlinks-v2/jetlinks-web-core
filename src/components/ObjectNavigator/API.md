<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ObjectNavigator 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-objectnavigator"></a>
## ObjectNavigator

按对象类型与授权来源浏览、定位和选择对象。本地节点树用 NavigationTree。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `ObjectNavigator`
- 类型　`InstanceType<typeof ObjectNavigator>['$props']`
- Props　`type: string`、`value?: ObjectReference`、`source?: ObjectNavigatorSource`、`context?: CapabilityContext`
- Emits　`select(value: ObjectReference)`、`resolve(value: ObjectNavigatorResolution)`
- Slots　`actions`、`after-search`、`row`
- Expose　—
- 使用注意　涉及请求/订阅。
- 引用　[modules/rule-engine-manager-ui/components/Metric/workspace/ObjectMetricNavigator.vue L27](../../../../modules/rule-engine-manager-ui/components/Metric/workspace/ObjectMetricNavigator.vue#L27)（模块）

```ts
import { ObjectNavigator } from '@jetlinks-web-core/components'
```

```vue
<ObjectNavigator :type="type" />
```

<a id="ui-objectnavigatorcontent"></a>
## ObjectNavigatorContent

渲染已创建的对象导航状态。没有已有状态时用 ObjectNavigator。

- 通用业务组件 · 保留 · [源码和类型](ObjectNavigatorContent.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectNavigatorContent>['$props']`
- Props　`state: { keyword: Ref<string, string>; text: ComputedRef<string>; field: ComputedRef<"id" | "name">; revision: Ref<number, number>; treeMode: ComputedRef<boolean>; ... 13 more ...; ready: () => Promise<...>; }`、`value?: ObjectReference`、`type: string`
- Emits　`select(value: ObjectReference)`
- Slots　`row`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/ObjectNavigator/index.vue L24](index.vue#L24)（组件内部组合）

```ts
import { ObjectNavigatorContent } from '@jetlinks-web-core/components'
```

```vue
<ObjectNavigatorContent :state="state" :type="type" />
```
