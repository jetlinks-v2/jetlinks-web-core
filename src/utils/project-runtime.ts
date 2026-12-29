import {
  createModuleAppPathRuntimeHref,
  createProjectPathRuntimeHref,
  getApplicationIdFromLocation,
  getModuleAppIdFromPathname,
  getProjectIdFromLocation,
  normalizeBasePath,
  getProjectCodeFromLocation as getProjectCodeFromPathnameLocation,
  normalizeProjectHashPath,
} from './project-path'
import { getProjectStorage, isProjectStorageEnabled } from './project-storage'
import { isPrivateDeployment } from './deployment'
import { edgeDefaultUrl, isCloud, isSaaS, isSubApp } from './consts'
import {
  APPLICATION_SCOPE_QUERY_KEY,
  createApplicationRuntimeHref,
  getRouteQueryParam,
  isProjectApplicationScope,
  normalizeApplicationScope,
  normalizeModuleAppId,
  readStoredApplicationScope,
  resolveApplicationRuntimeEntry,
  setApplicationScope,
} from './application-scope'

export {
  createModuleAppPathRuntimeHref,
  getApplicationIdFromLocation,
  getApplicationIdFromPathname,
  getModuleAppIdFromLocation,
  getModuleAppIdFromPathname,
  getProjectCodeFromPathname,
  getProjectIdFromLocation,
  getProjectIdFromPathname,
} from './project-path'

export { createApplicationRuntimeHref }

export type ProjectRuntimeScope = 'auto' | 'tenant' | 'project'
export type RuntimeScope = ProjectRuntimeScope

export interface ProjectRuntimeConfig {
  scope: ProjectRuntimeScope
  projectCode: string
  basePath: string
  fixedProject: boolean
  projectStorageEnabled: boolean
}

const getProjectContext = () => {
    if (!isProjectStorageEnabled()) {
        return undefined
    }

    const projectId = getProjectIdFromLocation()
    if (!projectId) {
        return undefined
    }

    return {
        projectId,
        storage: getProjectStorage(projectId)
    }
}

const normalizeRuntimeScope = (value: unknown): ProjectRuntimeScope => {
  const scope = String(value || '').trim().toLowerCase()
  return scope === 'tenant' || scope === 'project' ? scope : 'auto'
}

const normalizeProjectCode = (value: unknown) => {
  if (typeof value !== 'string') return ''
  return decodeURIComponent(value).trim()
}

export const getProjectRuntimeConfig = (): ProjectRuntimeConfig => {
  const scope = normalizeRuntimeScope(import.meta.env.VITE_APP_RUNTIME_SCOPE)
  const fixedProject = scope === 'project'
  const projectStorageEnabled = scope === 'auto' && isProjectStorageEnabled()
  const configuredCode = fixedProject ? normalizeProjectCode(import.meta.env.VITE_APP_PROJECT_CODE) : ''
  const basePath = normalizeBasePath(import.meta.env.BASE_URL)
  const moduleAppId = getModuleAppIdFromPathname(window.location.pathname, basePath)
  let projectCode = ''

  if (isPrivateDeployment() && (fixedProject || moduleAppId)) {
    // 私有化安装目录和 /app/default/{appId} 占位编码不能作为项目编码。
    projectCode = configuredCode
  } else if (!getApplicationIdFromLocation() && scope !== 'tenant' && !window.location.pathname.includes(edgeDefaultUrl)) {
    // 边缘代理与项目共用构建；首次打开代理页时 terminal 可能尚未写入。
    projectCode = getProjectCodeFromPathnameLocation() || configuredCode
  }

  return {
    scope,
    projectCode,
    basePath,
    fixedProject,
    projectStorageEnabled,
  }
}

export const getProjectCodeFromLocation = () => getProjectRuntimeConfig().projectCode

const normalizeBaseEntryPathname = (pathname: string) => (
  pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '')
)

/** 旧单段应用链接与项目共用路径，显式 Scope、模块应用三段路径、私有化安装目录和已有项目 ID、域名的入口无须再匹配。 */
export const getLegacyApplicationPathCode = () => {
  const { basePath } = getProjectRuntimeConfig()
  if (getModuleAppIdFromPathname(window.location.pathname, basePath)) return ''
  const code = getProjectCodeFromPathnameLocation()
  if (!code || getRouteQueryParam(window.location, APPLICATION_SCOPE_QUERY_KEY) !== null) return ''
  // 私有化非根安装目录（含 /iot、/iot/、/iot/index.html）绝不能误识别为旧单段应用 ID；根部署 BASE_URL=/ 的裸应用入口保留兼容。
  if (
    isPrivateDeployment()
    && basePath !== '/'
    && normalizeBaseEntryPathname(window.location.pathname) === normalizeBaseEntryPathname(basePath)
  ) {
    return ''
  }
  const project = getProjectStorage(code)
  return project?.id && project.domain === code && !project.scope ? '' : code
}

/** 私有化根目录部署（scope=auto, BASE_URL=/）下携带显式应用 Scope（如旧单段链接重定向后的 ?applicationScope=alpha）时保留应用运行态。 */
const hasPrivateExplicitApplicationScope = () => {
  if (!isPrivateDeployment() || isSubApp) return false
  const { scope } = getProjectRuntimeConfig()
  if (scope === 'tenant') return false
  const queryScope = getRouteQueryParam(window.location, APPLICATION_SCOPE_QUERY_KEY)
  if (queryScope !== null) {
    const normalized = normalizeApplicationScope(queryScope)
    return Boolean(normalized) && !isProjectApplicationScope(normalized)
  }
  const stored = readStoredApplicationScope(window.location)
  return Boolean(stored) && !isProjectApplicationScope(stored)
}

