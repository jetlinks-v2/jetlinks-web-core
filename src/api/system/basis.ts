import { request, type Request } from '@jetlinks-web/core'

// 保存
export const save_api = (data: any) => request.post(`/system/config/scope/_save`, data)
/** 按调用方的请求身份批量读取系统配置。 */
export const getDetails_api = (scopes: readonly string[], client: Pick<Request, 'post'> = request) =>
  client.post('/system/config/scopes', scopes, { applicationScope: false, orgScope: false })

/**
 * 系统版本
 */
export const systemVersion = () => request.get('/system/version', undefined, { projectContext: false, tenantDomain: false })

/**
 * 系统配置信息
 * @param scopes
 */
export const settingDetail = (scopes: string) => request.get(
  `/system/config/${scopes}`,
  {},
  // 登录页 front 配置按项目生效；跳过本地项目会话与组织范围，仍由公共拦截器按当前入口解析并携带项目编码（X-Tenant-Domain）。
  scopes === 'front'
    ? { projectContext: false, orgScope: false }
    : { projectContext: false, tenantDomain: false },
)

/**
 * 判断预处理数据是否开启
 */
export const preprocessorExists = () => request.get(`/command-supports/service/metadataPreprocessor/exists`, undefined, { applicationScope: false, orgScope: false })
