import type { App, Component } from 'vue'

// Vue 的泛型 SFC 在类型层表现为调用签名，运行时与普通函数组件共用注册协议。
type Registrable = Component | ((...args: never[]) => unknown)

export function registerComponents(app: App, components: Readonly<Record<string, Registrable>>) {
  for (const [name, component] of Object.entries(components)) {
    if (app.component(name) !== component) app.component(name, component as Component)
  }
  return app
}
