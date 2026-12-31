import type { ThirdPartyPointRegistration } from '../types/module-resource'
import { moduleRegistry } from './module-registry'

export type ThirdPartyPoint = Pick<ThirdPartyPointRegistration, 'code' | 'key'>

export const thirdPartyPointId = ({ code, key }: ThirdPartyPoint) => JSON.stringify([code, key])

/** 按模块注册信息汇总，无需先打开业务页面。显示名称和模块内的资源名不参与匹配。 */
export function getThirdPartyLinkPoints() {
  const points = new Map<string, ThirdPartyPointRegistration>()
  for (const module of moduleRegistry.getAllModules().values()) {
    for (const point of Object.values(module.thirdPartyLinkPoints ?? {})) {
      points.set(thirdPartyPointId(point), point)
    }
  }
  return points
}
