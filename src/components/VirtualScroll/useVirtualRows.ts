import { ref, shallowRef, computed, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { virtualRange, virtualRowOffset } from './range'

interface RowWindow<T> {
  data: T[]
  itemHeight: number
  expandedKey?: string | number
}

/** 同一窗口内滚动复用行槽，展开项高度变化时保留首个可见行的位置。 */
export function useVirtualRows<T extends object>(
  props: RowWindow<T>,
  emit: {
    (event: 'reachBottom'): void
    (event: 'horizontalScroll', left: number): void
    (event: 'rangeChange', range: { start: number; end: number }): void
  }
) {
  const viewport = ref<HTMLElement>()
  const scrollTop = ref(0)
  const expandedKey = ref(props.expandedKey)
  const expandedHeight = ref(0)
  const expansion = shallowRef<HTMLElement>()
  const keyOf = (item: T) => {
    const row = item as T & { id?: string | number; key?: string | number }
    return row.id ?? row.key
  }
  const expandedIndex = computed(() =>
    expandedKey.value == null ? -1 : props.data.findIndex((item) => keyOf(item) === expandedKey.value)
  )
  const isExpanded = (item: T) => expandedKey.value != null && keyOf(item) === expandedKey.value
  const setExpansionElement = (element: unknown) => {
    expansion.value = (element || undefined) as HTMLElement | undefined
  }
  const hasEmittedBottom = ref(false)
  const bottomThreshold = 20
  const viewportHeight = ref(0)
  const previousScrollLeft = ref(0) // 记录上一次的横向滚动位置

  // 计算总高度
  const range = computed<ReturnType<typeof virtualRange>>((previous) => {
    const next = virtualRange(
      props.data.length,
      props.itemHeight,
      scrollTop.value,
      viewportHeight.value,
      expandedIndex.value,
      expandedHeight.value
    )
    // Pixel scrolling inside the same window must not invalidate its row slots.
    return previous &&
      previous.start === next.start &&
      previous.end === next.end &&
      previous.offset === next.offset &&
      previous.total === next.total
      ? previous
      : next
  })
  const totalHeight = computed(() => range.value.total)
  const offset = computed(() => range.value.offset)

  // 计算可见数据
  const visibleData = computed(() => props.data.slice(range.value.start, range.value.end))
  watch(
    [() => range.value.start, () => range.value.end, () => props.data],
    () => {
      emit('rangeChange', { start: range.value.start, end: range.value.end })
    },
    { immediate: true }
  )

  // 更新视口高度
  const updateViewportHeight = () => {
    if (viewport.value) {
      viewportHeight.value = viewport.value.clientHeight
    }
  }

  // 滚动位置及派生通知每帧更新一次，避免同帧多次重建可见行。
  let scrollFrame: number | undefined
  const handleScroll = () => {
    if (scrollFrame != null) return
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = undefined
      updateScroll()
    })
  }
  const cancelScrollFrame = () => {
    if (scrollFrame == null) return
    cancelAnimationFrame(scrollFrame)
    scrollFrame = undefined
  }
  const updateScroll = () => {
    const element = viewport.value
    if (!element) return

    // 纵向滚动处理
    scrollTop.value = element.scrollTop

    const reachedBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - bottomThreshold
    if (reachedBottom && !hasEmittedBottom.value) {
      hasEmittedBottom.value = true
      emit('reachBottom')
    } else if (!reachedBottom) {
      hasEmittedBottom.value = false
    }

    // 横向滚动处理
    const scrollLeft = element.scrollLeft
    if (scrollLeft !== previousScrollLeft.value) {
      emit('horizontalScroll', scrollLeft)
      previousScrollLeft.value = scrollLeft
    }
  }

  // Hosts can retain the reading position across detail views without accessing the internal viewport.
  function scrollTo(top: number) {
    if (!viewport.value) return
    cancelScrollFrame()
    viewport.value.scrollTop = top
    updateScroll()
  }
  const exposed = {
    getScrollTop: () => viewport.value?.scrollTop ?? 0,
    scrollTo
  }

  // Keep the first visible summary anchored when an expansion above it changes size or closes.
  function preserveAnchor(change: () => void) {
    if (scrollFrame != null) {
      cancelScrollFrame()
      updateScroll()
    }
    const { start, offset: before } = range.value
    const within = scrollTop.value - before
    change()
    nextTick(() =>
      scrollTo(
        virtualRowOffset(start, props.itemHeight, expandedIndex.value, expandedHeight.value) +
          (start === expandedIndex.value ? within : Math.min(within, props.itemHeight - 1))
      )
    )
  }
  watch(
    () => props.expandedKey,
    (key) =>
      preserveAnchor(() => {
        expandedKey.value = key
        expandedHeight.value = 0
      })
  )
  useResizeObserver(expansion, (entries) => {
    if (entries[0]?.target !== expansion.value) return
    const height = Math.ceil(entries[0]?.contentRect.height || 0)
    if (height > 0 && height !== expandedHeight.value)
      preserveAnchor(() => {
        expandedHeight.value = height
      })
  })
  useResizeObserver(viewport, updateViewportHeight)

  // 窗口大小变化处理（使用防抖优化性能）
  let resizeTimer: ReturnType<typeof setTimeout> | undefined
  const handleResize = () => {
    if (resizeTimer) {
      clearTimeout(resizeTimer)
    }
    resizeTimer = setTimeout(() => {
      updateViewportHeight()
    }, 100)
  }

  watch(
    () => props.data.length,
    () => {
      // 数据列表变化时允许再次触发底部事件
      hasEmittedBottom.value = false
    }
  )

  onMounted(() => {
    // 初始化容器高度
    if (viewport.value && !viewport.value.style.height) {
      viewport.value.style.height = '100%'
    }
    // 初始化视口高度
    updateViewportHeight()
    // 监听窗口大小变化
    window.addEventListener('resize', handleResize)
  })

  onBeforeUnmount(() => {
    cancelScrollFrame()
    // 清理定时器和事件监听
    if (resizeTimer) {
      clearTimeout(resizeTimer)
    }
    window.removeEventListener('resize', handleResize)
  })

  return {
    viewport,
    handleScroll,
    totalHeight,
    offset,
    visibleData,
    keyOf,
    isExpanded,
    expandedHeight,
    setExpansionElement,
    exposed
  }
}
