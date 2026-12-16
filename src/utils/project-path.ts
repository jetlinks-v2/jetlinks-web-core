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

/** 入口类型由路径确定。缺少应用 ID 时也不能把 app 当作项目编码。 */
export const parseRuntimePathEntry = (
  pathname = typeof window === 'undefined' ? '' : window.location.pathname,
): RuntimePathEntry => {
  const [first, second] = pathname.replace(/^\/+/, '').split('/')
  const code = normalizeSegment(first)
  if (code === 'app') {
    const id = normalizeSegment(second)
    return id ? { type: 'app', id, storageKey: id } : { type: 'root' }
  }
  return code && !reservedPaths.has(code)
    ? { type: 'project', code, storageKey: code }
    : { type: 'root' }
}

export const getProjectCodeFromPathname = (pathname?: string) => {
  const entry = parseRuntimePathEntry(pathname)
  return entry.type === 'project' ? entry.code : ''
}

export const getApplicationIdFromPathname = (pathname?: string) => {
  const entry = parseRuntimePathEntry(pathname)
  return entry.type === 'app' ? entry.id : ''
}

/** 兼容业务模块的存储键，不能直接作为租户域名使用。 */
export const getProjectIdFromPathname = (pathname?: string) => {
  const entry = parseRuntimePathEntry(pathname)
  return entry.type === 'root' ? '' : entry.storageKey
}

export const getProjectCodeFromLocation = () => getProjectCodeFromPathname()
export const getApplicationIdFromLocation = () => getApplicationIdFromPathname()
export const getProjectIdFromLocation = () => getProjectIdFromPathname()

export const createApplicationPathRuntimeHref = (applicationId: string, path = '/') =>
  `/app/${encodeURIComponent(applicationId.trim())}/#${normalizeProjectHashPath(path)}`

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
