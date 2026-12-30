import { nextTick, onBeforeUnmount, onUpdated, ref, watch, type CSSProperties, type Ref } from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import type { InlineEditSurfaceOptions } from './types'

interface Bounds { left: number; top: number; right: number; bottom: number; width: number; height: number }

export function inlineEditSurfacePlacement(anchor: Bounds, content: Pick<Bounds, 'width' | 'height'>, boundary: Bounds, viewport: { width: number; height: number }, placement: InlineEditSurfaceOptions['placement'] = 'inline') {
  const margin = 16
  if (placement === 'popover') {
    const width = Math.min(content.width,viewport.width-margin*2)
    const below = viewport.height-anchor.bottom-margin-6, above = anchor.top-margin-6
    const down = below >= Math.min(240,content.height) || below >= above
    const maxHeight = Math.max(0,Math.min(640,down?below:above))
    return {floating:true,width,maxHeight,left:Math.max(margin,Math.min(anchor.left,viewport.width-width-margin)),top:down?anchor.bottom+6:Math.max(margin,anchor.top-Math.min(content.height,maxHeight)-6)}
  }
  if (placement === 'cover') {
    const width = Math.max(0, Math.min(anchor.width, viewport.width - margin * 2))
    const left = Math.max(margin, Math.min(anchor.left, viewport.width - width - margin))
    const anchorTop = Math.max(margin, anchor.top)
    const bottomEdge = Math.min(anchor.bottom, viewport.height - margin)
    const below = Math.max(0, viewport.height - anchorTop - margin)
    const above = Math.max(0, bottomEdge - margin)
    const desired = Math.min(content.height, 640, Math.max(0, viewport.height - margin * 2))
    const expandUp = below < desired && above > below
    const maxHeight = Math.max(0, Math.min(640, expandUp ? above : below))
    const top = expandUp ? Math.max(margin, bottomEdge - Math.min(content.height, maxHeight)) : anchorTop
    return { floating: true, width, maxHeight, left, top }
  }
  if (placement === 'adjacent') {
    const width = Math.max(0,Math.min(anchor.width,boundary.width,viewport.width-margin*2))
    const below = viewport.height-anchor.bottom-margin, above = anchor.top-margin
    const down = below >= Math.min(240,content.height) || below >= above
    const maxHeight = Math.max(0,Math.min(640,down?below:above))
    return { floating:true, width, maxHeight, left:Math.max(margin,Math.min(anchor.left,viewport.width-width-margin)), top:down?anchor.bottom:Math.max(margin,anchor.top-Math.min(content.height,maxHeight)) }
  }
  const inlineTop = anchor.top + (anchor.height - content.height) / 2
  const floating = content.width > Math.max(anchor.width, Math.min(boundary.right, viewport.width - margin) - anchor.left)
    || content.height > Math.max(anchor.height, 32) || inlineTop < margin || inlineTop + content.height > viewport.height - margin
  const inset = floating ? 9 : 0 // 8px内边距和1px边框，内容仍从原入口起点展开。
  const clamp = (value: number, size: number, extent: number) => Math.max(margin, Math.min(value, extent - size - margin))
  return { floating, left: clamp(anchor.left - inset, content.width + inset * 2, viewport.width), top: clamp(floating ? anchor.top - inset : inlineTop, content.height + inset * 2, viewport.height) }
}

