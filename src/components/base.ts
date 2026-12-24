/** 保留第一阶段的 /base 包入口和播放器装配范围。基础实现只从 base/index 向下引用。 */
import type { App } from 'vue'
import { install as installControls } from './base/index'
import PermissionButton from './PermissionButton'
import { registerComponents } from './register'

export * from './base/index'
export { PermissionButton }

const permissionGlobals = { JPermissionButton: PermissionButton }

export function install(app: App) {
  installControls(app)
  return registerComponents(app, permissionGlobals)
}

export default { install }
