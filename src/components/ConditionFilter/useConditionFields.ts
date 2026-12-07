import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { ConditionFieldResolver, ConditionFieldSchema, ConditionTerm } from './types'
import { normalizeInputTerms } from './utils'

/** schema 缓存仅属于当前组件；范围或语言改变时重新按稳定引用解析。 */
export function useConditionFields(base: Ref<ConditionFieldSchema[]>, terms: Ref<ConditionTerm[]>,
  resolver: Ref<ConditionFieldResolver | undefined>, context: Ref<unknown>) {
  const resolved = shallowRef<Record<string, ConditionFieldSchema>>({})
  const loading = ref(false)
  const error = ref(false)
  let controller: AbortController | undefined
  let version = 0
  const columns = computed(() => {
    const found = new Set<string>()
    const visit = (items: ConditionTerm[]) => items.forEach(term => {
      if (term.column) found.add(term.column)
      if (term.terms) visit(term.terms)
    })
    visit(normalizeInputTerms(terms.value, base.value))
    return [...found].sort()
  })
  const fields = computed(() => {
    const combined = new Map(Object.values(resolved.value).map(field => [field.dataIndex, field]))
    base.value.forEach(field => combined.set(field.dataIndex, field))
    return [...combined.values()]
  })
  const register = (field: ConditionFieldSchema) => {
    if (!field.dataIndex || !field.search) return
    resolved.value = { ...resolved.value, [field.dataIndex]: field }
  }
  const cancel = () => { version++; controller?.abort() }
  const resolve = async (reset = false) => {
    cancel()
    // 刷新期间保留已选字段的显示，返回后再确认失效项。
    resolved.value = Object.fromEntries(Object.entries(resolved.value).filter(([column]) => columns.value.includes(column)))
    const known = new Set((reset ? base.value : fields.value).map(field => field.dataIndex))
    const missing = columns.value.filter(column => !known.has(column))
    error.value = false
    loading.value = false
    if (!missing.length) return
    if (!resolver.value) { error.value = true; return }
    const request = version
    const signal = (controller = new AbortController()).signal
    loading.value = true
    try {
      const results = await resolver.value(missing, { signal })
      if (request !== version || signal.aborted) return
      const expected = new Set(missing)
      const loaded: Record<string, ConditionFieldSchema> = {}
      for (const field of results) {
        if (!expected.has(field.dataIndex) || !field.search || loaded[field.dataIndex]) throw new Error('Invalid field schema')
        loaded[field.dataIndex] = field
      }
      resolved.value = { ...Object.fromEntries(Object.entries(resolved.value).filter(([column]) => !expected.has(column))), ...loaded }
      error.value = missing.some(column => !loaded[column])
    } catch {
      if (request === version && !signal.aborted) error.value = true
    } finally {
      if (request === version) loading.value = false
    }
  }
  watch([base, () => columns.value.join('\n'), resolver, context], (_, previous) => {
    const reset = Boolean(previous && (resolver.value !== previous[2] || context.value !== previous[3]))
    void resolve(reset)
  }, { immediate: true })
  onScopeDispose(cancel)
  return { fields, loading, error, register, reload: () => resolve(true) }
}