/** 只管理原位内容的定位和焦点，不复制编辑器或参与保存。 */
export function useInlineEditSurface(options: {
  open: () => boolean
  hasDisplay: () => boolean
  options?: () => InlineEditSurfaceOptions | undefined
  root: Ref<HTMLElement | undefined>
  layer: Ref<HTMLElement | undefined>
  content: Ref<HTMLElement | undefined>
}) {
  const floating = ref(false), ready = ref(false), style = ref<CSSProperties>({})
  let frame: number | undefined, frameWindow: Window | undefined, generation = 0, disposed = false, focusPending = false
  const focusable = 'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled), button:not(:disabled), [tabindex="0"]'

  function measure() {
    const root = options.root.value, content = options.content.value, layer = options.layer.value
    if (!options.open() || !root || !content || !layer) return
    const view = root.ownerDocument.defaultView
    if (!view) return
    if (options.options?.()?.placement === 'expand') {
      // Expanded content stays in the document flow, including while its anchor scrolls out of view.
      if (Object.keys(style.value).length) style.value = {}
      floating.value = false
      ready.value = true
      return
    }
    const anchorElement = options.options?.()?.anchor?.() || root
    const anchor = anchorElement.getBoundingClientRect()
    if (!anchor.width || !anchor.height || anchor.bottom <= 0 || anchor.top >= view.innerHeight) { ready.value = false; return }
    const placement = options.options?.()?.placement
    const text = view.getComputedStyle(placement==='popover'?root:root.querySelector<HTMLElement>(focusable) || root)
    let zIndex = 1000
    for (let parent = root.parentElement; parent; parent = parent.parentElement) zIndex = Math.max(zIndex, (parseInt(view.getComputedStyle(parent).zIndex) || 0) + 1)
    const boundary = (root.offsetParent || root.parentElement)?.getBoundingClientRect() || anchor
    const reading: CSSProperties = { '--inline-edit-anchor-width':`${anchor.width}px`, width:placement==='adjacent'||placement==='cover'?`${Math.max(0,Math.min(anchor.width,placement==='adjacent'?boundary.width:anchor.width,view.innerWidth-32))}px`:undefined, ...(['adjacent','cover','popover'].includes(placement||'')?{}:{maxHeight:undefined}), zIndex, fontFamily:text.fontFamily, fontSize:text.fontSize, fontWeight:text.fontWeight, lineHeight:text.lineHeight, color:text.color, direction:text.direction as CSSProperties['direction'] }
    if (Object.entries(reading).some(([key, value]) => style.value[key as keyof CSSProperties] !== value)) {
      style.value = { ...style.value, ...reading }
      // Measure after the inherited font and anchor width reach the editor DOM.
      void nextTick().then(() => { if (!disposed && options.open() && root === options.root.value) measure() })
      return
    }
    const box = content.getBoundingClientRect()
    if (!box.width || !box.height) { ready.value = false; return }
    const position = inlineEditSurfacePlacement(anchor, box, boundary, { width: view.innerWidth, height: view.innerHeight },placement)
    const next: CSSProperties = { ...reading, left:`${position.left}px`, top:`${position.top}px`, ...(['adjacent','cover','popover'].includes(placement||'')?{maxHeight:`${position.maxHeight}px`}:{}) }
    if (Object.entries(next).some(([key, value]) => style.value[key as keyof CSSProperties] !== value)) style.value = next
    floating.value = position.floating
    ready.value = true
  }

  function schedule() {
    if (!options.open() || frame !== undefined || disposed) return
    frameWindow = options.root.value?.ownerDocument.defaultView || undefined
    if (frameWindow) frame = frameWindow.requestAnimationFrame(() => { frame = undefined; measure() })
  }
  useResizeObserver([options.root, options.content], schedule)
  useEventListener(() => options.root.value?.ownerDocument.defaultView || undefined, 'resize', schedule)
  useEventListener(() => options.root.value?.ownerDocument, 'scroll', schedule, { capture:true, passive:true })
  onUpdated(schedule)
  // 可见样式完成布局后再聚焦，浏览器会忽略隐藏表面内的焦点。
  watch(ready, visible => {
    if (!visible || !focusPending || disposed || !options.open()) return
    focusPending = false
    ;(options.layer.value?.querySelector<HTMLElement>(focusable) || options.layer.value)?.focus({ preventScroll:true })
  }, { flush:'post' })
  watch(options.open, async (open, wasOpen) => {
    const version = ++generation
    const layer = options.layer.value, active = layer?.ownerDocument.activeElement as HTMLElement | null
    const restore = active && layer?.contains(active) ? active : undefined
    ready.value = false
    focusPending = open && options.options?.()?.autofocus !== false
    await nextTick()
    if (disposed || version !== generation) return
    if (open) measure()
    else if (wasOpen && options.hasDisplay() && options.root.value?.isConnected) {
      const document = options.root.value.ownerDocument
      if (document.activeElement === document.body || document.activeElement === restore) options.root.value.querySelector<HTMLElement>(focusable)?.focus({ preventScroll:true })
    }
  }, { immediate:true })
  onBeforeUnmount(() => { disposed = true; ++generation; if (frame !== undefined) frameWindow?.cancelAnimationFrame(frame) })
  return { floating, ready, style }
}
