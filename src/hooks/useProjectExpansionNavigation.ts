import { request } from '@jetlinks-web/core'
import { onlyMessage } from '@jetlinks-web/utils'
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useUserStore } from '../store/user'
import { isSaaS } from '../utils/consts'
import { getProjectCodeFromLocation, isApplicationRuntime } from '../utils/project-runtime'
import { getProjectStorage } from '../utils/project-storage'
import { openSaasConsoleProject } from '../utils/saas-console-window'

export interface ExpansionMetricTarget {
  resourceId: string
  metricId: string
}

interface ProjectIdentityResponse {
  id?: unknown
  result?: { id?: unknown }
}

function consoleOrigin(source?: string) {
  for (const candidate of [import.meta.env.VITE_APP_SAAS_CONSOLE_URL, source]) {
    if (!candidate) continue
    try {
      const url = new URL(candidate)
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.origin
    } catch {
      // 当前入口没有可用的来源地址时，采用平台默认地址。
    }
  }
  const url = new URL(window.location.origin)
  if (import.meta.env.DEV && url.port === '9200') url.port = '9100'
  return url.origin
}

export function useProjectExpansionNavigation() {
  const user = useUserStore()
  const route = useRoute()
  const { t } = useI18n()
  const projectCode = computed(() => {
    // 路由变化时重新读取当前运行项目，防止在同一页面实例中跳到上一个项目。
    return route.path && getProjectCodeFromLocation()
  })
  const canExpand = computed(() => isSaaS && !!projectCode.value && !isApplicationRuntime()
    && ['projectOwner', 'projectManager'].includes(user.userInfo.type?.id ?? ''))
  const projectId = shallowRef('')
  watch([projectCode, canExpand, () => user.userInfo.id], ([code, allowed], _previous, cleanup) => {
    projectId.value = ''
    if (!allowed) return
    const cached = getProjectStorage(code)?.id
    if (cached) {
      projectId.value = cached
      return
    }
    const controller = new AbortController()
    cleanup(() => controller.abort())
    void request.get('/tenant/me', undefined, { signal: controller.signal, hiddenError: true }).then((response: ProjectIdentityResponse) => {
      if (controller.signal.aborted) return
      const id = response?.result?.id ?? response?.id
      if (typeof id === 'string') projectId.value = id
    }).catch(() => undefined)
  }, { immediate: true, flush: 'sync' })

  async function expand(target?: ExpansionMetricTarget) {
    if (!canExpand.value) return
    if (!projectId.value) {
      onlyMessage(t('ProjectUsage.expansionProjectUnavailable'), 'warning')
      return
    }
    const context = getProjectStorage(projectCode.value)
    const params = new URLSearchParams({ projectId: projectId.value, tab: 'service', accessSource: 'project-expansion' })
    if (context?.organizationId) params.set('organizationId', context.organizationId)
    if (target) {
      params.set('resourceId', target.resourceId)
      params.set('metricId', target.metricId)
    }
    const url = new URL('/#/console/index?' + params, consoleOrigin(context?.consoleOrigin))
    if (!await openSaasConsoleProject(url)) onlyMessage(t('ProjectUsage.expansionWindowUnavailable'), 'warning')
  }

  return { canExpand, expand }
}
