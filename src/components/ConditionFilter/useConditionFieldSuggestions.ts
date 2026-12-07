import { onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { ConditionFieldSuggestion, ConditionFilterField, ConditionFilterTerm } from './types'

type Entry = { field: ConditionFilterField; suggestion: ConditionFieldSuggestion; recent?: boolean }
type Source = {
  field: ConditionFilterField
  items: Entry[]
  recent: Entry[]
  recentKeys: string[]
  recentPending: boolean
  pageIndex: number
  hasMore: boolean
}
const RECENT_LIMIT = 10
const historyKey = (field: ConditionFilterField) => `condition-filter:recent:${field.dataIndex}`
const readRecent = (field: ConditionFilterField): string[] => {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(historyKey(field)) || '[]')
    return Array.isArray(value) ? [...new Set(value.filter((key): key is string => typeof key === 'string'))].slice(0, RECENT_LIMIT) : []
  } catch { return [] }
}

export function useConditionFieldSuggestions(fields: Ref<ConditionFilterField[]>, keyword: Ref<string>,
  open: Ref<boolean>, composing: Ref<boolean>, terms: Ref<ConditionFilterTerm[]>) {
  const entries = shallowRef<Entry[]>([])
  const loading = ref(false)
  const error = ref(false)
  const hasMore = ref(false)
  let timer: number | undefined
  let version = 0
  let controller: AbortController | undefined
  let sources: Source[] = []

  const cancel = () => {
    version++
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    controller?.abort()
  }

  const publish = () => {
    const seen = new Set<string>()
    entries.value = sources.flatMap(source => [...source.recent, ...source.items]).filter(entry => {
      const key = JSON.stringify([entry.field.dataIndex, entry.suggestion.key])
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    hasMore.value = sources.some(source => source.hasMore || source.recentPending)
  }

  const loadMore = async () => {
    if (loading.value || !open.value || composing.value || !controller || !hasMore.value) return
    const request = version
    const signal = controller.signal
    const text = keyword.value.trim()
    const jobs: Promise<void>[] = []
    loading.value = true
    error.value = false
    for (const source of sources) {
      if (source.hasMore) jobs.push((async () => {
        const result = await source.field.search!.loadSuggestions!(text, {
          field: source.field, terms: terms.value, signal, pageIndex: source.pageIndex,
        })
        if (request !== version || signal.aborted) return
        const items = Array.isArray(result) ? result : result.items
        source.items.push(...items.map(suggestion => ({ field: suggestion.field || source.field, suggestion })))
        source.hasMore = !Array.isArray(result) && result.hasMore
        source.pageIndex++
      })())
      if (source.recentPending) jobs.push((async () => {
        const resolved = await source.field.search!.resolveFields!(source.recentKeys, { signal })
        if (request !== version || signal.aborted) return
        const found = new Map(resolved.map(field => [field.dataIndex, field]))
        source.recent = source.recentKeys.flatMap(key => {
          const field = found.get(key)
          return field ? [{ field, suggestion: { key, title: field.title, description: field.description, field }, recent: true }] : []
        })
        source.recentPending = false
      })())
    }
    const results = await Promise.allSettled(jobs)
    if (request !== version || signal.aborted) return
    publish()
    error.value = results.some(result => result.status === 'rejected')
    loading.value = false
  }

  const remember = (column: string) => {
    const source = sources.find(source => source.field.search?.resolveFields
      && [...source.recent, ...source.items].some(entry => entry.suggestion.field?.dataIndex === column))
    if (!source) return
    try {
      window.localStorage.setItem(historyKey(source.field), JSON.stringify(
        [column, ...readRecent(source.field).filter(key => key !== column)].slice(0, RECENT_LIMIT)))
    } catch { /* Browser storage may be unavailable; field selection still works. */ }
  }

  watch([fields, keyword, open, composing, terms], () => {
    cancel()
    entries.value = []
    loading.value = false
    error.value = false
    hasMore.value = false
    sources = []
    const text = keyword.value.trim()
    if (!open.value || composing.value) return
    sources = fields.value.filter(field => field.search?.loadSuggestions).map(field => {
      const recentKeys = !text && field.search?.resolveFields ? readRecent(field) : []
      return { field, items: [], recent: [], recentKeys, recentPending: recentKeys.length > 0, pageIndex: 0, hasMore: true }
    })
    if (!sources.length) return
    controller = new AbortController()
    hasMore.value = true
    timer = window.setTimeout(() => {
      timer = undefined
      void loadMore()
    }, text ? 260 : 0)
  }, { immediate: true })

  onScopeDispose(cancel)
  return { entries, loading, error, hasMore, loadMore, remember }
}
