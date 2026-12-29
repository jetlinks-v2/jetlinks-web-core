import { onlyMessage } from '@jetlinks-web/utils'
import i18n from '@jetlinks-web-core/locales'
import { useAuthStore, useBusinessApplicationStore, useMenuStore, useSystemStore, useUserStore } from '@jetlinks-web-core/store'
import { isBusinessApplicationRuntime } from '@jetlinks-web-core/utils/business-application-runtime'
import { createApplicationRuntimeHref, getApplicationRuntimeEntry, isCurrentProjectEntry } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage, isProjectStorageEnabled } from '@jetlinks-web-core/utils/project-storage'
import {
  claimTargetSessionConflictNotification,
  clearLoginTargetBaseline,
  hasProjectStorageTokenChanged,
  hasTargetSessionConflict,
  isSameOriginApplicationTarget,
  markTargetSessionConflict,
  resolveSessionTargetBaseline,
  type ProjectTokenBaseline,
} from '@jetlinks-web-core/utils/application-access'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'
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

export type DefaultApplicationEntryStatus = 'skipped' | 'entered' | 'aborted' | 'target-conflict'

/** 登录和路由共用一次后台查询，页面立即按当前入口加载。名单返回后只更新仍生效的应用。 */
export const initializeBusinessApplicationEntry = () => {
  const entry = getApplicationRuntimeEntry()
  if (entry.type === 'application' && entry.kind === 'module') return

  const applications = useBusinessApplicationStore()
  if (applications.initialized || applications.loading) return

  const { applicationId } = entry
  const initialToken = getToken() || undefined
  const system = useSystemStore()
  const menu = useMenuStore()
  void applications.initialize().then(selected => {
    if ((getToken() || undefined) !== initialToken) return
    if (!selected || selected.id !== applications.menuApplicationId
      || selected.id !== getApplicationRuntimeEntry().applicationId) return
    system.layout.title = selected.name
    system.changeTitle(selected.name)
  }).catch(error => {
    if ((getToken() || undefined) !== initialToken) return
    // 只有有效名单明确排除当前应用才撤销已开始加载的菜单。网络异常和 401 分别由 Store 和请求层处理。
    if (!(error instanceof ApplicationEntryUnavailableError) || !applicationId
      || getApplicationRuntimeEntry().applicationId !== applicationId || menu.requestedScope !== applicationId) return
    menu.init()
    useAuthStore().cleanPermission()
    window.location.href = createApplicationRuntimeHref(applicationId, '/403')
  })
}

export interface DefaultApplicationEntryOptions {
  isCurrent?: () => boolean
  initialTargetTokens?: ProjectTokenBaseline
  notifyTargetConflict?: boolean
  claimConflictNotification?: boolean
}

