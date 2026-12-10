import type { DeviceConnectionRates, DeviceSessionInfo, ViewState } from '../types'
import { deviceSessionCounter, deviceSessionTimestamp } from '../deviceSessionPresentation'
import { formatAllocationBytes } from '../allocationPresentation'
import { formatCompactNumber } from '../../../utils/numberFormat'

export const deviceObservationMetrics = ['receive', 'send', 'messages', 'pending'] as const
export type DeviceObservationMetric = typeof deviceObservationMetrics[number]
export const deviceObservationMetricColors = { receive: '#1677ff', send: '#13a8a8', messages: '#722ed1', pending: '#d46b08' }
interface ConnectionCounter { key: string; physicalKey?: string; sampledAt?: number; receive?: string; send?: string; messages?: string }
export interface DeviceObservationSample {
  sampledAt: number; connections?: ConnectionCounter[]; rates?: DeviceConnectionRates; pending?: number; interrupted?: boolean
}
export interface DeviceObservationSnapshot extends DeviceObservationSample {
  online?: boolean
  complete: boolean
  requestErrors?: number
}

function readRates(value: unknown, at: number): DeviceConnectionRates | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Record<string, unknown>, sampledAt = deviceSessionTimestamp(raw.sampledAt)
  const { receive, send, messages, windowMillis } = raw
  if (sampledAt === undefined || typeof windowMillis !== 'number' || !Number.isSafeInteger(windowMillis) || windowMillis <= 0
    || typeof receive !== 'number' || !Number.isFinite(receive) || receive < 0
    || typeof send !== 'number' || !Number.isFinite(send) || send < 0
    || typeof messages !== 'number' || !Number.isFinite(messages) || messages < 0) return undefined
  return at >= sampledAt && at - sampledAt < windowMillis ? { receive, send, messages, sampledAt, windowMillis } : undefined
}

function aggregateRates(rates: readonly (DeviceConnectionRates | undefined)[]): DeviceConnectionRates | undefined {
  const first = rates[0]
  if (!first) return undefined
  let receive = 0, send = 0, messages = 0, sampledAt = first.sampledAt, latest = sampledAt
  for (const rate of rates) {
    if (!rate || rate.windowMillis !== first.windowMillis) return undefined
    receive += rate.receive; send += rate.send; messages += rate.messages
    sampledAt = Math.min(sampledAt, rate.sampledAt); latest = Math.max(latest, rate.sampledAt)
  }
  return Number.isFinite(receive) && Number.isFinite(send) && Number.isFinite(messages) && latest - sampledAt < first.windowMillis
    ? { receive, send, messages, sampledAt, windowMillis: first.windowMillis } : undefined
}

/** Decode the bounded, schema-described snapshot without coercing missing counters to zero. */
export function readDeviceObservationSnapshot(value: unknown): DeviceObservationSnapshot | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Record<string, unknown>, sampledAt = deviceSessionTimestamp(raw.sampledAt)
  if (sampledAt === undefined || typeof raw.complete !== 'boolean') return undefined
  let connections: ConnectionCounter[] | undefined
  if (Array.isArray(raw.connections) && raw.connections.length <= 1024) {
    const keys = new Set<string>(), physicalKeys = new Set<string>()
    connections = []
    for (const item of raw.connections) {
      if (!item || typeof item !== 'object' || typeof item.key !== 'string' || !item.key || keys.has(item.key)) { connections = undefined; break }
      keys.add(item.key)
      const physicalKey = typeof item.physicalKey === 'string' && item.physicalKey.trim() ? item.physicalKey : undefined
      if (physicalKey && physicalKeys.has(physicalKey)) { connections = undefined; break }
      if (physicalKey) physicalKeys.add(physicalKey)
      connections.push({ key: item.key, physicalKey, sampledAt: deviceSessionTimestamp(item.sampledAt), receive: deviceSessionCounter(item.receive), send: deviceSessionCounter(item.send), messages: deviceSessionCounter(item.messages) })
    }
    connections?.sort((a, b) => a.key.localeCompare(b.key))
  }
  const count = (raw: unknown) => { const value = deviceSessionCounter(raw); return value !== undefined && BigInt(value) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : undefined }
  return { sampledAt, complete: raw.complete, online: typeof raw.online === 'boolean' ? raw.online : undefined,
    connections: raw.complete ? connections : undefined, pending: raw.complete ? count(raw.pending) : undefined,
    rates: raw.complete && raw.online === true && connections?.length ? readRates(raw.rates, sampledAt) : undefined,
    requestErrors: raw.complete ? count(raw.requestErrors) : undefined, interrupted: !raw.complete }
}
export interface DeviceObservationPoint { sampledAt: number; receive?: number; send?: number; messages?: number; pending?: number }
/** Whether the semantic summary has rates or counters to render rather than an empty-state message. */
export function hasDeviceObservationData(value: unknown): boolean {
  const sample = readDeviceObservationSnapshot(value)
  return !!(sample?.complete && sample.online && (sample.rates || sample.connections?.length
    && (['receive', 'send', 'messages'] as const).some(key => sample.connections?.every(connection => connection[key] !== undefined))))
}
export interface DeviceObservationEntry {
  id: string; label: string; color?: string; sessions: DeviceSessionInfo[]; history: DeviceObservationSample[]; state: ViewState; collecting: boolean
}

