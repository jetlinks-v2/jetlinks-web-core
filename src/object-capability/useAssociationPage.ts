import { onScopeDispose, ref, shallowRef, type Ref } from 'vue'
import type { ObjectAssociationEndpoint, ObjectAssociationReference, ObjectReference } from './types'
import type { objectCapabilitiesApi } from './api'

/** Only the owner can issue a cursor. Keep paging, cancellation and errors local to this source. */
export function useAssociationPage(
  api: ReturnType<typeof objectCapabilitiesApi>,
  object: Readonly<Ref<ObjectReference>>,
  source: Readonly<Ref<ObjectAssociationEndpoint | undefined>>,
) {
  const rows = shallowRef<ObjectAssociationReference[]>([])
  const cursor = ref<string>(), busy = ref(false), error = ref('')
  const filters = shallowRef<Record<string, unknown>>({})
  let controller: AbortController | undefined
  function reset() {
    controller?.abort()
    rows.value = []
    cursor.value = undefined
    error.value = ''
    busy.value = false
    filters.value = {}
  }
  async function load(next = false, values = filters.value) {
    const endpoint = source.value
    if (!endpoint || (next && (!cursor.value || busy.value))) return
    if (!next) reset()
    const request = new AbortController()
    controller = request
    filters.value = values
    busy.value = true
    error.value = ''
    try {
      const target = object.value
      const page = await api.associationReferences({ ...values, target, usageId: endpoint.usageId,
        ownerType: endpoint.ownerType, cursor: next ? cursor.value : undefined, limit: 20 }, request.signal)
      if (request.signal.aborted) return
      rows.value = next ? [...rows.value, ...page.data] : page.data
      cursor.value = page.nextCursor
    } catch (cause) {
      if (!request.signal.aborted) error.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      if (!request.signal.aborted) busy.value = false
    }
  }
  onScopeDispose(() => controller?.abort())
  return { rows, cursor, busy, error, filters, load, reset }
}
