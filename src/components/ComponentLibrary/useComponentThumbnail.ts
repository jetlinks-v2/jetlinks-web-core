import { ref, watch } from 'vue'
import { loadComponentThumbnail, type ComponentThumbnail } from './thumbnail'

export function useComponentThumbnail(source: () => ComponentThumbnail | undefined) {
  const url = ref('')
  watch(source, async (value, _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    url.value = ''
    const result = await loadComponentThumbnail(value)
    if (current) url.value = result
  }, { immediate: true })

  function onImageError(event: Event) {
    if ((event.currentTarget as HTMLImageElement).getAttribute('src') === url.value) {
      url.value = ''
    }
  }

  return { url, onImageError }
}
