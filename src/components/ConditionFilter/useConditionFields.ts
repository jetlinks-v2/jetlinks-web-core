import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { ConditionFieldResolver, ConditionFieldSchema, ConditionTerm } from './types'
import { normalizeInputTerms } from './utils'

/** schema 缓存仅属于当前组件；范围或语言改变时重新按稳定引用解析。 */
export function useConditionFields(base: Ref<ConditionFieldSchema[]>, terms: Ref<ConditionTerm[]>,
  resolver: Ref<ConditionFieldResolver | undefined>, context: Ref<unknown>) {
  const resolved = shallowRef<Record<string, ConditionFieldSchema>>({})
  // 切换范围或刷新后，旧定义仅用于过渡显示，直到当前范围重新确认。
  let stale = new Set<string>()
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
  const missingColumns = computed(() => {
    const known = new Set(Object.keys(resolved.value).filter(column => !stale.has(column)))
    base.value.forEach(field => known.add(field.dataIndex))
    return columns.value.filter(column => !known.has(column))
  })
  // 条件写入后同步反映就绪状态，不必等待下一轮 watch 发起请求。
  const loading = computed(() => !error.value && missingColumns.value.length > 0)
  const fields = computed(() => {
    const combined = new Map(Object.values(resolved.value).map(field => [field.dataIndex, field]))
    base.value.forEach(field => combined.set(field.dataIndex, field))
    return [...combined.values()]
  })
  const register = (field: ConditionFieldSchema) => {
    if (!field.dataIndex || !field.search) return
    stale.delete(field.dataIndex)
    resolved.value = { ...resolved.value, [field.dataIndex]: field }
  }
  const cancel = () => { version++; controller?.abort() }
  const resolve = async (reset = false) => {
    cancel()
    const selected = new Set(columns.value)
    const retained = Object.fromEntries(Object.entries(resolved.value).filter(([column]) => selected.has(column)))
    if (reset) stale = new Set(Object.keys(retained))
    resolved.value = retained
    const missing = missingColumns.value
    error.value = false
    if (!missing.length) return
    if (!resolver.value) { error.value = true; return }
    const request = version
    const signal = (controller = new AbortController()).signal
    try {
      const results = await resolver.value(missing, { signal })
      if (request !== version || signal.aborted) return
      const expected = new Set(missing)
      const loaded: Record<string, ConditionFieldSchema> = {}
      for (const field of results) {
        if (!expected.has(field.dataIndex) || !field.search || loaded[field.dataIndex]) throw new Error('Invalid field schema')
        loaded[field.dataIndex] = field
      }
      for (const column of expected) stale.delete(column)
      resolved.value = { ...Object.fromEntries(Object.entries(resolved.value).filter(([column]) => !expected.has(column))), ...loaded }
      error.value = missing.some(column => !loaded[column])
    } catch {
      if (request === version && !signal.aborted) error.value = true
    }
  }
  watch([base, () => columns.value.join('\n'), resolver, context], (_, previous) => {
    const reset = Boolean(previous && (resolver.value !== previous[2] || context.value !== previous[3]))
    void resolve(reset)
  }, { immediate: true })
  onScopeDispose(cancel)
  return { fields, loading, error, register, reload: () => resolve(true) }
}
