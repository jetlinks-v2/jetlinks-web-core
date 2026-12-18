<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# ObjectPage 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-objectbusinessprofiles"></a>
## ObjectBusinessProfiles

按对象加载可用的业务档案与应用。单页面挂载用 ObjectPageHost。

- 通用业务组件 · 保留 · [源码和类型](ObjectBusinessProfiles.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectBusinessProfiles>['$props']`
- Props　`object: ObjectReference`、`source?: ObjectBusinessProfileSource`、`appearance?: "card" | "sections"`
- Emits　`open(object: ObjectReference)`、`dirty-change(dirty: boolean)`
- Slots　`applications`
- Expose　`refresh`、`beforeLeave`
- 使用注意　涉及请求/订阅、DOM/监听。
- 引用　[modules/jetlinks-space-ui/views/space/AreaManagement/components/AreaStructureTab.vue L76](../../../../modules/jetlinks-space-ui/views/space/AreaManagement/components/AreaStructureTab.vue#L76)（模块）

```ts
import { ObjectBusinessProfiles } from '@jetlinks-web-core/components/ObjectPage'
```

```vue
<ObjectBusinessProfiles :object="object" />
```

<a id="ui-objectpagehost"></a>
## ObjectPageHost

挂载注册的对象页面并协调保存、离开。普通摘要用 ObjectOverview。

- 通用业务组件 · 保留 · [源码和类型](ObjectPageHost.vue) · 全局 —
- 类型　`InstanceType<typeof ObjectPageHost>['$props']`
- Props　`pageRef: string`、`object: ObjectReference`、`businessTypeId?: string`、`parameters?: Record<string, unknown>`、`active?: boolean`、`preview?: boolean`、`profile?: ObjectBusinessProfilePageContext`、`showHeaderItems?: boolean`
- Emits　`open(object: ObjectReference)`、`dirty-change(dirty: boolean)`、`fallback()`
- Slots　—
- Expose　`beforeLeave`、`refresh`、`context`、`headerItems`、`save`、`restore`、`saving`、`hasProfileActions`
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue L70](../../../../modules/jetlinks-ontology-ui/views/objects/browse/ResourceOverview.vue#L70)（模块）

```ts
import { ObjectPageHost } from '@jetlinks-web-core/components/ObjectPage'
```

```vue
<ObjectPageHost :pageRef="pageRef" :object="object" />
```
