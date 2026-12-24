import type { Component } from 'vue'
import type { RouteMeta, RouteRecordRaw } from 'vue-router'
import type { ModuleRouteOverride } from '@jetlinks-web-core/types/module'

/** Route access level */
export enum RouteSecurityLevel {
  /** Public route, no token required. */
  PUBLIC = 'public',
  /** Token required, menu permission not required. */
  AUTHENTICATED = 'authenticated',
  /** Administrator identity, including project administrators and project owners. */
  ADMINISTRATOR = 'administrator',
  PLATFORM_ADMIN = 'platform-admin',
  /** Only the built-in admin account is allowed. */
  SUPER_ADMIN = 'super-admin',
  /** Token and menu permission required (default). */
  AUTHORIZED = 'authorized'
}

/** 公开分享入口自行授权，与平台账号会话独立。 */
export const usesShareSession = (meta: RouteMeta) =>
  meta.security === RouteSecurityLevel.PUBLIC && meta.shareSession === true

export type RouteHideInMenuContext = {
  hasResponeMenu?: boolean
}

export type RouteHideInMenuHandler = (context?: RouteHideInMenuContext) => boolean

/*
 * 页面级内容面板（是否由布局壳层套 `ContentPanel`）的声明类型见
 * `@jetlinks-web-core/types/content-panel`。
 *
 * 判断依据只来自代码侧——模块实现 `getContentPanelOverrides()` 声明自己的页面清单，
 * **不再走路由 meta**：菜单驱动的路由 meta 由后端菜单生成（`utils/menu.ts` 的 `handleMeta`），
 * 而菜单只在初始化流程推送一次，把开关放在菜单里会导致每改一个页面都要重新初始化菜单。
 */

export type RouteMenuBadgeType = 'comingSoon' | (string & {})

export interface RouteMenuBadge {
  type?: RouteMenuBadgeType
  i18nKey?: string
  text?: string
}

declare module 'vue-router' {
  interface RouteMeta {
    /** Route access level */
    security?: RouteSecurityLevel
    /** 公开分享入口由链接提供身份，不启动账号会话。 */
    shareSession?: boolean
    /** Preserve the original route when redirecting unauthenticated users to login. */
    preserveLoginRedirect?: boolean
    /** Public intermediary renders before checking its own session and access target. */
    deferSessionBootstrap?: boolean
    /** Legacy compatibility: skip menu permission check */
    skipMenuFetch?: boolean
    /** Page title */
    title?: string
    /** Whether hidden in menu */
    hideInMenu?: boolean
    /** 在项目侧栏提供同一授权页的筛选入口，不注册第二条路由或权限。 */
    siderShortcut?: { label: string; field: string; value: string }
    /** An application menu root can keep its descendants in the left sidebar. */
    applicationSidebar?: boolean
    /** Whether the menu item should be disabled by the menu renderer */
    disabled?: boolean
    /** Whether the menu item should use Ant Design danger style */
    danger?: boolean
    /** Small status badge rendered beside the menu title */
    menuBadge?: RouteMenuBadge
    /** Custom loading component shown from navigation start through async route resolution */
    routeLoadingComponent?: Component
    /** Use the mounted page's loading state for query and hash changes on this route. */
    routeLoadingOnQueryChange?: boolean
    /** Keep route content mounted behind the custom loading component */
    routeLoadingOverlay?: boolean
    /** Keep the custom loading visible after navigation until the page explicitly finishes it */
    routeLoadingManualFinish?: boolean
    /** Dynamic hide condition for menu-related filtering. Return true to hide. */
    handleHideInMenuFn?: RouteHideInMenuHandler
    /** Optional class applied to the outer layout route surface. */
    layoutClassName?: string
  }
}

/** Core route configuration item */
export type CoreRouteConfig = RouteRecordRaw & {
  /** Description (debug only) */
  description?: string
}

export type { ModuleRouteOverride }

export type {
  ActionPosition,
  BaseMenuExport,
  GetResourceType,
  MenuButton,
  MenuItem,
  ModuleAsyncRoutesMap,
  ModuleConfig,
  ModuleDefinition,
  ModuleExport,
  ModuleResource,
  ModuleResourceRecord,
  ModuleResourceType,
  RegisterOptions,
  RegistryAction,
  RegistryActionComponent,
  ResolvedModuleExport,
} from '@jetlinks-web-core/types/module'
