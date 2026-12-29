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

function timestamp(value: Timestamp): number | undefined {
  if (typeof value === 'string') {
    if (!/^[+-]?\d+$/.test(value.trim())) return
    value = Number(value)
  }
  const millis = value instanceof Date ? value.getTime() : value
  if (typeof millis === 'number' && Number.isSafeInteger(millis) && Math.abs(millis) <= 8.64e15) return millis
}

/** 仅展示绝对时刻。无偏移的历史时间文本不能按浏览器时区重新解释。 */
export function formatDateTime(value: Timestamp, timeZone?: string): string {
  const millis = timestamp(value)
  if (millis === undefined) return ''
  if (timeZone) {
    try {
      return zonedTime(millis, timeZone)
    } catch {
      // 可选偏好不受当前浏览器支持时，沿用本地展示。
    }
  }
  return dayjs(millis).format('YYYY-MM-DD HH:mm:ss')
}

export function formatDate(value: Timestamp, timeZone?: string): string {
  return formatDateTime(value, timeZone).split(' ')[0]
}

export function formatTime(value: Timestamp, timeZone?: string): string {
  return formatDateTime(value, timeZone).slice(-8)
}

const dateTime = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/

/** 按来源时区解释本地日期时间。跳时和回拨重叠都不能静默选择一个时刻。 */
export function parseDateTime(value: Timestamp, timeZone?: string): number {
  const millis = timestamp(value)
  if (millis !== undefined) return millis
  const parts = typeof value === 'string' && dateTime.exec(value.trim())
  if (!parts) throw new RangeError('Invalid date time')
  const [, date, hm, seconds = '00', fraction = '', offset] = parts
  const local = `${date}T${hm}:${seconds}.${fraction.slice(0, 3).padEnd(3, '0')}`
  const wall = Date.parse(local + 'Z')
  if (!Number.isFinite(wall) || new Date(wall).toISOString() !== local + 'Z') throw new RangeError('Invalid date time')
  if (offset) {
    const instant = Date.parse(local + offset.replace(/^([+-]\d\d)(\d\d)$/, '$1:$2'))
    if (!Number.isFinite(instant) || Math.abs(wall - instant) > 18 * 3600000) throw new RangeError('Invalid offset')
    return instant
  }

  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  // 从目标日期前后取得可能的偏移，再用同一时区回显校验。不能假定夏令时总是切换一小时。
  const second = Math.floor(wall / 1000) * 1000
  const candidates = new Set<number>()
  for (const sample of [second - 86400000, second + 86400000]) {
    const clock = zonedTime(sample, zone).replace(' ', 'T')
    const candidate = wall - (Date.parse(clock + 'Z') - sample)
    if (zonedTime(candidate, zone).replace(' ', 'T') === local.slice(0, 19)) candidates.add(candidate)
  }
  if (candidates.size !== 1) throw new RangeError('Missing or ambiguous local time')
  return [...candidates][0]
}
