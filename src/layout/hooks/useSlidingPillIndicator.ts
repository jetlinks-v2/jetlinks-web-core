import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties, type Ref } from 'vue'

export interface SlidingPillIndicatorOptions {
  /** 选中项选择器，在 containerRef 内查询第一个可见的激活元素 */
  activeSelector?: string
  /** 影响激活位置或按钮宽度的响应式依赖（路由、选中值、语言、列表长度等） */
  deps: () => unknown[]
}

interface PillRect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * 追踪胶囊切换栏中的当前激活按钮，输出 GPU 合成的滑动指示器定位样式。
 * 首次测量直接落位（无入场飞入），后续切换启用平滑位移动画。
 */
export function useSlidingPillIndicator(
  containerRef: Ref<HTMLElement | undefined>,
  options: SlidingPillIndicatorOptions,
) {
  const activeSelector = options.activeSelector ?? '.is-active'
  const rect = ref<PillRect | null>(null)
  const animated = ref(false)
  let resizeObserver: ResizeObserver | undefined
  let rafId = 0

  const scheduleEnableAnimation = () => {
    if (animated.value || typeof window === 'undefined') return
    if (rafId) window.cancelAnimationFrame(rafId)
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      if (rect.value) animated.value = true
    })
  }

  const measure = () => {
    const container = containerRef.value
    if (!container) {
      rect.value = null
      return
    }
    const target = container.querySelector<HTMLElement>(activeSelector)
    if (!target) {
      rect.value = null
      return
    }
    const containerRect = container.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    if (targetRect.width <= 0 || targetRect.height <= 0) {
      rect.value = null
      return
    }
    const nextRect: PillRect = {
      left: Math.round((targetRect.left - containerRect.left + container.scrollLeft) * 10) / 10,
      top: Math.round((targetRect.top - containerRect.top + container.scrollTop) * 10) / 10,
      width: Math.round(targetRect.width * 10) / 10,
      height: Math.round(targetRect.height * 10) / 10,
    }
    const prev = rect.value
    if (
      !prev
      || prev.left !== nextRect.left
      || prev.top !== nextRect.top
      || prev.width !== nextRect.width
      || prev.height !== nextRect.height
    ) {
      rect.value = nextRect
    }
    scheduleEnableAnimation()
  }

  const update = () => {
    void nextTick(measure)
  }

  const visible = computed(() => rect.value !== null)

  const thumbStyle = computed<CSSProperties>(() => {
    if (!rect.value) {
      return { opacity: 0 }
    }
    return {
      opacity: 1,
      width: `${rect.value.width}px`,
      height: `${rect.value.height}px`,
      transform: `translate3d(${rect.value.left}px, ${rect.value.top}px, 0)`,
    }
  })

  const bindContainerObserver = (container: HTMLElement | undefined) => {
    resizeObserver?.disconnect()
    resizeObserver = undefined
    if (rafId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    animated.value = false
    if (!container) {
      rect.value = null
      return
    }
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => measure())
      resizeObserver.observe(container)
    }
    update()
  }

  watch(options.deps, update, { flush: 'post' })
  watch(containerRef, bindContainerObserver, { flush: 'post', immediate: true })

  onMounted(() => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => measure())
    }
  })

  onBeforeUnmount(() => {
    if (rafId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafId)
    }
    resizeObserver?.disconnect()
  })

  return {
    visible,
    animated,
    thumbStyle,
    update,
  }
}
