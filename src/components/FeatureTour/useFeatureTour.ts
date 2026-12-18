import { computed, nextTick, onBeforeUnmount, ref, shallowRef, toValue, useId, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import type { TourProps } from 'ant-design-vue'

export interface FeatureTourStep {
  target: string
  title: string
  description: string
}

const zh = { title: '功能导览', previous: '上一步', next: '下一步', finish: '完成' }
const en = { title: 'Feature tour', previous: 'Previous', next: 'Next', finish: 'Done' }
const ja = { title: '機能ガイド', previous: '戻る', next: '次へ', finish: '完了' }
const tw = { title: '功能導覽', previous: '上一步', next: '下一步', finish: '完成' }

function visibleTarget(element: HTMLElement) {
  if (!element.getClientRects().length || element.matches(':disabled, [aria-disabled="true"]') || getComputedStyle(element).visibility === 'hidden') return false
  const rect = element.getBoundingClientRect()
  let left = Math.max(0, rect.left), right = Math.min(window.innerWidth, rect.right)
  let top = Math.max(0, rect.top), bottom = Math.min(window.innerHeight, rect.bottom)
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent), bounds = parent.getBoundingClientRect()
    if (/auto|scroll|hidden|clip/.test(style.overflowX)) { left = Math.max(left, bounds.left); right = Math.min(right, bounds.right) }
    if (/auto|scroll|hidden|clip/.test(style.overflowY)) { top = Math.max(top, bounds.top); bottom = Math.min(bottom, bounds.bottom) }
  }
  return right > left && bottom > top
}

/** 只定位宿主内已呈现的控件，不触发业务操作。 */
export function useFeatureTour(host: Ref<HTMLElement | undefined>, definitions: MaybeRefOrGetter<FeatureTourStep[]>) {
  const { t } = useI18n({ useScope: 'local', messages: { zh, en, ja, 'zh-CN': zh, 'en-US': en, 'ja-JP': ja, 'zh-TW': tw } })
  const label = computed(() => t('title'))
  const open = ref(false), current = ref(0)
  const steps = shallowRef<NonNullable<TourProps['steps']>>([])
  const popupAlign = { overflow: { adjustX: true, adjustY: true } }
  const focusClass = `feature-tour-next-${useId()}`
  let focusFrame = 0, trigger: HTMLElement | undefined
  let scroll: Array<{ element: HTMLElement; top: number; left: number }> = []
  function start() {
    if (open.value || !host.value) return
    const visible = toValue(definitions).flatMap(step => {
      const element = Array.from(host.value!.querySelectorAll<HTMLElement>(step.target)).find(visibleTarget)
      return element ? [{ ...step, element }] : []
    })
    if (!visible.length) return
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
    const ancestors = new Set<HTMLElement>()
    for (const { element } of visible) {
      for (let parent = element.parentElement; parent; parent = parent.parentElement) ancestors.add(parent)
    }
    scroll = [...ancestors].map(element => ({ element, top: element.scrollTop, left: element.scrollLeft }))
    steps.value = visible.map(({ title, description, element }, index) => ({
      title, description, target: element,
      style: { maxWidth: 'calc(100vw - 24px)' },
      prevButtonProps: { children: () => t('previous') },
      nextButtonProps: { className: focusClass, children: () => t(index === visible.length - 1 ? 'finish' : 'next') }
    }))
    current.value = 0
    open.value = true
  }
  async function close() {
    if (!open.value) return
    open.value = false
    await nextTick()
    for (const { element, top, left } of scroll) {
      if (element.isConnected) { element.scrollTop = top; element.scrollLeft = left }
    }
    scroll = []
    if (trigger?.isConnected) trigger.focus({ preventScroll: true })
  }
  watch([host, () => toValue(definitions)], close)
  watch([open, current], () => {
    cancelAnimationFrame(focusFrame)
    // Tour 的 Portal 挂载后再聚焦下一步。
    if (open.value) focusFrame = requestAnimationFrame(() => document.querySelector<HTMLElement>(`.${focusClass}`)?.focus({ preventScroll: true }))
  }, { flush: 'post' })
  onBeforeUnmount(() => { cancelAnimationFrame(focusFrame); void close() })
  useEventListener('keydown', event => {
    if (open.value && event.key === 'Escape') {
      event.preventDefault(); event.stopImmediatePropagation(); void close()
    }
  }, { capture: true })
  return { label, open, current, steps, popupAlign, start, close }
}
