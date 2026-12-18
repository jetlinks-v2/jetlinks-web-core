import { computed, inject, onScopeDispose, provide, ref, type ComputedRef, type InjectionKey } from 'vue'
import type { ObjectPresentation } from '../types/object-presentation'
import { moduleRegistry } from '../utils/module-registry-state'
import { objectPresentationRegistry } from './presentations'
const registryKey: InjectionKey<ComputedRef<Map<string, ObjectPresentation>>> = Symbol('object-presentations')

export function useObjectPresentationRegistry() {
  const inherited = inject(registryKey, undefined)
  if (inherited) return inherited
  const revision = ref(0)
  onScopeDispose(moduleRegistry.onChange(() => revision.value++))
  const registry = computed(() => {
    void revision.value
    return objectPresentationRegistry([...moduleRegistry.getAllModules().values()].flatMap(module => Object.values(module.objectPresentations || {})))
  })
  provide(registryKey, registry)
  return registry
}
