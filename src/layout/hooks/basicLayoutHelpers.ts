import type { RouteLocationNormalizedLoaded } from 'vue-router'

export type ProjectBreadcrumbRoute = {
  path?: string
}

export type PrimaryMenuClickEvent = {
  key: string | number
  item?: {
    path?: string
    key?: string | number
  }
}

export type LayoutMicroAppData = {
  layoutType?: unknown
}

export type LayoutMicroApp = {
  addDataListener?: (
    listener: (data: LayoutMicroAppData) => void,
    autoTrigger?: boolean,
  ) => void
  getGlobalData?: () => {
    api?: {
      routerFallback?: () => void
    }
  }
}

export const getLayoutMicroApp = () => (
  (window as Window & { microApp?: LayoutMicroApp }).microApp
)

export const getRouteLayoutClassName = (route: RouteLocationNormalizedLoaded) => {
  const className = [...route.matched]
    .reverse()
    .find(record => record.meta.layoutClassName)
    ?.meta.layoutClassName

  return typeof className === 'string' ? className : ''
}

export const getBreadcrumbSelectedPaths = (route: RouteLocationNormalizedLoaded) => {
  const paths = (
    route.meta.breadcrumb || route.meta.breadcrumbCache || []
  ) as ProjectBreadcrumbRoute[]

  return paths
    .map(item => item.path)
    .filter((path): path is string => !!path)
}
