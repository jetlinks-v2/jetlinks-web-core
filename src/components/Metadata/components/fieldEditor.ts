import { defineAsyncComponent, inject, provide, type Component, type InjectionKey } from 'vue'

const key: InjectionKey<Component> = Symbol('metadata-fields')

export function provideFieldEditor(editor: Component) {
  provide(key, editor)
}

/** 目录入口正常同步注入。独立使用 Parameters 深路径时才需要懒加载子字段编辑器。 */
export function useFieldEditor() {
  return inject(key, () => defineAsyncComponent(() => import('./Object/InlineFields.vue')), true)
}
