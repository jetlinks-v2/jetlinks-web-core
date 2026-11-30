import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { isAxiosError } from 'axios'
import { resolveApplicationEntry } from '@jetlinks-web-core/utils/application-entry'

export const useApplicationEntry = () => {
  const route = useRoute()
  const { t } = useI18n()
  const loading = ref(false)
  const errorMessage = ref('')
  let sequence = 0
  let disposed = false

  const enter = async () => {
    const current = ++sequence
    const active = () => !disposed && current === sequence
    loading.value = true
    errorMessage.value = ''
    try {
      const destination = await resolveApplicationEntry(route.query.applicationId, active)
      if (destination && active()) window.location.replace(destination)
    } catch (error) {
      if (!active()) return
      const message = isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined
      errorMessage.value = message || (error instanceof Error && error.message.startsWith('applicationEntry.')
        ? t(error.message) : t('applicationEntry.failed'))
    } finally {
      if (active()) loading.value = false
    }
  }

  watch(() => route.query.applicationId, () => { void enter() }, { immediate: true })
  onBeforeUnmount(() => { disposed = true; sequence++ })
  return { loading, errorMessage, retry: enter }
}
