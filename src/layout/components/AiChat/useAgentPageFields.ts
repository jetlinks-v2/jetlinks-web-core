import { onActivated, onBeforeUnmount, onDeactivated, onMounted, useId } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import type { HomeAgentPageField } from './homeAgentContracts'
import { homeAgentCapabilityRegistry } from './homeAgentRegistry'

/** Only the mounted, authorized page can describe its currently visible controls. */
export const useAgentPageFields = (menuCode: string, fields: () => HomeAgentPageField[], action = 'view') => {
  const auth = useAuthStore()
  const route = useRoute()
  const id = `${menuCode}:${useId()}`
  let release: (() => void) | undefined
  const register = () => {
    if (release) return
    const path = route.path
    release = homeAgentCapabilityRegistry.register({
      id,
      getPageFields: context => (
        route.path === path && context.currentRoute.path === path
        && context.menus.some(menu => menu.code === menuCode)
        && (!context.findCurrentMenu || context.findCurrentMenu(menuCode))
        && auth.hasPermission(`${menuCode}:${action}`)
      ) ? fields() : [],
    }, 'page')
  }
  const unregister = () => { release?.(); release = undefined }
  onMounted(register)
  onActivated(register)
  onDeactivated(unregister)
  onBeforeUnmount(unregister)
}
