import { nextTick, type Ref } from 'vue'

/** 键盘提交后等待触发器重新可用。若用户已移动到另一个控件，保持新焦点。 */
export function useEditFocus(
  root: Readonly<Ref<HTMLElement | undefined>>,
  trigger: Readonly<Ref<HTMLElement | undefined>>
) {
  return () =>
    void nextTick(() => {
      const target = trigger.value
      if (!target) return
      const doc = target.ownerDocument
      const active = doc?.activeElement
      if (!active && doc?.hasFocus?.() === false) return
      if (!active || active === doc?.body || root.value?.contains(active)) target.focus({ preventScroll: true })
    })
}
