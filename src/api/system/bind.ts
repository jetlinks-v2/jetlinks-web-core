import axios from 'axios'
import { TOKEN_KEY } from '@jetlinks-web/constants'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import { langKey } from '@jetlinks-web-core/utils/consts'
import { getRequestBaseApi, stripEdgeRequestHeaders } from '@jetlinks-web-core/utils/request-context'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'

export interface BindingContext {
  tenantDomain: string
  token: string
  signal: AbortSignal
}

export interface BindingInfo {
  applicationName?: string
  applicationProvider?: string
  result?: { userId?: string; name?: string; avatar?: string }
}

const client = axios.create({ timeout: 15000, withCredentials: false })

export async function bindingRequest<T>(context: BindingContext, url: string, data?: unknown) {
  const { tenantDomain, token, signal } = context
  const headers: Record<string, string> = {}
  const language = localStorage.getItem(langKey)
  if (language) headers[langKey] = language
  if (tenantDomain) headers['X-Tenant-Domain'] = tenantDomain
  if (token) headers[TOKEN_KEY] = token
  const baseURL = getProjectStorage(tenantDomain)?.apiUrl || getRequestBaseApi() || '/'
  stripEdgeRequestHeaders(headers, { baseURL, url })
  const response = await client.request<AxiosResponseRewrite<T> & { message?: string }>({
    method: data === undefined ? 'GET' : 'POST', url, baseURL, headers, data, signal,
  })
  const payload = response.data
  if (!(payload.success ?? payload.status === 200)) throw new Error(payload.message)
  return { ...payload, success: true }
}

// 三方应用账户信息
export const applicationInfo = (code: string, context: BindingContext) =>
  bindingRequest<BindingInfo>(context, `/application/sso/bind-code/${encodeURIComponent(code)}`)
// 立即绑定
export const bindAccount = (code: string, context: BindingContext) =>
  bindingRequest<boolean>(context, `/application/sso/me/bind/${encodeURIComponent(code)}`, {})
