import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

interface ContentFitOptions {
  viewport: Ref<HTMLElement | undefined>
  content: Ref<HTMLElement | undefined>
  minSize: MaybeRefOrGetter<number>
  maxSize: MaybeRefOrGetter<number>
  /** 只读缩略图可优先适配分支高度，默认保留原有宽度适配。 */
  axis?: 'width' | 'height' | 'both'
  /** 公式等非线性排版用此字号变量固定测量基准，不从已缩放的内容反推。 */
  fontSizeVariable?: `--${string}`
}

function contentDimensions(content: HTMLElement, measureHeight: boolean, base: number, variable?: `--${string}`) {
  const value = variable && content.style.getPropertyValue(variable)
  const priority = variable && content.style.getPropertyPriority(variable)
  if (variable) content.style.setProperty(variable, `${base}px`)
  try {
    const style = getComputedStyle(content)
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    return {
      size: parseFloat(style.fontSize), padding,
      natural: Math.max(content.scrollWidth, content.offsetWidth || 0) - padding,
      height: measureHeight ? Math.max(content.scrollHeight, content.offsetHeight || 0) : 0,
    }
  } finally {
    // 只在当前测量帧临时覆盖继承的字号，不把基准字号画到页面上。
    if (variable) {
      if (value) content.style.setProperty(variable, value, priority)
      else content.style.removeProperty(variable)
    }
  }
}

/** 根据未缩放的布局尺寸调整字号，保留原生坐标；完整查看方式由宿主提供。 */
export function useContentFit(options: ContentFitOptions) {
  const fontSize = ref(toValue(options.maxSize))
  const overflowing = ref(false)
  const preferredWidth = ref(0)
  let observer: ResizeObserver | undefined, frame: number | undefined, disposed = false
  let fonts: FontFaceSet | undefined
  function measure() {
    frame = undefined
    const viewport = options.viewport.value, content = options.content.value
    if (!viewport?.clientWidth || !content || typeof getComputedStyle === 'undefined') return
    const base = toValue(options.maxSize)
    const availableHeight = options.axis && options.axis !== 'width' ? viewport.clientHeight : 0
    // 使用布局尺寸，避免画布 transform 缩放再次影响公式字号。
    const { size, padding, natural, height } = contentDimensions(content, !!availableHeight, base, options.fontSizeVariable)
    if (natural <= 0) return
    const current = size || (options.fontSizeVariable ? base : fontSize.value)
    preferredWidth.value = Math.ceil(natural * base / current + padding + 2)
    const ratio = Math.min(options.axis === 'height' ? Infinity : Math.max(0, viewport.clientWidth - padding - 2) / natural,
      height ? Math.max(0, availableHeight - 2) / height : Infinity)
    const next = Math.round(Math.max(toValue(options.minSize), Math.min(base,
      current * ratio)) * 10) / 10
    overflowing.value = next / current > ratio + 0.001
    if (Math.abs(fontSize.value - next) > (options.fontSizeVariable ? 0 : 0.1)) fontSize.value = next
  }
  // ResizeObserver、内容更新及字体加载合并到同一布局帧，不创建轮询或额外渲染实例。
  function refresh() {
    if (!disposed && frame === undefined && typeof requestAnimationFrame !== 'undefined') frame = requestAnimationFrame(measure)
  }
  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(refresh)
    watch([options.viewport, options.content, () => toValue(options.minSize), () => toValue(options.maxSize)], () => {
      observer?.disconnect()
      if (options.viewport.value) observer?.observe(options.viewport.value)
      if (options.content.value) observer?.observe(options.content.value)
      refresh()
    }, { immediate: true, flush: 'post' })
    fonts = typeof document === 'undefined' ? undefined : document.fonts
    fonts?.addEventListener('loadingdone', refresh)
    void fonts?.ready.then(refresh)
  })
  onBeforeUnmount(() => {
    disposed = true
    observer?.disconnect()
    fonts?.removeEventListener('loadingdone', refresh)
    if (frame !== undefined) cancelAnimationFrame(frame)
  })
  return { fontSize, overflowing, preferredWidth, refresh }
}
