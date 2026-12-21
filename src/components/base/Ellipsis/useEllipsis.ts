import { computed, ref } from 'vue'

export function useEllipsis(props: { expandTrigger?: string }) {
  const triggerRef = ref<HTMLElement>()
  const visible = ref(false)
  const expanded = ref(false)
  const overflow = ref(false)
  const canExpand = computed(() => props.expandTrigger === 'click' && (overflow.value || expanded.value))

  function measure() {
    const el = triggerRef.value
    overflow.value = !!el && (el.scrollHeight > el.offsetHeight || el.scrollWidth > el.offsetWidth)
  }
  function handleEnter() {
    measure()
    visible.value = props.expandTrigger !== 'click' && overflow.value
  }
  function handleClick() {
    measure()
    if (canExpand.value) expanded.value = !expanded.value
  }
  return { triggerRef, visible, expanded, canExpand, handleEnter, handleClick }
}
