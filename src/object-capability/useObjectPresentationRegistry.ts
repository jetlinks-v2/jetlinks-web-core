import { computed, inject, onScopeDispose, provide, ref, type ComputedRef, type InjectionKey } from 'vue'
import type { ObjectPresentation } from '../types/object-presentation'
import { moduleRegistry } from '../utils/module-registry-state'
import { objectPresentationRegistry } from './presentations'
import { useObjectPresentationContext } from './useObjectPresentationContext'
interface RegistryScope { registry: ComputedRef<Map<string, ObjectPresentation>>; entries: ComputedRef<ObjectPresentation[]>; businessType: ComputedRef<string | undefined>; context: ReturnType<typeof useObjectPresentationContext> }
const registryKey: InjectionKey<RegistryScope> = Symbol('object-presentations')

export function useObjectPresentationRegistry(category?: () => string | undefined) {
  const inherited = inject(registryKey, undefined)
  const context = useObjectPresentationContext()
  if (inherited && !category && inherited.context === context) return inherited.registry
  const businessType = computed(() => category ? category() : context.value.businessTypeId)
  const revision = ref(0)
  if (!inherited) onScopeDispose(moduleRegistry.onChange(() => revision.value++))
  const entries = inherited?.entries || computed(() => {
    void revision.value
    return [...moduleRegistry.getAllModules().values()].flatMap(module => Object.values(module.objectPresentations || {}))
  })
  const registry = computed(() => inherited && inherited.businessType.value === businessType.value
    ? inherited.registry.value : objectPresentationRegistry(entries.value, businessType.value))
  provide(registryKey, { registry, entries, businessType, context })
  return registry
}
