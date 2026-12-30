import { computed, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { getDataCapabilityRequest, useDataCapabilityRequest } from '../data-capability/request'
import type { DataCapabilityRequest } from '../data-capability/types'

type ValueUnitOption = { value: string; label: string; symbol: string }

/** One dictionary per host request client; a failed read may be retried on the next visit. */
export function createValueUnitRegistry(request: DataCapabilityRequest) {
  const units = shallowRef<ReadonlyMap<string, ValueUnitOption>>(new Map())
  const options = computed<readonly ValueUnitOption[]>(() => Array.from(units.value.values()))
  let identities = new Map<string, string | undefined>()
  let loaded = false
  let pending: Promise<void> | undefined
  return {
    options,
    format: (unit: string) => units.value.get(unit)?.symbol ?? unit,
    matches(actual: string, expected: string): boolean | undefined {
      if (actual === expected) return true
      const identity = (unit: string) => (units.value.has(unit) ? unit : identities.get(unit.normalize('NFKC')))
      const left = identity(actual),
        right = identity(expected)
      return left === undefined || right === undefined ? undefined : left === right
    },
    load(): Promise<void> {
      if (loaded) return Promise.resolve()
      if (pending) return pending
      pending = (async () => {
        try {
          const response = (await request.get('/protocol/units')) as {
            status: number
            result: Array<{ id: string; symbol: string; name?: string; description?: string }>
          }
          if (response.status !== 200 || !Array.isArray(response.result)) return
          const values = new Map<string, ValueUnitOption>()
          for (const unit of response.result) {
            if (typeof unit?.id !== 'string' || typeof unit.symbol !== 'string') continue
            const { id, name, description } = unit
            const symbol = unit.symbol.trim()
            const label = (typeof name === 'string' ? name.trim() : '') || (typeof description === 'string' ? description.trim() : '') || symbol || id
            values.set(id, { value: id, label, symbol })
          }
          identities = new Map()
          for (const [id, { symbol }] of values) {
            const key = symbol.normalize('NFKC')
            identities.set(key, identities.has(key) ? undefined : id)
          }
          units.value = values
          loaded = true
        } catch {
          // A missing dictionary leaves original metadata units readable; it never hides the value.
        } finally {
          pending = undefined
        }
      })()
      return pending
    }
  }
}
const registries = new WeakMap<DataCapabilityRequest, ReturnType<typeof createValueUnitRegistry>>()

/** 同一宿主共用单位登记表，供多字段元数据投影使用。 */
export function useValueUnits() {
  const request = useDataCapabilityRequest() ?? getDataCapabilityRequest()
  let registry = registries.get(request)
  if (!registry) {
    registry = createValueUnitRegistry(request)
    registries.set(request, registry)
  }
  return registry
}

/** Resolve declared unit IDs using the platform registry, without changing the measured value. */
export function useValueUnit(unit: MaybeRefOrGetter<string | undefined>) {
  const units = useValueUnits()
  watch(
    () => toValue(unit),
    (value) => {
      if (value) void units.load()
    },
    { immediate: true }
  )
  return computed(() => {
    const value = toValue(unit)
    return value ? units.format(value) : undefined
  })
}
