import { computed, getCurrentInstance, onActivated, onDeactivated, onScopeDispose, ref, watch } from 'vue'
import { useDocumentVisibility } from '@vueuse/core'
import { defer, from, Subscription, switchMap, timer, type ObservableInput } from 'rxjs'
import { bufferOnFrame } from '../utils/streamFrame'

export interface VisibleSubscriptionOptions<T> {
  key: () => string | undefined
  source: (signal: AbortSignal) => ObservableInput<T>
  reset?: (enabled: boolean) => void
  next: (values: readonly T[]) => void
  error?: (reason: unknown) => void
  complete?: () => void
  debounce?: number
  enabled?: () => boolean
}

/** 可见需求变化立即取消旧流，停稳后订阅；节点归并和断流解释留给业务。 */
export function useVisibleSubscription<T>(options: VisibleSubscriptionOptions<T>) {
  const active = ref(true), visibility = useDocumentVisibility(), pending = ref(false)
  const enabled = computed(() => active.value && visibility.value === 'visible' && (options.enabled?.() ?? true))
  let reader: Subscription | undefined, controller: AbortController | undefined, generation = 0, disposed = false
  function cancel() {
    generation++; reader?.unsubscribe(); controller?.abort()
    reader = undefined; controller = undefined; pending.value = false
  }
  function refresh() {
    if (disposed) return
    cancel()
    const key = options.key(), allowed = enabled.value
    options.reset?.(allowed)
    if (!key || !allowed) return
    const current = generation, request = controller = new AbortController(), subscription = reader = new Subscription()
    const currentRequest = () => current === generation && enabled.value && key === options.key()
    pending.value = true
    subscription.add(timer(options.debounce ?? 200).pipe(
      switchMap(() => defer(() => from(options.source(request.signal)))), bufferOnFrame(),
    ).subscribe({
      next(values) { if (currentRequest()) { pending.value = false; options.next(values) } },
      error(reason) { if (currentRequest()) { pending.value = false; options.error?.(reason) } },
      complete() { if (currentRequest()) { pending.value = false; options.complete?.() } },
    }))
  }
  watch([options.key, enabled], refresh, { immediate: true, flush: 'sync' })
  if (getCurrentInstance()) {
    onActivated(() => { active.value = true })
    onDeactivated(() => { active.value = false })
  }
  onScopeDispose(() => { disposed = true; cancel() })
  return { pending, enabled, refresh, cancel }
}