/** 区分无需自动进入（skipped）、已整页跳转（entered）、来源会话失效（aborted）与目标应用冲突（target-conflict）。 */
export const resolveDefaultApplicationEntry = async (
  options?: DefaultApplicationEntryOptions,
): Promise<DefaultApplicationEntryStatus> => {
  if (!isBusinessApplicationRuntime()
    || getApplicationRuntimeEntry().type === 'application'
    || useMenuStore().initialized
    || useUserStore().isAdmin) return 'skipped'

  const requestedScope = getRouteQueryParam(window.location, APPLICATION_SCOPE_QUERY_KEY)
  // 显式项目链接和主动切换具有更高优先级，不由默认入口策略覆盖。
  if (requestedScope === '' || isProjectApplicationScope(requestedScope)) return 'skipped'

  const initialSourceToken = getToken() || undefined
  const initialTargetTokens = options?.initialTargetTokens
    ?? resolveSessionTargetBaseline(initialSourceToken)
  const isEntryCurrent = (source: URL) => (
    isCurrentProjectEntry(source, { allowAccountHome: useMenuStore().isProjectAccountHome })
    && (getToken() || undefined) === initialSourceToken
    && (!options?.isCurrent || options.isCurrent())
  )
  let checkCurrent = () => (
    (getToken() || undefined) === initialSourceToken
    && (!options?.isCurrent || options.isCurrent())
  )
  let onTargetConflict: (() => 'target-conflict') | undefined

  try {
    const source = new URL(window.location.href)
    checkCurrent = () => isEntryCurrent(source)
    const onlyApplications = await useAuthStore().hasOnlyApplicationRoles()
    if (!isEntryCurrent(source)) return 'aborted'
    if (!onlyApplications) {
      clearLoginTargetBaseline(initialSourceToken)
      return 'skipped'
    }

    const applications = useBusinessApplicationStore()
    if (!applications.initialized) {
      // 仅延后自动切换，首屏和菜单不等待应用名单；持久化基线保留至延后决策完成后再清理。
      void applications.enterFirstApplication({
        isCurrent: () => isEntryCurrent(source),
        silent: true,
        initialTargetTokens,
        notifyTargetConflict: true,
      })
      return 'skipped'
    }
    // 名单暂不可用时跳过自动选择，成功返回空名单仍沿用无可用应用提示。
    if (!applications.scopeSupported) {
      clearLoginTargetBaseline(initialSourceToken)
      return 'skipped'
    }
    const firstApplication = applications.applications.find(item => item.runtimeType !== 'project')
    if (!firstApplication) {
      if (!isEntryCurrent(source)) return 'aborted'
      clearLoginTargetBaseline(initialSourceToken)
      onlyMessage(i18n.global.t('components.BusinessApplicationSwitcher.noAccessibleApplication'), 'warning')
      throw new DefaultApplicationEntryError()
    }

    const targetCustomDomain = typeof firstApplication.configuration?.customDomain === 'string'
      ? firstApplication.configuration.customDomain
      : ''
    const checkTargetApp = isProjectStorageEnabled()
      && Boolean(firstApplication.id)
      && isSameOriginApplicationTarget(targetCustomDomain)
    const initialTargetAppToken = checkTargetApp && !initialTargetTokens
      ? (getProjectStorage(firstApplication.id)?.token || undefined)
      : undefined
    let conflictPersisted = false
    const handleTargetConflict = () => {
      if (conflictPersisted) clearLoginTargetBaseline(initialSourceToken)
      const latestTargetToken = getProjectStorage(firstApplication.id)?.token || undefined
      if (options?.notifyTargetConflict) {
        if (claimTargetSessionConflictNotification(initialSourceToken, firstApplication.id, latestTargetToken)) {
          onlyMessage(i18n.global.t('components.BusinessApplicationSwitcher.sessionConflict'), 'warning')
        }
      } else if (options?.claimConflictNotification) {
        claimTargetSessionConflictNotification(initialSourceToken, firstApplication.id, latestTargetToken)
      }
      return 'target-conflict' as const
    }
    onTargetConflict = handleTargetConflict
    const hasTargetConflict = () => {
      if (!checkTargetApp) return false
      const latestTargetToken = getProjectStorage(firstApplication.id)?.token || undefined
      if (hasProjectStorageTokenChanged(initialTargetTokens, firstApplication.id, latestTargetToken, initialTargetAppToken)) {
        conflictPersisted = markTargetSessionConflict(initialSourceToken, firstApplication.id, latestTargetToken) || conflictPersisted
        return true
      }
      if (hasTargetSessionConflict(initialSourceToken, firstApplication.id, latestTargetToken)) {
        conflictPersisted = markTargetSessionConflict(initialSourceToken, firstApplication.id, latestTargetToken) || conflictPersisted
        return true
      }
      return false
    }
    const isTargetCurrent = () => {
      if (!isEntryCurrent(source)) return false
      if (hasTargetConflict()) return false
      return true
    }
    checkCurrent = isTargetCurrent
    if (!isEntryCurrent(source)) return 'aborted'
    if (hasTargetConflict()) {
      return handleTargetConflict()
    }

    // enterFirstApplication 保留接口顺序，并在目标 Scope 下预检菜单和复制访问上下文。
    const entered = await applications.enterFirstApplication({
      isCurrent: isTargetCurrent,
      initialTargetTokens,
    })
    if (entered) {
      clearLoginTargetBaseline(initialSourceToken)
      return 'entered'
    }
    if (!isEntryCurrent(source)) return 'aborted'
    if (hasTargetConflict()) {
      return handleTargetConflict()
    }
    throw new DefaultApplicationEntryError()
  } catch (error) {
    if (!checkCurrent()) {
      if ((getToken() || undefined) !== initialSourceToken || (options?.isCurrent && !options.isCurrent())) {
        return 'aborted'
      }
      return onTargetConflict ? onTargetConflict() : 'target-conflict'
    }
    if (error instanceof DefaultApplicationEntryError) throw error
    onlyMessage(i18n.global.t('components.BusinessApplicationSwitcher.loadFailed'), 'error')
    throw new DefaultApplicationEntryError(error)
  }
}

/** 返回 true 表示已发起整页应用跳转，调用方必须停止后续初始化与导航。 */
export const enterDefaultApplication = async (options?: DefaultApplicationEntryOptions) => (
  await resolveDefaultApplicationEntry({
    ...options,
    notifyTargetConflict: options?.notifyTargetConflict ?? true,
  }) === 'entered'
)
