import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useLocaleReceiver } from '../../LocaleReciver'
import type { SearchHistoryList } from '../typing'

interface HistoryProps {
  target: string
  request?: ((target: string) => Promise<any>) | null
  deleteRequest?: ((target: string, key: string) => Promise<any>) | null
  deleteKey: string
}
export function useSearchHistory(props: HistoryProps, emit: (event: 'itemClick', data: string) => void) {
  const [contextLocale] = useLocaleReceiver('Search')
  const historyList = ref<SearchHistoryList[]>([])
  const historyVisible = ref(false)
  const loading = ref(false)
  const failed = ref(false)
  const showEmpty = computed(() => historyList.value.length === 0)
  let generation = 0
  async function showHistoryList() {
    if (!props.request) return
    const current = ++generation
    loading.value = true
    failed.value = false
    try {
      const response = await props.request(props.target)
      if (generation !== current) return
      if (!response?.success) throw new Error()
      historyList.value = (response.result || []).filter((item: SearchHistoryList) => item.content)
    } catch {
      if (generation === current) failed.value = true
    } finally {
      if (generation === current) loading.value = false
    }
  }

  const visibleChange = async (v: boolean) => {
    historyVisible.value = v
  }

  const itemClick = (content: string) => {
    historyVisible.value = false
    emit('itemClick', content)
  }

  async function deleteHistory(item: Record<string, unknown>) {
    if (!props.deleteRequest) return
    try {
      const resp = await props.deleteRequest(props.target, String(item[props.deleteKey]))
      if (!resp.success && resp.status !== 200 && resp.code !== 200) throw new Error()
      historyVisible.value = false
      message.success(contextLocale.value.advanced.saveHistory.success)
    } catch {
      message.error(contextLocale.value.advanced.saveHistory.fail)
    }
  }
  return {
    loading,
    failed,
    historyList,
    historyVisible,
    showEmpty,
    showHistoryList,
    visibleChange,
    itemClick,
    deleteHistory
  }
}
