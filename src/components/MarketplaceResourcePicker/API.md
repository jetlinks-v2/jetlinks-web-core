<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# MarketplaceResourcePicker 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-marketplaceresourcepicker"></a>
## MarketplaceResourcePicker

按分类、标签、资源版本选择市场资源。普通卡片选择用 CardSelect。

- 通用业务组件 · 拆分 · [源码和类型](MarketplaceResourcePicker.vue) · 全局 —
- 类型　`InstanceType<typeof MarketplaceResourcePicker>['$props']`
- Props　`typeOptions: ResourceTypeOption[]`、`showTypeTabs?: boolean`、`defaultType?: string`、`fetchTagClassifiers?: TagClassifiersFetcher`、`fetchResources?: MarketplaceResourceFetcher`、`labels?: MarketplaceResourcePickerLabels`、`defaultKeyword?: string`、`selectionMode?: SelectionMode`、`modelValue?: string | string[] | null`、`pageSize?: number`、`pageSizeOptions?: string[]`、`showPagination?: boolean`、`enabledLabel?: string`、`disabledLabel?: string`、`enableVersionSelect?: boolean`、`version?: string | null`、`fetchVersions?: FetchCapabilityVersions`、`panelHeight?: string`
- Emits　`change(record: any)`、`update:modelValue(v: string | string[] | null | undefined)`、`update:version(v: string | undefined)`、`card-click(record: any)`
- Slots　`toolbar-extra`、`card`
- Expose　`refresh`
- 使用注意　默认调用市场服务，可传入查询函数，切换时丢弃过期响应。涉及请求/订阅、计时。
- 引用　[modules/device-manager-ui/views/link/plugin/components/MarketplacePluginInstallModal.vue L20](../../../../modules/device-manager-ui/views/link/plugin/components/MarketplacePluginInstallModal.vue#L20)（模块）

```ts
import { MarketplaceResourcePicker } from '@jetlinks-web-core/components/MarketplaceResourcePicker'
```

```vue
<MarketplaceResourcePicker :typeOptions="typeOptions" />
```

<a id="ui-marketplacepickerresourcecard"></a>
## MarketplacePickerResourceCard

呈现选择器中的资源、版本与发布说明。统一筛选和查询用 MarketplaceResourcePicker。

- 通用业务组件 · 拆分 · [源码和类型](PickerResourceCard.vue) · 全局 —
- 类型　`InstanceType<typeof MarketplacePickerResourceCard>['$props']`
- Props　`record: any`、`selectable?: boolean`、`selected?: boolean`、`enabledLabel?: string`、`disabledLabel?: string`、`showVersionSelect?: boolean`、`version?: string | null`、`versionOptions?: CapabilityVersionOption[]`、`versionsLoading?: boolean`、`versionLabel?: string`、`versionPlaceholder?: string`、`viewReleaseNotes?: string`、`releaseNotesTitle?: string`、`viewDocument?: string`、`resourceDocumentTitle?: string`、`versionSummaryLabel?: string`
- Emits　`click()`、`update:version(v: string | undefined)`
- Slots　`actions`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/MarketplaceResourcePicker/MarketplaceResourcePicker.vue L176](MarketplaceResourcePicker.vue#L176)（组件内部组合）

```ts
import { MarketplacePickerResourceCard } from '@jetlinks-web-core/components/MarketplaceResourcePicker'
```

```vue
<MarketplacePickerResourceCard :record="record" />
```

<a id="ui-marketplacetagfilterchip"></a>
## MarketplaceTagFilterChip

切换资源市场标签筛选。通用带计数标签用 ChipGroup。

- 通用业务组件 · 保留 · [源码和类型](TagFilterChip.vue) · 全局 —
- 类型　`InstanceType<typeof MarketplaceTagFilterChip>['$props']`
- Props　`tag: TagChipItem`、`selected: boolean`
- Emits　`toggle()`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[jetlinks-web-core/src/components/MarketplaceResourcePicker/MarketplaceResourcePicker.vue L88](MarketplaceResourcePicker.vue#L88)（组件内部组合）

```ts
import { MarketplaceTagFilterChip } from '@jetlinks-web-core/components/MarketplaceResourcePicker'
```

```vue
<MarketplaceTagFilterChip :tag="tag" :selected="selected" />
```
