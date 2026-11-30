import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { BasicLayoutVariant } from '@jetlinks-web-core/layout/runtime/layoutVariant'

interface ApplicationRequest {
  get<T>(url: string, data?: unknown, config?: Record<string, unknown>): Promise<AxiosResponseRewrite<T>>
  post<T>(url: string, data?: unknown, config?: Record<string, unknown>): Promise<AxiosResponseRewrite<T>>
}

const applicationRequest = request as ApplicationRequest

export interface BusinessApplicationConfiguration {
  layoutVariant?: BasicLayoutVariant
  [key: string]: unknown
}

export interface BusinessApplicationEntity {
  id: string
  projectId: string
  templateId: string
  name: string
  icon?: string
  description?: string
  configuration?: BusinessApplicationConfiguration
  state?: string | { value: string; text?: string }
}

export const uiList = () => request.get('/system/resources/ui', undefined, { applicationScope: false })

/** 确认裸路径的入口身份时，避免把尚未确认的应用 ID 当作租户域名发送。 */
export const getMyBusinessApplications = (options: { tenantDomain?: false } = {}) => (
  // Older deployments may not expose this optional endpoint; the store handles fallback.
  applicationRequest.get<BusinessApplicationEntity[]>('/business-application/me', undefined, {
    hiddenError: true,
    applicationScope: false,
    ...options,
  })
)

export interface BusinessApplicationEntry {
  location: string
  provider: string
  name?: string
  customDomain?: string
}

/** 项目入口沿既有成员准入请求后端生成的目标，不从 URL 接收目标站点。 */
export const getBusinessApplicationEntry = (id: string) => applicationRequest.get<BusinessApplicationEntry>(
  `/business-application/${encodeURIComponent(id)}/_redirect`, undefined,
  { applicationScope: false, tenantDomain: false, hiddenError: true },
)

export const bindMyBusinessApplication = (id: string) => applicationRequest.post<void>(
  `/business-application/${encodeURIComponent(id)}/users/me/_bind`, undefined,
  { applicationScope: false, hiddenError: true },
)
