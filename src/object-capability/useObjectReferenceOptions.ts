import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { objectCapabilitiesApi } from './api'
import { useDataCapabilityRequest } from '../data-capability/request'
import { currentReference } from './references'
import { readReferenceDisplay } from './referenceDisplay'
import type { ObjectReference, PropertyReferenceMapping } from './types'
import type { RelationObjectData } from '../types/relation'
import type { ObjectUsageScope } from './usages'

/** A scalar reference stores an object ID. Candidate reads retain the target source's authorization. */
export function useObjectReferenceOptions(
  input: () => { reference: PropertyReferenceMapping; current?: ObjectReference; owner?: ObjectReference; value?: string | null; valueLabel?: string; selection?: ObjectUsageScope; mode?: 'field' | 'popup' },
  active: () => boolean = () => true
) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const rows = shallowRef<RelationObjectData[]>([]), keyword = ref(''), loading = ref(false), error = ref(''), hasMore = ref(false)
  const known = shallowRef(new Map<string, RelationObjectData>())
  const selectedLabel = shallowRef<{ id: string; name: string }>()
  const displays = shallowRef<Awaited<ReturnType<typeof readReferenceDisplay>>>(new Map())
  let generation = 0, page = -1, controller = new AbortController()
  let cursor: string | undefined
  const options = computed(() => {
    const value = input().value
    const visible = [...rows.value]
    const keepSelection = input().mode !== 'field' || !keyword.value
    if (value && keepSelection && !visible.some(row => row.id === value)) {
      const name = input().valueLabel || (selectedLabel.value?.id === value && selectedLabel.value.name) || value
      visible.unshift(known.value.get(value) || { id: value, name })
    }
    return visible.map(row => ({ value: row.id, label: row.name || row.id, row, disabled: !known.value.has(row.id) }))
  })
  async function ensureValue(token = generation) {
    const { value, reference, selection } = input()
    if (!active() || !value || selection || reference.matchCurrent || known.value.has(value) || !reference.targetType) return
    try {
      const found = await api.objects(reference.targetType, [value], controller.signal)
      if (token === generation) known.value = new Map([...known.value, ...found.map(row => [row.id, row] as const)])
    } catch { /* Keep an unavailable saved ID; never replace it with the first candidate. */ }
  }
  async function load(reset = false) {
    if (!active()) return
    if (!reset && (loading.value || !hasMore.value && !error.value)) return
    if (reset) { controller.abort(); controller = new AbortController(); generation++; rows.value = []; hasMore.value = false; cursor = undefined; page = -1 }
    const token = generation, signal = controller.signal, next = reset ? 0 : page + 1
    const reference = { ...input().reference }
    const selection = input().selection
    if (!reference.targetType) { loading.value = false; return }
    loading.value = true; error.value = ''
    try {
      let batch: RelationObjectData[], more: boolean, nextCursor: string | undefined
      if (reference.matchCurrent) {
        // 限定引用永不回退到类型全量查询，已保存的旧值也不能扩展可选范围。
        const item = input().current ?? await currentReference(api, input().owner, reference, signal)
        batch = item && item.type === reference.targetType && (item.name || item.id).toLocaleLowerCase().includes(keyword.value.toLocaleLowerCase())
          ? [{ id: item.id, name: item.name || item.id }] : []
        more = false
      } else if (selection) {
        const result = await api.usageObjects({ ...selection, objectType: reference.targetType, cursor, keyword: keyword.value || undefined }, signal)
        batch = result.data.map(row => ({ id: row.objectId, name: row.name }))
        nextCursor = result.nextCursor || undefined
        more = !!nextCursor
      } else {
        const result = await api.queryObjects(reference.targetType, { pageIndex: next, pageSize: 50, sorts: [{ name: 'id', order: 'asc' }],
          terms: keyword.value ? [{ column: 'name', termType: 'like', value: `%${keyword.value}%` }] : [] }, signal)
        batch = result.data
        more = (next + 1) * 50 < result.total
      }
      if (token !== generation) return
      rows.value = [...new Map([...(reset ? [] : rows.value), ...batch].map(row => [row.id, row])).values()]
      known.value = new Map([...known.value, ...batch.map(row => [row.id, row] as const)])
      page = next; cursor = nextCursor; hasMore.value = more
      await ensureValue(token)
      if (reference.displayProperty) {
        try {
          const selected = input().value
          const ids = batch.map(row => row.id)
          if (selected && known.value.has(selected)) ids.push(selected)
          const values = await readReferenceDisplay(reference.targetType, ids, reference.displayProperty, api, signal)
          if (token === generation) displays.value = new Map([...displays.value, ...values])
        } catch { /* Object selection remains usable when its optional display attribute is unavailable. */ }
      }
    } catch (cause) { if (token === generation) error.value = cause instanceof Error ? cause.message : String(cause) }
    finally { if (token === generation) loading.value = false }
  }
  function search(value: string) {
    if (!active() || keyword.value === value.trim()) return
    keyword.value = value.trim()
    void load(true)
  }
  watch([active, () => JSON.stringify([input().reference, input().selection, input().current, input().owner])], ([enabled, scope], [, previousScope]) => {
    // 关闭后只保留选中项的名称，不把上次查询的结果当作可用候选。
    const value = input().value
    const row = !enabled && scope === previousScope && value ? known.value.get(value) : undefined
    selectedLabel.value = row?.name ? { id: row.id, name: row.name } : undefined
    known.value = new Map(); displays.value = new Map(); keyword.value = ''
    if (enabled) void load(true)
    else {
      controller.abort(); generation++; rows.value = []
      loading.value = false; hasMore.value = false; error.value = ''
    }
  }, { immediate: true })
  watch(() => input().value, () => { void ensureValue() })
  onScopeDispose(() => { generation++; controller.abort() })
  return { options, displays, loading, error, hasMore, load, search }
}
