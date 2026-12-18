import { ref, reactive } from 'vue'

import type { Group } from '../useGroups'

export const useGroup = (openGroup: boolean = false) => {
  const groupOptions = ref<Array<Group>>([])
  const groupActive = reactive<Partial<Group>>({
    value: undefined,
    label: undefined
  })

  /**
   * 更新当前选择的分组id
   * @param key
   * @param name
   */
  const updateGroupActive = (key: string | number, name: string) => {
    if (openGroup) {
      groupActive.value = key
      groupActive.label = name
    }
  }

  const addGroup = (val: Group) => {
    if (openGroup) {
      groupOptions.value.push(val)
    }
  }

  const removeGroup = (index: number) => {
    if (openGroup) {
      groupOptions.value.splice(index, 1)
    }
  }

  const updateGroupOptions = (options: Array<Group> = []) => {
    if (openGroup) {
      groupOptions.value = options
    }
  }

  return {
    groupOptions,
    groupActive,
    updateGroupActive,
    addGroup,
    removeGroup,
    updateGroupOptions
  }
}
