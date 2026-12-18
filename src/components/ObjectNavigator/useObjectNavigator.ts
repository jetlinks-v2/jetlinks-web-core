import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { from, map } from 'rxjs'
import { useStreamList } from '../../hooks/useStreamList'
import { objectCapabilitiesApi } from '../../object-capability/api'
import { useDataCapabilityRequest } from '../../data-capability/request'
import { getRequestHeaders } from '../../utils/request-context'
import { directoryTree } from './directoryTree'
import type { RelationObjectData } from '../../types/relation'
import type { ObjectNavigatorInput, ObjectNavigatorResolution, ObjectNavigatorSource } from './types'

const pageSize = 20
interface QuerySession { type: string; source: ObjectNavigatorSource; text: string; field: 'name' | 'id' }

/** One mounted navigation session: finite pages, source-owned trees, and scoped reference recovery. */
export function useObjectNavigator(input: () => ObjectNavigatorInput) {
  const injectedRequest = useDataCapabilityRequest(), keyword = ref(''), revision = ref(0)
  const text = computed(() => input().search?.text ?? keyword.value)
  const field = computed(() => input().search?.field ?? 'name')
  const resolution = shallowRef<ObjectNavigatorResolution>({ status: 'empty' })
  const source = computed<ObjectNavigatorSource>(() => input().source ?? {
    mode: 'list', query: (query, signal) => objectCapabilitiesApi(input().context ?? { request: injectedRequest }).queryObjects(input().type, query, signal),
  })
  const treeMode = computed(() => source.value.mode === 'tree')
  let generation = 0, validation = 0, disposed = false
  let controller: AbortController | undefined, pending = Promise.resolve()
  let resolving: { key: string; task: Promise<void> } | undefined
  const list = useStreamList<RelationObjectData, QuerySession, number>({
    query: { type: '', source: source.value, text: '', field: 'name' }, key: row => row.id,
    load(query, cursor, signal) {
      if (!query.type) return Promise.resolve({ items: [], hasMore: false })
      if (query.source.mode === 'tree') return from(query.source.load(signal)).pipe(map(items => ({ items, hasMore: false })))
      const pageIndex = cursor ?? 0
      return from(query.source.query({ paging: true, pageIndex, pageSize,
        sorts: [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }],
        terms: query.text.trim() ? [{ column: query.field, termType: query.field === 'id' ? 'eq' : 'like', value: query.field === 'id' ? query.text.trim() : `%${query.text.trim()}%` }] : [],
      }, signal)).pipe(map(page => ({ items: page.data,
        hasMore: page.data.length > 0 && (page.hasMore ?? (page.total == null ? page.data.length >= pageSize : (pageIndex + 1) * pageSize < page.total)), cursor: pageIndex + 1,
      })))
    },
  })
  const tree = computed(() => treeMode.value ? directoryTree(list.items.value, input().hierarchy?.parentProperty) : undefined)
  const objects = computed(() => tree.value?.objects ?? list.items.value)
  const index = computed(() => new Map(objects.value.map(row => [row.id, row])))
  const rows = computed(() => {
    const selected = resolution.value.status === 'ready' ? resolution.value.row : undefined
    return selected && !text.value.trim() && !index.value.has(selected.id) ? [selected, ...objects.value] : objects.value
  })

  function querySnapshot(): QuerySession { return { type: input().type, source: source.value, text: text.value, field: field.value } }
  function resolveSelection(force = false): Promise<void> {
    const value = input().value, key = `${generation}:${value?.type ?? ''}:${value?.id ?? ''}`
    if (!force && resolving?.key === key) return resolving.task
    controller?.abort()
    const current = ++validation, token = generation, request = controller = new AbortController(), snapshot = querySnapshot()
    resolution.value = value ? { status: 'pending', reference: value } : { status: 'empty' }
    const task = (async () => {
      await pending
      if (disposed || current !== validation || token !== generation || !list.enabled.value) return
      if (!value) return
      try {
        if (list.error.value) throw list.error.value
        let row = value.type === snapshot.type ? index.value.get(value.id) : undefined
        if (!row && value.type === snapshot.type && snapshot.source.mode === 'list') {
          const page = await snapshot.source.query({ paging: true, pageIndex: 0, pageSize: 1, terms: [{ column: 'id', termType: 'eq', value: value.id }] }, request.signal)
          row = page.data.find(item => item.id === value.id)
        }
        if (!disposed && current === validation && token === generation)
          resolution.value = row ? { status: 'ready', reference: { type: snapshot.type, id: row.id, name: row.name || row.id }, row } : { status: 'unavailable', reference: value }
      } catch {
        if (!disposed && current === validation && token === generation) resolution.value = { status: 'error', reference: value }
      }
    })()
    resolving = { key, task }
    return task
  }
  function refresh() {
    revision.value++
    generation++; validation++; controller?.abort(); resolving = undefined
    resolution.value = { status: input().value ? 'pending' : 'empty', reference: input().value }
    pending = list.refresh(querySnapshot())
    void resolveSelection()
    return pending
  }
  function search() { return treeMode.value ? Promise.resolve() : refresh() }
  async function retry() {
    await list.loadMore()
    if (resolution.value.status !== 'ready' && resolution.value.status !== 'empty') await resolveSelection(true)
  }
  function select(id: string) {
    const row = index.value.get(id) ?? (resolution.value.status === 'ready' && resolution.value.row?.id === id ? resolution.value.row : undefined)
    if (!row) return
    validation++; controller?.abort(); resolving = undefined
    const reference = { type: input().type, id: row.id, name: row.name || row.id }
    resolution.value = { status: 'ready', reference, row }
    return reference
  }
  watch([() => input().type, () => input().source, () => input().context?.request, () => input().hierarchy?.parentProperty, () => JSON.stringify(getRequestHeaders())], () => { void refresh() }, { immediate: true, flush: 'sync' })
  watch(() => [input().value?.type, input().value?.id], () => { void resolveSelection() })
  watch(list.enabled, enabled => {
    if (!enabled) { validation++; controller?.abort(); resolving = undefined }
  }, { flush: 'sync' })
  watch([list.enabled, list.loading], ([enabled, loading]) => {
    if (enabled && !loading && resolution.value.status === 'pending') void resolveSelection(true)
  })
  onScopeDispose(() => { disposed = true; generation++; validation++; controller?.abort() })
  return { keyword, text, field, revision, treeMode, tree, objects, rows, resolution, loading: list.loading, error: list.error, hasMore: list.hasMore,
    refresh, search, retry, select, resolveSelection, loadMore: list.loadMore, ready: () => pending }
}
