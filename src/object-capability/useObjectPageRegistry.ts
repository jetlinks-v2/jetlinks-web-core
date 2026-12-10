import { computed, inject, onScopeDispose, provide, ref, type ComputedRef, type InjectionKey } from 'vue'
import { moduleRegistry } from '../utils/module-registry-state'
import { objectPageRegistry } from './pages'
import type { RegisteredObjectPage } from '../types/object-page'

const registryKey: InjectionKey<ComputedRef<Map<string, RegisteredObjectPage>>> = Symbol('object-pages')

export function useObjectPageRegistry() {
  const inherited = inject(registryKey, undefined)
  if (inherited) return inherited
  const revision = ref(0)
  onScopeDispose(moduleRegistry.onChange(() => revision.value++))
  const registry = computed(() => {
    void revision.value
    return objectPageRegistry(moduleRegistry.getAllModules().values())
  })
  provide(registryKey, registry)
  return registry
}
