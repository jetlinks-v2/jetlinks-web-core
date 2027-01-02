import { onBeforeUnmount, shallowRef, watch, type Ref } from 'vue'
import type { Subscription } from 'rxjs'
import type { DataCapabilityRuntime, PersistedOperationBinding, PreparedOperation, OperationEvent } from '../data-capability/types'
import { isValueBinding } from '../data-capability/utils'
import { objectAccessFailure, type ObjectAccessFailureKind } from './accessError'

/** Provider freezes the target; editing again always requires fresh preparation. */
export function useObjectOperation(binding: Readonly<Ref<PersistedOperationBinding | undefined>>, runtime: () => DataCapabilityRuntime | undefined, onEvent?: (event: OperationEvent) => void) {
  const input = shallowRef<Record<string, unknown>>({}), prepared = shallowRef<PreparedOperation>()
  const impacts = shallowRef<unknown[]>([])
  const resolvedInput = shallowRef<Record<string, unknown>>()
  const busy = shallowRef(false), failed = shallowRef(false), failure = shallowRef(''), result = shallowRef<unknown>(), completed = shallowRef(false)
  const warning = shallowRef(false), warningMessage = shallowRef('')
  let generation = 0, subscription: Subscription | undefined
  const message = (error: unknown) => error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : ''
  const failureKind = shallowRef<ObjectAccessFailureKind>()
  function fail(error?: unknown) {
    failed.value = true
    failure.value = message(error)
    failureKind.value = objectAccessFailure(error).kind
    prepared.value = undefined
    busy.value = false
  }
  function clear() { prepared.value = undefined; resolvedInput.value = undefined; failed.value = false; failure.value = ''; failureKind.value = undefined; result.value = undefined; completed.value = false; warning.value = false; warningMessage.value = '' }
  function reset() {
    generation++; subscription?.unsubscribe(); subscription = undefined; clear(); impacts.value = []; busy.value = false
    input.value = Object.fromEntries(Object.entries(binding.value?.input || {}).flatMap(([key, value]) =>
      isValueBinding(value) ? value.kind === 'literal' ? [[key, value.value]] : [] : [[key, value]]))
  }
  function revise() { if (!busy.value) { generation++; clear(); impacts.value = [] } }
  async function prepare() {
    if (busy.value) return
    clear()
    impacts.value = []
    const session = runtime()
    if (!binding.value || !session) { fail(); return }
    const current = generation
    busy.value = true
    try {
      const values = Object.fromEntries(Object.entries(input.value).map(([key, value]) => [key,
        isValueBinding(value) ? { kind: 'literal', value } : value]))
      const value = await session.prepareOperation({ ...binding.value, input: { ...binding.value.input, ...values } })
      if (current === generation) { prepared.value = value; resolvedInput.value = value.request.input; impacts.value = value.impacts || [] }
    } catch (error) { if (current === generation) fail(error) }
    finally { if (current === generation) busy.value = false }
  }
  function execute() {
    const value = prepared.value, session = runtime()
    if (!value || !session || busy.value) return false
    const current = generation
    busy.value = true; failed.value = false; failure.value = ''
    try {
      const confirmed = session.confirmOperation(value.id, { method: 'ui', confirmedAt: Date.now() })
      subscription = session.executeOperation(confirmed).events$.subscribe({
        next(event) {
          if (current !== generation) return
          if (event.type === 'result') result.value = event.result
          if (event.type === 'warning') { warning.value = true; warningMessage.value = message(event.error) }
          if (event.type === 'completed') completed.value = true
          onEvent?.(event)
        },
        error(error) { if (current === generation) fail(error) },
        complete() { if (current === generation) { busy.value = false; prepared.value = undefined } },
      })
      return true
    } catch (error) {
      if (current === generation) fail(error)
      return false
    }
  }
  watch(() => JSON.stringify(binding.value), reset, { immediate: true })
  watch(input, () => { if (prepared.value && !busy.value) revise() }, { deep: true, flush: 'sync' })
  onBeforeUnmount(reset)
  return { input, prepared, resolvedInput, impacts, busy, failed, failure, failureKind, warning, warningMessage, result, completed, prepare, execute, revise, reset }
}
