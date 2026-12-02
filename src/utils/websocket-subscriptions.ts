import { Observable, type Subscription } from 'rxjs'
import { wsClient } from '@jetlinks-web/core'

export interface SocketSubscriptionError { requestId?: string; message?: string }
const errors = new Map<string, (cause: Error) => void>()

/** 由平台客户端的公开 onError 回调分发；单项失败交给所属订阅，不影响同连接的其他功能。 */
export function dispatchSocketSubscriptionError(message: SocketSubscriptionError): boolean {
  const fail = message.requestId && errors.get(message.requestId)
  if (!fail) return false
  fail(new Error(message.message || 'WebSocket subscription failed'))
  return true
}

/** 复用平台单例连接与重连重放，只补齐公开错误回调到 Observable 的生命周期。 */
export function subscribeSocketTopic<T>(id: string, topic: string, parameter: Record<string, unknown>): Observable<T> {
  return new Observable(observer => {
    errors.set(id, cause => observer.error(cause))
    const subscription = wsClient.getWebSocket(id, topic, parameter).subscribe({
      next: message => observer.next(message.payload as T),
      error: cause => observer.error(cause),
      complete: () => observer.complete(),
    })
    return () => { errors.delete(id); subscription.unsubscribe() }
  })
}

/** 更新同一逻辑订阅的窗口；原参数对象同步更新，平台断线重放时使用最新窗口。 */
export function createSocketTopic<T>(id: string, topic: string, initial: Record<string, unknown>) {
  const parameter = { ...initial }
  let update = () => {}
  return {
    connectionEvents: wsClient.connectionEvents$,
    stream: new Observable<T>(observer => {
      let connected: boolean | undefined, pending = false
      let source: Subscription | undefined
      update = () => {
        if (connected === true) attach()
        else pending = true
      }
      const connection = wsClient.connectionEvents$?.subscribe(event => {
        connected = event.type !== 'disconnected'
        // 平台先重放订阅再发出 connected；重放已读取最新参数，无需重复排队 update。
        if (connected) pending = false
      })
      function attach() {
        // 来源服务和 WebSocket 宿主可独立升级，沿已有 sub/unsub 更新窗口，继续复用同一连接。
        source?.unsubscribe()
        source = subscribeSocketTopic<T>(id, topic, parameter).subscribe({
          next(value) {
            if (connected == null) { connected = true; if (pending) { pending = false; update() } }
            observer.next(value)
          },
          error: error => observer.error(error), complete: () => observer.complete(),
        })
      }
      attach()
      return () => { update = () => {}; connection?.unsubscribe(); source?.unsubscribe() }
    }),
    update(next: Record<string, unknown>) {
      Object.keys(parameter).forEach(key => { delete parameter[key] })
      Object.assign(parameter, next)
      update()
    },
  }
}
