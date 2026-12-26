import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { I18nMessages } from '../components/I18n/types'

export interface DocumentHelpConfiguration {
  code: string
  key: string
  content: string
  i18nMessages?: I18nMessages
  enabled?: boolean
}
export type DocumentHelpSettings = Record<string, DocumentHelpConfiguration>

const documentHelpUrl = '/system/config/document-help'

/** 文档管理读取平台配置，与保存时的作用域一致。 */
export const getDocumentHelpSettings = (signal?: AbortSignal): Promise<AxiosResponseRewrite<DocumentHelpSettings>> =>
  request.get(documentHelpUrl, {}, {
    signal, hiddenError: true, projectContext: false, tenantDomain: false, orgScope: false,
  })

export const getDocumentHelpContent = async (point: Pick<DocumentHelpConfiguration, 'code' | 'key'>, signal: AbortSignal): Promise<AxiosResponseRewrite<DocumentHelpConfiguration>> => {
  // 业务点位跟随当前登录态，从 Cloud 进入时只有项目凭证也能读取说明。
  const response: AxiosResponseRewrite<DocumentHelpSettings> = await request.get(documentHelpUrl, {}, { signal, hiddenError: true, orgScope: false })
  const configuration = Object.values(response.result || {}).find(item => item.code === point.code && item.key === point.key)
  const result = configuration || { ...point, content: '', enabled: false }
  return { ...response, data: result, result }
}
