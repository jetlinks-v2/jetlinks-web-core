import { computed, inject, onScopeDispose, provide, ref, type ComputedRef, type InjectionKey } from 'vue'
import { moduleRegistry } from '../utils/module-registry-state'
import { fieldRendererRegistry } from './registry'
import type { FieldRendererRegistry } from './types'

const key: InjectionKey<ComputedRef<FieldRendererRegistry>> = Symbol('field-renderers')

/** All descendants observe the same module snapshot and dispose the single listener with their host. */
export function useFieldRenderers() {
  const inherited = inject(key, undefined)
  if (inherited) return inherited
  const revision = ref(0)
  onScopeDispose(moduleRegistry.onChange(() => revision.value++))
  const registry = computed(() => {
    void revision.value
    return fieldRendererRegistry([...moduleRegistry.getAllModules().values()])
  })
  provide(key, registry)
  return registry
}
