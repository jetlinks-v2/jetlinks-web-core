import { ref, onMounted, onBeforeUnmount } from 'vue'
import { isCancel } from 'axios'
import { getIdentityProviders } from '@jetlinks-web-core/api/login'
import type { IdentityProvider } from '@jetlinks-web-core/api/login'

export function useLoginConfig() {
  const loading = ref(false)
  const providers = ref<IdentityProvider[]>([])
  let controller: AbortController | undefined

  const fetchProviders = async () => {
    controller?.abort()
    const current = new AbortController()
    controller = current
    loading.value = true
    try {
      const resp = await getIdentityProviders({ signal: current.signal })
      if (!current.signal.aborted && resp.success) {
        providers.value = resp.result
      }
    } catch (error) {
      if (!isCancel(error) && !current.signal.aborted) {
        console.error('Failed to get identity providers:', error)
      }
    } finally {
      if (controller === current) {
        loading.value = false
      }
    }
  }

  onMounted(() => {
    fetchProviders()
  })

  onBeforeUnmount(() => {
    controller?.abort()
    controller = undefined
  })

  return {
    loading,
    providers,
    fetchProviders
  }
}
