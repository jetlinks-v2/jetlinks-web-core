import { isNavigationFailure, NavigationFailureType, type RouteLocationNormalizedLoaded, type Router } from 'vue-router'
import i18n from '@jetlinks-web-core/locales'
import {
  createGeneralAgentRuntime,
  PROJECT_GENERAL_AGENT_SUBJECT_TYPE,
  PROJECT_GENERAL_AGENT_CLIENT_ID,
  resolveGeneralAgentRuntimeContext,
  type GeneralAgentCapability,
  type GeneralAgentContext,
  type GeneralAgentContextAdapter,
  type GeneralAgentRuntime,
} from './generalAgentRuntime'
import { createGeneralAgentExtensionLoaderTool } from './generalAgentExtensionLoader'
import { createProjectGeneralAgentSessionClientId } from './useProjectGeneralAgentDeployment'
import { getProjectCodeFromLocation, getProjectIdFromLocation, normalizeProjectRuntimePath } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import { HOME_AGENT_SUBJECT_TYPE } from './homeAgentContracts'

type ProjectMenu = Record<string, any> & { children?: ProjectMenu[] }

export interface ProjectGeneralAgentRuntimeOptions {
  /** Keep the default discovery host, or assemble only the currently loaded business capabilities. */
  capabilityDiscovery?: boolean
  route: RouteLocationNormalizedLoaded
  router: Router
  projectId?: string
  projectName?: string
  menus: ProjectMenu[] | (() => ProjectMenu[])
  getLatestUserMessage?: () => Record<string, any> | undefined
  onConversationMessage?: (message: Record<string, any>) => void
  onCapabilitiesLoaded?: () => void
  onMenuOpened?: () => void
  isNavigationCurrent?: () => boolean
}

const PROJECT_PROMPT_EXAMPLE_LIMIT = 3
const DEVICE_MENU_ANCHORS = ['iot-user/device/overview', 'iot-user/device/list']
const ALARM_MENU_ANCHORS = ['iot-user/device/alarm', 'alarm', 'alarm/alarmEvents']

const normalizeText = (value: unknown) => String(value || '').trim()
const normalizeRouteKey = (value: unknown) => normalizeText(value)
  .replace(/^\/+|\/+$/g, '')
  .toLowerCase()

const uniquePromptExamples = (items: unknown[]) => {
  const seen = new Set<string>()
  return items.reduce<string[]>((result, item) => {
    const text = normalizeText(item)
    if (!text || seen.has(text)) return result
    seen.add(text)
    result.push(text)
    return result
  }, [])
}

const findProjectMenu = (menus: ProjectMenu[], value: string): ProjectMenu | undefined => {
  const target = normalizeText(value).toLowerCase()
  if (!target) return undefined

  for (const menu of menus) {
    const values = [menu.code, menu.name, menu.routeName, menu.path, menu.url]
      .map(item => normalizeText(item).toLowerCase())
    if (values.includes(target)) return menu
    const child = findProjectMenu(menu.children || [], value)
    if (child) return child
  }
  return undefined
}

