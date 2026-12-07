import { Observable, asyncScheduler, timer } from 'rxjs'
import type { SchedulerLike, Subscriber, Subscription } from 'rxjs'
import { webSocket } from 'rxjs/webSocket'
import type { WebSocketSubject } from 'rxjs/webSocket'
import { notification } from 'ant-design-vue'
import { deserializeCollectorMessage } from './message'

export type CollectorSocketMessage = ReturnType<typeof deserializeCollectorMessage>

interface PointSubscription {
  id: string
  topic: string
  parameter: Record<string, unknown>
  observers: Set<Subscriber<CollectorSocketMessage>>
}

/** 采集点位独立使用原始报文解析，共用连接及订阅，不改动 npm 客户端。 */
export class CollectorWebSocketClient {
  private url = ''
  private socket?: WebSocketSubject<CollectorSocketMessage>
  private connection?: Subscription
  private heartbeat?: Subscription
  private reconnectTimer?: Subscription
  private subscriptions = new Map<string, PointSubscription>()
  private connected = false
  private online = true
  private reconnectAttempts = 0
  private monitorsBound = false

  constructor(private readonly scheduler: SchedulerLike = asyncScheduler) {}

  /** URL 由宿主统一生成，沿用其 token、项目域和云端代理鉴权规则。 */
  public initWebSocket(url: string) {
    this.bindConnectionMonitor()
    if (this.url === url) return
    this.url = url
    this.stopConnection()
    this.reconnectAttempts = 0
    this.connect()
  }

  /** 同一 id 共用服务器订阅；首个观察者建连，最后一个退订后释放连接。 */
  public getWebSocket(id: string, topic: string, parameter: Record<string, unknown> = {}): Observable<CollectorSocketMessage> {
    // 微应用将订阅交给基座，避免各自创建连接或使用未初始化的鉴权地址。
    const host = typeof window !== 'undefined'
      ? (window as Window & {
          microApp?: { getGlobalData?: () => { collectorWsClient?: CollectorWebSocketClient } }
        }).microApp?.getGlobalData?.()?.collectorWsClient
      : undefined
    if (host && host !== this) return host.getWebSocket(id, topic, parameter)

    return new Observable<CollectorSocketMessage>(observer => {
      let entry = this.subscriptions.get(id)
      const created = !entry
      if (!entry) {
        if (!this.subscriptions.size) this.reconnectAttempts = 0
        entry = { id, topic, parameter, observers: new Set() }
        this.subscriptions.set(id, entry)
      }
      const point = entry
      point.observers.add(observer)
      const wasConnected = this.connected
      this.connect()
      if (created && wasConnected) this.subscribePoint(point)

      return () => {
        point.observers.delete(observer)
        if (point.observers.size || this.subscriptions.get(id) !== point) return
        this.subscriptions.delete(id)
        if (this.connected) this.socket?.next({ id, type: 'unsub' })
        if (!this.subscriptions.size) this.stopConnection()
      }
    })
  }

  /** 关闭连接并完成现有订阅；后续订阅可按已配置的 URL 重新连接。 */
  public disconnect() {
    this.stopConnection()
    const entries = [...this.subscriptions.values()]
    this.subscriptions.clear()
    for (const entry of entries) {
      for (const observer of [...entry.observers]) observer.complete()
    }
  }

  private subscribePoint(entry: PointSubscription) {
    this.socket?.next({ id: entry.id, topic: entry.topic, parameter: entry.parameter, type: 'sub' })
  }

  private connect() {
    if (this.socket || this.reconnectTimer || !this.url || !this.online || !this.subscriptions.size) return
    const socket = webSocket<CollectorSocketMessage>({
      url: this.url,
      deserializer: deserializeCollectorMessage,
      openObserver: {
        next: () => {
          if (this.socket !== socket) return
          this.connected = true
          this.reconnectAttempts = 0
          for (const entry of this.subscriptions.values()) this.subscribePoint(entry)
          this.heartbeat = timer(0, 2000, this.scheduler).subscribe(() => socket.next({ type: 'ping' }))
        },
      },
      closeObserver: { next: () => this.handleDisconnect(socket) },
    })
    this.socket = socket
    this.connection = socket.subscribe({
      next: message => this.handleMessage(message),
      error: () => this.handleDisconnect(socket),
      complete: () => this.handleDisconnect(socket),
    })
  }

  private handleMessage(message: CollectorSocketMessage) {
    if (message.type === 'error') {
      notification.error({ key: 'collector-ws-error', message: String(message.message ?? '') })
      return
    }
    const entry = this.subscriptions.get(message.requestId ?? '')
    if (!entry) return
    if (message.type === 'complete') {
      this.subscriptions.delete(entry.id)
      for (const observer of [...entry.observers]) observer.complete()
      if (!this.subscriptions.size) this.stopConnection()
    } else if (message.type === 'result') {
      for (const observer of [...entry.observers]) observer.next(message)
    }
  }

  private handleDisconnect(socket: WebSocketSubject<CollectorSocketMessage>) {
    if (this.socket !== socket) return
    this.stopConnection()
    if (!this.online || !this.subscriptions.size || this.reconnectAttempts >= 2) return
    this.reconnectAttempts += 1
    this.reconnectTimer = timer(5000, this.scheduler).subscribe(() => {
      this.reconnectTimer = undefined
      this.connect()
    })
  }

  private stopConnection() {
    const socket = this.socket
    this.socket = undefined
    this.connected = false
    this.heartbeat?.unsubscribe()
    this.heartbeat = undefined
    this.reconnectTimer?.unsubscribe()
    this.reconnectTimer = undefined
    socket?.complete()
    this.connection?.unsubscribe()
    this.connection = undefined
  }

  private bindConnectionMonitor() {
    if (this.monitorsBound || typeof window === 'undefined') return
    this.monitorsBound = true
    this.online = typeof navigator === 'undefined' || navigator.onLine !== false
    window.addEventListener('offline', () => {
      this.online = false
      this.stopConnection()
    })
    window.addEventListener('online', () => {
      this.online = true
      this.reconnectAttempts = 0
      this.connect()
    })
    window.addEventListener('beforeunload', () => this.disconnect())
  }
}

// 同一页面加载的多个联邦模块复用同一个项目客户端。
const clientKey: unique symbol = Symbol.for('jetlinks.collector-websocket-client')
const runtime = globalThis as typeof globalThis & { [clientKey]?: CollectorWebSocketClient }
export const collectorWsClient = runtime[clientKey] ?? (runtime[clientKey] = new CollectorWebSocketClient())
