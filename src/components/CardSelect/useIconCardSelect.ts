import { useChoiceState, type Choice, type ChoiceProps } from '../../hooks/shared/useChoiceState'
import type { ChoiceEmit } from '../base/useChoice'

export interface IconCardOption extends Choice {
  subLabel?: string
  iconUrl?: string
}

export interface IconCardProps extends ChoiceProps {
  type?: 'vertical' | 'horizontal'
  float?: 'left' | 'right'
  options?: IconCardOption[]
  column?: number
  noColumn?: boolean
  showImage?: boolean
  showSubLabel?: boolean
  allowClear?: boolean
}

export function useIconCardSelect(props: IconCardProps, emit: ChoiceEmit) {
  const { selected, toggle } = useChoiceState(props)
  function select(item: IconCardOption) {
    if (props.disabled || item.disabled) return
    if (!props.multiple && !props.allowClear && selected.value.includes(item.value)) return
    const { value, active, keys } = toggle(item.value, !!props.allowClear)
    emit('update:value', value)
    emit('change', value, props.multiple ? props.options?.filter((option) => keys.has(option.value)) : item)
    // 旧图标网格的 select 第三个参数表示这次点击是否选中。
    emit('select', value, item.value, !active)
  }
  return { selected, select }
}
