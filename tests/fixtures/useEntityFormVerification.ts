import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { bindEntityProperties } from '../../src/entity-form'
import { moduleRegistry } from '../../src/utils/module-registry-state'
import { parseJsonWithPrecision } from '../../src/utils/json'
import type { FormPropertyMetadata } from '../../src/components/Form'
import type { FormValues } from '../../src/components/Form/types'
import { maintenanceModule, billingModule } from './entityFormModules'

interface Document { properties: FormPropertyMetadata[]; writeFields: string[]; sourceOperations: Record<string, 'create' | 'update'> }

/** All verification traffic crosses the real test-service HTTP boundary. */
export function useEntityFormVerification() {
  moduleRegistry.register(maintenanceModule.moduleId, maintenanceModule, { override: true })
  moduleRegistry.register(billingModule.moduleId, billingModule, { override: true })
  const id = ref('organization-a'), role = ref<'admin' | 'reader'>('admin')
  const document = shallowRef<Document>(), values = shallowRef<FormValues>({})
  const loading = ref(false), error = ref(''), saved = ref(''), lastPatch = shallowRef<FormValues>({})
  let generation = 0
  const bindings = computed(() => bindEntityProperties(document.value?.properties || [], 'org').map(binding => ({ ...binding,
    operation: !id.value ? 'create' as const : binding.path[0] === 'customFields' ? document.value?.sourceOperations[binding.path[1]] : 'update' as const,
  })))
  const access = computed(() => Object.fromEntries(bindings.value.map(binding => [binding.key,
    role.value === 'admin' && document.value?.writeFields.includes(binding.property.id) ? 'write' as const : 'read' as const])))
  async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const response = await fetch(`/test${path}`, { method, headers: { Authorization: `Bearer test-${role.value}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body) })
    const result = parseJsonWithPrecision(await response.text()) as { result: T; message?: string }
    if (!response.ok) throw new Error(result.message || `HTTP ${response.status}`)
    return result.result
  }
  async function load() {
    const token = ++generation, currentId = id.value
    loading.value = true; error.value = ''
    try {
      const [metadata, row] = await Promise.all([request<Document>(`/metadata${currentId ? `?id=${encodeURIComponent(currentId)}` : ''}`),
        currentId ? request<FormValues>(`/organizations/${encodeURIComponent(currentId)}`)
          : Promise.resolve({ name: '预填验证组织', customFields: { maintenance: { report: '预填维护备注' } } })])
      if (token !== generation) return
      document.value = metadata; values.value = row
    } catch (cause) { if (token === generation) error.value = cause instanceof Error ? cause.message : String(cause) }
    finally { if (token === generation) loading.value = false }
  }
  async function submit(patch: FormValues) {
    const currentId = id.value, token = generation
    lastPatch.value = patch
    const row = await request<FormValues>(currentId ? `/organizations/${encodeURIComponent(currentId)}` : '/organizations', currentId ? 'PUT' : 'POST', patch)
    if (token !== generation) return
    if (!currentId) { id.value = String(row.id); await nextTick() }
    else await load()
    if (id.value === String(row.id)) saved.value = '已保存到真实数据库'
  }
  async function addField() {
    error.value = ''
    try {
      const schemas = await request<Array<Record<string, unknown> & { fields: Record<string, unknown> }>>('/schemas')
      const schema = schemas.find(schema => schema.schemaKey === 'online')!
      const field = `browser_${Object.keys(schema.fields).length}`
      await request('/schemas/_definition', 'POST', { ...schema, fields: { ...schema.fields, [field]: { id: field, name: '新增动态字段', type: 'STRING', required: false } } })
      await load()
    } catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause) }
  }
  function editor(available: boolean) {
    moduleRegistry.register(maintenanceModule.moduleId, { ...maintenanceModule, fieldRenderers: available ? maintenanceModule.fieldRenderers : {} }, { override: true })
  }
  watch([id, role], () => { document.value = undefined; values.value = {}; saved.value = ''; void load() }, { immediate: true })
  onBeforeUnmount(() => { generation++; moduleRegistry.unregister(maintenanceModule.moduleId); moduleRegistry.unregister(billingModule.moduleId) })
  return { id, role, loading, error, saved, lastPatch, bindings, values, access, load, submit, addField, editor }
}
