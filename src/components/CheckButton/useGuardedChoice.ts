import { computed, onScopeDispose, type CSSProperties } from 'vue'
import { Form } from 'ant-design-vue'
import { useChoiceState, type Choice, type ChoiceKey, type ChoiceProps } from '../../hooks/shared/useChoiceState'
import type { ChoiceEmit } from '../base/useChoice'

export interface GuardedChoiceProps extends ChoiceProps {
  class?: string
  style?: CSSProperties
  columns?: number
  beforeChange?: (key: ChoiceKey) => boolean | void | Promise<boolean | void>
}

/** 异步校验结束后重新确认选项仍然可用。禁用仅影响本次渲染，不能写回调用方。 */
export function useGuardedChoice(props: GuardedChoiceProps, emit: ChoiceEmit) {
  const { selected, toggle } = useChoiceState(props)
  const field = Form.useInjectFormItemContext()
  const byKey = computed(() => new Map(props.options?.map((item) => [item.value, item])))
  const styles = computed(() => ({ gridTemplateColumns: `repeat(${props.columns}, 1fr)`, ...props.style }))
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })

  async function select(item: Choice) {
    if (item.disabled || props.disabled) return
    const key = item.value
    if ((await props.beforeChange?.(key)) === false || disposed || props.disabled) return
    const option = byKey.value.get(key)
    if (!option || option.disabled) return
    const { value } = toggle(key, false)
    const result = props.multiple ? selected.value.map((id) => byKey.value.get(id)) : option
    emit('update:value', value)
    emit('change', value, result)
    emit('select', value, result)
    field.onFieldChange()
  }
  return { selected, styles, select }
}
