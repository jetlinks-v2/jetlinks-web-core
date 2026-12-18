import { ref, computed, onMounted, watch } from 'vue'
import { useEventListener } from '@vueuse/core'

interface DialogSize {
  width: number
  height: number
  dragRang: [number, number] | number
}

/** 拖动和缩放共享一次鼠标手势，监听随组件销毁，避免改写其他弹窗的全局事件。 */
export function useDragModal(props: DialogSize, onHeightChange: (height: number) => void) {
  const dialog = ref<HTMLDivElement>()
  const header = ref<HTMLDivElement>()
  const left = ref(100),
    top = ref(100)
  const width = ref(props.width),
    height = ref(props.height)
  const styles = computed(() => ({
    left: left.value + 'px',
    top: top.value + 'px',
    width: width.value + 'px',
    height: height.value + 'px'
  }))
  let move: ((event: MouseEvent) => void) | undefined
  useEventListener(header, 'mousedown', (start) => {
    const x = left.value,
      y = top.value
    move = (event) => {
      left.value = x + event.clientX - start.clientX
      top.value = y + event.clientY - start.clientY
    }
  })
  function rangeMove(start: MouseEvent) {
    const [minWidth, minHeight] = Array.isArray(props.dragRang) ? props.dragRang : [props.dragRang, props.dragRang]
    const w = width.value,
      h = height.value
    move = (event) => {
      width.value = Math.max(minWidth, w + event.clientX - start.clientX)
      height.value = Math.max(minHeight, h + event.clientY - start.clientY)
      onHeightChange(height.value)
    }
  }
  useEventListener('mousemove', (event) => move?.(event))
  useEventListener('mouseup', () => {
    move = undefined
  })
  onMounted(() => {
    const rect = document.body.getBoundingClientRect()
    left.value = (rect.right - width.value) / 2
    top.value = rect.top + 200
  })
  watch(
    () => props.height,
    (value) => {
      height.value = Math.max(height.value, value)
    }
  )
  return { dialog, header, styles, rangeMove }
}