const createProjectContextAdapter = (
  { menus, route, router, projectId }: ProjectGeneralAgentRuntimeOptions,
): GeneralAgentContextAdapter => {
  const scope = normalizeText(projectId)
  const conflicts = (id: unknown) => id !== undefined && id !== scope
  const inProject = (location: Pick<RouteLocationNormalizedLoaded, 'params' | 'query'>) => {
    const code = getProjectCodeFromLocation()
    if ((code && code !== scope) || conflicts(location.params?.projectId) || conflicts(location.query?.projectId)) return false
    return (code || location.params?.projectId || location.query?.projectId || (scope ? getProjectIdFromLocation() : '')) === scope
  }
  return {
    getMenus: () => typeof menus === 'function' ? menus() : menus,
    openApprovedMenu: async ({ path }, options) => {
      if (!path || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(path) || !inProject(route) || !inProject(router.currentRoute.value)) return false
      if (conflicts(options.params?.projectId) || conflicts(options.query?.projectId)) return false
      // 旧项目路径归一化后不再携带项目，需要先校验。
      if (conflicts(path.match(/^\/?project\/([^/?#]+)/)?.[1])) return false
      const entry = router.resolve(normalizeProjectRuntimePath(path))
      if (!entry.matched.length || conflicts(entry.params.projectId) || conflicts(entry.query.projectId)) return false
      const query = { ...entry.query, ...options.query }
      if (scope && !entry.params.projectId && !getProjectCodeFromLocation() && route.query?.projectId === scope) {
        query.projectId = scope
      }
      const target = router.resolve({ path: entry.path, hash: entry.hash, query })
      if (!inProject(target)) return false
      const failure = await router.push(target.fullPath)
      if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) return false
      const current = router.currentRoute.value
      return !(failure?.to ?? current).redirectedFrom && current.fullPath === target.fullPath && inProject(current)
    },
    navigateToMenu: (value, options) => {
      const menu = findProjectMenu(typeof menus === 'function' ? menus() : menus, value)
      const path = normalizeText(menu?.path || menu?.url)
      if (!path) return false
      void router.push({
        path: normalizeProjectRuntimePath(path),
        query: options?.query || {},
      }).catch(() => undefined)
      return true
    },
    navigateToRoute: (routeName, options) => {
      if (!router.hasRoute(routeName)) return false
      void router.push({
        name: routeName,
        params: options?.params || {},
        query: options?.query || {},
      }).catch(() => undefined)
      return true
    },
  }
}

const hasProjectMenu = (context: GeneralAgentContext, anchors: string[]) => (
  anchors.some(anchor => !!context.findMenu(anchor))
)

const isCurrentRouteCapability = (
  capability: GeneralAgentCapability,
  context: GeneralAgentContext,
) => {
  if (capability.metadata?.currentRoute) return true
  const currentRouteKeys = new Set([
    context.currentRoute.name,
    context.currentRoute.path,
  ].map(normalizeRouteKey).filter(Boolean))
  return [capability.menuCode, capability.routeName, capability.path]
    .map(normalizeRouteKey)
    .some(key => !!key && currentRouteKeys.has(key))
}

const resolveScenePromptExamples = (context: GeneralAgentContext) => uniquePromptExamples(
  context.capabilities
    .filter(capability => isCurrentRouteCapability(capability, context))
    .flatMap(capability => capability.metadata?.promptExamples || []),
)

export const createProjectBubbleParameters = (
  runtime: GeneralAgentRuntime,
) => {
  const context = runtime.getContext()
  const hasDeviceMenu = hasProjectMenu(context, DEVICE_MENU_ANCHORS)
  const hasAlarmMenu = hasProjectMenu(context, ALARM_MENU_ANCHORS)
  // Provider scene prompts win over generic navigation prompts, so page-specific work stays visible.
  const promptExamples = uniquePromptExamples([
    ...resolveScenePromptExamples(context),
    i18n.global.t('ProjectGeneralAgent.prompt.currentPage'),
    ...(hasDeviceMenu ? [i18n.global.t('ProjectGeneralAgent.prompt.deviceEntry')] : []),
    ...(hasAlarmMenu ? [i18n.global.t('ProjectGeneralAgent.prompt.alarmEntry')] : []),
    ...(!hasDeviceMenu && !hasAlarmMenu
      ? [i18n.global.t('ProjectGeneralAgent.prompt.availableFeatures')]
      : []),
  ]).slice(0, PROJECT_PROMPT_EXAMPLE_LIMIT)

  return {
    ...runtime.parameters,
    promptExamples,
    bubbleIcon: 'MessageOutlined',
    bubbleIconBadge: 'ThunderboltOutlined',
    bubbleTooltip: i18n.global.t('ProjectGeneralAgent.bubbleTooltip'),
  }
}

export const createProjectGeneralAgentRuntime = (
  options: ProjectGeneralAgentRuntimeOptions,
): GeneralAgentRuntime => {
  const context = resolveGeneralAgentRuntimeContext(options.projectId)
  const projectId = context.kind === 'project' ? context.projectId : undefined
  const projectName = normalizeText(options.projectName)
    || (projectId ? normalizeText(getProjectStorage(projectId)?.name) || projectId : '')
  const systemContext = context.kind === 'system'

  const runtime = createGeneralAgentRuntime({
    capabilityDiscovery: options.capabilityDiscovery,
    currentView: () => String(options.route.name || options.route.path || ''),
    contextAdapter: createProjectContextAdapter(options),
    subjectType: systemContext ? HOME_AGENT_SUBJECT_TYPE : PROJECT_GENERAL_AGENT_SUBJECT_TYPE,
    subjectId: systemContext ? PROJECT_GENERAL_AGENT_CLIENT_ID : projectId,
    subjectName: systemContext
      ? i18n.global.t('ProjectGeneralAgent.system.subjectName')
      : i18n.global.t('ProjectGeneralAgent.subjectName', [projectName]),
    conversationTitle: i18n.global.t('data.aiData.projectAiSearchHub.name'),
    extraTools: () => options.capabilityDiscovery === false
      ? [] : [createGeneralAgentExtensionLoaderTool(options.onCapabilitiesLoaded)],
    getLatestUserMessage: options.getLatestUserMessage,
    onConversationMessage: options.onConversationMessage,
    onMenuOpened: options.onMenuOpened,
    isNavigationCurrent: options.isNavigationCurrent,
    systemPromptLines: [systemContext
      ? i18n.global.t('ProjectGeneralAgent.system.scopePrompt')
      : i18n.global.t('ProjectGeneralAgent.scopePrompt', [projectName])],
  })
  return {
    ...runtime,
    // The project wrapper must retain the live context and tool snapshots too.
    get clientTools() { return runtime.clientTools },
    get clientToolsVersion() { return runtime.clientToolsVersion },
    get skillBindings() { return runtime.skillBindings },
    get promptExamples() { return runtime.promptExamples },
    get parameters() {
      return {
        ...runtime.parameters,
        sessionClientId: createProjectGeneralAgentSessionClientId(projectId),
      }
    },
  }
}
