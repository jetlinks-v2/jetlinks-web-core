import { message } from 'ant-design-vue'

/**
 * 仅提示一次的message
 * @param msg 消息内容
 * @param type 消息类型
 * @param extra 额外配置
 */
export const onlyMessage = (
  msg: string,
  type: 'success' | 'error' | 'warning' = 'success',
  extra?: Partial<Parameters<typeof message.open>[0]>
) => {
  message[type]({
    content: msg,
    key: type,
    ...extra
  })
}

export const accessConfigTypeFilter = (data: any[]): any[] => {
  if (!data) return []
  return data.map((item) => ({ ...item, label: item.name, value: item.id }))
}

export const isFullScreen = () => {
  return !!(
    (document as any).fullscreen ||
    (document as any).mozFullScreen ||
    (document as any).webkitIsFullScreen ||
    (document as any).webkitFullScreen ||
    (document as any).msFullScreen
  )
}
