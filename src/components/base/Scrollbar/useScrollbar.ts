import { computed, nextTick, onMounted, onUpdated, provide, reactive, ref, watch } from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { isNumber, isObject } from '../../../utils/shared/type'
import { scrollbarContextKey } from './constants'
import type { scrollbarEmits, scrollbarProps, BarInstance } from './scrollbarProps'
import type { CSSProperties, StyleValue, ExtractPropTypes } from 'vue'
import useScrollbarStyle from './style'

const COMPONENT_NAME = 'JScrollbar'

export function useScrollbar(
  props: Readonly<ExtractPropTypes<typeof scrollbarProps>>,
  emit: (event: 'scroll', position: Parameters<typeof scrollbarEmits.scroll>[0]) => void
) {
  const prefixCls = computed(() => 'j-scrollbar')
  const [, hashId] = useScrollbarStyle(prefixCls)
  const scrollbarRef = ref<HTMLDivElement>()
  const wrapRef = ref<HTMLDivElement>()
  const resizeRef = ref<HTMLElement>()
  const barRef = ref<BarInstance>()

  const wrapStyle = computed<StyleValue>(() => {
    const style: CSSProperties = {}
    if (props.height) style.height = `${props.height}px`
    if (props.maxHeight) style.maxHeight = `${props.maxHeight}px`
    return [props.wrapStyle, style]
  })

  const wrapKls = computed(() => {
    return ['j-scrollbar__wrap', 'j-scrollbar__wrap--hidden-default']
  })

  const resizeKls = computed(() => {
    return ['j-scrollbar__view', props.viewClass]
  })

  const handleScroll = () => {
    if (wrapRef.value) {
      barRef.value?.handleScroll(wrapRef.value)

      emit('scroll', {
        scrollTop: wrapRef.value.scrollTop,
        scrollLeft: wrapRef.value.scrollLeft
      })
    }
  }

  function scrollTo(xCord: number, yCord?: number): void
  function scrollTo(options: ScrollToOptions): void
  function scrollTo(arg1: any, arg2?: number) {
    if (isObject(arg1)) {
      wrapRef.value!.scrollTo(arg1)
    } else if (isNumber(arg1) && isNumber(arg2)) {
      wrapRef.value!.scrollTo(arg1, arg2)
    }
  }

  const setScrollTop = (value: number) => {
    if (!isNumber(value)) {
      throw new Error('value must be a number')
    }
    wrapRef.value!.scrollTop = value
  }

  const setScrollLeft = (value: number) => {
    if (!isNumber(value)) {
      throw new Error(`[${COMPONENT_NAME}] value must be a number`)
    }
    wrapRef.value!.scrollLeft = value
  }

  const update = () => {
    barRef.value?.update()
  }

  // noresize 切换和组件卸载都要释放监听，避免重复响应 resize。
  watch(
    () => props.noresize,
    (disabled, _, onCleanup) => {
      if (disabled) return
      const observer = useResizeObserver(resizeRef, update)
      const stop = useEventListener('resize', update)
      onCleanup(() => {
        observer.stop()
        stop()
      })
    },
    { immediate: true }
  )

  watch(
    () => [props.maxHeight, props.height],
    () => {
      if (!props.native)
        nextTick(() => {
          update()
          if (wrapRef.value) {
            barRef.value?.handleScroll(wrapRef.value)
          }
        })
    }
  )

  provide(
    scrollbarContextKey,
    reactive({
      scrollbarElement: scrollbarRef,
      wrapElement: wrapRef
    })
  )

  onMounted(() => {
    if (!props.native)
      nextTick(() => {
        update()
      })
  })
  onUpdated(() => update())

  return {
    scrollbarRef,
    wrapRef,
    resizeRef,
    barRef,
    hashId,
    wrapStyle,
    wrapKls,
    resizeKls,
    handleScroll,
    update,
    scrollTo,
    setScrollTop,
    setScrollLeft
  }
}
