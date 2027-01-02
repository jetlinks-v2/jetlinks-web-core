<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# PlatformSettings 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-platformaddresssection"></a>
## PlatformAddressSection

配置平台访问地址。完整配置用 PlatformSettingsEditor。

- 通用业务组件 · 保留 · [源码和类型](PlatformAddressSection.vue) · 全局 —
- 类型　`InstanceType<typeof PlatformAddressSection>['$props']`
- Props　`disabled?: boolean`、`busy?: boolean`、`submit: PlatformSettingsSubmit`、`mode: PlatformSettingsMode`、`hidden?: readonly string[]`、`model: PlatformSettingsModel`、`saved: PlatformSettingsModel`、`errors?: Partial<Record<keyof PlatformSettingsModel, string>>`
- Emits　`change(patch: Partial<PlatformSettingsModel>)`
- Slots　—
- Expose　—
- 使用注意　涉及交互回调。
- 引用　[jetlinks-web-core/src/components/PlatformSettings/PlatformSettingsLayout.vue L10](PlatformSettingsLayout.vue#L10)（组件内部组合）

```ts
import { PlatformAddressSection } from '@jetlinks-web-core/components'
```

```vue
<PlatformAddressSection :submit="submit" :mode="mode" :model="model" :saved="saved" />
```

<a id="ui-platformappearancepreview"></a>
## PlatformAppearancePreview

预览平台外观资源。正式修改用 PlatformAppearanceSection。

- 通用业务组件 · 保留 · [源码和类型](PlatformAppearancePreview.vue) · 全局 —
- 类型　`InstanceType<typeof PlatformAppearancePreview>['$props']`
- Props　`model: PlatformSettingsModel`、`assets: PlatformSettingsAssets`、`hidden: readonly string[]`、`active?: string`
- Emits　`locate(key: keyof PlatformSettingsModel)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/PlatformSettings/PlatformAppearanceSection.vue L28](PlatformAppearanceSection.vue#L28)（组件内部组合）

```ts
import { PlatformAppearancePreview } from '@jetlinks-web-core/components'
```

```vue
<PlatformAppearancePreview :model="model" :assets="assets" :hidden="hidden" />
```

<a id="ui-platformappearancesection"></a>
## PlatformAppearanceSection

编辑平台外观和品牌资源。只读预览用 PlatformAppearancePreview。基础配置详情只向有查看权限的当前页面提供可见的平台名称和品牌图片字段说明，不传入表单值、上传地址或地图密钥。

- 通用业务组件 · 保留 · [源码和类型](PlatformAppearanceSection.vue) · 全局 —
- 类型　`InstanceType<typeof PlatformAppearanceSection>['$props']`
- Props　`disabled?: boolean`、`busy?: boolean`、`submit: PlatformSettingsSubmit`、`mode: PlatformSettingsMode`、`hidden?: readonly string[]`、`model: PlatformSettingsModel`、`saved: PlatformSettingsModel`、`errors?: Partial<Record<keyof PlatformSettingsModel, string>>`、`assets: PlatformSettingsAssets`
- Emits　`change(patch: Partial<PlatformSettingsModel>)`、`uploading(key: string, busy: boolean)`
- Slots　—
- Expose　—
- 使用注意　涉及交互回调。
- 引用　[jetlinks-web-core/src/components/PlatformSettings/PlatformSettingsLayout.vue L7](PlatformSettingsLayout.vue#L7)（组件内部组合）

```ts
import { PlatformAppearanceSection } from '@jetlinks-web-core/components'
```

```vue
<PlatformAppearanceSection :submit="submit" :mode="mode" :model="model" :saved="saved" :assets="assets" />
```

<a id="ui-platformmapsection"></a>
## PlatformMapSection

编辑平台地图配置。选点用 SelectAMap。

- 通用业务组件 · 保留 · [源码和类型](PlatformMapSection.vue) · 全局 —
- 类型　`InstanceType<typeof PlatformMapSection>['$props']`
- Props　`disabled?: boolean`、`busy?: boolean`、`submit: PlatformSettingsSubmit`、`mode: PlatformSettingsMode`、`hidden?: readonly string[]`、`model: PlatformSettingsModel`、`saved: PlatformSettingsModel`、`errors?: Partial<Record<keyof PlatformSettingsModel, string>>`
- Emits　`change(patch: Partial<PlatformSettingsModel>)`
- Slots　—
- Expose　—
- 使用注意　涉及交互回调。
- 引用　[jetlinks-web-core/src/components/PlatformSettings/PlatformSettingsLayout.vue L8](PlatformSettingsLayout.vue#L8)（组件内部组合）

```ts
import { PlatformMapSection } from '@jetlinks-web-core/components'
```

```vue
<PlatformMapSection :submit="submit" :mode="mode" :model="model" :saved="saved" />
```

<a id="ui-platformsettingseditor"></a>
## PlatformSettingsEditor

装配平台设置并提交。已有设置状态只需布局用 PlatformSettingsLayout。

- 通用业务组件 · 保留 · [源码和类型](PlatformSettingsEditor.vue) · 全局 —
- 类型　`InstanceType<typeof PlatformSettingsEditor>['$props']`
- Props　`mode?: PlatformSettingsMode`、`save?: ((scopes: PlatformSettingsScope[]) => Promise<{ success: boolean; }>)`
- Emits　—
- Slots　—
- Expose　`submit`
- 使用注意　涉及请求/订阅、共享状态、DOM/监听、下载/上传、异步扩展、交互回调。
- 引用　[modules/authentication-manager-ui/views/system/Basis/Form.vue L2](../../../../modules/authentication-manager-ui/views/system/Basis/Form.vue#L2)（模块）

```ts
import { PlatformSettingsEditor } from '@jetlinks-web-core/components'
```

```vue
<PlatformSettingsEditor :save="save" />
```

<a id="ui-platformsettingslayout"></a>
## PlatformSettingsLayout

组合设置分区、错误和提交区。普通配置页用 SectionCard。

- 通用业务组件 · 保留 · [源码和类型](PlatformSettingsLayout.vue) · 全局 —
- 类型　`InstanceType<typeof PlatformSettingsLayout>['$props']`
- Props　`disabled?: boolean`、`busy?: boolean`、`loading?: boolean`、`error?: string`、`submit: PlatformSettingsSubmit`、`mode: PlatformSettingsMode`、`warning?: string`、`hidden?: readonly string[]`、`model: PlatformSettingsModel`、`saved: PlatformSettingsModel`、`errors?: Partial<Record<keyof PlatformSettingsModel, string>>`、`assets: PlatformSettingsAssets`
- Emits　`change(patch: Partial<PlatformSettingsModel>)`、`reload()`、`uploading(key: string, busy: boolean)`
- Slots　`default`
- Expose　—
- 使用注意　涉及交互回调。
- 引用　[jetlinks-web-core/src/components/PlatformSettings/PlatformSettingsEditor.vue L2](PlatformSettingsEditor.vue#L2)（组件内部组合）

```ts
import { PlatformSettingsLayout } from '@jetlinks-web-core/components'
```

```vue
<PlatformSettingsLayout :submit="submit" :mode="mode" :model="model" :saved="saved" :assets="assets"><slot /></PlatformSettingsLayout>
```
