import type { Component } from 'vue'
import type { AgentPagePointDeclaration } from './agent-page-point'
import type { RouteMeta, RouteRecordRaw } from 'vue-router'
import type { ContentPanelOverrides } from './content-panel'
import type { AgentConversationProviderManifest } from '../layout/components/AiChat/agentConversationContracts'
import type { AssetDimensionFilter } from '../components/AssetOwnershipCondition/types'
import type { AssetRelationBinding } from '../utils/asset-relation-binding'
import type { ObjectRelationMaintainer } from './object-relation'
import type { ObjectCatalogEntry } from '../api/relation-objects'
import type { ModuleResourceRecord } from './module-resource'
export type { ModuleResource, ModuleResourceRecord, ModuleResourceType, KnownModuleResourceType, GetResourceType, RegisterOptions } from './module-resource'

declare module './module-resource' {
 interface ModuleResource {
  /** 目录提供方负责来源说明、授权读取及导航；宿主仅按 providerId 选择。 */
  catalogFieldHelp?: ModuleResourceRecord<Component<{ entry: ObjectCatalogEntry }>>
  agentConversationProviders?: AgentConversationProviderManifest
  assetDimensionFilters?: ModuleResourceRecord<AssetDimensionFilter>
  assetRelationBindings?: ModuleResourceRecord<AssetRelationBinding[]>
  objectRelationMaintainers?: ModuleResourceRecord<ObjectRelationMaintainer>
 }
}

export type ModuleRouteOverride = RouteRecordRaw & {
  description?: string
}

export type ModuleAsyncRoutesMap = Record<string, Component | (() => Promise<unknown>)>

export type ModuleConfig = {
  hideHeaderRight?: boolean
  [key: string]: unknown
}

export interface ModuleDefinition {
  /** 声明模块的 AI 页面功能点，由宿主增量同步；调用时读取当前语言文案。 */
  getAgentPagePoints?: () => AgentPagePointDeclaration[]
  priority?: number
  filter?: boolean
  register?: () => void
  initPage?: () => unknown
  getConfig?: () => ModuleConfig | undefined
  getAsyncRoutesMap?: () => ModuleAsyncRoutesMap
  getExtraRoutesMap?: () => Record<string, unknown>
  getCoreRouteOverrides?: () => ModuleRouteOverride[]
  getMenuFilters?: () => MenuFilterDefinition[]
  getFilterRoutes?: () => RouteRecordRaw[]
  getRegisterComponents?: () => RegistryAction[]
  /**
   * 声明本模块哪些页面由布局壳层套统一 `ContentPanel`、哪些不套。
   *
   * 键为路由 `name`（菜单配的 `code`）或路由 `path`；返回的清单在项目布局下决定
   * 壳层是否包裹面板。代码侧声明，改完随代码生效，不需要重新初始化菜单。
   */
  getContentPanelOverrides?: () => ContentPanelOverrides
  /**
   * 声明本模块为业务应用提供的外壳（自带 DOM 布局与全局样式）。
   *
   * 绑定关系完全写在模块代码里，不依赖应用模板、`configuration` 或管理界面字段。
   * 命中后宿主在 `application` 运行态挂载该组件；未命中时回落默认 `ApplicationLayoutPage`。
   */
  getApplicationShell?: () => ApplicationShellDeclaration | undefined
  /**
   * 声明本模块向项目工作台与独立应用顶栏暴露的静态展示元数据。
   *
   * 仅承载纯展示元信息（固定 `appId`、三语键、图标、语义色与排序），
   * 是否展示由后端授权菜单决定；核心包不静态导入任何业务模块。
   */
  getSubscribedAppMeta?: () => SubscribedAppMeta | SubscribedAppMeta[] | undefined
}

export type SubscribedAppAccent = 'danger' | 'info' | 'warning' | 'success' | 'primary'

export interface SubscribedAppIconSvg {
  viewBox?: string
  paths?: string[]
  rects?: Array<{ x: number; y: number; width: number; height: number; rx?: number }>
  circles?: Array<{ cx: number; cy: number; r: number }>
}

export interface SubscribedAppMeta {
  /** 固定唯一应用标识（非随机，与菜单 owner='app' 节点的 appId 严格一致）。 */
  appId: string
  /** 三语名称翻译键。 */
  nameKey: string
  /** 三语简短定位翻译键（用于悬停 Tooltip 与单应用横条副文案）。 */
  descKey?: string
  /** 翻译缺失时的兜底显示名称。 */
  fallbackName?: string
  /** 模块导入的本地 Logo URL，供工作台订阅卡和应用页头共用。 */
  logoUrl?: string
  /** AIcon 图标名（当未提供 iconSvg 时使用）。 */
  icon?: string
  /** 结构化安全 SVG 路径定义（无 v-html 注入风险）。 */
  iconSvg?: SubscribedAppIconSvg
  /** 语义配色档位，映射到宿主状态语义 Token。 */
  accent?: SubscribedAppAccent
  /** 默认展示排序权重，越小越靠前。 */
  sortIndex?: number
}

