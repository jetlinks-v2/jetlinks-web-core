declare module '@jetlinks-web/components/es/ProLayout/RouteContext' {
  import type { InjectionKey } from 'vue'

  export interface ProLayoutRouteContext {
    getPrefixCls: (suffixCls?: string, customizePrefixCls?: string) => string
    locale: (text: string) => string
    contentWidth: string
    hasFooterToolbar: boolean
    hasHeader?: boolean
    fixedHeader?: boolean
    headerHeight?: number
    layoutType?: string
    breadcrumb?: {
      routes?: unknown[]
      itemRender?: unknown
    }
    back?: () => void
    [key: string]: unknown
  }

  export const defaultRouteContext: ProLayoutRouteContext
  export const routeContextInjectKey: InjectionKey<ProLayoutRouteContext>
  export const provideRouteContext: (value: ProLayoutRouteContext) => void
  export const useRouteContext: () => ProLayoutRouteContext
}

declare module '@jetlinks-web/components/es/ProLayout/defaultSettings' {
  export const LayoutType: {
    readonly CARD: 'card'
    readonly PAD: 'pad'
    readonly LIST: 'list'
  }
}
