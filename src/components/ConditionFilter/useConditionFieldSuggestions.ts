import { onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { ConditionFieldSuggestion, ConditionFilterField, ConditionFilterTerm } from './types'

export function useConditionFieldSuggestions(fields: Ref<ConditionFilterField[]>, keyword: Ref<string>,
  open: Ref<boolean>, composing: Ref<boolean>, terms: Ref<ConditionFilterTerm[]>) {
  const entries = shallowRef<Array<{ field: ConditionFilterField; suggestion: ConditionFieldSuggestion }>>([])
  const loading = ref(false)
  const error = ref(false)
  let timer: number | undefined
  let version = 0
  let controller: AbortController | undefined

  const cancel = () => {
    version++
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    controller?.abort()
  }

  watch([fields, keyword, open, composing, terms], () => {
    cancel()
    entries.value = []
    loading.value = false
    error.value = false
    const text = keyword.value.trim()
    const sources = fields.value.filter(field => field.search?.loadSuggestions)
    if (!text || !open.value || composing.value || !sources.length) return
    const request = version
    const signal = (controller = new AbortController()).signal
    loading.value = true
    timer = window.setTimeout(async () => {
      timer = undefined
      const results = await Promise.allSettled(sources.map(async field => {
        const items = await field.search!.loadSuggestions!(text, { field, terms: terms.value, signal })
        return items.map(suggestion => ({ field: suggestion.field || field, suggestion }))
      }))
      if (request !== version || signal.aborted) return
      entries.value = results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
      error.value = results.some(result => result.status === 'rejected')
      loading.value = false
    }, 260)
  }, { immediate: true })

  onScopeDispose(cancel)
  return { entries, loading, error }
}
