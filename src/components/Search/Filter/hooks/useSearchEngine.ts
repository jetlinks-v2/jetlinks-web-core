import { inject, provide, reactive, type Reactive } from 'vue'

// 兼容已有的注入键。编辑器与筛选条共享列和选项，查询编排由 ConditionFilter 承担。
const columnsMapKey = 'columnsMapKey'
const useColumnItemOptionsKey = 'useColumnItemOptionsKey'

export const useColumnsMapContext = (data: Reactive<Record<string, any>>) => {
  provide(columnsMapKey, data)
}

export const useColumnsMap = (): Reactive<Record<string, any>> => {
  return inject(columnsMapKey, reactive({}))
}

export const useColumnItemOptionsContext = (data: Reactive<Record<string, any[]>>) => {
  provide(useColumnItemOptionsKey, data)
}

export const useColumnItemOptions = (): Reactive<Record<string,  any[]>> => {
  return inject(useColumnItemOptionsKey, reactive({}))
}
