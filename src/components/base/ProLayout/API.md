<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# base/ProLayout 调用契约

[按场景选型](../../README.md) · [调用与迁移风险](../../../../docs/组件治理清单.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-prolayout"></a>
## ProLayout

组合菜单、页签、头部和路由上下文。业务页用 FullPage，禁止自建应用壳。

- 基础组件 · 保留 · [源码和类型](Basic/BasicLayout.tsx) · 全局 `JProLayout`
- 类型　`InstanceType<typeof ProLayout>['$props']`
- Props　`layout?: "side" | "mix" | "top" | "sider"`、`siderWidth?: number`、`title?: string`、`headerHeight?: number`、`collapsedWidth?: number`、`logo?: LogoRender`、`theme?: Theme`、`locale?: WithFalse<FormatMessage>`、`selectedKeys?: WithFalse<string[]>`、`prefixCls?: string`、`mode?: MenuMode`、`loading?: boolean`、`menu?: { locale?: boolean | undefined; defaultOpenAll?: boolean | undefined; }`、`contentWidth?: ContentWidth`、`fixedHeader?: boolean`、`fixSiderbar?: boolean`、`iconfontUrl?: string`、`primaryColor?: string`、`breakpoint?: false | "sm" | "xs" | "md" | "lg" | "xl" | "xxl"`、`openKeys?: WithFalse<string[]>`、`classNames?: Record<string, any>`、`pure?: boolean`、`disableMobile?: boolean`、`isChildrenLayout?: boolean`、`disableContentMargin?: boolean`、`contentStyle?: CSSProperties`、`breadcrumb?: BreadcrumbProps`、`collapsedButtonRender?: WithFalse<(collapsed?: boolean | undefined) => VueNode>`、`breadcrumbRender?: ((opts: { route: Route; params: any; routes: Route[]; paths: string[]; }) => VNodeChild)`、`headerContentRender?: HeaderContentRender`、`headerRender?: HeaderRender`、`headerTitleRender?: WithFalse<(props: any, defaultDom: VueNode) => VueNode>`、`leftContentRender?: LeftContentRender`、`logoStyle?: CSSProperties`、`headerTheme?: Theme`、`menuData?: MenuDataItem[]`、`menuRender?: WithFalse<(props: ProProps, defaultDom: VueNode) => VueNode>`、`menuHeaderRender?: MenuHeaderRender`、`menuItemRender?: MenuItemRender`、`topHeaderMenuRender?: TopHeaderMenuRender`、`subMenuItemRender?: SubMenuItemRender`、`rightContentRender?: RightContentRender`、`matchMenuKeys?: string[]`、`layoutType?: string`、`cardSiderWidth?: number`、`historyRoutes?: { name: string; label: string; }[]`、`historyActive?: string`、`pageFooterStyle?: CSSProperties`、`pageHeaderStyle?: CSSProperties`、`apps?: any[]`、`menuContentRender?: MenuContentRender`、`menuExtraRender?: MenuExtraRender`、`linksRender?: LinksRender`、`menuProps?: Record<string, any>`、`fixed?: boolean`、`onClick?: ((...args: any) => void)`、`colSize?: number`、`hasSiderMenu?: boolean`、`collapsed?: boolean`、`splitMenus?: boolean`、`headerLeftWidth?: number`、`hide?: boolean`
- Emits　`select`、`update:collapsed`、`update:open-keys`、`update:selected-keys`、`update:active-key`、`collapse`、`openKeys`、`menuHeaderClick`、`menuClick`、`backClick`、`historyTabClick`、`historyTabEdit`、`appMenuClick`
- Slots　`default`、`collapsedButtonRender`、`headerContentRender`、`rightContentRender`、`leftContentRender`、`headerRender`、`menuHeaderRender`、`menuExtraRender`、`menuContentRender`、`menuItemRender`、`subMenuItemRender`、`linksRender`、`logoRender`、`historyRender`、`topHeaderMenuRender`、`breadcrumbRender`
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/fire-control-saas-ui/runtime/layout/FireLayout.vue L7](../../../../../modules/fire-control-saas-ui/runtime/layout/FireLayout.vue#L7)（模块）

```ts
import { ProLayout } from '@jetlinks-web-core/components'
```

```vue
<ProLayout v-bind="layout"><slot /></ProLayout>
```

<a id="ui-pagecontainer"></a>
## PageContainer

在 ProLayout 路由上下文内组织标题、面包屑和内容。新页标题用 PageHeader，勿与宿主标题重复。

- 基础组件 · 保留 · [源码和类型](PageContainer/index.tsx) · 全局 `JPageContainer`
- 类型　`InstanceType<typeof PageContainer>['$props']`
- Props　`title?: DefaultPropRender`、`prefixCls?: string`、`loading?: boolean`、`header?: DefaultPropRender`、`fixedHeader?: boolean`、`pure?: boolean`、`contentStyle?: Record<string, any>`、`subTitle?: DefaultPropRender`、`content?: DefaultPropRender`、`extra?: DefaultPropRender`、`extraContent?: DefaultPropRender`、`pageHeaderRender?: PageHeaderRender`、`ghost?: boolean`、`childrenFullHeight?: boolean`、`showBack?: boolean`、`tabList?: (Omit<Partial<ExtractPropTypes<{ tab: VueTypeValidableDef<any>; disabled: { type: BooleanConstructor; }; forceRender: { type: BooleanConstructor; }; ... 6 more ...; id: { ...; }; }>>, "id"> & { ...; })[]`、`tabBarExtraContent?: TabBarExtraContent`、`tabProps?: Record<string, any>`、`affixProps?: AffixProps`、`onBack?: Function`、`tabActiveKey?: string`、`onTabChange?: Function`
- Emits　—
- Slots　`default`、`content`、`extra`、`extraContent`、`subTitle`、`title`
- Expose　—
- 使用注意　涉及注入。
- 引用　[modules/authentication-manager-ui/views/application-center/ApiApplication/index.vue L9](../../../../../modules/authentication-manager-ui/views/application-center/ApiApplication/index.vue#L9)（模块）

```ts
import { PageContainer } from '@jetlinks-web-core/components'
```

```vue
<PageContainer :title="title"><slot /></PageContainer>
```
