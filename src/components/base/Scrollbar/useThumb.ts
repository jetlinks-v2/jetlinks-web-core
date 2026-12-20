import { computed, inject, onBeforeUnmount, ref, toRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { scrollbarContextKey } from './constants'
import { BAR_MAP, renderThumbStyle } from './util'
import type { ThumbProps } from './thumbProps'
import useScrollbarStyle from './style'

export function useThumb(props: ThumbProps) {
  const scrollbar = inject(scrollbarContextKey)

  if (!scrollbar) throw new Error('can not inject scrollbar context')

  const instance = ref<HTMLDivElement>()
  const thumb = ref<HTMLDivElement>()

  const thumbState = ref<Partial<Record<'X' | 'Y', number>>>({})
  const visible = ref(false)
  const prefixCls = computed(() => 'j-scrollbar')
  const [, hashId] = useScrollbarStyle(prefixCls)

  let cursorDown = false
  let cursorLeave = false
  const preventSelection = (event: Event) => event.preventDefault()

  const bar = computed(() => BAR_MAP[props.vertical ? 'vertical' : 'horizontal'])

  const thumbStyle = computed(() =>
    renderThumbStyle({
      size: props.size,
      move: props.move,
      bar: bar.value
    })
  )

  const offsetRatio = computed(
    () =>
      instance.value![bar.value.offset] ** 2 /
      scrollbar.wrapElement![bar.value.scrollSize] /
      props.ratio /
      thumb.value![bar.value.offset]
  )

  const clickThumbHandler = (e: MouseEvent) => {
    // prevent click event of middle and right button
    e.stopPropagation()
    if (e.ctrlKey || [1, 2].includes(e.button)) return

    window.getSelection()?.removeAllRanges()
    startDrag(e)

    const el = e.currentTarget as HTMLDivElement
    if (!el) return
    thumbState.value[bar.value.axis] =
      el[bar.value.offset] - (e[bar.value.client] - el.getBoundingClientRect()[bar.value.direction])
  }

  const clickTrackHandler = (e: MouseEvent) => {
    if (!thumb.value || !instance.value || !scrollbar.wrapElement) return

    const offset = Math.abs(
      (e.target as HTMLElement).getBoundingClientRect()[bar.value.direction] - e[bar.value.client]
    )
    const thumbHalf = thumb.value[bar.value.offset] / 2
    const thumbPositionPercentage = ((offset - thumbHalf) * 100 * offsetRatio.value) / instance.value[bar.value.offset]

    scrollbar.wrapElement[bar.value.scroll] =
      (thumbPositionPercentage * scrollbar.wrapElement[bar.value.scrollSize]) / 100
  }

  const startDrag = (e: MouseEvent) => {
    e.stopImmediatePropagation()
    cursorDown = true
    document.addEventListener('mousemove', mouseMoveDocumentHandler)
    document.addEventListener('mouseup', mouseUpDocumentHandler)
    document.addEventListener('selectstart', preventSelection)
  }

  const mouseMoveDocumentHandler = (e: MouseEvent) => {
    if (!instance.value || !thumb.value || !scrollbar.wrapElement) return
    if (cursorDown === false) return

    const prevPage = thumbState.value[bar.value.axis]
    if (!prevPage) return

    const offset = (instance.value.getBoundingClientRect()[bar.value.direction] - e[bar.value.client]) * -1
    const thumbClickPosition = thumb.value[bar.value.offset] - prevPage
    const thumbPositionPercentage =
      ((offset - thumbClickPosition) * 100 * offsetRatio.value) / instance.value[bar.value.offset]
    scrollbar.wrapElement[bar.value.scroll] =
      (thumbPositionPercentage * scrollbar.wrapElement[bar.value.scrollSize]) / 100
  }

  const mouseUpDocumentHandler = () => {
    cursorDown = false
    thumbState.value[bar.value.axis] = 0
    document.removeEventListener('mousemove', mouseMoveDocumentHandler)
    document.removeEventListener('mouseup', mouseUpDocumentHandler)
    document.removeEventListener('selectstart', preventSelection)
    if (cursorLeave) visible.value = false
  }

  const mouseMoveScrollbarHandler = () => {
    cursorLeave = false
    visible.value = !!props.size
  }

  const mouseLeaveScrollbarHandler = () => {
    cursorLeave = true
    visible.value = cursorDown
  }

  onBeforeUnmount(mouseUpDocumentHandler)

  useEventListener(toRef(scrollbar, 'scrollbarElement'), 'mousemove', mouseMoveScrollbarHandler)
  useEventListener(toRef(scrollbar, 'scrollbarElement'), 'mouseleave', mouseLeaveScrollbarHandler)
  return { instance, thumb, visible, hashId, thumbStyle, clickTrackHandler, clickThumbHandler }
}
