import { defineStore, storeToRefs } from 'pinia'
import { useBusinessApplicationContext, type BusinessApplicationEntry } from './businessApplicationContext'
import { ref } from 'vue'
import { onlyMessage } from '@jetlinks-web/utils'
import i18n from '@jetlinks-web-core/locales'
import {
  getMyBusinessApplications,
  type BusinessApplicationEntity,
} from '@jetlinks-web-core/api/application'
import { preflightBusinessApplicationMenus } from '@jetlinks-web-core/api/system/menu'
import {
  ApplicationEntryUnavailableError,
  APPLICATION_SCOPE_QUERY_KEY,
  getRouteQueryParam,
  isBusinessApplicationEndpointMissing,
  isProjectApplicationScope,
  normalizeBusinessApplications,
  PROJECT_APPLICATION_SCOPE,
  setApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'
import { prepareApplicationAccess } from '@jetlinks-web-core/utils/application-access'
import {
  createProjectRuntimeHref,
  getApplicationIdFromLocation,
  getApplicationRuntimeEntry,
  getProjectCodeFromLocation,
  getProjectCodeFromPathname,
  getProjectIdFromLocation,
  isProjectRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import { getApplicationAccessContext } from '@jetlinks-web-core/utils/request-context'
import { useMenuStore } from './menu'
import { FORBIDDEN_PATH, NO_MENU_REASON } from '@jetlinks-web-core/router/forbidden'

const $t = i18n.global.t

type EnterApplicationOptions = {
  currentProjectCode?: string
  /** @deprecated 无可访问菜单时统一显示 403，不再使用调用方的回退页面。 */
  fallbackPath?: string
  force?: boolean
  silent?: boolean
    accessUrl?: string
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
  let initializePromise: Promise<BusinessApplicationEntry | undefined> | undefined
  let refreshPromise: Promise<BusinessApplicationEntry | undefined> | undefined

  const loadApplications = async (
    projectCodeHint?: string,
    preferredApplicationId?: string,
  ) => {
    // 裸应用链接没有 Scope 参数或预先复制的会话，先用授权应用列表核验路径身份。
    const pathnameCode = getProjectCodeFromPathname()
    const resolvePathEntry = !preferredApplicationId && !!pathnameCode
      && getRouteQueryParam(window.location, APPLICATION_SCOPE_QUERY_KEY) === null
    const response = await getMyBusinessApplications(resolvePathEntry ? { tenantDomain: false } : {}).catch((err: unknown) => {
      if (isBusinessApplicationEndpointMissing(err)) return err
      throw err
    })

    if (isBusinessApplicationEndpointMissing(response)) {
      if (preferredApplicationId && !isProjectApplicationScope(preferredApplicationId)) {
        throw new ApplicationEntryUnavailableError()
      }
      // 兼容未部署业务应用能力的 SaaS 后端，继续走普通菜单加载。
      applications.value = []
      currentApplication.value = undefined
      scopeSupported.value = false
      setApplicationScope()
      initialized.value = true
      return undefined
    }

    const result = normalizeBusinessApplications<BusinessApplicationEntity>(response)
    const pathApplicationId = resolvePathEntry ? result.find(item => item.id === pathnameCode)?.id : undefined
    const entries = withProjectEntry(result, projectCodeHint, preferredApplicationId || pathApplicationId)
    // 项目入口先保留项目菜单，默认应用由运行端根据角色决定。
    const selected = selectInitialApplication(entries, preferredApplicationId || pathApplicationId)
    const allowDirectApplicationFallback = Boolean(
      preferredApplicationId
      && preferredApplicationId === getApplicationIdFromLocation()
      && result.length === 0,
    )
    if (preferredApplicationId && !isProjectApplicationScope(preferredApplicationId) && !selected && !allowDirectApplicationFallback) {
      throw new ApplicationEntryUnavailableError()
    }

    applications.value = entries
    currentApplication.value = selected
    scopeSupported.value = true
    setApplicationScope(selected?.id || (allowDirectApplicationFallback ? preferredApplicationId : undefined))
    initialized.value = true
    return selected
  }

  const initialize = (projectCodeHint?: string) => {
    if (initialized.value) return Promise.resolve(currentApplication.value)
    if (initializePromise) return initializePromise

    loading.value = true
    initializePromise = loadApplications(projectCodeHint, getApplicationRuntimeEntry().applicationId)

    return initializePromise.finally(() => {
      loading.value = false
      initializePromise = undefined
    })
  }

  const refreshApplications = (projectCodeHint?: string) => {
    if (refreshPromise) return refreshPromise

    // Header 快捷入口与项目应用管理共享此状态；重拉时保留当前作用域，避免刷新列表改变菜单上下文。
    refreshPromise = (async () => {
      if (initializePromise) await initializePromise
      loading.value = true
      const preferredApplicationId = currentApplication.value?.id || getApplicationRuntimeEntry().applicationId
      return loadApplications(projectCodeHint, preferredApplicationId)
    })()

    return refreshPromise.finally(() => {
      loading.value = false
      refreshPromise = undefined
    })
  }

  const enterProject = async (
    projectEntry: BusinessApplicationEntry,
    options: EnterApplicationOptions = {},
  ) => {
    const result = await useMenuStore().queryMenus(PROJECT_APPLICATION_SCOPE)
    if (!result?.applied) return false

    const projectCode = normalizeText(projectEntry.projectCode)
      || getCurrentProjectContext(options.currentProjectCode).projectCode
    const path = result.firstMenuPath || `${FORBIDDEN_PATH}?reason=${NO_MENU_REASON}`

    // 直登应用时可能没有父项目会话。只在用户明确切回项目后交接当前凭证。
    const source = getProjectStorage(getProjectIdFromLocation())
    if (source?.token && source.domain === projectCode) {
      setProjectStorage(projectCode, {
        ...source,
        scope: undefined,
        name: source.projectName || projectEntry.name,
      })
    }
    currentApplication.value = projectEntry
    setApplicationScope()
    window.location.assign(createProjectRuntimeHref(projectCode, path))
    return true
  }

  // 从应用根路由进入，由目标应用加载菜单后重定向，避免携带当前项目的菜单路径。
  const enterBusinessApplication = async (
    nextApplication: BusinessApplicationEntry,
    options: EnterApplicationOptions = {},
  ) => {
    // 请求失败时保留当前应用；成功但无菜单时仍进入目标应用，由目标入口确认并显示无菜单提示。
    await preflightBusinessApplicationMenus(nextApplication.id)

    const customDomain = typeof nextApplication.configuration?.customDomain === 'string'
      ? nextApplication.configuration.customDomain
      : ''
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

    currentApplication.value = nextApplication
    setApplicationScope(nextApplication.id)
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

    switching.value = true
    try {
      return await enterApplication(nextApplication)
    } catch (error) {
      onlyMessage($t('components.BusinessApplicationSwitcher.switchFailed', { name: nextApplication.name }), 'error')
      console.error('[Business Application] Failed to switch application:', error)
      return false
    } finally {
      switching.value = false
    }
  }

  const enterFirstApplication = async (options: EnterApplicationOptions = {}) => {
    if (switching.value) return false

    switching.value = true
    try {
      await initialize(options.currentProjectCode)
      const firstApplication = applications.value.find(item => !isProjectEntry(item))
      if (!firstApplication) return false

      return await enterApplication(firstApplication, {
        ...options,
        force: true,
      })
    } catch (error) {
      if (!options.silent) {
        onlyMessage($t('components.BusinessApplicationSwitcher.switchFailed', {
          name: applications.value.find(item => !isProjectEntry(item))?.name || '',
        }), 'error')
      }
      console.error('[Business Application] Failed to enter first application:', error)
      return false
    } finally {
      switching.value = false
    }
  }

  const init = () => {
    applications.value = []
    currentApplication.value = undefined
    loading.value = false
    switching.value = false
    initialized.value = false
    scopeSupported.value = true
    initializePromise = undefined
    refreshPromise = undefined
  }

  return {
    applications,
    currentApplication,
    loading,
    switching,
    initialized,
    scopeSupported,
    initialize,
    refreshApplications,
    switchApplication,
    enterFirstApplication,
    init,
  }
})
