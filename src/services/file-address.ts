import { fileReadPath, isPlatformFileUrl, resolveFileUrl } from '@jetlinks-web-core/utils/file-url'
import { getImage } from '@jetlinks-web/utils'
import { TOKEN_KEY_URL } from '@jetlinks-web/constants'
import { getApplicationAccessContext, getBaseApi } from '@jetlinks-web-core/utils/request-context'

export const FileStatic = '/file/upload'
export const FileStaticPath = () => `${getBaseApi()}${FileStatic}`
export { isPlatformFileUrl }

export function getFileUrlById(id: string, thumb?: string): string {
  if (!id) return ''
  const bundled = resolveFileUrl(id)
  if (bundled) return bundled
  const { apiUrl, token } = getApplicationAccessContext()
  const path = fileReadPath(id, token ? new URLSearchParams([[TOKEN_KEY_URL, token]]) : undefined, thumb)
  if (!path) return id
  const base = (apiUrl || '').replace(/\/+$/, '')
  // 在云端页面展示已带边端路由的文件时，读取请求仍须抵达原设备。
  const edge = id.split(/[?#]/, 1)[0].match(/(\/edge\/device\/[\w-]+\/_)\/file\//)?.[1]
  return base + (edge && !base.endsWith(edge) ? edge : '') + path
}

export const getImageUrl = (id: string, thumb?: string) =>
  id?.startsWith('localhost/') ? getImage(id.replace('localhost', '')) : getFileUrlById(id, thumb)

export type FileReadSource = 'platform' | 'external'

/** 由业务标记独立文件库，不能用域名判断归属：同库迁址和外部文件都可能带旧域名。 */
export function getFileReadUrl(value?: string | null, source: FileReadSource = 'platform'): string {
  if (source === 'external' && value && /^(?:https?:)?\/\//i.test(value)) return value
  return value && isPlatformFileUrl(value) ? getFileUrlById(value) : value ?? ''
}

export function getFileReadFallbackUrl(value?: string | null, source: FileReadSource = 'platform'): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw || source === 'external' || !/^(?:https?:)?\/\//i.test(raw) || !isPlatformFileUrl(raw)) return ''
  const resolved = getFileReadUrl(raw, source)
  if (!resolved || resolved === raw || !resolved.includes('/file/_read')) return ''
  if (typeof window !== 'undefined' && window?.location) {
    let target: URL
    try { target = new URL(raw, window.location.href) } catch { return '' }
    if (window.location.protocol === 'https:' && target.protocol === 'http:') return ''
    if (window.location.origin && target.origin === window.location.origin) return ''
  }
  return raw
}

export function getFileDownloadUrl(value: string): string {
  const url = getFileReadUrl(value)
  const [path, query] = url.split('?', 2)
  if (!path.endsWith('/file/_read') || !query) return url
  const params = new URLSearchParams(query)
  params.set('attachment', 'true')
  return path + '?' + params
}
