import { computed, ref, watch } from 'vue'
import { objectCapabilitiesApi } from './api'
import { useDataCapabilityRequest } from '../data-capability/request'
import { resolveReferenceNames } from './references'
import type { ObjectPropertyMetadata, ObjectReferenceValue } from './types'

/** Resolve saved scalar references with the same authorized lookup used by object reading views. */
export function useObjectParameterReferences(input: () => { fields: ObjectPropertyMetadata[]; modelValue: Record<string, unknown> }) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const names = ref<Record<string, ObjectReferenceValue['items'][number]>>({})
  const references = computed(() => input().fields.flatMap(field => {
    const type = field.valueType.type === 'string' && field.expands?.reference?.targetType
    const id = input().modelValue[field.id]
    return type && typeof id === 'string' && id ? [{ key: field.id, type, id }] : []
  }))
  watch(() => JSON.stringify(references.value), async (_, __, cleanup) => {
    const fields = references.value
    const controller = new AbortController()
    cleanup(() => controller.abort())
    names.value = Object.fromEntries(fields.flatMap(field => {
      const known = names.value[field.key]
      return known?.type === field.type && known.id === field.id ? [[field.key, known]] : []
    }))
    const resolved = await resolveReferenceNames(fields.map(field => ({
      items: [names.value[field.key] || { type: field.type, id: field.id }], limited: false,
    })), (type, ids) => api.objects(type, ids, controller.signal))
    if (!controller.signal.aborted) names.value = Object.fromEntries(fields.map((field, index) => [field.key, resolved[index].items[0]]))
  }, { immediate: true })
  return names
}