/** 应用外壳匹配上下文，只在菜单已加载后求值。 */
export interface ApplicationShellContext {
  /** 当前应用运行态 ID（`getApplicationRuntimeEntry().applicationId`）。 */
  applicationId?: string
  /** 同一页面可能出现的菜单标识：菜单 code、`componentCode`、`routeName`、路由路径。 */
  hasMenu: (code: string) => boolean
}

/** 模块声明的应用外壳。 */
export interface ApplicationShellDeclaration {
  /** 精确匹配的固定模块 appId（优先级高于 `match`）。 */
  appId?: string
  /** 外壳根组件，内部必须渲染一次页面路由出口。 */
  component: () => Promise<Component>
  /** 命中条件；缺省且未声明 `appId` 表示不参与自动匹配。 */
  match?: (context: ApplicationShellContext) => boolean
}

export interface ModuleExport {
  default?: ModuleDefinition
  [key: string]: unknown
}

export interface ResolvedModuleExport extends ModuleExport {
  key: string
  name: string
  default: ModuleDefinition
}

export type MenuButton = {
  id: string
  [key: string]: unknown
}

export interface MenuAppI18nMap {
  zh_CN?: string
  zh?: string
  'zh-CN'?: string
  en_US?: string
  en?: string
  'en-US'?: string
  ja_JP?: string
  ja?: string
  'ja-JP'?: string
  [locale: string]: string | undefined
}

export interface MenuAppCategoryOption {
  /** 分类唯一编码 */
  code: string
  /** 默认分类名称 */
  name?: string
  /** 排序值，越小越靠前 */
  sortIndex?: number
  /** 分类国际化文案 */
  i18nMessages?: MenuAppI18nMap
}

export interface MenuAppOption {
  /** 应用唯一标识；为空或缺失时归入默认应用 */
  code: string
  /** 应用默认名称 */
  name?: string
  /** 应用描述 */
  describe?: string
  /** 图标名称（AIcon/iconfont）或 Logo 图片 URL */
  icon?: string
  /** 主题色（Hex），用于圆角渐变图标 */
  color?: string
  /** 排序值，越小越靠前 */
  sortIndex?: number
  /** 单个分类（编码或对象） */
  category?: string | MenuAppCategoryOption
  /** 多个分类 */
  categories?: Array<string | MenuAppCategoryOption>
  /** 应用名称与描述的多语言文案 */
  i18nMessages?: {
    name?: MenuAppI18nMap
    describe?: MenuAppI18nMap
  }
}

export type MenuItemOptions = Record<string, unknown> & {
  routeName?: string
  routeTarget?: string
  show?: boolean
  meta?: RouteMeta
  app?: MenuAppOption
}

export interface MenuItem {
  icon?: string
  name: string
  i18nName?: string
  code: string
  url: string
  appId?: string
  owner?: string
  isShow?: boolean
  buttons?: MenuButton[]
  options?: MenuItemOptions
  meta?: RouteMeta
  children?: MenuItem[]
  component?: Component | (() => Promise<unknown>)
  id?: string
  sortIndex?: number
  describe?: string
  i18nDescribe?: string
}

export type MenuFilterConditions = Record<string, unknown>

export interface MenuFilterContext {
  applicationScope?: string
  conditions?: MenuFilterConditions
}

export type MenuFilter = (
  menus: MenuItem[],
  context: MenuFilterContext,
) => MenuItem[] | Promise<MenuItem[]>

export interface MenuFilterDefinition {
  code: string
  order?: number
  filter: MenuFilter
}

export type BaseMenuExport = MenuItem | MenuItem[] | (() => MenuItem | MenuItem[] | undefined)

export type ActionPosition = 'replace' | 'before' | 'after' | 'append' | 'hide'

export interface RegistryAction {
  targetPage: string
  targetModule?: string
  target?: string
  mode?: ActionPosition
  order?: number
  component?: Component
  code: string
  props?: Record<string, any>
  extraOptions?: Record<string, any>
}

export interface RegistryActionComponent extends RegistryAction {
  key: string
  props?: Record<string, any>
}