/** 每条连接先保留精确计数和连接代次；缺失身份或重复身份不能参与设备总速率。 */
export function deviceObservationSample(sessions: readonly DeviceSessionInfo[], sampledAt: number): DeviceObservationSample {
  const counters: ConnectionCounter[] = [], keys = new Set<string>(), physicalKeys = new Set<string>(), sessionKeys = new Set<string>()
  const rates: (DeviceConnectionRates | undefined)[] = []
  let complete = sessions.length > 0, pending = 0n, pendingKnown = sessions.length > 0
  for (const session of sessions) {
    const sessionKey = JSON.stringify([session.serverId, session.deviceId, session.transport, session.address, session.connectTime])
    if (sessionKeys.has(sessionKey)) { complete = false; pendingKnown = false }
    sessionKeys.add(sessionKey)
    const count = deviceSessionCounter(session.pendingMessages)
    if (count === undefined) pendingKnown = false
    else pending += BigInt(count)
    if (!session.connections?.length) complete = false
    for (const connection of session.connections ?? []) {
      const connectedAt = deviceSessionTimestamp(connection.metrics?.connectTime)
      const key = JSON.stringify([session.serverId, session.deviceId, session.transport, session.connectTime, connection.id, connection.address, connectedAt])
      const physicalKey = JSON.stringify([connection.id, connection.address, connectedAt])
      // 同一连接在多个节点重复投影时无法确认归属，不猜测去重也不双算速率。
      if (physicalKeys.has(physicalKey)) complete = false
      physicalKeys.add(physicalKey)
      if (!session.serverId || !connection.id || connectedAt === undefined || keys.has(key)) complete = false
      keys.add(key)
      counters.push({ key, receive: deviceSessionCounter(connection.metrics?.readBytes), send: deviceSessionCounter(connection.metrics?.writeBytes), messages: deviceSessionCounter(connection.metrics?.totalMessages) })
      rates.push(readRates(connection.rates, sampledAt))
    }
  }
  return { sampledAt, connections: complete ? counters.sort((a, b) => a.key.localeCompare(b.key)) : undefined,
    rates: complete ? aggregateRates(rates) : undefined,
    pending: pendingKnown && pending <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(pending) : undefined }
}

/** 先逐连接求差再汇总；重连、缺字段、回退和暂停均断线，不把部分连接画成完整总量。 */
export function deviceObservationPoints(history: readonly DeviceObservationSample[]): DeviceObservationPoint[] {
  return history.map((sample, index) => {
    const previous = history[index - 1]
    const before = new Map(previous?.connections?.map(connection => [connection.physicalKey, connection]))
    const physicalKeys = new Set(sample.connections?.map(connection => connection.physicalKey))
    const same = !sample.interrupted && !previous?.interrupted && previous?.connections && sample.connections
      && previous.connections.length === sample.connections.length && before.size === previous.connections.length
      && physicalKeys.size === sample.connections.length && !physicalKeys.has(undefined)
      && sample.connections.every(connection => before.has(connection.physicalKey))
    function rate(field: 'receive' | 'send' | 'messages') {
      if (!same || !sample.connections?.length) return undefined
      let total = 0
      for (const connection of sample.connections) {
        const prior = before.get(connection.physicalKey)!
        const from = prior[field], to = connection[field]
        const at = deviceSessionTimestamp(connection.sampledAt), previousAt = deviceSessionTimestamp(prior.sampledAt)
        if (at === undefined || previousAt === undefined || at <= previousAt
          || from === undefined || to === undefined || BigInt(to) < BigInt(from)) return undefined
        const delta = BigInt(to) - BigInt(from)
        if (delta > BigInt(Number.MAX_SAFE_INTEGER)) return undefined
        total += Number(delta) * 1000 / (at - previousAt)
      }
      return Number.isFinite(total) ? total : undefined
    }
    const current = sample.interrupted ? undefined : sample.rates
    return { sampledAt: sample.sampledAt, pending: sample.interrupted ? undefined : sample.pending,
      receive: current?.receive ?? rate('receive'), send: current?.send ?? rate('send'), messages: current?.messages ?? rate('messages') }
  })
}

