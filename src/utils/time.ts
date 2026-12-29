import dayjs from 'dayjs'

type Timestamp = number | string | Date | null | undefined

// 同一张表通常只用一个时区。只复用上一次的格式化器，避免按任意输入永久缓存。
let lastZone: string | undefined
let lastFormatter: Intl.DateTimeFormat | undefined

function zonedTime(millis: number, timeZone: string): string {
  if (!lastFormatter || lastZone !== timeZone) {
    lastFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    })
    lastZone = timeZone
  }
  const fields = Object.fromEntries(lastFormatter.formatToParts(millis).map(p => [p.type, p.value]))
  return `${fields.year.padStart(4, '0')}-${fields.month}-${fields.day} ${fields.hour}:${fields.minute}:${fields.second}`
}

/** 仅展示绝对时刻。无偏移的历史时间文本不能按浏览器时区重新解释。 */
export function formatDateTime(value: Timestamp, timeZone?: string): string {
  if (typeof value === 'string') {
    if (!/^[+-]?\d+$/.test(value.trim())) return ''
    value = Number(value)
  }
  const millis = value instanceof Date ? value.getTime() : value
  if (typeof millis !== 'number' || !Number.isSafeInteger(millis)) return ''
  const time = dayjs(millis)
  if (!time.isValid()) return ''
  if (timeZone) {
    try {
      return zonedTime(millis, timeZone)
    } catch {
      // 可选偏好不受当前浏览器支持时，沿用本地展示。
    }
  }
  return time.format('YYYY-MM-DD HH:mm:ss')
}

export function formatDate(value: Timestamp, timeZone?: string): string {
  return formatDateTime(value, timeZone).split(' ')[0]
}

export function formatTime(value: Timestamp, timeZone?: string): string {
  return formatDateTime(value, timeZone).slice(-8)
}
