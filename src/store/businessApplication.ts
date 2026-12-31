import { defineStore, storeToRefs } from 'pinia'
import { useBusinessApplicationContext, type BusinessApplicationEntry } from './businessApplicationContext'
import { onScopeDispose, ref } from 'vue'
import { onlyMessage } from '@jetlinks-web/utils'
import i18n from '@jetlinks-web-core/locales'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  getMyBusinessApplications,
  type BusinessApplicationEntity,
} from '@jetlinks-web-core/api/application'
import { preflightBusinessApplicationMenus } from '@jetlinks-web-core/api/system/menu'
import {
  ApplicationEntryUnavailableError,
  hasBusinessApplicationStatus,
  isProjectApplicationScope,
  parseBusinessApplications,
  PROJECT_APPLICATION_SCOPE,
  setApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'
import {
  captureProjectStorageTokens,
  claimTargetSessionConflictNotification,
  clearLoginTargetBaseline,
  hasProjectStorageTokenChanged,
  hasTargetSessionConflict,
  isSameOriginApplicationTarget,
  markTargetSessionConflict,
  prepareApplicationAccess,
  type ProjectTokenBaseline,
} from '@jetlinks-web-core/utils/application-access'
import {
  createApplicationRuntimeHref,
  createProjectRuntimeHref,
  getApplicationIdFromLocation,
  getApplicationRuntimeEntry,
  getLegacyApplicationPathCode,
  getProjectCodeFromLocation,
  getProjectIdFromLocation,
  isCurrentProjectEntry,
  isProjectRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import {
  getProjectStorage,
  isProjectStorageEnabled,
  setProjectStorage,
} from '@jetlinks-web-core/utils/project-storage'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'
import { getApplicationAccessContext } from '@jetlinks-web-core/utils/request-context'
import { useAIStore } from './ai'
import { useAuthStore } from './auth'
import { useMenuStore } from './menu'
import { useOrganizationScopeStore } from './organizationScope'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { useUserStore } from './user'
import { FORBIDDEN_PATH, NO_MENU_REASON } from '@jetlinks-web-core/router/forbidden'

const $t = i18n.global.t

type EnterApplicationOptions = {
  currentProjectCode?: string
  /** @deprecated 无可访问菜单时统一显示 403，不再使用调用方的回退页面。 */
  fallbackPath?: string
  force?: boolean
  silent?: boolean
  accessUrl?: string
  isCurrent?: () => boolean
  initialTargetTokens?: ProjectTokenBaseline
  /** 自动进入默认应用时开启目标会话冲突记忆，手动切换应用不阻断用户主动操作。 */
  respectTargetConflicts?: boolean
  /** 延后名单分支命中目标应用新会话冲突时提示一次，避免用户只看到登录成功却无应用进入反馈。 */
  notifyTargetConflict?: boolean
}

const normalizeText = (value: unknown) => typeof value === 'string' ? value.trim() : ''

const isProjectEntry = (application?: BusinessApplicationEntry) => (
  application?.runtimeType === 'project' || isProjectApplicationScope(application?.id)
)

const getCurrentProjectContext = (projectCodeHint?: string, applicationId = getApplicationRuntimeEntry().applicationId) => {
  const locationCode = normalizeText(projectCodeHint) || getProjectCodeFromLocation()
    || (isProjectStorageEnabled() ? getProjectIdFromLocation() : '')
  const locationStorage = getProjectStorage(locationCode)
  const domain = normalizeText(locationStorage?.domain)
  // 没有父项目会话的应用入口不能把应用 ID 生成为“项目”切换项。
  const projectCode = domain && domain !== applicationId
    ? domain
    : locationCode !== applicationId ? locationCode : ''
  const projectStorage = getProjectStorage(projectCode) || locationStorage
  const projectName = normalizeText(projectStorage?.projectName)
    || normalizeText(projectStorage?.name)
    || normalizeText(locationStorage?.projectName)
    || projectCode
    || $t('components.BusinessApplicationSwitcher.projectEntry')

  return {
    projectCode,
    projectName,
  }
}

const createProjectApplicationEntry = (
  sourceApplications: BusinessApplicationEntity[],
  projectCodeHint?: string,
  applicationId?: string,
): BusinessApplicationEntry | undefined => {
  if (!sourceApplications.length) return undefined

  const { projectCode, projectName } = getCurrentProjectContext(projectCodeHint, applicationId)
  if (!projectCode && (isProjectStorageEnabled() || !isProjectRuntime())) return undefined

  return {
    id: PROJECT_APPLICATION_SCOPE,
    projectId: projectCode,
    templateId: '',
    name: projectName,
    icon: 'ProjectOutlined',
    runtimeType: 'project',
    projectCode,
  }
}

const withProjectEntry = (
  sourceApplications: BusinessApplicationEntity[],
  projectCodeHint?: string,
  applicationId?: string,
): BusinessApplicationEntry[] => {
  const businessEntries = sourceApplications.map(item => ({
    ...item,
    runtimeType: 'application' as const,
  }))
  const projectEntry = createProjectApplicationEntry(sourceApplications, projectCodeHint, applicationId)

  return projectEntry ? [...businessEntries, projectEntry] : businessEntries
}

const selectInitialApplication = (
  entries: BusinessApplicationEntry[],
  applicationScope?: string,
) => {
  const normalizedScope = normalizeText(applicationScope)
  if (normalizedScope) {
    return entries.find(item => item.id === normalizedScope)
  }

  return entries.find(isProjectEntry)
}

export const useBusinessApplicationStore = defineStore('business-application', () => {
  const applications = ref<BusinessApplicationEntry[]>([])
  const { currentApplication } = storeToRefs(useBusinessApplicationContext())
  const loading = ref(false)
  const switching = ref(false)
  const initialized = ref(false)
  const scopeSupported = ref(true)
  // 启动时同步绑定 URL 或会话中的目标，菜单请求无需等切换器。名单确认拒绝后撤销该目标。
  const menuApplicationId = ref<string>()
  // 后台名单请求可能晚于退出或换号，重置时取消请求，同时隔离已进入回调队列的结果。
  let session = new AbortController()
  onScopeDispose(() => session.abort())
  let initializePromise: Promise<BusinessApplicationEntry | undefined> | undefined
  let refreshPromise: Promise<BusinessApplicationEntry | undefined> | undefined
  let enterFirstAttempt: {
    sourceToken: string | undefined
    promise: Promise<'entered' | 'aborted' | 'failed'>
  } | undefined
  let sessionTargetTokens: { sourceToken: string | undefined; tokens: ProjectTokenBaseline } | undefined

  const loadApplications = async (
    projectCodeHint?: string,
    preferredApplicationId?: string,
  ) => {
    // 只在第一次加载时辨认旧单段链接，刷新切换器不能改变已加载的入口。
    const pathnameCode = preferredApplicationId || initialized.value ? '' : getLegacyApplicationPathCode()
    const source = new URL(window.location.href)
    const { signal } = session
    const entryId = getApplicationRuntimeEntry().applicationId
    const initialToken = getToken() || undefined
    const isCurrent = () => !signal.aborted
      && (getToken() || undefined) === initialToken
      && source.pathname === window.location.pathname
      && getApplicationRuntimeEntry().applicationId === entryId
    let result: BusinessApplicationEntity[] | undefined
    try {
      const response = await getMyBusinessApplications({
        signal,
        ...(pathnameCode ? { tenantDomain: false } : {}),
      })
      result = parseBusinessApplications<BusinessApplicationEntity>(response)
      if (!result) throw response ?? new Error('Business application list unavailable')
    } catch (error) {
      if (!isCurrent()) return
      // 401 交由会话失效流程处理。主动刷新失败保留已加载的应用与菜单上下文。
      if (hasBusinessApplicationStatus(error, 401)) {
        menuApplicationId.value = undefined
        throw error
      }
      if (initialized.value) throw error
      // 查询失败不能判定用户无权访问，也不能把应用入口降为项目入口或自动切换应用。
      scopeSupported.value = false
      initialized.value = true
      return undefined
    }

    if (!isCurrent()) return
    const pathApplicationId = pathnameCode
      && isCurrentProjectEntry(source, { allowAccountHome: useMenuStore().isProjectAccountHome })
      ? result.find(item => item.id === pathnameCode)?.id : undefined
    if (pathApplicationId && useMenuStore().requestedScope === false) {
      // 项目菜单已开始加载，不能就地更改后续请求的 Scope。用规范入口重新加载原业务路径。
      const path = source.hash.slice(1)
      initialized.value = true
      window.location.assign(createApplicationRuntimeHref(pathApplicationId, path.startsWith('/login') ? '/' : path))
      return
    }
    const entries = withProjectEntry(result, projectCodeHint, preferredApplicationId || pathApplicationId)
    // 项目入口先保留项目菜单，默认应用由运行端根据角色决定。
    const selected = selectInitialApplication(entries, preferredApplicationId || pathApplicationId)
    const allowDirectApplicationFallback = Boolean(
      preferredApplicationId
      && preferredApplicationId === getApplicationIdFromLocation()
      && result.length === 0,
    )
    if (preferredApplicationId && !isProjectApplicationScope(preferredApplicationId) && !selected && !allowDirectApplicationFallback) {
      menuApplicationId.value = undefined
      initialized.value = true
      throw new ApplicationEntryUnavailableError()
    }

    applications.value = entries
    currentApplication.value = selected
    scopeSupported.value = true
    menuApplicationId.value = selected?.runtimeType === 'application' ? selected.id
      : allowDirectApplicationFallback ? preferredApplicationId : undefined
    const scopePersisted = setApplicationScope(selected?.id || menuApplicationId.value)
    const userStore = useUserStore()
    if (userStore.isSuperAdmin || (userStore.userInfo.id && Array.isArray(userStore.userInfo.orgList))) {
      useOrganizationScopeStore().syncAvailableOrganizations(userStore.availableOrganizations.map(item => item.id))
    }
    initialized.value = true
    // 私有化旧单段链接下 sessionStorage 无法持久化 Scope 时，除内存兜底外同步规范化非登录业务 URL，防止刷新丢失应用身份。
    if (pathApplicationId && !scopePersisted && isPrivateDeployment()) {
      const path = source.hash.slice(1)
      if (!path.startsWith('/login')) {
        window.location.assign(createApplicationRuntimeHref(pathApplicationId, path || '/'))
      }
    }
    return selected
  }

  const initialize = (projectCodeHint?: string) => {
    if (initialized.value) return Promise.resolve(currentApplication.value)
    if (initializePromise) return initializePromise

    const { signal } = session
    menuApplicationId.value = getApplicationRuntimeEntry().applicationId
    loading.value = true
    initializePromise = loadApplications(projectCodeHint, menuApplicationId.value).finally(() => {
      if (signal.aborted) return
      loading.value = false
      initializePromise = undefined
    })
    return initializePromise
  }

  const refreshApplications = (projectCodeHint?: string) => {
    if (refreshPromise) return refreshPromise

    // Header 快捷入口与项目应用管理共享此状态；重拉时保留当前作用域，避免刷新列表改变菜单上下文。
    const { signal } = session
    refreshPromise = (async () => {
      if (initializePromise) await initializePromise
      if (signal.aborted) return
      loading.value = true
      const preferredApplicationId = currentApplication.value?.id || getApplicationRuntimeEntry().applicationId
      return loadApplications(projectCodeHint, preferredApplicationId)
    })().finally(() => {
      if (signal.aborted) return
      loading.value = false
      refreshPromise = undefined
    })
    return refreshPromise
  }

  const enterProject = async (
    projectEntry: BusinessApplicationEntry,
    options: EnterApplicationOptions = {},
  ) => {
    const initialSourceToken = getToken() || undefined
    const targetProjectCode = normalizeText(projectEntry.projectCode)
      || getCurrentProjectContext(options.currentProjectCode).projectCode
    const checkTargetProject = isProjectStorageEnabled() && Boolean(targetProjectCode)
    const initialTargetProjectToken = checkTargetProject
      ? (getProjectStorage(targetProjectCode)?.token || undefined)
      : undefined
    const isTargetSessionCurrent = () => {
      if (options.isCurrent && !options.isCurrent()) return false
      if ((getToken() || undefined) !== initialSourceToken) return false
      if (checkTargetProject) {
        const latestTargetToken = getProjectStorage(targetProjectCode)?.token || undefined
        if (latestTargetToken && latestTargetToken !== initialTargetProjectToken) return false
      }
      return true
    }

    if (!isTargetSessionCurrent()) return false

    let storagePrepared = false
    const prepareProjectStorage = () => {
      if (!isTargetSessionCurrent()) return false
      // 直登应用时可能没有父项目会话。只在用户明确切回项目后交接当前凭证；
      // 放在菜单与路由提交之前执行，避免 localStorage 写入异常导致路由和权限已替换却未切换。
      const source = getProjectStorage(getProjectIdFromLocation())
      if (source?.token && source.domain === targetProjectCode) {
        setProjectStorage(targetProjectCode, {
          ...source,
          scope: undefined,
          name: source.projectName || projectEntry.name,
        })
      }
      storagePrepared = true
      return true
    }

    let committed = false
    const commitProjectSwitch = (firstMenuPath?: string) => {
      committed = true
      const projectCode = targetProjectCode
      const path = firstMenuPath || `${FORBIDDEN_PATH}?reason=${NO_MENU_REASON}`
      if (!storagePrepared) {
        prepareProjectStorage()
      }
      currentApplication.value = projectEntry
      menuApplicationId.value = undefined
      setApplicationScope()
      useAIStore().init?.()
      window.location.assign(createProjectRuntimeHref(projectCode, path))
    }

    const result = await useMenuStore().queryMenus({
      applicationScope: PROJECT_APPLICATION_SCOPE,
      shouldApply: isTargetSessionCurrent,
      beforeCommit: prepareProjectStorage,
      onCommitted: commitProjectSwitch,
    })
    if (!result?.applied) return false
    if (!committed) {
      if (!isTargetSessionCurrent()) return false
      if (!storagePrepared) prepareProjectStorage()
      commitProjectSwitch(result.firstMenuPath)
    }
    return true
  }

  // 从应用根路由进入，由目标应用加载菜单后重定向，避免携带当前项目的菜单路径。
  const enterBusinessApplication = async (
    nextApplication: BusinessApplicationEntry,
    options: EnterApplicationOptions = {},
  ) => {
    const initialSourceToken = getToken() || undefined
    const customDomain = typeof nextApplication.configuration?.customDomain === 'string'
      ? nextApplication.configuration.customDomain
      : ''
    const checkTargetApp = isProjectStorageEnabled()
      && Boolean(nextApplication.id)
      && isSameOriginApplicationTarget(customDomain)
    const initialTargetToken = checkTargetApp && !options.initialTargetTokens
      ? (getProjectStorage(nextApplication.id)?.token || undefined)
      : undefined
    const isTargetSessionCurrent = () => {
      if (options.isCurrent && !options.isCurrent()) return false
      if ((getToken() || undefined) !== initialSourceToken) return false
      if (checkTargetApp) {
        const latestTargetToken = getProjectStorage(nextApplication.id)?.token || undefined
        if (hasProjectStorageTokenChanged(options.initialTargetTokens, nextApplication.id, latestTargetToken, initialTargetToken)) {
          if (options.respectTargetConflicts) {
            markTargetSessionConflict(initialSourceToken, nextApplication.id, latestTargetToken)
          }
          return false
        }
        if (options.respectTargetConflicts && hasTargetSessionConflict(initialSourceToken, nextApplication.id, latestTargetToken)) {
          return false
        }
      }
      return true
    }

    if (!isTargetSessionCurrent()) return false

    // 请求失败时保留当前应用；成功但无菜单时仍进入目标应用，由目标入口确认并显示无菜单提示。
    await preflightBusinessApplicationMenus(nextApplication.id)
    if (!isTargetSessionCurrent()) return false

    const access = prepareApplicationAccess({
      applicationId: nextApplication.id,
      applicationName: nextApplication.name,
      currentProjectCode: options.currentProjectCode,
      domain: customDomain,
      accessContext: getApplicationAccessContext(),
      path: '/',
    })
    if (!access.success) {
      throw new Error(`Application access context is unavailable: ${access.reason}`)
    }

    const currentUrl = new URL(window.location.href)
    const targetUrl = new URL(access.url, currentUrl.origin)
    const isSameDocumentNavigation = targetUrl.origin === currentUrl.origin
      && targetUrl.pathname === currentUrl.pathname
      && targetUrl.search === currentUrl.search

    currentApplication.value = nextApplication
    menuApplicationId.value = nextApplication.id
    setApplicationScope(nextApplication.id)
    if (isSameDocumentNavigation) {
      // 同文档仅 hash 变化（如私有化 /iot/#/?applicationScope=app-1）不会重载文档，
      // 必须同步重建菜单与权限生命周期，避免后续路由守卫沿用旧菜单或因 menuApplicationId 失配误入 403。
      useMenuStore().init?.()
      useAuthStore().cleanPermission?.()
      useAIStore().init?.()
      const systemStore = useSystemStore()
      if (systemStore?.layout) systemStore.layout.title = nextApplication.name
      systemStore?.changeTitle?.(nextApplication.name)
    }
    window.location.assign(access.url)
    return true
  }

  const enterApplication = async (
    nextApplication: BusinessApplicationEntry,
    options: EnterApplicationOptions = {},
  ) => {
    if (!options.force && nextApplication.id === currentApplication.value?.id) {
      return false
    }

    return isProjectEntry(nextApplication)
      ? enterProject(nextApplication, options)
      : enterBusinessApplication(nextApplication, options)
  }

  const switchApplication = async (applicationId: string) => {
    const nextApplication = applications.value.find(item => item.id === applicationId)
    if (!nextApplication || switching.value) {
      return false
    }

    const initialSourceToken = getToken() || undefined
    const targetCustomDomain = typeof nextApplication.configuration?.customDomain === 'string'
      ? nextApplication.configuration.customDomain
      : ''
    const targetCode = isProjectEntry(nextApplication)
      ? (normalizeText(nextApplication.projectCode) || getCurrentProjectContext().projectCode)
      : nextApplication.id
    const checkTarget = isProjectStorageEnabled()
      && Boolean(targetCode)
      && (isProjectEntry(nextApplication) || isSameOriginApplicationTarget(targetCustomDomain))
    const initialTargetToken = checkTarget
      ? (getProjectStorage(targetCode)?.token || undefined)
      : undefined
    const isSwitchSessionCurrent = () => {
      if ((getToken() || undefined) !== initialSourceToken) return false
      if (checkTarget) {
        const latestTargetToken = getProjectStorage(targetCode)?.token || undefined
        if (latestTargetToken && latestTargetToken !== initialTargetToken) return false
      }
      return true
    }
    const hasSwitchSessionChanged = () => {
      if ((getToken() || undefined) !== initialSourceToken) return true
      if (checkTarget) {
        const latestTargetToken = getProjectStorage(targetCode)?.token || undefined
        if (latestTargetToken !== initialTargetToken) return true
      }
      return false
    }

    switching.value = true
    try {
      return await enterApplication(nextApplication, { isCurrent: isSwitchSessionCurrent })
    } catch (error) {
      if (hasSwitchSessionChanged()) return false
      onlyMessage($t('components.BusinessApplicationSwitcher.switchFailed', { name: nextApplication.name }), 'error')
      console.error('[Business Application] Failed to switch application:', error)
      return false
    } finally {
      switching.value = false
    }
  }

  const enterFirstApplication = async (options: EnterApplicationOptions = {}) => {
    const { signal } = session
    const initialSourceToken = getToken() || undefined
    if (enterFirstAttempt && enterFirstAttempt.sourceToken === initialSourceToken) {
      const existing = enterFirstAttempt
      const outcome = await existing.promise
      if (outcome === 'entered') return true
      if (outcome === 'failed') return false
      if (
        signal.aborted
        || (getToken() || undefined) !== initialSourceToken
        || (options.isCurrent && !options.isCurrent())
      ) {
        return false
      }
    }
    if (switching.value || enterFirstAttempt) return false

    const capturedTargetTokens = options.initialTargetTokens ?? captureProjectStorageTokens()
    if (capturedTargetTokens) {
      if (!sessionTargetTokens || sessionTargetTokens.sourceToken !== initialSourceToken || capturedTargetTokens === 'untrusted') {
        sessionTargetTokens = { sourceToken: initialSourceToken, tokens: capturedTargetTokens }
      }
    }
    const activeSessionTargetTokens = sessionTargetTokens
    const resolvedTargetTokens = activeSessionTargetTokens && activeSessionTargetTokens.sourceToken === initialSourceToken
      ? activeSessionTargetTokens.tokens
      : capturedTargetTokens
    const isCurrent = () => !signal.aborted
      && (getToken() || undefined) === initialSourceToken
      && (!options.isCurrent || options.isCurrent())

    const task = (async (): Promise<'entered' | 'aborted' | 'failed'> => {
      // 仅应用角色可在首屏后收到名单。等待期间不显示切换遮罩，重复守卫共享同一次预检结果。
      if (!initialized.value) {
        try {
          await initialize(options.currentProjectCode)
        } catch {
          // 登录失效及明确拒绝由入口处理，不能继续尝试其他应用。
          return isCurrent() ? 'failed' : 'aborted'
        }
      }
      if (!isCurrent() || switching.value) return 'aborted'
      const firstApplication = applications.value.find(item => !isProjectEntry(item))
      if (!firstApplication) return 'failed'

      const customDomain = typeof firstApplication.configuration?.customDomain === 'string'
        ? firstApplication.configuration.customDomain
        : ''
      const checkTargetApp = isProjectStorageEnabled()
        && Boolean(firstApplication.id)
        && isSameOriginApplicationTarget(customDomain)
      const initialTargetToken = checkTargetApp && !resolvedTargetTokens
        ? (getProjectStorage(firstApplication.id)?.token || undefined)
        : undefined
      const notifyConflictOnce = (latestTargetToken: string | undefined) => {
        if (!options.notifyTargetConflict) return
        if (!claimTargetSessionConflictNotification(initialSourceToken, firstApplication.id, latestTargetToken)) return
        onlyMessage($t('components.BusinessApplicationSwitcher.sessionConflict'), 'warning')
      }
      const isFirstTargetCurrent = () => {
        if (!isCurrent()) return false
        if (checkTargetApp) {
          const latestTargetToken = getProjectStorage(firstApplication.id)?.token || undefined
          if (hasProjectStorageTokenChanged(resolvedTargetTokens, firstApplication.id, latestTargetToken, initialTargetToken)) {
            if (markTargetSessionConflict(initialSourceToken, firstApplication.id, latestTargetToken)) {
              clearLoginTargetBaseline(initialSourceToken)
            }
            notifyConflictOnce(latestTargetToken)
            return false
          }
          if (hasTargetSessionConflict(initialSourceToken, firstApplication.id, latestTargetToken)) {
            if (markTargetSessionConflict(initialSourceToken, firstApplication.id, latestTargetToken)) {
              clearLoginTargetBaseline(initialSourceToken)
            }
            notifyConflictOnce(latestTargetToken)
            return false
          }
        }
        return true
      }

      if (!isFirstTargetCurrent()) return 'aborted'

      switching.value = true
      try {
        const entered = await enterApplication(firstApplication, {
          ...options,
          force: true,
          isCurrent: isFirstTargetCurrent,
          initialTargetTokens: resolvedTargetTokens,
          respectTargetConflicts: true,
        })
        if (entered) {
          clearLoginTargetBaseline(initialSourceToken)
          return 'entered'
        }
        return isFirstTargetCurrent() ? 'failed' : 'aborted'
      } catch (error) {
        if (!isFirstTargetCurrent()) return 'aborted'
        if (!options.silent) {
          onlyMessage($t('components.BusinessApplicationSwitcher.switchFailed', {
            name: applications.value.find(item => !isProjectEntry(item))?.name || '',
          }), 'error')
        }
        console.error('[Business Application] Failed to enter first application:', error)
        return 'failed'
      } finally {
        if (!signal.aborted) switching.value = false
      }
    })()

    const attempt = { sourceToken: initialSourceToken, promise: task }
    enterFirstAttempt = attempt
    try {
      return (await task) === 'entered'
    } finally {
      if (enterFirstAttempt === attempt) enterFirstAttempt = undefined
    }
  }

  const init = () => {
    session.abort()
    session = new AbortController()
    applications.value = []
    currentApplication.value = undefined
    loading.value = false
    switching.value = false
    initialized.value = false
    scopeSupported.value = true
    menuApplicationId.value = undefined
    initializePromise = undefined
    refreshPromise = undefined
    enterFirstAttempt = undefined
    sessionTargetTokens = undefined
  }

  return {
    applications,
    currentApplication,
    loading,
    switching,
    initialized,
    scopeSupported,
    menuApplicationId,
    initialize,
    refreshApplications,
    switchApplication,
    enterFirstApplication,
    init,
  }
})
