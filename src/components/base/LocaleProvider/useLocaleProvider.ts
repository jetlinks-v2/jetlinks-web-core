import { computed, provide, reactive } from 'vue'
import zh from '../locale/zh-CN'

export function useLocaleProvider(props: { locale?: Record<string, unknown> }) {
  const antLocale = computed(() => ({ ...(props.locale || zh), exist: true }))
  provide('componentLocaleData', reactive({ antLocale }))
}
