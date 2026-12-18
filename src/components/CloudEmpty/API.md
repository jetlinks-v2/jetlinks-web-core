<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# CloudEmpty 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-cloudempty"></a>
## CloudEmpty

显示列表空态，已搜索时隐藏新增入口。请求中用 a-spin，失败用 a-alert。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `CloudEmpty`
- 类型　`InstanceType<typeof CloudEmpty>['$props']`
- Props　`type?: CloudEmptyType`、`search?: EmptyCreateSearch`、`description?: string`、`style?: StyleValue`、`imageStyle?: Record<string, string | number>`、`heading?: string`、`searchName?: string`
- Emits　—
- Slots　`description`、`default`
- Expose　—
- 使用注意　search 只接收用户已生效条件，空态操作复用原权限入口。未检测到内置请求、存储或订阅。
- 引用　[modules/authentication-manager-ui/components/DocumentCenter/index.vue L20](../../../../modules/authentication-manager-ui/components/DocumentCenter/index.vue#L20)（模块）

```ts
import { CloudEmpty } from '@jetlinks-web-core/components'
```

```vue
<CloudEmpty :search="submitted" :search-name="objectName"><slot name="create" /></CloudEmpty>
```
