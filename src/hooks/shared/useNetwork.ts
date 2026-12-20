import { ref, onMounted, onUnmounted } from 'vue'

/** 不支持 Network Information API 的浏览器也能使用在线、离线事件。 */
export function useNetwork(options?: { onLine?: () => void; offline?: () => void }) {
  const isOnline = ref(typeof navigator === 'undefined' || navigator.onLine !== false)
  const update = () => {
    const next = navigator.onLine !== false
    if (next === isOnline.value) return
    isOnline.value = next
    if (next) options?.onLine?.()
    else options?.offline?.()
  }
  onMounted(() => {
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
  })
  onUnmounted(() => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  })
  return { isOnline }
}
