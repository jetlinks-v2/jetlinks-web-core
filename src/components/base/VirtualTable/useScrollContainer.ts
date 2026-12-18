import { nextTick, onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue'
import type { useVirtualScroll } from './useVirtualScroll'

/** 同步虚拟窗口与表体滚动位置，销毁时移除监听。 */
export function useScrollContainer(
  tableRef: Ref,
  shouldEnableVirtual: Ref<boolean>,
  virtualScroll: ReturnType<typeof useVirtualScroll>
) {
  const scrollContainerRef = shallowRef<HTMLElement>()
  // 滚动监听
  const findScrollContainer = () => {
    if (!tableRef.value) return null
    const tableElement = tableRef.value.$el || tableRef.value
    return tableElement.querySelector('.ant-table-body') as HTMLElement
  }

  const setupScrollListener = () => {
    nextTick(() => {
      const container = findScrollContainer()
      if (container) {
        scrollContainerRef.value = container
        container.addEventListener('scroll', virtualScroll.handleScroll, { passive: true })
      }
    })
  }

  const removeScrollListener = () => {
    if (scrollContainerRef.value) {
      scrollContainerRef.value.removeEventListener('scroll', virtualScroll.handleScroll)
      scrollContainerRef.value = undefined
    }
  }

  watch(shouldEnableVirtual, (enabled) => {
    if (enabled) setupScrollListener()
    else removeScrollListener()
  })

  onMounted(() => {
    if (shouldEnableVirtual.value) setupScrollListener()
  })

  onBeforeUnmount(() => {
    removeScrollListener()
  })

  // 滚动到指定索引（同时更新虚拟状态和真实 DOM）
  const scrollToIndex = (index: number) => {
    virtualScroll.scrollToIndex(index)
    // 同步滚动真实 DOM
    nextTick(() => {
      if (scrollContainerRef.value) {
        scrollContainerRef.value.scrollTop = virtualScroll.scrollTop.value
      }
    })
  }

  // 滚动到指定位置
  const scrollTo = (offset: number) => {
    virtualScroll.scrollTo(offset)
    nextTick(() => {
      if (scrollContainerRef.value) {
        scrollContainerRef.value.scrollTop = virtualScroll.scrollTop.value
      }
    })
  }

  return { scrollTo, scrollToIndex }
}
