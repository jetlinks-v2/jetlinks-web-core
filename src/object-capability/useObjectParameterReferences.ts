import { computed, ref, shallowRef, watch } from 'vue'
import { objectCapabilitiesApi } from './api'
import { useDataCapabilityRequest } from '../data-capability/request'
import { resolveReferenceNames } from './references'
import { resolveReferenceDisplays } from './referenceDisplay'
import type { ObjectPropertyMetadata, ObjectReference, ObjectReferenceValue } from './types'

/** Parameter reading uses the same reference projection as object reading, scoped to the current input. */
export function useObjectParameterReferences(input: () => { fields: ObjectPropertyMetadata[]; modelValue: Record<string, unknown>; object?: ObjectReference }) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const references = shallowRef<Record<string, ObjectReferenceValue>>({})
  const revision = ref(0)
  const fields = computed(() => input().fields.flatMap(field => {
    const mapping = field.valueType.type === 'string' && field.expands?.reference
    const id = input().modelValue[field.id]
    if (!mapping || !mapping.targetType || typeof id !== 'string' || !id) return []
    const value: ObjectReferenceValue = { items: [{ type: mapping.targetType, id }], limited: false, displayProperty: mapping.displayProperty }
    return [{ key: field.id, value }]
  }))
  watch([revision, () => JSON.stringify([input().object, fields.value])], async (_, __, cleanup) => {
    const selected = fields.value
    const controller = new AbortController()
    cleanup(() => controller.abort())
    references.value = Object.fromEntries(selected.map(field => [field.key, field.value]))
    if (!selected.length) return
    const named = await resolveReferenceNames(selected.map(field => field.value), (type, ids) => api.objects(type, ids, controller.signal))
    if (controller.signal.aborted) return
    const resolved = await resolveReferenceDisplays(named, api, controller.signal)
    if (!controller.signal.aborted) references.value = Object.fromEntries(selected.map((field, index) => [field.key, resolved[index]]))
  }, { immediate: true })
  return { references, refresh: () => { revision.value++ } }
}
