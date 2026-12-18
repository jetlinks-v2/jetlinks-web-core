import { reactive, ref } from 'vue'
import { message, type FormInstance } from 'ant-design-vue'
import type { Terms } from '../typing'
import { useLocaleReceiver } from '../../LocaleReciver'

interface SaveProps {
  terms: Terms
  target: string
  request?: ((data: any, target: string) => Promise<any>) | null
}
export function useSaveHistory(props: SaveProps) {
  const [contextLocale] = useLocaleReceiver('Search')
  const saveHistoryLoading = ref(false)

  const visible = ref(false)

  const formRef = ref<FormInstance>()
  const modelRef = reactive({ name: '' })

  function visibleChange(open: boolean) {
    visible.value = open
    if (!open) modelRef.name = ''
  }

  async function saveHistory() {
    if (!formRef.value || !props.request || saveHistoryLoading.value) return
    try {
      await formRef.value.validate()
    } catch {
      return
    }
    saveHistoryLoading.value = true
    try {
      const data = { name: modelRef.name, content: JSON.stringify(props.terms) }
      const resp = await props.request(data, props.target)
      if (!resp.success && resp.status !== 200 && resp.code !== 200) throw new Error()
      message.success(contextLocale.value.advanced.saveHistory.success)
      visibleChange(false)
    } catch {
      message.error(contextLocale.value.advanced.saveHistory.fail)
    } finally {
      saveHistoryLoading.value = false
    }
  }
  return { contextLocale, saveHistoryLoading, visible, formRef, modelRef, visibleChange, saveHistory }
}
