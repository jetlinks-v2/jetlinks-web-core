import { computed, inject, provide, unref, type MaybeRef } from 'vue'
import { ComponentsEnum } from '@jetlinks-web/constants'

export type PermissionCodeType = string | string[] | boolean
type PermissionContext = { hasPermission?: (code: PermissionCodeType) => boolean }

/** 与宿主共用权限注入键，响应权限重载和按钮权限码变化。 */
export function usePermission(code?: MaybeRef<PermissionCodeType | undefined>) {
  const context = inject<PermissionContext>(ComponentsEnum.Permission, {})
  const hasPerm = computed(() => {
    const value = unref(code)
    if (typeof value === 'boolean') return value
    return value !== undefined && (context.hasPermission?.(value) ?? false)
  })
  return { hasPerm }
}

export const usePermissionContext = (context: PermissionContext) => provide(ComponentsEnum.Permission, context)
