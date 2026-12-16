import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { objectCapabilitiesApi } from '../object-capability/api'
import { useDataCapabilityRequest } from '../data-capability/request'
import { objectMembers } from '../object-capability/metadata'
import { objectFormValueType, objectPropertyEdit } from '../object-capability/editing'
import { availableForForm, bindEntityProperties } from './model'
import type { FormMetadataBinding, FormValues } from '../components/Form'
import type { PropertyEditMapping } from '../object-capability/types'
import type { EntityFormMode } from './types'

/** Resolve one authorized object model. Only its declared edit command owns persistence. */
export function useObjectInformation(type: string, id: Readonly<Ref<string | undefined>>, mode: Readonly<Ref<EntityFormMode>>,
  writable: Readonly<Ref<boolean>>, includeBasic: Readonly<Ref<boolean>> = ref(false), information: ReadonlySet<string> = new Set()) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const bindings = shallowRef<FormMetadataBinding[]>([])
  const values = shallowRef<FormValues>({})
  const grants = shallowRef(new Set<string>())
  const loading = ref(false), saving = ref(false), error = ref('')
  let generation = 0
  let controller: AbortController | undefined
  let delegate: PropertyEditMapping | undefined
  const access = computed(() => Object.fromEntries(bindings.value.map(binding =>
    [binding.key, writable.value && grants.value.has(binding.key) ? 'write' as const : 'read' as const])))

  async function load() {
    const token = ++generation
    controller?.abort(); controller = new AbortController()
    const currentId = id.value
    loading.value = true; error.value = ''
    if (mode.value !== 'create' && !currentId) { loading.value = false; return }
    try {
      const candidates = await api.models(type, mode.value === 'create' ? undefined : currentId, controller.signal)
      if (token !== generation) return
      const models = candidates.filter(model => availableForForm(model.metadata, mode.value))
      const members = objectMembers(type, models).filter(member => availableForForm(member.metadata, mode.value))
      const next: FormMetadataBinding[] = [], nextValues: FormValues = {}, allowed = new Set<string>()
      const declared = models.find(model => model.identity)?.metadata.expands?.entityEdit as PropertyEditMapping | undefined
      const target = Array.isArray(declared?.inputPath) ? declared : undefined
      for (const model of models) {
        const extension = model.metadata.expands?.entityExtension as { sourceOperations?: Record<string, 'create' | 'update'> } | undefined
        if (!model.identity && !extension) continue
        const properties = (model.metadata.properties || []).filter(property =>
          availableForForm(property, mode.value) &&
          (property.id.startsWith('customFields.') || includeBasic.value && model.identity && information.has(property.id)))
        const entries = bindEntityProperties(properties.map(property => ({ ...property, valueType: objectFormValueType(property.valueType) })), model.providerId)
        for (const binding of entries) {
          if (mode.value === 'create') binding.operation = 'create'
          else if (binding.path[0] === 'customFields') binding.operation = extension?.sourceOperations?.[binding.path[1]]
          const member = members.find(member => member.ref.providerId === model.providerId && member.ref.kind === 'property' && member.ref.id === binding.property.id)
          const edit = member && objectPropertyEdit(member, members)
          if (target && edit && edit.providerId === target.providerId && edit.command === target.command
            && JSON.stringify(edit.inputPath) === JSON.stringify([...target.inputPath, ...binding.path])) {
            allowed.add(binding.key)
          }
          next.push(binding)
        }
        if (mode.value !== 'create' && currentId && properties.length) {
          for (let start = 0; start < properties.length; start += 128) {
            const keys = properties.slice(start, start + 128).map(property => property.id)
            const rows = await api.properties({ type, id: currentId }, model.providerId, keys, controller.signal)
            if (token !== generation) return
            for (const row of rows) {
              const binding = entries.find(binding => binding.property.id === row.property)
              if (binding && keys.includes(row.property)) assign(nextValues, binding.path, row.value)
            }
          }
        }
      }
      if (token !== generation) return
      delegate = allowed.size ? target : undefined
      bindings.value = next; values.value = nextValues; grants.value = allowed
    } catch (cause) {
      if (token === generation) error.value = cause instanceof Error ? cause.message : String(cause)
    } finally { if (token === generation) loading.value = false }
  }

  async function save(patch: FormValues) {
    const currentId = id.value, token = generation, target = delegate
    if (saving.value || mode.value !== 'update' || !currentId || !target || !writable.value || loading.value || error.value) throw new Error('Object information is not writable')
    if (!Object.keys(patch).length) return
    // Authorize paths, including explicit nulls. A prefix cannot replace the entire group.
    const paths = bindings.value.filter(binding => grants.value.has(binding.key)).map(binding => binding.path)
    function check(value: unknown, remaining: readonly (readonly string[])[]) {
      if (remaining.length === 1 && !remaining[0].length) return
      if (!remaining.length || !value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length)
        throw new Error('Field is not writable')
      for (const [part, child] of Object.entries(value))
        check(child, remaining.filter(path => path[0] === part).map(path => path.slice(1)))
    }
    check(patch, paths)
    const input: FormValues = target.inputPath.length ? {} : patch
    if (target.inputPath.length) assign(input, target.inputPath, patch)
    saving.value = true
    try {
      await api.command({ type, id: currentId }, target.providerId, target.command, input, false)
      if (token === generation) await load()
    } finally { saving.value = false }
  }

  watch([id, mode, includeBasic], () => { bindings.value = []; values.value = {}; grants.value = new Set(); delegate = undefined; void load() }, { immediate: true })
  onBeforeUnmount(() => { generation++; controller?.abort() })
  return { bindings, values, access, loading, saving, error, load, save }
}

function assign(target: FormValues, path: readonly string[], value: unknown) {
  if (!path.length) throw new Error('An explicit input path is required')
  for (const part of path.slice(0, -1)) {
    if (!Object.hasOwn(target, part)) Object.defineProperty(target, part, { value: {}, enumerable: true, configurable: true, writable: true })
    const child = target[part]
    if (!child || typeof child !== 'object' || Array.isArray(child)) throw new Error('Overlapping field paths')
    target = child as FormValues
  }
  Object.defineProperty(target, path.at(-1)!, { value, enumerable: true, configurable: true, writable: true })
}
