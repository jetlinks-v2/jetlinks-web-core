import { ref, watch } from 'vue'

export type ChoiceKey = string | number
export type ChoiceValue = ChoiceKey | ChoiceKey[] | undefined
export interface Choice {
  label: string
  value: ChoiceKey
  disabled?: boolean
  describe?: string
}

export interface ChoiceProps {
  value?: ChoiceValue
  options?: Choice[]
  multiple?: boolean
  disabled?: boolean
}

/** 只处理键集合。清空、选项顺序、表单通知和历史事件由各个控件决定。 */
export function useChoiceState(props: ChoiceProps) {
  const selected = ref<ChoiceKey[]>([])
  watch(
    () => props.value,
    (value) => {
      selected.value = value == null ? [] : Array.isArray(value) ? [...value] : [value]
    },
    { immediate: true, deep: true }
  )

  function toggle(key: ChoiceKey, allowClear: boolean) {
    const keys = new Set(selected.value)
    const active = keys.has(key)
    if (active && (props.multiple || allowClear)) keys.delete(key)
    else {
      if (!props.multiple) keys.clear()
      keys.add(key)
    }
    selected.value = [...keys]
    const value = props.multiple ? selected.value : selected.value[0]
    return { active, value, keys }
  }

  return { selected, toggle }
}
