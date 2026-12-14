import { computed, onScopeDispose, ref, shallowRef, unref, watch, type MaybeRef, type Ref } from 'vue'

export interface ClassificationOption { id: string; name: string; description?: string }
export interface ClassificationSelection { multiple: boolean; options: ClassificationOption[]; selected: string[] }
export interface ClassificationChange { expected: string[]; selected: string[] }
export interface ClassificationSource {
  read(id: string, signal: AbortSignal): Promise<ClassificationSelection | undefined>
  replace(id: string, change: ClassificationChange): Promise<ClassificationSelection>
}

export function useObjectClassifications(id: Ref<string>, source: MaybeRef<ClassificationSource>, writable: Ref<boolean>) {
  const current = shallowRef<ClassificationSelection>()
  const draft = ref<string[]>([])
  const editing = ref(false)
  const loading = ref(false)
  const saving = ref(false)
  const error = ref('')
  const dirty = computed(() => {
    const selected = current.value?.selected ?? []
    return editing.value && (selected.length !== draft.value.length || draft.value.some(value => !selected.includes(value)))
  })
  const names = computed(() => current.value?.options
    .filter(option => current.value?.selected.includes(option.id)).map(option => option.name) ?? [])

  let active: AbortController | undefined
  function cancel() {
    editing.value = false
    draft.value = [...(current.value?.selected ?? [])]
    error.value = ''
  }
  async function load() {
    if (saving.value) return
    active?.abort()
    const request = active = new AbortController()
    current.value = undefined
    cancel()
    loading.value = true
    try {
      const state = await unref(source).read(id.value, request.signal)
      if (!request.signal.aborted) {
        current.value = state
        cancel()
      }
    } catch (cause) {
      if (!request.signal.aborted) error.value = String(cause instanceof Error ? cause.message : cause)
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }
  function select(value: unknown) {
    if (!editing.value || !writable.value || saving.value) return
    if (value == null) draft.value = []
    else if (typeof value === 'string') draft.value = [value]
    else if (Array.isArray(value) && value.every(item => typeof item === 'string')) draft.value = [...value]
  }
  async function save(beforeChange?: () => Promise<boolean>) {
    if (!current.value || !writable.value || !dirty.value || saving.value) return false
    const request = active
    const objectId = id.value
    const change = { expected: [...current.value.selected], selected: [...draft.value] }
    saving.value = true
    error.value = ''
    try {
      if (beforeChange && !await beforeChange()) return false
      if (request?.signal.aborted || !writable.value || objectId !== id.value) return false
      const saved = await unref(source).replace(objectId, change)
      if (request?.signal.aborted || objectId !== id.value) return false
      current.value = saved
      cancel()
      return true
    } catch (cause) {
      if (!request?.signal.aborted) error.value = String(cause instanceof Error ? cause.message : cause)
      return false
    } finally {
      if (!request?.signal.aborted) saving.value = false
    }
  }
  watch([id, () => unref(source)], () => {
    saving.value = false
    void load()
  }, { immediate: true, flush: 'sync' })
  watch(writable, value => { if (!value && editing.value) cancel() })
  onScopeDispose(() => active?.abort())
  return { current, draft, editing, loading, saving, error, dirty, names, load, cancel, select, save }
}
