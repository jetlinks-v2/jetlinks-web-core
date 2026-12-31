const normalizeSegment = (value: unknown) => {
  if (typeof value !== 'string') return ''
  try {
    return decodeURIComponent(value).trim()
  } catch {
    return ''
  }
}

export const normalizeProjectHashPath = (path = '') => {
  const queryIndex = path.indexOf('?')
  const pathname = queryIndex < 0 ? path : path.slice(0, queryIndex)
  const search = queryIndex < 0 ? '' : path.slice(queryIndex + 1)
  const normalizedPath = `/${pathname.replace(/^\/+/, '')}`.replace(/\/+/g, '/')
  return `${normalizedPath}${search ? `?${search}` : ''}`
}

export const isRuntimeRootPath = (pathname = window.location.pathname) => (
  pathname === '/' || pathname === '/index.html'
)

const MODULE_APP_NO_PROJECT = 'default'

// 与共享工具包的非项目入口一致，另保留两段式应用入口。
const reservedPaths = new Set([
  'index.html', 'api', 'assets', 'static', 'public', 'dist', 'login', 'console',
  'application', 'developer', 'account', 'docs', 'oauth', 'share', 'identity-result',
  'init-home', 'edge', 'weixin',
])

type RuntimePathEntry =
  | { type: 'root' }
  | { type: 'project'; code: string; storageKey: string }
  | { type: 'app'; id: string; storageKey: string }
  | { type: 'module-app'; projectCode: string; appId: string; storageKey: string }

const stripBasePrefix = (pathname: string, basePath?: string) => {
  const normalizedBase = normalizeBasePath(basePath)
  if (normalizedBase === '/') return pathname
  const baseNoTrailing = normalizedBase.slice(0, -1)
  if (pathname === baseNoTrailing || pathname === normalizedBase) return '/'
  if (pathname.startsWith(normalizedBase)) {
    return `/${pathname.slice(normalizedBase.length)}`
  }
  return pathname
}

/**
 * 入口类型由路径确定：
 * - `/{projectCode}/` → 项目运行态（storageKey = projectCode）
 * - `/app/{projectCode}/{appId}/` → 独立模块应用与项目共享会话；仅此处 default 表示无项目，共用根会话。
 * - `/app/{applicationId}/` → 历史两段式业务应用入口（独立 storageKey = applicationId）
 * 缺少应用 ID 时也不能把 `app` 当作项目编码。
 */
export const parseRuntimePathEntry = (
  pathname = typeof window === 'undefined' ? '' : window.location.pathname,
  basePath?: string,
): RuntimePathEntry => {
  const stripped = stripBasePrefix(pathname, basePath)
  const segments = stripped.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean)
  if (segments.length > 1 && segments[segments.length - 1].toLowerCase() === 'index.html') {
    segments.pop()
  }
  const [first, second, third] = segments
  const code = normalizeSegment(first)
  if (code === 'app') {
    const secondSegment = normalizeSegment(second)
    const thirdSegment = normalizeSegment(third)
    if (secondSegment && thirdSegment) {
      const projectCode = secondSegment === MODULE_APP_NO_PROJECT ? '' : secondSegment
      return {
        type: 'module-app',
        projectCode,
        appId: thirdSegment,
        storageKey: projectCode,
      }
    }
    return secondSegment ? { type: 'app', id: secondSegment, storageKey: secondSegment } : { type: 'root' }
  }
  return code && !reservedPaths.has(code)
    ? { type: 'project', code, storageKey: code }
    : { type: 'root' }
}

export const getProjectCodeFromPathname = (pathname?: string, basePath?: string) => {
  const entry = parseRuntimePathEntry(pathname, basePath)
  if (entry.type === 'project') return entry.code
  if (entry.type === 'module-app') return entry.projectCode
  return ''
}

export const getApplicationIdFromPathname = (pathname?: string, basePath?: string) => {
  const entry = parseRuntimePathEntry(pathname, basePath)
  return entry.type === 'app' ? entry.id : ''
}

export const getModuleAppIdFromPathname = (pathname?: string, basePath?: string) => {
  const entry = parseRuntimePathEntry(pathname, basePath)
  return entry.type === 'module-app' ? entry.appId : ''
}

/** 兼容业务模块的存储键，不能直接作为租户域名使用。 */
export const getProjectIdFromPathname = (pathname?: string, basePath?: string) => {
  const entry = parseRuntimePathEntry(pathname, basePath)
  return entry.type === 'root' ? '' : entry.storageKey
}

export const getProjectCodeFromLocation = () => getProjectCodeFromPathname()
export const getApplicationIdFromLocation = () => getApplicationIdFromPathname()
export const getModuleAppIdFromLocation = () => getModuleAppIdFromPathname()
export const getProjectIdFromLocation = () => getProjectIdFromPathname()

export const createApplicationPathRuntimeHref = (applicationId: string, path = '/') =>
  `/app/${encodeURIComponent(applicationId.trim())}/#${normalizeProjectHashPath(path)}`

export const createModuleAppPathRuntimeHref = (
  projectCode: string,
  appId: string,
  path = '/',
  basePath = '/',
) => {
  const normalizedAppId = normalizeSegment(appId)
  if (!normalizedAppId) return ''
  const normalizedProjectCode = normalizeSegment(projectCode) || MODULE_APP_NO_PROJECT
  const base = normalizeBasePath(basePath)
  return `${base}app/${encodeURIComponent(normalizedProjectCode)}/${encodeURIComponent(normalizedAppId)}/#${normalizeProjectHashPath(path)}`
}

export const createProjectPathRuntimeHref = (projectCode: string, path = '/') => {
  const normalizedProjectCode = normalizeSegment(projectCode)
  const hashPath = normalizeProjectHashPath(path)
  return normalizedProjectCode
    ? `/${encodeURIComponent(normalizedProjectCode)}/#${hashPath}`
    : `/#${hashPath}`
}

export const normalizeBasePath = (value: unknown) => {
  const basePath = typeof value === 'string' ? value.trim() : ''
  if (!basePath || basePath === './') return '/'
  return `/${basePath.replace(/^\/+|\/+$/g, '')}/`.replace(/\/+/g, '/')
}
