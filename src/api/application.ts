import { request, type Request } from '@jetlinks-web/core'
import type { BasicLayoutVariant } from '@jetlinks-web-core/layout/runtime/layoutVariant'

const http: Pick<Request, 'get' | 'post'> = request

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

export const uiList = () => request.get('/system/resources/ui', undefined, { applicationScope: false, orgScope: false })

/** 确认裸路径的入口身份时，避免把尚未确认的应用 ID 当作租户域名发送。 */
export const getMyBusinessApplications = (options: { tenantDomain?: false; signal?: AbortSignal } = {}) => (
  http.get<BusinessApplicationEntity[]>('/business-application/me', undefined, {
    hiddenError: true,
    applicationScope: false,
    orgScope: false,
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
export const getBusinessApplicationEntry = (id: string) => http.get<BusinessApplicationEntry>(
  `/business-application/${encodeURIComponent(id)}/_redirect`, undefined,
  { applicationScope: false, orgScope: false, tenantDomain: false, hiddenError: true },
)

export const bindMyBusinessApplication = (id: string) => http.post<void>(
  `/business-application/${encodeURIComponent(id)}/users/me/_bind`, undefined,
  { applicationScope: false, orgScope: false, hiddenError: true },
)
