import type { FlattenedNode } from './useTreeData'

// Proxy 缓存池
const proxyCache = new WeakMap<object, any>()

export function getOrCreateProxy(record: any, node: FlattenedNode): any {
  let proxy = proxyCache.get(record)
  if (proxy && proxy.__virtual_tree_node__ === node) {
    return proxy
  }

  proxy = new Proxy(record, {
    get(target, prop) {
      if (prop === '__virtual_tree_node__') {
        return node
      }
      return Reflect.get(target, prop)
    },
    set(target, prop, value) {
      if (prop !== '__virtual_tree_node__') {
        return Reflect.set(target, prop, value)
      }
      return true
    },
    has(target, prop) {
      if (prop === '__virtual_tree_node__') {
        return true
      }
      return Reflect.has(target, prop)
    },
    ownKeys(target) {
      return [...Reflect.ownKeys(target), '__virtual_tree_node__']
    },
    getOwnPropertyDescriptor(target, prop) {
      if (prop === '__virtual_tree_node__') {
        return { configurable: true, enumerable: false, value: node }
      }
      return Reflect.getOwnPropertyDescriptor(target, prop)
    }
  })

  proxyCache.set(record, proxy)
  return proxy
}
