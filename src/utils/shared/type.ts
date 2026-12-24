import type { App, Component, Plugin } from 'vue'
import { isArray, isObject, isString } from '@vue/shared'
import { isNil } from 'lodash-es'

export { isArray, isFunction, isObject, isString, isDate, isPromise, isSymbol } from '@vue/shared'
export { isVNode } from 'vue'

export function withInstall<T extends Component>(
  component: T,
  name: string,
  children: Record<string, Component> = {}
): T & Plugin {
  return Object.assign(component, {
    install(app: App) {
      app.component(name, component)
      for (const [key, child] of Object.entries(children)) app.component(key, child)
      return app
    }
  })
}

export const isUndefined = (val: any): val is undefined => val === undefined
export const isBoolean = (val: any): val is boolean => typeof val === 'boolean'
export const isNumber = (val: any): val is number => typeof val === 'number'

export const isEmpty = (val: unknown) =>
  (!val && val !== 0) || (isArray(val) && val.length === 0) || (isObject(val) && !Object.keys(val).length)

export const isElement = (e: unknown): e is Element => {
  if (typeof Element === 'undefined') return false
  return e instanceof Element
}

export const isPropAbsent = (prop: unknown): prop is null | undefined => {
  return isNil(prop)
}

export const isStringNumber = (val: string): boolean => {
  if (!isString(val)) {
    return false
  }
  return !Number.isNaN(Number(val))
}

export const isWindow = (val: unknown): val is Window => {
  return val === window
}
