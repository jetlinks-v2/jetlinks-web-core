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
import { HOME_AGENT_PROMPT_EXAMPLE_LIMIT } from './homeAgentShared'
import {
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

const getProviderPromptExamples = (context: HomeAgentCapabilityContext, providers: () => HomeAgentCapabilityProvider[]) => (
  interleavePromptGroups(providers().map(provider => readHomeAgentProviderContribution(
    provider.id,
    'promptExamples',
    () => provider.getPromptExamples?.(context),
  )))
)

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
  const promptExamples = uniqueStrings([
    ...(options.promptExamples || []),
    ...getProviderPromptExamples(context, providers),
    ...buildHomeAgentCapabilityPromptExamples(context),
  ])
  const subjectType = resolveOptionText(options.subjectType) || HOME_AGENT_SUBJECT_TYPE
  const subjectId = resolveOptionText(options.subjectId) || HOME_AGENT_CLIENT_ID
  const subjectName = resolveOptionText(options.subjectName) || translate('components.AiChat.homeAgent.subjectName')
  const conversationTitle = resolveOptionText(options.conversationTitle) || translate('components.AiChat.homeAgent.conversationTitle')
  const preferred = options.providerSkillDiscovery ? options.preferredCatalogSkillIds : undefined
  if (preferred != null && !Array.isArray(preferred)) {
    throw new TypeError('preferredCatalogSkillIds must be an array')
  }

  return {
    promptExamples,
    skillBindings: getProviderSkillBindings(context, providers),
    parameters: {
      // Preserve stale or invalid selections for the server to verify against this turn's authorized catalog.
      ...(preferred?.length
        ? { preferredCatalogSkillIds: [...new Set(preferred)] }
        : {}),
      subjectType,
      subjectId,
      subjectName,
      objectSubject: subjectType === HOME_AGENT_SUBJECT_TYPE
        ? { currentUser: true } : { type: subjectType, id: subjectId },
      'builtinToolGroup.objects.enabled': true,
      conversationTitle,
      currentView: context.currentView,
      currentRoute: context.currentRoute,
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
      openingStatement: options.openingStatement || translate('components.AiChat.homeAgent.opening'),
      promptExamples: promptExamples.slice(0, HOME_AGENT_PROMPT_EXAMPLE_LIMIT),
    },
  }
}
