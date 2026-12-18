import { computed, getCurrentInstance, onActivated, onDeactivated, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useDocumentVisibility } from '@vueuse/core'
import { defer, from, Subscription, type ObservableInput } from 'rxjs'
import { bufferOnFrame } from '../utils/streamFrame'

export interface StreamListChunk<T, C> {
  items: readonly T[]
  hasMore: boolean
  cursor?: C
}
export interface StreamListOptions<T, Q, C> {
  query: Q
  key: (item: T) => string | number
  load: (query: Q, cursor: C | undefined, signal: AbortSignal) => ObservableInput<StreamListChunk<T, C>>
  context?: () => string
}

/** 有限批次：只在成功完成后推进游标；失败保留已呈现记录，取消会结束调用方等待。 */
export function useStreamList<T, Q, C>(options: StreamListOptions<T, Q, C>) {
  const items = shallowRef<T[]>([]), query = shallowRef(options.query)
  const loading = ref(false), hasMore = ref(true), error = shallowRef<unknown>()
  const active = ref(true), visibility = useDocumentVisibility()
  const enabled = computed(() => active.value && visibility.value === 'visible')
  let reader: Subscription | undefined, controller: AbortController | undefined
  let cursor: C | undefined, generation = 0, resume = false, disposed = false
  let settle: (() => void) | undefined
  function cancel() {
    generation++; reader?.unsubscribe(); controller?.abort()
    reader = undefined; controller = undefined
    loading.value = false
    settle?.(); settle = undefined
  }
  function loadMore(): Promise<void> {
    if (disposed || loading.value || !hasMore.value || !enabled.value) return Promise.resolve()
    resume = false
    const current = generation, context = options.context?.()
    const request = controller = new AbortController(), subscription = reader = new Subscription()
    const seen = new Set(items.value.map(options.key))
    let last: StreamListChunk<T, C> | undefined
    loading.value = true; error.value = undefined
    return new Promise(resolve => {
      settle = resolve
      const currentRequest = () => current === generation && context === options.context?.() && enabled.value
      const finish = () => {
        if (current === generation) { loading.value = false; reader = undefined; controller = undefined; settle = undefined }
        resolve()
      }
      subscription.add(defer(() => from(options.load(query.value, cursor, request.signal))).pipe(bufferOnFrame()).subscribe({
        next(chunks) {
          if (!currentRequest()) return
          const added: T[] = []
          for (const chunk of chunks) {
            last = chunk
            for (const item of chunk.items) {
              const key = options.key(item)
              if (!seen.has(key)) { seen.add(key); added.push(item) }
            }
          }
          if (added.length) items.value = [...items.value, ...added]
        },
        error(reason) { if (currentRequest()) error.value = reason || new Error('stream_failed'); finish() },
        complete() {
          if (currentRequest()) { cursor = last?.cursor ?? cursor; hasMore.value = !!last?.hasMore }
          finish()
        },
      }))
    })
  }
  function refresh(next: Q = query.value) {
    if (disposed) return Promise.resolve()
    cancel(); query.value = next; items.value = []; cursor = undefined
    hasMore.value = true; error.value = undefined; resume = true
    return loadMore()
  }
  watch(enabled, value => {
    if (!value) { resume = resume || loading.value; cancel() }
    else if (resume) void loadMore()
  }, { flush: 'sync' })
  if (options.context) watch(options.context, () => { void refresh() }, { flush: 'sync' })
  if (getCurrentInstance()) {
    onActivated(() => { active.value = true })
    onDeactivated(() => { active.value = false })
  }
  onScopeDispose(() => { disposed = true; cancel() })
  return { items, query, loading, hasMore, error, enabled, loadMore, refresh, cancel }
}
