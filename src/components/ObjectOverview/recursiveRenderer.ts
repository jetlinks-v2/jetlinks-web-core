import { getCurrentInstance, provide, type Component, type InjectionKey } from 'vue'

export const objectValueRenderer: InjectionKey<Component> = Symbol('object-value-renderer')

/** 嵌套字段沿用最近的值渲染器，子项不导入容器，也不要求全局安装。 */
export function provideObjectValueRenderer() {
  const instance = getCurrentInstance()
  if (instance) provide(objectValueRenderer, instance.type)
}
