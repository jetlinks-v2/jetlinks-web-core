import { inject, provide, type InjectionKey, type Ref } from 'vue'
import type { ObjectReference } from '../../object-capability/types'

export type DashboardObject = Readonly<Ref<ObjectReference | undefined>>
const objectKey: InjectionKey<DashboardObject> = Symbol('dashboard-object')

/** The host's current object is runtime context and never becomes part of the saved layout. */
export function provideDashboardObject(object: DashboardObject) {
  provide(objectKey, object)
}

export function useDashboardObject() {
  return inject(objectKey, undefined)
}
