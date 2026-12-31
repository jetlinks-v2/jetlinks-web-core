import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { objectCapabilitiesApi } from './api'
import { useDataCapabilityRequest } from '../data-capability/request'
import { currentReference } from './references'
import { readReferenceDisplay } from './referenceDisplay'
import { i18nText } from '../components/I18n/text'
import { directoryTree, type DirectoryTree, type DirectoryTreeNode } from '../components/ObjectNavigator/directoryTree'
import type { ObjectReference, PropertyReferenceMapping } from './types'
import type { ObjectPresentation } from '../types/object-presentation'
import type { RelationObjectData } from '../types/relation'
import type { ObjectUsageScope } from './usages'

export interface ObjectReferenceTreeOption {
  key: string
  value: string
  label: string
  title: string
  row: RelationObjectData
  disabled?: boolean
  children?: ObjectReferenceTreeOption[]
}

function localizedRowName(row: RelationObjectData, locale: string) {
  const messages = (row.i18nMessages as { name?: Record<string, string> } | undefined)?.name
  return (locale ? i18nText(row.name, messages, locale) : row.name) || row.name || row.id
}

function mapTreeNodes(
  nodes: readonly DirectoryTreeNode[],
  known: ReadonlyMap<string, RelationObjectData>,
  locale: string,
): ObjectReferenceTreeOption[] {
  return nodes.map(node => {
    const label = localizedRowName(node.object, locale)
    return {
      key: node.key,
      value: node.key,
      label,
      title: label,
      row: node.object,
      disabled: !known.has(node.key),
      ...(node.children.length ? { children: mapTreeNodes(node.children, known, locale) } : {}),
    }
  })
}

function filterTreeByKeyword(
  tree: DirectoryTree,
  keyword: string,
  locale: string,
): { roots: DirectoryTreeNode[]; expanded: string[] } {
  const text = keyword.trim().toLocaleLowerCase()
  if (!text) return { roots: tree.roots, expanded: [] }
  const visible = new Set<string>()
  const entries = [...tree.index]
  for (const [id, { node }] of entries) {
    const row = node.object
    const candidates = [
      localizedRowName(row, locale),
      row.name,
      id,
      typeof row.code === 'string' ? row.code : undefined,
      typeof row.fullName === 'string' ? row.fullName : undefined,
    ]
    if (candidates.some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(text))) {
      visible.add(id)
    }
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    const [id, { parent }] = entries[i]
    if (parent && visible.has(id)) visible.add(parent)
  }
  const nodes = new Map<string, DirectoryTreeNode>()
  const roots: DirectoryTreeNode[] = []
  for (const [id, { node, parent }] of entries) {
    if (!visible.has(id)) continue
    const copy: DirectoryTreeNode = { ...node, children: [] }
    nodes.set(id, copy)
    if (parent && nodes.has(parent)) nodes.get(parent)!.children.push(copy)
    else roots.push(copy)
  }
  return {
    roots,
    expanded: [...nodes.values()].filter(node => node.children.length).map(node => node.key),
  }
}