/** 通信与会话心跳来自各自的服务端字段，不能用当前时钟推导活跃时间。 */
export function deviceObservationActivity(sessions: readonly DeviceSessionInfo[]) {
  const comm = sessions.flatMap(session => (session.connections ?? []).map(connection => deviceSessionTimestamp(connection.metrics?.lastCommTime))).filter((value): value is number => value !== undefined)
  const heartbeat = sessions.map(session => deviceSessionTimestamp(session.lastCommTime)).filter((value): value is number => value !== undefined)
  return { lastCommAt: comm.length ? Math.max(...comm) : undefined, lastHeartbeatAt: heartbeat.length ? Math.max(...heartbeat) : undefined }
}

/** 从全部服务节点选择已知建立时间最新的连接，节点与地址始终取自同一条记录。 */
export function deviceObservationConnection(sessions: readonly DeviceSessionInfo[]) {
  const connections = sessions.flatMap(session => (session.connections ?? []).map(connection => ({ serverId: session.serverId, transport: session.transport, address: connection.address, connectedAt: deviceSessionTimestamp(connection.metrics?.connectTime) })))
  // 旧节点未提供连接明细时，只展示其真实会话字段，不从其他节点借用地址或时间。
  const records = connections.length ? connections : sessions.map(session => ({ serverId: session.serverId, transport: session.transport, address: session.address, connectedAt: deviceSessionTimestamp(session.connectTime) }))
  return records.reduce<(typeof records)[number] | undefined>((latest, value) => !latest || (value.connectedAt ?? -Infinity) > (latest.connectedAt ?? -Infinity) ? value : latest, undefined)
}

export function appendDeviceObservation(history: readonly DeviceObservationSample[], sample: DeviceObservationSample) {
  return [...history.filter(value => value.sampledAt >= sample.sampledAt - 600000 && value.sampledAt <= sample.sampledAt), sample].slice(-601)
}

/** 暂停/失败的断点只作用于曲线；摘要仍保留最近完成样本，但不能跨新样本补旧速率。 */
export function deviceObservationCurrentPoint(history: readonly DeviceObservationSample[]) {
  const points = deviceObservationPoints(history)
  for (let index = history.length - 1; index >= 0; index--) if (!history[index].interrupted) return points[index]
  return undefined
}

export const deviceObservationColors = ['#1677ff', '#13a8a8', '#722ed1', '#d46b08', '#c41d7f']

/** 联动按真实时间匹配，最多容许半个实际采样周期；缺测帧参与匹配，不跨断点回填。 */
export function deviceObservationPointAt(points: readonly DeviceObservationPoint[], time: number) {
  if (!points.length || time < points[0].sampledAt || time > points[points.length - 1].sampledAt) return undefined
  const periods = points.slice(1).map((point, index) => point.sampledAt - points[index].sampledAt).filter(value => value > 0).sort((a, b) => a - b)
  const radius = periods.length ? periods[Math.floor((periods.length - 1) / 2)] / 2 : 0
  const closest = points.reduce((previous, point) => Math.abs(point.sampledAt - time) < Math.abs(previous.sampledAt - time) ? point : previous)
  return Math.abs(closest.sampledAt - time) <= radius ? closest : undefined
}

export function formatDeviceObservationValue(value: number, metric: DeviceObservationMetric, locale: string, countUnit: string) {
  return metric === 'receive' || metric === 'send' ? `${formatAllocationBytes(value, locale)}/s` : `${formatCompactNumber(value, locale)} ${countUnit}`
}
