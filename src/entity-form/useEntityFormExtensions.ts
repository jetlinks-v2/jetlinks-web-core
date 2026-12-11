import { computed, onScopeDispose, ref } from 'vue'
import { moduleRegistry } from '../utils/module-registry-state'
import { entityFormContributions } from './model'

/** Resources follow the owning module lifecycle; there is no second registration store. */
export function useEntityFormExtensions() {
  const revision = ref(0)
  onScopeDispose(moduleRegistry.onChange(() => revision.value++))
  return computed(() => {
    void revision.value
    return entityFormContributions([...moduleRegistry.getAllModules().values()])
  })
}
