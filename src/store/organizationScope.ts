import { defineStore } from 'pinia'
import { ref } from 'vue'
import { clearOrganizationScopes, getOrganizationScope, normalizeOrganizationId, setOrganizationScope } from '../utils/organization-scope'
import { getApplicationRuntimeEntry } from '../utils/project-runtime'

export const useOrganizationScopeStore = defineStore('organizationScope', () => {
  const currentOrgId = ref(getOrganizationScope(getApplicationRuntimeEntry().applicationId))
  const revision = ref(0)

  const updateSelection = (id?: string) => {
    if (id === currentOrgId.value) return
    currentOrgId.value = id
    revision.value++
  }

  const setOrganization = (orgId?: string) => {
    const id = normalizeOrganizationId(orgId)
    setOrganizationScope(id, getApplicationRuntimeEntry().applicationId)
    updateSelection(id)
  }

  const reset = () => {
    clearOrganizationScopes()
    updateSelection()
  }

  const syncAvailableOrganizations = (orgIds: string[]) => {
    const id = getOrganizationScope(getApplicationRuntimeEntry().applicationId)
    if (id && !orgIds.includes(id)) setOrganization()
    else updateSelection(id)
  }

  return { currentOrgId, revision, setOrganization, syncAvailableOrganizations, reset }
})
