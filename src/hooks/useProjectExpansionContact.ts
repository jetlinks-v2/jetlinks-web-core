import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '../store/user'
import { isSaaS } from '../utils/consts'
import { getProjectCodeFromLocation, isApplicationRuntime } from '../utils/project-runtime'

export function useProjectExpansionContact() {
  const user = useUserStore()
  const route = useRoute()
  const projectCode = computed(() => route.path && getProjectCodeFromLocation())
  const canExpand = computed(() => isSaaS && !!projectCode.value && !isApplicationRuntime()
    && ['projectOwner', 'projectManager'].includes(user.userInfo.type?.id ?? ''))
  return { canExpand }
}
