import { createNdJson } from '@jetlinks-web/core'
import type { NdJsonOptions } from '@jetlinks-web/core'
import { getRequestBaseApi, getRequestHeaders } from './request-context'
import { langKey } from './consts'

// 宿主传给 reader 的响应钩子。解析和校验由支持这些钩子的 reader 执行。
type RuntimeNdJsonOptions = Pick<NdJsonOptions, 'handleResponse'> & {
  deserializer?: (text: string) => unknown
  validateResponse?: (response: Response) => void | Promise<void>
}

/** 长连接与普通请求共用项目、应用、认证和语言上下文；取消沿用平台 reader。 */
export const createRuntimeNdJson = (onRequest?: () => void, options?: RuntimeNdJsonOptions) => createNdJson({
  ...options,
  langKey,
  handleRequest(config) {
    const headers = new Headers(config.headers)
    Object.entries(getRequestHeaders({ url: config.url })).forEach(([key, value]) => {
      if (key === 'X-Time-Zone' && headers.has(key)) return
      headers.set(key, value)
    })
    headers.set('Accept', 'application/x-ndjson')
    headers.set('Content-Type', 'application/json')
    onRequest?.()
    return { ...config, baseURL: getRequestBaseApi(), headers }
  },
})
