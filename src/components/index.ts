import type { App } from 'vue'
import { install as installShared } from './base'
import { hostGlobals } from './hostGlobals'
import { registerComponents } from './register'

export * from './base'
export * from './base/controls'
export * from './business'
export { PermissionButton } from './base'
export { default as FullPage } from '../layout/FullPage.vue'
export { default as AiEdgeModelFileMetadataEditor } from './ModelConfig/workspace/AiEdgeModelFileMetadataEditor.vue'

// 保留旧具名 install 的轻量语义。宿主仅在默认插件中装配整个平台。
export default {
  install(app: App) {
    installShared(app)
    registerComponents(app, hostGlobals)
  }
}