/** A scalar reference stores an object ID. Candidate reads retain the target source's authorization. */
export function useObjectReferenceOptions(
  input: () => {
    reference: PropertyReferenceMapping
    current?: ObjectReference
    owner?: ObjectReference
    value?: string | null
    valueLabel?: string
    selection?: ObjectUsageScope
    mode?: 'field' | 'popup'
    searchById?: boolean
    directory?: ObjectPresentation['directory']
    locale?: string
  },
  active: () => boolean = () => true
) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const rows = shallowRef<RelationObjectData[]>([]), keyword = ref(''), loading = ref(false), error = ref(''), hasMore = ref(false)
  const tree = shallowRef<DirectoryTree>()
  const known = shallowRef(new Map<string, RelationObjectData>())
  const selectedLabel = shallowRef<{ id: string; name: string }>()
  const displays = shallowRef<Awaited<ReturnType<typeof readReferenceDisplay>>>(new Map())
  let generation = 0, page = -1, controller = new AbortController()
  let cursor: string | undefined

  const treeDirectory = computed(() => {
    const dir = input().directory
    const refMapping = input().reference
    if (!dir || dir.mode !== 'tree' || refMapping.matchCurrent || input().selection) return undefined
    return dir
  })
  const treeMode = computed(() => !!treeDirectory.value)

  const options = computed(() => {
    const value = input().value
    const locale = input().locale || ''
    const visible = [...rows.value]
    const keepSelection = input().mode !== 'field' || !keyword.value
    if (value && keepSelection && !visible.some(row => row.id === value)) {
      const name = input().valueLabel || (selectedLabel.value?.id === value && selectedLabel.value.name) || value
      visible.unshift(known.value.get(value) || { id: value, name })
    }
    return visible.map(row => ({ value: row.id, label: localizedRowName(row, locale), row, disabled: !known.value.has(row.id) }))
  })

  const filteredTree = computed(() => {
    if (!tree.value) return { roots: [] as DirectoryTreeNode[], expanded: [] as string[] }
    return filterTreeByKeyword(tree.value, keyword.value, input().locale || '')
  })

  const filteredExpandedKeys = computed(() => filteredTree.value.expanded)

  const treeData = computed<ObjectReferenceTreeOption[]>(() => {
    const locale = input().locale || ''
    const nodes = mapTreeNodes(filteredTree.value.roots, known.value, locale)
    const value = input().value
    const keepSelection = input().mode !== 'field' || !keyword.value
    if (value && keepSelection && !tree.value?.index.has(value)) {
      const cached = known.value.get(value)
      const label = cached
        ? localizedRowName(cached, locale)
        : input().valueLabel || (selectedLabel.value?.id === value && selectedLabel.value.name) || value
      nodes.unshift({
        key: value,
        value,
        label,
        title: label,
        row: cached || { id: value, name: label },
        disabled: !cached,
      })
    }
    return nodes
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
    if (reset) { controller.abort(); controller = new AbortController(); generation++; rows.value = []; tree.value = undefined; hasMore.value = false; cursor = undefined; page = -1 }
    const token = generation, signal = controller.signal, next = reset ? 0 : page + 1
    const reference = { ...input().reference }
    const selection = input().selection
    const dir = treeDirectory.value
    if (!reference.targetType) { loading.value = false; return }
    loading.value = true; error.value = ''
    try {
      let batch: RelationObjectData[], more: boolean, nextCursor: string | undefined
      if (dir) {
        const loaded = await dir.load(signal)
        if (token !== generation || signal.aborted) return
        const built = directoryTree(Array.isArray(loaded) ? loaded : [])
        tree.value = built
        batch = built.objects
        more = false
      } else if (reference.matchCurrent) {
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
        const name = { column: 'name', termType: 'like', value: `%${keyword.value}%` }
        // 将两个搜索条件放在同一组，避免与项目及资产范围的过滤条件混用。
        const search = input().searchById
          ? { terms: [name, { type: 'or', column: 'id', termType: 'eq', value: keyword.value }] }
          : name
        const result = await api.queryObjects(reference.targetType, { pageIndex: next, pageSize: 50, sorts: [{ name: 'id', order: 'asc' }],
          terms: keyword.value ? [search] : [] }, signal)
        batch = result.data
        more = (next + 1) * 50 < result.total
      }
      if (token !== generation) return
      rows.value = dir ? batch : [...new Map([...(reset ? [] : rows.value), ...batch].map(row => [row.id, row])).values()]
      known.value = new Map([...known.value, ...batch.map(row => [row.id, row] as const)])
      page = next; cursor = nextCursor; hasMore.value = more
      await ensureValue(token)
      if (reference.displayProperty && !dir) {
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
    const trimmed = value.trim()
    if (!active() || keyword.value === trimmed) return
    keyword.value = trimmed
    if (!treeMode.value) void load(true)
  }
  watch([active, () => JSON.stringify([input().reference, input().selection, input().searchById, input().current, input().owner, !!treeDirectory.value])], ([enabled, scope], [, previousScope]) => {
    // 关闭后只保留选中项的名称，不把上次查询的结果当作可用候选。
    const value = input().value
    const locale = input().locale || ''
    const row = !enabled && scope === previousScope && value ? known.value.get(value) : undefined
    selectedLabel.value = row ? { id: row.id, name: localizedRowName(row, locale) } : undefined
    known.value = new Map(); displays.value = new Map(); keyword.value = ''
    if (enabled) void load(true)
    else {
      controller.abort(); generation++; rows.value = []; tree.value = undefined
      loading.value = false; hasMore.value = false; error.value = ''
    }
  }, { immediate: true })
  watch(() => input().value, () => { void ensureValue() })
  onScopeDispose(() => { generation++; controller.abort() })
  return { options, treeMode, tree, treeData, filteredExpandedKeys, displays, loading, error, hasMore, load, search }
}
