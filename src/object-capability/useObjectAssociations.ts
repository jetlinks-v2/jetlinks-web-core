import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { objectCapabilitiesApi } from './api'
import { useDataCapabilityRequest } from '../data-capability/request'
import type { ObjectAssociationEndpoint, ObjectReference } from './types'
import { createMetadataForm } from '../components/Form/metadata'
import { objectFormValueType } from './editing'
import { useAssociationPage } from './useAssociationPage'
import { useI18n } from 'vue-i18n'
import { objectOverviewMessages } from '../components/ObjectOverview/messages'

/** 仅在宿主打开引用浏览时创建；一次固定一个 owner，不拼跨来源分页。 */
export function useObjectAssociations(object: Readonly<Ref<ObjectReference>>) {
  const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const endpoints = shallowRef<ObjectAssociationEndpoint[]>([]), selected = ref('')
  let controller = new AbortController(), generation = 0
  const key = (source: ObjectAssociationEndpoint) => JSON.stringify([source.usageId, source.ownerType])
  const source = computed(() => endpoints.value.find(item => key(item) === selected.value))
  const { rows, cursor, busy, error, filters, load, reset } = useAssociationPage(api, object, source)
  const options = computed(() => endpoints.value.map(item => ({ value: key(item), label: item.query?.name || item.ownerType })))
  const form = computed(() => createMetadataForm((source.value?.query?.inputs || []).map(property => ({ key: property.id,
    property: { ...property, valueType: objectFormValueType(property.valueType) }, path: [property.id], ...(property.id === 'context' ? { renderer: 'context' } : {}),
    ...(property.id === 'validAt' && property.valueType.type === 'date' ? { encode: (value: unknown) => value == null || value === '' ? undefined : new Date(value as string).getTime() } : {}) })), filters.value,
    { access: Object.fromEntries((source.value?.query?.inputs || []).map(field => [field.id, 'write'])), message: () => t('participationInvalidFilter') }))

  watch(selected, () => { reset(); void load() }, { flush: 'sync' })
  async function discover() {
    controller.abort(); controller = new AbortController(); const token = ++generation
    selected.value = ''; reset(); endpoints.value = []; busy.value = true
    try {
      const found = await api.associationEndpoints(controller.signal)
      if (token !== generation) return
      endpoints.value = found; selected.value = found.length ? key(found[0]) : ''
    } catch (cause) { if (token === generation && !controller.signal.aborted) error.value = cause instanceof Error ? cause.message : String(cause) }
    finally { if (token === generation && !source.value) busy.value = false }
  }
  watch(object, discover, { immediate: true, flush: 'sync' })
  onScopeDispose(() => { generation++; controller.abort() })
  return { endpoints, selected, source, options, form, rows, cursor, busy, error, load,
    retry: () => source.value ? load() : discover() }
}
