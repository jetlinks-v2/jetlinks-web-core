type FileUrlResolver = (id: string) => string | undefined

let resolver: FileUrlResolver | undefined

/** 宿主可提供文件 URL；不安装或返回空值时，文件 API 沿用平台地址。 */
export const installFileUrlResolver = (value: FileUrlResolver): (() => void) => {
  resolver = value
  return () => { if (resolver === value) resolver = undefined }
}

export const resolveFileUrl = (id: string): string | undefined => resolver?.(id)

export function isPlatformFileUrl(value?: string | null): boolean {
  if (typeof value !== 'string' || !value.includes('/file/')) return false
  const path = value.split(/[?#]/, 1)[0].replace(/^(?:https?:)?\/\/[^/]+/i, '')
  if (!path.startsWith('/')) return false
  if (/\/(?:\.|%2e){1,2}\//i.test(path) || /[\\\s]/.test(path)) return false
  // 事务接口、设备自身的文件系统及带第三方签名的对象存储地址不能按平台文件重写。
  if (/\/(?:media\/record|device\/[^/]+\/function)\/file\//i.test(path)
    || /[?&](?:signature|sig|q-signature|x-amz-signature|x-goog-signature|auth_key)=/i.test(value)) return false
  const id = /\/file\/([\w-]+)(?:\.[\w-]*)?$/.exec(path)?.[1]
  return Boolean(id && !['upload', '_read', 'static', '_query', 'system'].includes(id))
}

/**
 * 生成相对读取路径，调用方自行选择项目、边端或发布身份。
 * 只有明确传入文件 ID 的入口才能解析裸 ID，展示字段先用 isPlatformFileUrl 判断。
 */
export function fileReadPath(value: string, credentials?: URLSearchParams, thumb?: string): string {
  const params = new URLSearchParams()
  if (/^[\w-]+$/.test(value)) {
    params.set('fileId', value)
  } else {
    if (/^[\w-]+(?:\.[\w-]*)?(?:[?#].*)?$/.test(value)) value = '/file/' + value
    if (!isPlatformFileUrl(value)) return ''
    const [path, query = ''] = value.split('#', 1)[0].split('?', 2)
    const options = new URLSearchParams()
    new URLSearchParams(query.replace(/\+/g, '%2B')).forEach((item, key) => {
      if (key === 'accessKey' || key === 'thumb' || key === 'attachment') options.append(key, item)
    })
    params.set('url', options.toString() ? path + '?' + options : path)
    if (options.get('accessKey')) credentials = undefined
  }
  credentials?.forEach((item, key) => params.set(key, item))
  if (thumb) params.set('thumb', thumb)
  return '/file/_read?' + params
}
