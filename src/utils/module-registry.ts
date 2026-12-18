/// <reference path="../types/dynamic-remote.d.ts" />
import { dynamicRemoteManager } from '@jetlinks-web/vite/dist/dynamic-remote'
import { ModuleRegistry } from './module-registry-state'

export * from './module-registry-state'

declare module './module-registry-state' {
  interface ModuleRegistry {
    loadRemoteModule(moduleId: string, path: string, isCurrent?: () => boolean): Promise<void>
    loadRemoteComponent(moduleId: string, path: string, componentName: string): Promise<void>
  }
}

/** Federation is an application transport; local form consumers share the same portable registry. */
ModuleRegistry.prototype.loadRemoteModule = async function(moduleId, path, isCurrent = () => true) {
  if (!isCurrent()) return
  await dynamicRemoteManager.addRemote('remoteEntry', { url: path })
  if (!isCurrent()) return
  const remote = await dynamicRemoteManager.loadRemoteComponent('remoteEntry', moduleId)
  if (!isCurrent()) return
  this.register(moduleId, remote.default || remote)
}

ModuleRegistry.prototype.loadRemoteComponent = async function(moduleId, path, componentName) {
  await dynamicRemoteManager.addRemote('remoteEntry', { url: path })
  const remote = await dynamicRemoteManager.loadRemoteComponent('remoteEntry', moduleId)
  this.register(moduleId, { components: { [componentName]: remote.default || remote } })
}
