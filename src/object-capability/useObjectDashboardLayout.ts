import { computed, ref, shallowRef, type Ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import type { DashboardValue } from '../components/DashBoardCanvas/types'
import { objectReadingDashboard } from './dashboard'

/** Container width and rendered content, rather than window width, determine the reading layout. */
export function useObjectDashboardLayout(value: Ref<DashboardValue>, editing: Ref<boolean>, saved: Ref<string | undefined>) {
  const container = ref<HTMLElement>()
  const { width } = useElementSize(container)
  const { height } = useElementSize(computed(() => container.value?.parentElement))
  const heights = shallowRef<Record<string, number>>({})
  const narrow = computed(() => width.value > 0 && width.value < 640)
  const displayed = computed(() => {
    if (editing.value || saved.value) return narrow.value ? objectReadingDashboard(value.value, {}, true) : value.value
    const measured = Object.fromEntries(Object.entries(heights.value).map(([id, pixels]) => [id, height.value > 0 ? Math.min(pixels, height.value) : pixels]))
    return objectReadingDashboard(value.value, measured, narrow.value)
  })
  function measure(id: string, height: number) {
    const pixels = Math.ceil(height)
    if (heights.value[id] !== pixels) heights.value = { ...heights.value, [id]: pixels }
  }
  return { container, narrow, displayed, measure }
}
