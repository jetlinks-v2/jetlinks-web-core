import { computed, ref, type StyleValue } from 'vue'
import { searchHistory } from '../../services/search-history'

export function useProSearch(props: { target: string; noMargin: boolean; style: StyleValue }) {
  const searchRef = ref<{ reset: () => void; setValues: (data: Record<string, unknown>) => void }>()
  const classNames = computed(() => ({ 'j-advanced-search-warp': true, 'no-margin': props.noMargin !== false }))
  const myStyles = computed(() =>
    props.style && typeof props.style === 'object'
      ? { paddingTop: '1.125rem', paddingBottom: '1.125rem', ...props.style }
      : props.style
  )
  const api = {
    reset: () => searchRef.value?.reset?.(),
    setValues: (data: Record<string, unknown>) => searchRef.value?.setValues(data)
  }
  return { history: searchHistory(() => props.target), searchRef, classNames, myStyles, api }
}
