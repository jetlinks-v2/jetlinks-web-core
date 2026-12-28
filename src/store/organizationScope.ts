import { defineStore } from 'pinia'
import { ref } from 'vue'
import { clearOrganizationScopes, getOrganizationScope, normalizeOrganizationId, setOrganizationScope } from '../utils/organization-scope'
import { getBusinessApplicationScopeId } from '../utils/application-scope'
import { getApplicationRuntimeEntry, isCloudTenantRuntime } from '../utils/project-runtime'

export const useOrganizationScopeStore = defineStore('organizationScope', () => {
  const currentOrgId = ref<string>()
  const revision = ref(0)
  const getScopeApplicationId = () => getBusinessApplicationScopeId(getApplicationRuntimeEntry())

  const updateSelection = (id?: string) => {
    if (id === currentOrgId.value) return
    currentOrgId.value = id
    revision.value++
  }

  const setOrganization = (orgId?: string) => {
    const id = isCloudTenantRuntime() ? undefined : normalizeOrganizationId(orgId)
    setOrganizationScope(id, getScopeApplicationId())
    updateSelection(id)
  }

  const reset = () => {
    clearOrganizationScopes()
    updateSelection()
  }

  const syncAvailableOrganizations = (orgIds: string[]) => {
    if (isCloudTenantRuntime()) return setOrganization()
    const id = getOrganizationScope(getScopeApplicationId())
    if (id && !orgIds.includes(id)) setOrganization()
    else updateSelection(id)
  }

  if (isCloudTenantRuntime()) setOrganization()
  else currentOrgId.value = getOrganizationScope(getScopeApplicationId())

  return { currentOrgId, revision, setOrganization, syncAvailableOrganizations, reset }
})
