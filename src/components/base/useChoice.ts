import { Form } from 'ant-design-vue'
import { useChoiceState, type Choice, type ChoiceKey, type ChoiceProps } from '../../hooks/shared/useChoiceState'

export type { Choice, ChoiceProps } from '../../hooks/shared/useChoiceState'
export type ChoiceEmit = (event: 'change' | 'select' | 'update:value', ...args: unknown[]) => void

/** CLI 卡片按选项排序，按钮按选择排序。保留各自的事件顺序和 FormItem 联动。 */
export function useChoice(props: ChoiceProps, emit: ChoiceEmit, allowClear: boolean) {
  const { selected, toggle } = useChoiceState(props)
  const field = Form.useInjectFormItemContext()

  function select(key: ChoiceKey, node: Choice) {
    if (props.disabled || node.disabled) return
    const { keys, value } = toggle(key, allowClear)
    const items = allowClear
      ? selected.value.map((id) => props.options?.find((item) => item.value === id))
      : props.options?.filter((item) => keys.has(item.value))
    const options = props.multiple ? items : keys.size ? node : undefined
    if (allowClear) emit('update:value', value)
    else emit('select', value, options)
    emit('change', value, options)
    if (allowClear) emit('select', value, options)
    else emit('update:value', value)
    field.onFieldChange()
  }
  return { selected, select }
}
