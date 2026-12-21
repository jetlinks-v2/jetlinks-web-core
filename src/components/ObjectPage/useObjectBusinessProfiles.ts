import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { objectBusinessProfilesApi } from '../../api/object-business-profiles'
import type { ObjectBusinessProfile, ObjectBusinessProfileSource } from '../../object-capability/business-profiles'
import { objectBusinessProfileKey } from '../../object-capability/business-profiles'
import type { ObjectReference } from '../../object-capability/types'
import type { FormValues } from '../Form/types'

export function useObjectBusinessProfiles(object: Ref<ObjectReference>, source: ObjectBusinessProfileSource = objectBusinessProfilesApi) {
  const profiles = shallowRef<ObjectBusinessProfile[]>([])
  const loading = ref(false), error = ref('')
  const refreshFailed = ref(false)
  const dirty = ref(new Set<string>())
  const identity = computed(() => JSON.stringify([object.value.type, object.value.id]))
  let request: AbortController | undefined, epoch = 0, projection = 0
  function apply(items: ObjectBusinessProfile[]) {
    const keys = new Set<string>()
    for (const item of items) {
      const key = objectBusinessProfileKey(item)
      if (!item.id || !item.providerId || !item.profileKey || keys.has(key) || item.object.type !== object.value.type || item.object.id !== object.value.id) {
        throw new Error('Invalid business profile identity')
      }
      keys.add(key)
    }
    const previousById = new Map(profiles.value.map(item => [objectBusinessProfileKey(item), item]))
    profiles.value = items.map(item => {
      const previous = previousById.get(objectBusinessProfileKey(item))
      return previous && JSON.stringify(previous) === JSON.stringify(item) ? previous : item
    })
    // Domain pages own their edit permissions and dirty state; the host only retains still-visible profiles.
    const writable = new Set(items.filter(item => item.typeBinding ? item.typeBinding.writeFields.length : item.available).map(objectBusinessProfileKey))
    dirty.value = new Set([...dirty.value].filter(id => writable.has(id)))
  }
  function fail(failure: unknown) {
    error.value = failure instanceof Error ? failure.message : String(failure)
    if (failure && typeof failure === 'object' && 'status' in failure && [401, 403].includes(Number(failure.status))) {
      profiles.value = []; dirty.value = new Set()
    }
  }
  async function load() {
    request?.abort()
    const controller = request = new AbortController()
    const version = epoch, responseVersion = ++projection
    loading.value = true; error.value = ''; refreshFailed.value = false
    try {
      const items = await source.list({ ...object.value }, controller.signal)
      if (version !== epoch || responseVersion !== projection) return
      apply(items)
    } catch (failure) {
      if (version === epoch && responseVersion === projection && !controller.signal.aborted) {
        fail(failure)
      }
    } finally { if (version === epoch && request === controller) loading.value = false }
  }
  async function save(profile: ObjectBusinessProfile, patch: FormValues) {
    const version = epoch, selected = { ...object.value }
    const saved = await source.patch(selected, profile, patch)
    if (version !== epoch) return saved
    // The committed receipt is authoritative even if the following authorized refresh fails.
    const key = objectBusinessProfileKey(profile)
    profiles.value = profiles.value.map(item => objectBusinessProfileKey(item) === key ? { ...item, typeBinding: item.typeBinding ? { ...item.typeBinding, ...saved } : item.typeBinding } : item)
    setDirty(profile, false)
    const responseVersion = ++projection
    try {
      const items = await source.list(selected)
      if (version !== epoch || responseVersion !== projection) return saved
      apply(items); error.value = ''; refreshFailed.value = false
    } catch (failure) {
      if (version === epoch && responseVersion === projection) { fail(failure); refreshFailed.value = true }
    }
    return saved
  }
  function setDirty(profile: ObjectBusinessProfile, value: boolean) {
    const id = objectBusinessProfileKey(profile)
    const next = new Set(dirty.value)
    if (value) next.add(id); else next.delete(id)
    dirty.value = next
  }
  watch(identity, () => { epoch++; profiles.value = []; dirty.value = new Set(); void load() }, { immediate: true })
  const beforeUnload = (event: BeforeUnloadEvent) => {
    if (dirty.value.size) { event.preventDefault(); event.returnValue = '' }
  }
  if (typeof window !== 'undefined') window.addEventListener('beforeunload', beforeUnload)
  onScopeDispose(() => {
    epoch++; request?.abort()
    if (typeof window !== 'undefined') window.removeEventListener('beforeunload', beforeUnload)
  })
  return { profiles, loading, error, refreshFailed, dirty, load, save, setDirty }
}
