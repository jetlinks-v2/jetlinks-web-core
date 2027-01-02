import {
  buildHomeAgentCapabilityPromptExamples,
  hasHomeAgentContinuationCapabilities,
  interleavePromptGroups,
} from './homeAgentCatalog'
import {
  AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT,
  type AiClientToolRuntime,
} from './clientTools'
import { normalizeClientSkillBindingContribution } from './clientSkillBindings'
import {
  HOME_AGENT_CLIENT_ID,
  HOME_AGENT_SUBJECT_TYPE,
  type HomeAgentCapabilityContext,
  type HomeAgentCapabilityProvider,
  type HomeAgentRuntimeOptions,
} from './homeAgentContracts'

import {
  agentRouteSummary,
  readHomeAgentProviderContribution,
  resolveOptionText,
  toArray,
  uniqueStrings,
} from './homeAgentShared'

export interface HomeAgentParameterComposerInput {
  context: HomeAgentCapabilityContext
  options: HomeAgentRuntimeOptions
  providers: () => HomeAgentCapabilityProvider[]
  runtime: AiClientToolRuntime
  capabilityLoaderToolId?: string
  markdownLinkHandler: unknown
  translate: (key: string, values?: unknown[]) => any
}

const getProviderWorkflowGuides = (context: HomeAgentCapabilityContext, providers: () => HomeAgentCapabilityProvider[]) => (
  providers().flatMap(provider => readHomeAgentProviderContribution(
    provider.id,
    'workflowGuides',
    () => provider.getWorkflowGuides?.(context),
  ))
)

// Only decorate suggestions contributed by an available provider. Custom prompts keep their own presentation.
const promptIcons: Record<string, string> = {
  'device-domain': 'DesktopOutlined',
  'device-instance': 'DesktopOutlined',
  'device-dashboard': 'DashboardOutlined',
  'work-items': 'ProfileOutlined',
  'vision:ai-search': 'CameraOutlined',
  'flow:passenger-analysis': 'TeamOutlined',
}

const getProviderSystemPromptLines = (context: HomeAgentCapabilityContext, providers: () => HomeAgentCapabilityProvider[]) => (
  providers().flatMap(provider => readHomeAgentProviderContribution(
    provider.id,
    'systemPromptLines',
    () => provider.getSystemPromptLines?.(context),
  ))
)

const getProviderSkillBindings = (context: HomeAgentCapabilityContext, providers: () => HomeAgentCapabilityProvider[]) => (
  normalizeClientSkillBindingContribution(providers().flatMap(provider => (
    readHomeAgentProviderContribution(
      provider.id,
      'skillBindings',
      () => provider.getSkillBindings?.(context),
    )
  )))
)

export const composeHomeAgentParameters = ({
  context,
  options,
  providers,
  runtime,
  capabilityLoaderToolId,
  markdownLinkHandler,
  translate,
}: HomeAgentParameterComposerInput) => {
  const discovery = options.capabilityDiscovery !== false
  const topMenus = context.menus.slice(0, 8).map(menu => `${menu.title}(${menu.code})`).join('、')
  const systemPrompt = [
    translate('components.AiChat.homeAgent.prompt.role'),
    discovery ? translate('components.AiChat.homeAgent.prompt.discovery') : '',
    discovery && capabilityLoaderToolId ? translate('components.AiChat.homeAgent.prompt.dynamicLoading', [capabilityLoaderToolId]) : '',
    translate('components.AiChat.homeAgent.prompt.execution'),
    AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT,
    discovery ? translate('components.AiChat.homeAgent.prompt.navigation') : '',
    discovery ? translate('components.AiChat.homeAgent.prompt.menuLinks') : '',
    translate('components.AiChat.homeAgent.prompt.boundary'),
    discovery && hasHomeAgentContinuationCapabilities(context) ? translate('components.AiChat.homeAgent.prompt.continuation') : '',
    !discovery ? '' : topMenus
      ? translate('components.AiChat.homeAgent.prompt.visibleMenus', [topMenus])
      : translate('components.AiChat.homeAgent.prompt.noMenus'),
    ...toArray(options.systemPromptLines),
    ...getProviderSystemPromptLines(context, providers),
  ].filter(Boolean).join('\n')
  const icons = new Map<string, string>()
  const groups = providers().map(provider => {
    const examples = readHomeAgentProviderContribution(provider.id, 'promptExamples', () => provider.getPromptExamples?.(context))
    const icon = promptIcons[provider.id]
    if (icon) uniqueStrings(examples).forEach(value => {
      if (!icons.has(value)) icons.set(value, icon)
    })
    return examples
  })
  const promptExamples = uniqueStrings([
    ...(options.promptExamples || []),
    ...interleavePromptGroups(groups),
    ...buildHomeAgentCapabilityPromptExamples(context),
  ])
  const subjectType = resolveOptionText(options.subjectType) || HOME_AGENT_SUBJECT_TYPE
  const subjectId = resolveOptionText(options.subjectId) || HOME_AGENT_CLIENT_ID
  // Home suggestions are fallbacks. An explicit scene keeps its examples ahead of deployment defaults.
  const suggestOnly = subjectType === HOME_AGENT_SUBJECT_TYPE && !options.promptExamples?.some(item => item.trim())
  const subjectName = resolveOptionText(options.subjectName) || translate('components.AiChat.homeAgent.subjectName')
  const conversationTitle = resolveOptionText(options.conversationTitle) || translate('components.AiChat.homeAgent.conversationTitle')

  return {
    promptExamples,
    skillBindings: getProviderSkillBindings(context, providers),
    parameters: {
      subjectType,
      subjectId,
      subjectName,
      objectSubject: subjectType === HOME_AGENT_SUBJECT_TYPE
        ? { currentUser: true } : { type: subjectType, id: subjectId },
      'builtinToolGroup.objects.enabled': true,
      conversationTitle,
      currentView: context.currentView,
      currentRoute: agentRouteSummary(context.currentRoute),
      clientTools: runtime.clientTools,
      clientToolsVersion: runtime.clientToolsVersion,
      clientToolHandler: runtime.handleClientToolCall,
      clientToolsName: runtime.clientToolsName,
      // Home already carries the evidence contract in its system prompt. Standalone runtimes keep their copy.
      clientToolsDescription: runtime.clientToolsDescription?.endsWith(AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT)
        ? runtime.clientToolsDescription.slice(0, -AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT.length).trimEnd()
        : runtime.clientToolsDescription,
      workflowGuides: getProviderWorkflowGuides(context, providers),
      markdownLinkHandler,
      ...(options.onConversationMessage ? { onConversationMessage: options.onConversationMessage } : {}),
      systemPrompt,
      openingStatement: options.openingStatement?.trim() || '',
      promptExamples: suggestOnly ? [] : promptExamples,
      suggestedPrompts: suggestOnly
        ? promptExamples.map(value => icons.has(value) ? { value, icon: icons.get(value) } : value)
        : [],
    },
  }
}
