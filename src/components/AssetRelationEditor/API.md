<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# AssetRelationEditor 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-assetrelationeditor"></a>
## AssetRelationEditor

在已声明可维护的维度中变更资产绑定。只读归属用 AssetOwnershipCondition。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 —
- 类型　`typeof assetRelationMaintainer`
- Props　`context: ObjectRelationContext`
- Emits　`close()`、`changed(change?: ObjectRelationChange | undefined)`、`busy(value: boolean)`
- Slots　—
- Expose　—
- 使用注意　涉及请求/订阅、异步扩展。
- 引用　[modules/authentication-manager-ui/register.ts L7](../../../../modules/authentication-manager-ui/register.ts#L7)（模块）

```ts
import { assetRelationMaintainer } from '@jetlinks-web-core/components/AssetRelationEditor'
```

```ts
const objectRelationMaintainers = { 'asset:org': assetRelationMaintainer }
```

<a id="ui-relationobjectcandidates"></a>
## RelationObjectCandidates

查询绑定关系允许选择的对象。普通对象浏览用 ObjectNavigator。

- 通用业务组件 · 保留 · [源码和类型](RelationObjectCandidates.vue) · 全局 —
- 类型　`InstanceType<typeof RelationObjectCandidates>['$props']`
- Props　`context: ObjectRelationContext`、`value: string[]`、`options: AssetDimensionOption[]`、`selectedOnly?: boolean`、`reviewValues?: string[]`、`focusValue?: string`
- Emits　`update:value(ids: string[])`、`options-change(options: AssetDimensionOption[])`、`options-visible(ids: string[])`、`view-change()`
- Slots　`option-extra`
- Expose　—
- 使用注意　涉及请求/订阅。
- 引用　[modules/jetlinks-space-ui/views/space/AreaManagement/components/relations/SpaceDeviceEditor.vue L40](../../../../modules/jetlinks-space-ui/views/space/AreaManagement/components/relations/SpaceDeviceEditor.vue#L40)（模块）

```ts
import RelationObjectCandidates from '@jetlinks-web-core/components/AssetRelationEditor/RelationObjectCandidates.vue'
```

```vue
<RelationObjectCandidates :context="context" :value="value" :options="options" />
```
