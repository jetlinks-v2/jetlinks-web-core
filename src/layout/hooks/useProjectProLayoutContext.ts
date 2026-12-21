import { reactive } from 'vue'
import {
  defaultRouteContext,
  provideRouteContext,
  type ProLayoutRouteContext,
} from '@jetlinks-web-core/components/base/ProLayout/RouteContext'
import { LayoutType } from '@jetlinks-web-core/components/base/ProLayout/defaultSettings'

export interface ProjectProLayoutContextOptions {
  back?: () => void
  headerHeight?: number
}

/**
 * 为项目端独立壳层补齐 `@jetlinks-web/components` 的 ProLayout `RouteContext`：
 * 1. 指定 `layoutType: LayoutType.CARD` 与空面包屑，避免 `<j-page-container>` 因缺失上下文渲染默认 16px/24px 空壳 PageHeader；
 * 2. 透传 `back` 回调，保证使用 `<j-page-container showBack>` 的存量详情页仍可正常返回。
 */
export const createProjectProLayoutContext = (
  options: ProjectProLayoutContextOptions = {},
): ProLayoutRouteContext => ({
  ...defaultRouteContext,
  layoutType: LayoutType.CARD,
  hasHeader: true,
  fixedHeader: true,
  headerHeight: options.headerHeight ?? 60,
  breadcrumb: { routes: [] },
  back: options.back,
})

export const useProjectProLayoutContext = (options: ProjectProLayoutContextOptions = {}) => {
  const context = reactive(createProjectProLayoutContext(options))
  provideRouteContext(context)
  return context
}
