import i18n from '@jetlinks-web-core/locales'
import { resolveClientCapabilityLoaderToolId } from './clientCapabilityLoader'
import { createAiClientToolRuntime, isAiClientToolFactory, type AiClientToolDefinition } from './clientTools'
import { createHomeAgentBaseTools } from './homeAgentBaseTools'
import { composeHomeAgentParameters } from './homeAgentParameterComposition'
import type {
  HomeAgentCapabilityContext,
  HomeAgentRuntime,
  HomeAgentRuntimeOptions,
} from './homeAgentContracts'
import { HOME_AGENT_CAPABILITY_CHANGE_EVENT, HOME_AGENT_TOOL_SCOPE } from './homeAgentContracts'
import { createHomeAgentAssembly, createHomeAgentContext } from './homeAgentContext'
import { createHomeAgentMarkdownLinkHandler } from './homeAgentHandoff'
import { readHomeAgentProviderContribution, resolveMaybeArray, toArray, uniqueStrings } from './homeAgentShared'

const buildProviderTools = (
  { context, providers, objectTypes }: ReturnType<typeof createHomeAgentAssembly>,
  options: HomeAgentRuntimeOptions,
) => providers.flatMap(provider => {
  const sources = readHomeAgentProviderContribution(
    provider.id,
    'clientTools',
    () => provider.getClientTools?.(context),
  )
  const types = objectTypes.get(provider)
  const withSkill = (tool: AiClientToolDefinition<HomeAgentCapabilityContext>) => ({
    ...tool,
    expands: {
      ...tool.expands,
      'x-ai-skill': { id: provider.id, ...(types?.size ? { objectTypes: [...types] } : {}) },
    },
  })
  return sources.map(source => {
    const executionBinding = source.executionBinding || provider
    if (!options.providerSkillDiscovery) return { ...source, executionBinding }
    // Keep lazy compilation and error isolation inside the shared client tool runtime.
    return isAiClientToolFactory(source)
      ? { ...source, executionBinding, build: () => withSkill(source.build()) }
      : withSkill({ ...source, executionBinding })
  })
})

const buildHomeAgentToolsDescription = (
  context: HomeAgentCapabilityContext,
  options: HomeAgentRuntimeOptions,
) => options.toolsDescription || [
  i18n.global.t('components.AiChat.homeAgent.toolsDescription'),
  i18n.global.t('components.AiChat.homeAgent.toolsDescriptionStats', [
    context.menus.length,
    context.capabilities.length,
  ]),
].join('\n')

export const createHomeAgentRuntime = (
  options: HomeAgentRuntimeOptions = {},
): HomeAgentRuntime => {
  const getContext = () => createHomeAgentContext(options)
  let assembly = createHomeAgentAssembly(options)
  let initialBuild = true
  // Rebuild localized declarations while retaining the runtime-owned execution lifetime.
  const baseOwner = {}
  const runtime = createAiClientToolRuntime<HomeAgentCapabilityContext>(
    () => {
      // Use one authorized provider snapshot for tools, workflow hints and explicit bindings.
      if (!initialBuild) assembly = createHomeAgentAssembly(options)
      initialBuild = false
      return [
        ...(options.capabilityDiscovery === false ? [] : createHomeAgentBaseTools(options.contextAdapter))
          .map(tool => ({ ...tool, executionBinding: baseOwner })),
        ...buildProviderTools(assembly, options),
        ...resolveMaybeArray(options.extraTools).map(tool => ({
          ...tool,
          ...(typeof options.extraTools === 'function'
            ? { executionBinding: tool.executionBinding || options.extraTools } : {}),
        })),
      ]
    },
    {
      toolsName: options.toolsName || i18n.global.t('components.AiChat.homeAgent.toolsName'),
      toolsDescription: buildHomeAgentToolsDescription(assembly.context, options),
      registeredToolScopes: uniqueStrings([
        HOME_AGENT_TOOL_SCOPE,
        ...toArray(options.registeredToolScopes),
      ]),
      getContext,
      includeHelpTool: options.capabilityDiscovery !== false,
      resultGuard: {
        maxJsonLength: 64 * 1024,
        maxArrayLength: 30,
        maxObjectKeys: 64,
      },
      riskDefaults: {
        readOnly: true,
        parallelSafe: true,
        needsApproval: false,
      },
    },
  )
  const capabilityLoaderToolId = resolveClientCapabilityLoaderToolId(runtime.clientTools)
  let disposed = false
  const capabilityChangeTarget = window
  // Revoke changed provider bindings synchronously, before debounced host parameter updates.
  const refreshProviderTools = () => {
    if (disposed) return
    runtime.refreshClientTools()
  }
  const composeParameters = () => composeHomeAgentParameters({
    context: assembly.context,
    options,
    providers: () => assembly.providers,
    runtime,
    capabilityLoaderToolId,
    markdownLinkHandler: createHomeAgentMarkdownLinkHandler(options),
    translate: i18n.global.t,
  })
  const agentRuntime: HomeAgentRuntime = {
    ...runtime,
    getContext,
    ...composeParameters(),
    // Preserve the live tool snapshot; object spread alone freezes runtime getters.
    get clientTools() { return runtime.clientTools },
    get clientToolsVersion() { return runtime.clientToolsVersion },
    refreshContext: () => {
      if (disposed) return
      runtime.refreshClientTools()
      Object.assign(agentRuntime, composeParameters())
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      capabilityChangeTarget.removeEventListener(HOME_AGENT_CAPABILITY_CHANGE_EVENT, refreshProviderTools)
      runtime.dispose()
    },
  }
  capabilityChangeTarget.addEventListener(HOME_AGENT_CAPABILITY_CHANGE_EVENT, refreshProviderTools)
  return agentRuntime
}
