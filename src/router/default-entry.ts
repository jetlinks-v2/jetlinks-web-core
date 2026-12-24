import { onlyMessage } from '@jetlinks-web/utils'
import i18n from '@jetlinks-web-core/locales'
import { useAuthStore, useBusinessApplicationStore, useMenuStore, useSystemStore, useUserStore } from '@jetlinks-web-core/store'
import { isBusinessApplicationRuntime } from '@jetlinks-web-core/utils/business-application-runtime'
import { createApplicationRuntimeHref, getApplicationRuntimeEntry, isCurrentProjectEntry } from '@jetlinks-web-core/utils/project-runtime'
import {
  ApplicationEntryUnavailableError,
  APPLICATION_SCOPE_QUERY_KEY,
  getRouteQueryParam,
  isProjectApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'

/** 默认应用选择失败后必须停止项目菜单加载，避免掩盖真实的应用准入失败。 */
export class DefaultApplicationEntryError extends Error {
  constructor(cause?: unknown) {
    super('Default application entry unavailable', { cause })
    this.name = 'DefaultApplicationEntryError'
  }
}

/** 登录和路由共用一次后台查询，页面立即按当前入口加载。名单返回后只更新仍生效的应用。 */
export const initializeBusinessApplicationEntry = () => {
  const applications = useBusinessApplicationStore()
  if (applications.initialized || applications.loading) return

  const { applicationId } = getApplicationRuntimeEntry()
  const system = useSystemStore()
  const menu = useMenuStore()
  void applications.initialize().then(selected => {
    if (!selected || selected.id !== applications.menuApplicationId
      || selected.id !== getApplicationRuntimeEntry().applicationId) return
    system.layout.title = selected.name
    system.changeTitle(selected.name)
  }).catch(error => {
    // 只有有效名单明确排除当前应用才撤销已开始加载的菜单。网络异常和 401 分别由 Store 和请求层处理。
    if (!(error instanceof ApplicationEntryUnavailableError) || !applicationId
      || getApplicationRuntimeEntry().applicationId !== applicationId || menu.requestedScope !== applicationId) return
    menu.init()
    useAuthStore().cleanPermission()
    window.location.href = createApplicationRuntimeHref(applicationId, '/403')
  })
}

/** 返回 true 表示已发起整页应用跳转，调用方必须停止后续初始化与导航。 */
export const enterDefaultApplication = async () => {
  if (!isBusinessApplicationRuntime()
    || getApplicationRuntimeEntry().type === 'application'
    || useMenuStore().initialized
    || useUserStore().isAdmin) return false

  const requestedScope = getRouteQueryParam(window.location, APPLICATION_SCOPE_QUERY_KEY)
  // 显式项目链接和主动切换具有更高优先级，不由默认入口策略覆盖。
  if (requestedScope === '' || isProjectApplicationScope(requestedScope)) return false

  try {
    const source = new URL(window.location.href)
    if (!await useAuthStore().hasOnlyApplicationRoles() || !isCurrentProjectEntry(source)) return false

    const applications = useBusinessApplicationStore()
    if (!applications.initialized) {
      // 仅延后自动切换，首屏和菜单不等待应用名单。
      void applications.enterFirstApplication({ isCurrent: () => isCurrentProjectEntry(source), silent: true })
      return false
    }
    // 名单暂不可用时跳过自动选择，成功返回空名单仍沿用无可用应用提示。
    if (!applications.scopeSupported) return false
    if (!applications.applications.some(item => item.runtimeType !== 'project')) {
      onlyMessage(i18n.global.t('components.BusinessApplicationSwitcher.noAccessibleApplication'), 'warning')
      throw new DefaultApplicationEntryError()
    }

    // enterFirstApplication 保留接口顺序，并在目标 Scope 下预检菜单和复制访问上下文。
    const entered = await applications.enterFirstApplication()
    if (!entered) throw new DefaultApplicationEntryError()
    return true
  } catch (error) {
    if (error instanceof DefaultApplicationEntryError) throw error
    onlyMessage(i18n.global.t('components.BusinessApplicationSwitcher.loadFailed'), 'error')
    throw new DefaultApplicationEntryError(error)
  }
}
