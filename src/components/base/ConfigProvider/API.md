<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/ConfigProvider 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-configprovider"></a>
## ConfigProvider

向当前应用注入语言、图标、分页与空态配置。局部页面通过 props 覆盖，勿重复安装应用插件。

- 基础组件 · 保留 · [源码和类型](index.tsx) · 全局 `JConfigProvider`
- 类型　`InstanceType<typeof ConfigProvider>['$props']`
- Props　`input?: { autocomplete?: string | undefined; }`、`select?: { showSearch?: boolean | undefined; }`、`theme?: ThemeConfig`、`locale?: Locale`、`virtual?: boolean`、`direction?: "ltr" | "rtl"`、`dropdownMatchSelectWidth?: number | boolean`、`csp?: CSPConfig`、`autoInsertSpaceInButton?: boolean`、`pageHeader?: { ghost?: boolean | undefined; }`、`componentDisabled?: boolean`、`space?: { size?: number | SizeType; }`、`form?: { validateMessages?: ValidateMessages | undefined; requiredMark?: RequiredMark | undefined; colon?: boolean | undefined; }`、`pagination?: { showSizeChanger?: boolean | undefined; }`、`wave?: { disabled?: boolean | undefined; }`、`prefixCls?: string`、`getPopupContainer?: ((triggerNode?: HTMLElement | undefined) => HTMLElement)`、`IconConfig?: { scriptUrl: string; }`、`MapConfig?: MapConfigType`、`SearchConfig?: SearchConfigType`、`TableConfig?: TableConfigType`、`PermissionButtonConfig?: PermissionButtonConfigType`、`FullPageConfig?: FullPageConfigType`、`componentsLocale?: Record<string, unknown>`、`iconPrefixCls?: string`、`getTargetContainer?: (() => HTMLElement | Window)`、`getPrefixCls?: ((suffixCls?: string | undefined, customizePrefixCls?: string | undefined) => string)`、`renderEmpty?: ((componentName?: string | undefined) => VueNode)`、`transformCellText?: ((tableProps: TransformCellTextProps) => any)`、`componentSize?: SizeType`
- Emits　—
- Slots　`renderEmpty`、`default`
- Expose　—
- 使用注意　与宿主和播放器共享注入键，各 Vue 应用独立提供。涉及注入。
- 引用　[jetlinks-web-core/src/App.vue L2](../../../App.vue#L2)（宿主）

```ts
import { ConfigProvider } from '@jetlinks-web-core/components'
```

```vue
<ConfigProvider :components-locale="locale"><slot /></ConfigProvider>
```
