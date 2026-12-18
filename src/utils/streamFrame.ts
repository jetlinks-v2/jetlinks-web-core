import { Observable, type OperatorFunction } from 'rxjs'

const frameBufferSize = 256

/** 按帧有界交付全部记录；终止先交付剩余项，取消则丢弃，避免隐藏页无限积压。 */
export function bufferOnFrame<T>(): OperatorFunction<T, readonly T[]> {
  return source => new Observable(observer => {
    let pending: T[] = []
    let cancelFrame: (() => void) | undefined
    function flush() {
      cancelFrame?.(); cancelFrame = undefined
      if (!pending.length) return
      const values = pending
      pending = []
      observer.next(values)
    }
    const reader = source.subscribe({
      next(value) {
        pending.push(value)
        if (pending.length === frameBufferSize) { flush(); return }
        if (cancelFrame) return
        if (typeof requestAnimationFrame === 'function') {
          const frame = requestAnimationFrame(flush)
          cancelFrame = () => cancelAnimationFrame(frame)
        } else {
          const timer = setTimeout(flush, 0)
          cancelFrame = () => clearTimeout(timer)
        }
      },
      error(reason) { flush(); observer.error(reason) },
      complete() { flush(); observer.complete() },
    })
    return () => { cancelFrame?.(); pending = []; reader.unsubscribe() }
  })
}
