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

export interface NotificationConfigProps {
  metadata: NotificationProviderMetadata
  disabled?: boolean
  /** 业务提供的纯文本示例。预览不读取已保存的配置，也不发起投递。 */
  previewText?: string
}
