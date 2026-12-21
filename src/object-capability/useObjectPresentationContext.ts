import { computed, inject, provide, type ComputedRef, type InjectionKey } from 'vue'
import type { ObjectValueContext } from './types'

const key: InjectionKey<ComputedRef<ObjectValueContext>> = Symbol('object-presentation-context')

/** Descendants share view context, never query or execution authority. Related objects do not inherit a category. */
export function useObjectPresentationContext(local?: () => ObjectValueContext) {
  const inherited = inject(key, undefined)
  if (!local && inherited) return inherited
  const context = computed(() => {
    const current = local?.() || {}, parent = inherited?.value || {}
    const changed = current.object && (current.object.type !== parent.object?.type || current.object.id !== parent.object?.id)
    return { ...parent, ...(changed ? { businessTypeId: undefined } : {}), ...current,
      preview: parent.preview || current.preview, readonly: parent.readonly || current.readonly,
      active: parent.active === false || current.active === false ? false : current.active ?? parent.active }
  })
  if (local || !inherited) provide(key, context)
  return context
}
