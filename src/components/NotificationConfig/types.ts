export interface NotificationField {
  id: string
  name: string
  type: 'string' | 'password' | 'int'
}

export interface NotificationProviderMetadata {
  type: string
  id: string
  name: string
  configuration: NotificationField[]
  template: NotificationField[]
}

export type NotificationValues = Record<string, string | number | boolean>

/** 使用调用方的权限和请求上下文，只提交本次连接参数。 */
export type NotificationConfigQuery = (command: string, input: {
  type: string
  provider: string
  configuration: NotificationValues
}) => Promise<unknown>

export interface NotificationConfigProps {
  queryCommand?: NotificationConfigQuery
  metadata: NotificationProviderMetadata
  disabled?: boolean
  /** 业务提供的纯文本示例。预览不读取已保存的配置，也不发起投递。 */
  previewText?: string
}
