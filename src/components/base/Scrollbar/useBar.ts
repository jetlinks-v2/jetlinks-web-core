import { computed, inject, ref } from 'vue'
import { GAP } from './util'
import { scrollbarContextKey } from './constants'

export function useBar(props: { minSize: number }) {
  const scrollbar = inject(scrollbarContextKey)

  const moveX = ref(0)
  const moveY = ref(0)
  const sizeWidth = ref('')
  const sizeHeight = ref('')
  const ratioY = ref(1)
  const ratioX = ref(1)

  const handleScroll = (wrap: HTMLDivElement) => {
    if (wrap) {
      const offsetHeight = wrap.offsetHeight - GAP
      const offsetWidth = wrap.offsetWidth - GAP

      moveY.value = ((wrap.scrollTop * 100) / offsetHeight) * ratioY.value
      moveX.value = ((wrap.scrollLeft * 100) / offsetWidth) * ratioX.value
    }
  }

  const update = () => {
    const wrap = scrollbar?.wrapElement
    if (!wrap) return
    const offsetHeight = wrap.offsetHeight - GAP
    const offsetWidth = wrap.offsetWidth - GAP

    const originalHeight = offsetHeight ** 2 / wrap.scrollHeight
    const originalWidth = offsetWidth ** 2 / wrap.scrollWidth
    const height = Math.max(originalHeight, props.minSize)
    const width = Math.max(originalWidth, props.minSize)

    ratioY.value = originalHeight / (offsetHeight - originalHeight) / (height / (offsetHeight - height))
    ratioX.value = originalWidth / (offsetWidth - originalWidth) / (width / (offsetWidth - width))

    sizeHeight.value = height + GAP < offsetHeight ? `${height}px` : ''
    sizeWidth.value = width + GAP < offsetWidth ? `${width}px` : ''
  }

  const axes = computed(() => [
    { vertical: false, move: moveX.value, ratio: ratioX.value, size: sizeWidth.value },
    { vertical: true, move: moveY.value, ratio: ratioY.value, size: sizeHeight.value }
  ])
  return { axes, handleScroll, update }
}
