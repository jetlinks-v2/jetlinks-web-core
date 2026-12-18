import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { objectCapabilitiesApi } from './api'
import { useDataCapabilityRequest } from '../data-capability/request'
import type { ObjectAssociationEndpoint, ObjectAssociationReference, ObjectReference } from './types'
import { createMetadataForm } from '../components/Form/metadata'
import { objectFormValueType } from './editing'
import type { FormValues } from '../components/Form/types'
import { useI18n } from 'vue-i18n'
import { objectOverviewMessages } from '../components/ObjectOverview/messages'

/** 仅在宿主打开引用浏览时创建；一次固定一个 owner，不拼跨来源分页。 */
export function useObjectAssociations(object: Readonly<Ref<ObjectReference>>) {
  const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const endpoints = shallowRef<ObjectAssociationEndpoint[]>([]), selected = ref('')
  const rows = shallowRef<ObjectAssociationReference[]>([]), cursor = ref<string>(), busy = ref(false), error = ref('')
  const filters = shallowRef<FormValues>({})
  let controller = new AbortController(), generation = 0
  const key = (source: ObjectAssociationEndpoint) => JSON.stringify([source.usageId, source.ownerType])
  const source = computed(() => endpoints.value.find(item => key(item) === selected.value))
  const options = computed(() => endpoints.value.map(item => ({ value: key(item), label: item.query?.name || item.ownerType })))
  const form = computed(() => createMetadataForm((source.value?.query?.inputs || []).map(property => ({ key: property.id,
    property: { ...property, valueType: objectFormValueType(property.valueType) }, path: [property.id], ...(property.id === 'context' ? { renderer: 'context' } : {}),
    ...(property.id === 'validAt' && property.valueType.type === 'date' ? { encode: (value: unknown) => value == null || value === '' ? undefined : new Date(value as string).getTime() } : {}) })), filters.value,
    { access: Object.fromEntries((source.value?.query?.inputs || []).map(field => [field.id, 'write'])), message: () => t('participationInvalidFilter') }))

  async function load(next = false, values = filters.value) {
    if (!source.value) return
    controller.abort(); controller = new AbortController()
    const token = ++generation
    filters.value = values; busy.value = true; error.value = ''
    if (!next) { rows.value = []; cursor.value = undefined }
    try {
      const page = await api.associationReferences({ ...values, target: object.value, usageId: source.value.usageId,
        ownerType: source.value.ownerType, cursor: next ? cursor.value : undefined, limit: 20 }, controller.signal)
      if (token !== generation) return
      rows.value = next ? [...rows.value, ...page.data] : page.data; cursor.value = page.nextCursor
    } catch (cause) { if (token === generation && !controller.signal.aborted) error.value = cause instanceof Error ? cause.message : String(cause) }
    finally { if (token === generation) busy.value = false }
  }
  watch(selected, () => { filters.value = {}; void load() })
  async function discover() {
    controller.abort(); controller = new AbortController(); const token = ++generation
    selected.value = ''; rows.value = []; endpoints.value = []; cursor.value = undefined; busy.value = true; error.value = ''
    try {
      const found = await api.associationEndpoints(controller.signal)
      if (token !== generation) return
      endpoints.value = found; selected.value = found.length ? key(found[0]) : ''
    } catch (cause) { if (token === generation && !controller.signal.aborted) error.value = cause instanceof Error ? cause.message : String(cause) }
    finally { if (token === generation) busy.value = false }
  }
  watch(object, discover, { immediate: true })
  onScopeDispose(() => { generation++; controller.abort() })
  return { endpoints, selected, source, options, form, rows, cursor, busy, error, load,
    retry: () => source.value ? load() : discover() }
}
