import { computed, onBeforeUnmount, shallowRef, watch, type Ref } from 'vue'
import { dataCapabilityRegistry } from '../data-capability/registry'
import { useDataCapabilityRequest } from '../data-capability/request'
import type { DataCapabilityRequest, DataCapabilityRuntime } from '../data-capability/types'
import { objectCapabilitiesApi } from './api'
import { objectCapabilityId, objectMembers } from './metadata'
import { objectDataPreparation } from './dataAccess'
import { referencePropertyKeys, referenceValue, resolveReferenceNames } from './references'
import { resolveReferenceDisplays } from './referenceDisplay'
import { useObjectAutoRefresh, type ObjectAutoRefreshOptions } from './useObjectAutoRefresh'
import type { ObjectCapabilityValue, ObjectMember, ObjectReference, ObjectReferenceValue, ObjectProviderModel } from './types'

export interface ObjectMemberState { status: 'loading' | 'ready' | 'failed'; value?: unknown; references?: ObjectReferenceValue; refreshError?: boolean }

/** Instance-local model/data lifetime. A slow old request cannot update the next object. */
export function useObjectCapabilities(object: Readonly<Ref<ObjectReference | undefined>>, options: {
  request?: DataCapabilityRequest
  selected?: Readonly<Ref<readonly string[] | undefined>>
} & ObjectAutoRefreshOptions = {}) {
  const request = options.request ?? useDataCapabilityRequest()
  const members = shallowRef<ObjectMember[]>([])
  const models = shallowRef<ObjectProviderModel[]>([])
  const values = shallowRef<Record<string, ObjectMemberState>>({})
  const loading = shallowRef(false), failed = shallowRef(false)
  const runtime = shallowRef<DataCapabilityRuntime>()
  let generation = 0, readRevision = 0, controller = new AbortController()
  let reading = false, backgroundRead = false, readController = new AbortController()
  const visible = computed(() => options.active?.value === false ? [] : options.selected?.value === undefined
    ? members.value.filter(member => member.ref.kind === 'property').slice(0, 6)
    : members.value.filter(member => options.selected!.value!.includes(objectCapabilityId(member.ref))))

  function context() { return { request, attributes: { object: object.value }, parameters: { object: object.value } } }
  async function read(selected: ObjectMember[] = visible.value, background = false) {
    if (!object.value || options.active?.value === false) {
      readRevision++; readController.abort(); reading = false
      return
    }
    readController.abort(); readController = new AbortController(); reading = true; backgroundRead = background
    const current = generation, revision = ++readRevision, api = objectCapabilitiesApi(context()), target = { ...object.value }
    const signal = readController.signal, session = runtime.value
    const stale = () => current !== generation || revision !== readRevision
    const next = { ...values.value }
    const groups = new Map<string, { provider: string; entries: ObjectMember[] }>()
    for (const member of selected) {
      if (member.ref.kind === 'action') continue
      if (!background || !next[objectCapabilityId(member.ref)]) next[objectCapabilityId(member.ref)] = { status: 'loading' }
      if (member.ref.kind === 'property') {
        const key = JSON.stringify([member.ref.providerId, objectDataPreparation(member)])
        const group = groups.get(key) || { provider: member.ref.providerId, entries: [] }
        group.entries.push(member)
        groups.set(key, group)
      }
    }
    values.value = next
    const references: Array<{ key: string; value: ObjectReferenceValue }> = []
    await Promise.all([...groups.values()].map(async ({ provider, entries }) => {
      try {
        const data = []
        const preparation = [...new Set(entries.map(objectDataPreparation).filter((id): id is string => !!id))]
        for (const command of preparation) {
          if (stale()) return
          if (!members.value.some(member => member.ref.providerId === provider && member.ref.kind === 'query' && member.ref.id === command))
            throw new Error('Unavailable source preparation query')
          await api.command(target, provider, command, {}, true, signal)
        }
        const keys = [...new Set(entries.flatMap(member => referencePropertyKeys(member, members.value)))]
        for (let offset = 0; offset < keys.length; offset += 128) {
          if (stale()) return
          data.push(...await api.properties(target, provider, keys.slice(offset, offset + 128), signal))
        }
        if (stale()) return
        const result = { ...values.value }
        const properties = new Map(data.map(row => [row.property, row.value]))
        for (const member of entries) {
          const key = objectCapabilityId(member.ref), value = properties.get(member.ref.id)
          const reference = referenceValue(member, value, properties, target, members.value)
          result[key] = { status: reference ? 'loading' : 'ready', value }
          if (reference) references.push({ key, value: reference })
        }
        values.value = result
      } catch {
        if (!stale()) values.value = { ...values.value, ...Object.fromEntries(entries.map(member => {
          const key = objectCapabilityId(member.ref), previous = values.value[key]
          return [key, background && previous?.status === 'ready' ? { ...previous, refreshError: true } : { status: 'failed' }]
        })) }
      }
    }))
    if (stale()) return
    const named = await resolveReferenceNames(references.map(item => item.value), (type, ids) => api.objects(type, ids, signal))
    if (stale()) return
    const resolved = await resolveReferenceDisplays(named, api, signal)
    if (stale()) return
    values.value = { ...values.value, ...Object.fromEntries(references.map((item, index) => [item.key,
      { ...values.value[item.key], status: 'ready', references: resolved[index] }])) }
    for (const member of selected.filter(value => value.ref.kind === 'query')) {
      if (stale()) return
      const key = objectCapabilityId(member.ref)
      try {
        const data = await session!.query<ObjectCapabilityValue>({ version: 1, source: { capabilityId: key, version: 1 } }, { signal })
        if (!stale()) values.value = { ...values.value, [key]: { status: 'ready', value: data.data.values[0]?.value } }
      } catch {
        if (!stale()) values.value = { ...values.value, [key]: background && values.value[key]?.status === 'ready'
          ? { ...values.value[key], refreshError: true } : { status: 'failed' } }
      }
    }
    if (!stale()) reading = false
  }
  async function load() {
    const current = ++generation
    controller.abort(); controller = new AbortController()
    readRevision++; readController.abort(); reading = false
    void runtime.value?.dispose(); runtime.value = undefined
    members.value = []; models.value = []; values.value = {}; failed.value = false
    if (!object.value) { loading.value = false; return }
    loading.value = true
    runtime.value = dataCapabilityRegistry.createRuntime({ ...context(), runtimeId: `object:${current}:${crypto.randomUUID()}` })
    try {
      const data = await objectCapabilitiesApi(context()).models(object.value.type, object.value.id, controller.signal)
      if (current !== generation) return
      models.value = data
      members.value = objectMembers(object.value.type, data)
    } catch { if (current === generation) failed.value = true }
    finally { if (current === generation) loading.value = false }
  }
  watch(() => [object.value?.type, object.value?.id], load, { immediate: true })
  // Model readiness and the visible set drive one read path, including views restored during a slow read.
  watch(() => loading.value ? undefined : JSON.stringify(visible.value.map(member => objectCapabilityId(member.ref)).sort()),
    () => { if (!loading.value && !failed.value) void read() })
  useObjectAutoRefresh(options, computed(() => !loading.value && !failed.value && visible.value.length > 0),
    () => { if (!reading) void read(undefined, true) },
    () => { if (backgroundRead) { readRevision++; readController.abort(); reading = false } })
  onBeforeUnmount(() => { generation++; controller.abort(); readController.abort(); void runtime.value?.dispose() })
  return { members, models, visible, values, loading, failed, refresh: load, read, getRuntime: () => runtime.value }
}
