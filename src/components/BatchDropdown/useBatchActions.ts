import { ref } from 'vue'
import { useAuthStore } from '../../store/auth'
import type { BatchActionsType } from './types'

/** 直接动作和确认动作交给权限按钮，只有等待选行的动作才切换为选择态。 */
export function useBatchActions(
  props: { actions: BatchActionsType[] },
  emit: (event: 'update:isCheck' | 'change', value: boolean) => void
) {
  const auth = useAuthStore()
  const visible = ref(false)
  const selected = ref<Partial<BatchActionsType>>({})
  function setCheck(value: boolean) {
    emit('update:isCheck', value)
    emit('change', value)
  }
  function handleMenuClick({ key }: { key: string | number }) {
    const action = props.actions.find((item) => item.key === key)
    if (!action || action.disabled || (action.permission && !auth.hasPermission(action.permission))) return
    visible.value = !(action.popConfirm || action.onClick)
    if (visible.value) setCheck(true)
    selected.value = action
  }
  function reload() {
    selected.value = {}
    setCheck(false)
  }
  function confirmation(action: BatchActionsType) {
    const config = action.popConfirm
    if (!config) return
    return {
      ...config,
      onCancel: () => {
        visible.value = false
      },
      onConfirm(event: MouseEvent) {
        visible.value = false
        return config.onConfirm?.(event)
      }
    }
  }
  return { visible, selected, reload, handleMenuClick, confirmation }
}
