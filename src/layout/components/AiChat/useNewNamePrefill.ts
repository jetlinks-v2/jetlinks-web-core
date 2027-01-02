import { onActivated, onDeactivated, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useOrganizationScopeStore, useUserStore } from '@jetlinks-web-core/store'
import { getProjectCodeFromLocation, getProjectIdFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import type { HomeAgentCapabilityContext } from './homeAgentContracts'
import { homeAgentCapabilityRegistry } from './homeAgentRegistry'
import { createNewNamePrefillTool, type NewNamePrefillOptions } from './newNamePrefill'

export function useNewNamePrefill(options: NewNamePrefillOptions) {
  const { locale } = useI18n()
  const route = useRoute()
  const user = useUserStore()
  const organization = useOrganizationScopeStore()
  const currentProject = () => getProjectCodeFromLocation() || getProjectIdFromLocation()
  const owner = user.userInfo.id
  const page = route.path
  const project = currentProject()
  const revision = organization.revision
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  onActivated(() => { mounted.value = true })
  onDeactivated(() => { mounted.value = false })

  const activeScope = () => mounted.value && owner && user.userInfo.id === owner && user.isCurrentSession()
    && organization.revision === revision && currentProject() === project && route.path === page
    && [route.params.projectId, route.query.projectId].every(id => id === undefined || id === project)
    ? options.scope() : undefined
  watch([activeScope, locale, () => route.fullPath], ([scope, , path], _, cleanup) => {
    if (!scope) return
    let active = true
    const isCurrent = (context: HomeAgentCapabilityContext) => active && activeScope() === scope
      && context.currentRoute.fullPath === path && options.isCurrent(context)
    const tool = createNewNamePrefillTool({ ...options, isCurrent })
    const provider = {
      id: 'current-new-name-prefill',
      getClientTools: (context: HomeAgentCapabilityContext) => isCurrent(context) ? [tool] : [],
    }
    const home = homeAgentCapabilityRegistry.register(provider, 'home')
    const projectChat = homeAgentCapabilityRegistry.register(provider, 'general')
    cleanup(() => { active = false; home(); projectChat() })
  }, { flush: 'sync' })
}
