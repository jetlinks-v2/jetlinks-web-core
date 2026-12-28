import { setApplicationScope } from '@jetlinks-web-core/utils/application-scope'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  createProjectPathRuntimeHref,
  getProjectCodeFromPathname,
  normalizeBasePath,
  normalizeProjectHashPath,
} from '@jetlinks-web-core/utils/project-path'

export const ERROR_HOME_HREF = '/#/'

type LocationTarget = Pick<Location, 'href'>
  & Partial<Pick<Location, 'assign' | 'reload' | 'origin' | 'pathname' | 'search'>>
type HistoryTarget = Partial<Pick<History, 'replaceState'>>

export const navigateToErrorHome = (locationTarget: LocationTarget = window.location) => {
  if (typeof locationTarget.assign === 'function') {
    locationTarget.assign(ERROR_HOME_HREF)
    return
  }
  locationTarget.href = ERROR_HOME_HREF
}

export const resolveErrorProjectRuntimeHref = (
  hashPath = '/workbench',
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
) => {
  const normalizedHash = normalizeProjectHashPath(hashPath)
  const basePath = normalizeBasePath(import.meta.env?.BASE_URL)
  if (isPrivateDeployment()) {
    return `${basePath}#${normalizedHash}`
  }
  const projectCode = getProjectCodeFromPathname(pathname, basePath)
    || (String(import.meta.env?.VITE_APP_RUNTIME_SCOPE || '').trim().toLowerCase() === 'project'
      ? decodeURIComponent(String(import.meta.env?.VITE_APP_PROJECT_CODE || '')).trim()
      : '')
  if (projectCode) {
    return createProjectPathRuntimeHref(projectCode, normalizedHash)
  }
  return `${basePath}#${normalizedHash}`
}

/** 退出当前标签页的模块应用运行态并切回项目壳文档。 */
export const navigateToErrorProjectRuntime = (
  hashPath = '/workbench',
  locationTarget: LocationTarget = window.location,
  historyTarget: HistoryTarget | undefined = typeof window !== 'undefined' ? window.history : undefined,
) => {
  setApplicationScope()
  const targetHref = resolveErrorProjectRuntimeHref(hashPath, locationTarget.pathname || '/')
  const baseOrigin = locationTarget.origin || 'http://localhost'
  const targetUrl = new URL(targetHref, baseOrigin)
  const resolvedHref = locationTarget.origin ? targetUrl.href : targetHref

  if (
    locationTarget.origin
    && targetUrl.origin === locationTarget.origin
    && targetUrl.pathname === locationTarget.pathname
    && targetUrl.search === (locationTarget.search ?? '')
    && typeof historyTarget?.replaceState === 'function'
    && typeof locationTarget.reload === 'function'
  ) {
    historyTarget.replaceState(null, '', targetUrl.href)
    locationTarget.reload()
    return
  }

  if (typeof locationTarget.assign === 'function') {
    locationTarget.assign(resolvedHref)
    return
  }
  locationTarget.href = resolvedHref
}