export const isProjectRuntime = () => {
  const { fixedProject, projectCode, basePath } = getProjectRuntimeConfig()
  return (fixedProject && isPrivateDeployment())
    || !!projectCode
    || !!getApplicationIdFromLocation()
    || !!getModuleAppIdFromPathname(window.location.pathname, basePath)
    || hasPrivateExplicitApplicationScope()
}

/** 默认租户导航仅属于云运营端主入口，不扩散到项目、应用或嵌入式运行态。 */
export const isCloudTenantRuntime = (): boolean => (
  isCloud && !isProjectRuntime() && !isSubApp
)

export const normalizeProjectRuntimePath = (path = '') => {
  const nextPath = normalizeProjectHashPath(path)
  const projectMatch = nextPath.match(/^\/project\/([^/?#]+)(\/.*)?$/)

  if (projectMatch) {
    return normalizeProjectHashPath(projectMatch[2] || '/')
  }

  return nextPath
}

export const createProjectRuntimeHref = (projectCode: string, path = '/') => {
  const runtimeConfig = getProjectRuntimeConfig()
  const hashPath = normalizeProjectRuntimePath(path)

  // SaaS 也会使用 project scope；只有私有化部署使用构建基础路径而不拼接项目 ID。
  if (isPrivateDeployment()) {
    return `${runtimeConfig.basePath}#${hashPath}`
  }

  return createProjectPathRuntimeHref(projectCode, hashPath)
}

/** 生成固定模块 appId 独立标签页路径：`/app/{projectCode}/{appId}/#/...`（私有化支持 `${basePath}app/{projectCode|default}/{appId}/#/...`）。 */
export const createModuleAppRuntimeHref = (
  appId: string,
  path = '/',
  projectCode?: string,
) => {
  const normalizedAppId = normalizeModuleAppId(appId)
  if (!normalizedAppId) return ''

  const runtimeConfig = getProjectRuntimeConfig()
  const normalizedPath = normalizeProjectRuntimePath(path)
  const resolvedProjectCode = isPrivateDeployment()
    ? (projectCode || runtimeConfig.projectCode || 'default')
    : (projectCode || getProjectCodeFromLocation() || getProjectIdFromLocation() || 'default')
  const basePath = isPrivateDeployment() ? runtimeConfig.basePath : '/'

  return createModuleAppPathRuntimeHref(resolvedProjectCode, normalizedAppId, normalizedPath, basePath)
}

// 当前页派生的链接沿用应用身份，显式切回项目仍走 createProjectRuntimeHref。
export const createCurrentRuntimeHref = (path = '/') => {
  const entry = getApplicationRuntimeEntry()
  if (entry.type === 'application') {
    return entry.kind === 'module'
      ? createModuleAppRuntimeHref(entry.applicationId, path)
      : createApplicationRuntimeHref(entry.applicationId, path)
  }
  return createProjectRuntimeHref(getProjectCodeFromLocation() || getProjectIdFromLocation(), path)
}

/** 退出当前标签页的模块/应用运行态并切回项目壳文档。 */
export const navigateToProjectRuntime = (
  path = '/workbench',
  projectCode = getProjectCodeFromLocation() || getProjectIdFromLocation(),
) => {
  setApplicationScope()
  const targetHref = createProjectRuntimeHref(projectCode, path)
  const targetUrl = new URL(targetHref, window.location.origin)
  const { location, history } = window
  if (
    targetUrl.origin === location.origin
    && targetUrl.pathname === location.pathname
    && targetUrl.search === location.search
    && typeof history?.replaceState === 'function'
    && typeof location.reload === 'function'
  ) {
    history.replaceState(null, '', targetUrl.href)
    location.reload()
    return
  }
  location.assign(targetUrl.href)
}

export const redirectLegacyProjectHash = (hash = window.location.hash) => {
  const match = hash.match(/^#\/?project\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?$/)

  if (!match) {
    return false
  }

  const [, projectId, path = '/', query = ''] = match
  window.location.href = createProjectRuntimeHref(projectId, `${path}${query}`)
  return true
}

/** App identity is independent of whether this deployment supports SaaS project storage. */
export const getApplicationRuntimeEntry = () => resolveApplicationRuntimeEntry(
  isProjectRuntime(),
  getProjectContext()?.storage?.scope,
  !!isSubApp,
)

/** SaaS 项目主入口，不包括独立应用或嵌入的子应用。 */
export const isSaaSProjectRuntime = () => (
  isSaaS && !isSubApp && getApplicationRuntimeEntry().type === 'project'
)

export const isApplicationRuntime = () => getApplicationRuntimeEntry().type === 'application'

export const isModuleApplicationRuntime = () => {
  const entry = getApplicationRuntimeEntry()
  return entry.type === 'application' && entry.kind === 'module'
}

const DEFAULT_PROJECT_ENTRY_HASHES = new Set(['#/', '#/workbench', '#/403?reason=no-menu'])

export const PROJECT_ACCOUNT_HOME_HASH = '#/account/center?tab=BasicInfo'

/** 名单迟到时只允许从原入口或首屏默认落点继续跳转，用户已主动选择的页面优先。 */
export const isCurrentProjectEntry = (source: URL, options?: { allowAccountHome?: boolean }) => {
  const location = window.location
  return location.pathname === source.pathname && getApplicationRuntimeEntry().type === 'project'
    && getRouteQueryParam(location, APPLICATION_SCOPE_QUERY_KEY) === null
    && (
      location.hash === source.hash
      || DEFAULT_PROJECT_ENTRY_HASHES.has(location.hash)
      || (Boolean(options?.allowAccountHome) && location.hash === PROJECT_ACCOUNT_HOME_HASH)
    )
}
