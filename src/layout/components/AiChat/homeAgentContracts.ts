import type { AiClientToolRuntime, AiClientToolSource } from './clientTools'
import type { AgentConversationWorkflowGuide as HomeAgentWorkflowGuide } from './agentConversationContracts'
export type { AgentConversationWorkflowGuide as HomeAgentWorkflowGuide } from './agentConversationContracts'
import type {
  ClientSkillBindingContribution,
  ClientSkillBindingRef,
} from './clientSkillBindings'

export type {
  ClientSkillBindingContribution,
  ClientSkillBindingRef,
} from './clientSkillBindings'

export const HOME_AGENT_CLIENT_ID = 'iotHome'
export const HOME_AGENT_SUBJECT_TYPE = 'runtimeHome'
export const HOME_AGENT_TOOL_SCOPE = 'homeAgent'
export const HOME_AGENT_CAPABILITY_CHANGE_EVENT = 'jetlinks-home-agent-capability-change'

export type MaybeArray<T> = T | T[] | undefined | null
export type HomeAgentCapabilityKind = 'menu' | 'feature' | 'agent' | 'tool' | 'guide'

export interface HomeAgentContinuationMetadata {
  targetName?: string
  targetClientId?: string
  targetMenuCode?: string
  toolId?: string
  promptPolicy?: string
  blockingFacts?: string[]
}

export interface HomeAgentContinuationReceiptOptions {
  targetName?: unknown
  targetClientId?: unknown
  targetMenuCode?: unknown
  routeName?: unknown
  path?: unknown
  subjectType?: unknown
  subjectId?: unknown
  subjectName?: unknown
  businessObject?: unknown
  navigation?: unknown
  contextPrepared?: boolean
}

export interface HomeAgentMenuEntry {
  code: string
  name: string
  title: string
  path?: string
  routeName?: string
  breadcrumb: string[]
  keywords: string[]
}

export interface HomeAgentCapability {
  id: string
  name: string
  description?: string
  kind?: HomeAgentCapabilityKind
  category?: string
  keywords?: string[]
  order?: number
  menuCode?: string
  routeName?: string
  path?: string
  clientId?: string
  clientType?: string
  /** Trusted navigation options; activate invokes a mounted page's open-only handler for this capability ID. */
  entry?: HomeAgentNavigationOptions & { activate?: boolean }
  metadata?: Record<string, any> & {
    currentRoute?: boolean
    /** Type discovery only. A menu grants neither member nor instance access. */
    objectType?: string
    promptExamples?: string[]
    continuation?: HomeAgentContinuationMetadata
  }
}

export interface HomeAgentRuntimeOptions {
  onMenuOpened?: () => void
  isNavigationCurrent?: () => boolean
  /** Query-only hosts may omit feature discovery/navigation and the generic tool directory. Defaults to true. */
  capabilityDiscovery?: boolean
  currentView?: string | (() => string | undefined)
  contextAdapter?: HomeAgentContextAdapter
  subjectType?: string | (() => string | undefined)
  subjectId?: string | (() => string | undefined)
  subjectName?: string | (() => string | undefined)
  conversationTitle?: string | (() => string | undefined)
  extraCapabilities?: MaybeArray<HomeAgentCapability> | (() => MaybeArray<HomeAgentCapability>)
  extraTools?: MaybeArray<AiClientToolSource<HomeAgentCapabilityContext>>
    | (() => MaybeArray<AiClientToolSource<HomeAgentCapabilityContext>>)
  registeredToolScopes?: string | string[]
  toolsName?: string
  toolsDescription?: string
  openingStatement?: string
  promptExamples?: string[]
  systemPromptLines?: string[]
  getLatestUserMessage?: () => HomeAgentConversationMessageContext | undefined
  onConversationMessage?: (message: HomeAgentConversationMessageContext & Record<string, any>) => void
  providerScopes?: string | string[]
}

export interface HomeAgentNavigationOptions {
  query?: Record<string, any>
  params?: Record<string, any>
}

/** Supplies the visible menu and navigation boundary for a general-agent host. */
export interface HomeAgentContextAdapter {
  getMenus?: () => Record<string, any>[]
  /** 已确认的菜单按已核实身份导航，等待实际落点。 */
  openApprovedMenu?: (menu: HomeAgentMenuEntry, options: HomeAgentNavigationOptions) => Promise<boolean>
  navigateToMenu?: (value: string, options?: HomeAgentNavigationOptions) => boolean
  navigateToRoute?: (routeName: string, options?: HomeAgentNavigationOptions) => boolean
}

export interface HomeAgentCapabilityContext {
  currentRoute: {
    name?: string
    path?: string
    fullPath?: string
    title?: string
  }
  currentView?: string
  latestUserMessage?: HomeAgentConversationMessageContext
  menus: HomeAgentMenuEntry[]
  capabilities: HomeAgentCapability[]
  findMenu: (value: string) => HomeAgentMenuEntry | undefined
  /** 仅返回此上下文中仍然可见、身份未变的菜单。 */
  findCurrentMenu?: (value: string) => HomeAgentMenuEntry | undefined
  navigateToMenu: (
    value: string,
    options?: { query?: Record<string, any>; params?: Record<string, any> },
  ) => boolean
  navigateToRoute: (
    routeName: string,
    options?: { query?: Record<string, any>; params?: Record<string, any> },
  ) => boolean
}

export interface HomeAgentConversationMessageContext {
  id?: string
  type?: string
  content?: string
  createdAt?: number
  /** Parameters belonging to this user turn, including explicit UI selections. */
  params?: Record<string, unknown>
}

export interface HomeAgentRouteLink {
  routeName: string
  menuCode?: string
  path?: string
  params?: Record<string, any>
  query?: Record<string, any>
}

export interface HomeAgentPageField {
  section: string
  name: string
  description?: string
  required?: boolean
  options?: string[]
}

export interface HomeAgentCapabilityProvider {
  id: string
  order?: number
  getPageFields?: (context: HomeAgentCapabilityContext) => HomeAgentPageField[]
  /** Authorized saved record or read-only preview summary, never form values or file contents. */
  getPageFacts?: (context: HomeAgentCapabilityContext) => Promise<Record<string, string | number | boolean | null> | undefined>
  getCapabilities?: (context: HomeAgentCapabilityContext) => MaybeArray<HomeAgentCapability>
  getSkillBindings?: (context: HomeAgentCapabilityContext) => MaybeArray<ClientSkillBindingRef>
  getClientTools?: (
    context: HomeAgentCapabilityContext,
  ) => MaybeArray<AiClientToolSource<HomeAgentCapabilityContext>>
  getWorkflowGuides?: (context: HomeAgentCapabilityContext) => MaybeArray<HomeAgentWorkflowGuide>
  getPromptExamples?: (context: HomeAgentCapabilityContext) => MaybeArray<string>
  getSystemPromptLines?: (context: HomeAgentCapabilityContext) => MaybeArray<string>
}

export interface HomeAgentRuntime extends AiClientToolRuntime {
  parameters: Record<string, any>
  skillBindings: ClientSkillBindingContribution
  getContext: () => HomeAgentCapabilityContext
  /** Refreshes page context and authorized capabilities without replacing this runtime. */
  refreshContext: () => void
  /** Complete authorized pool for hosts that need stable recommendation rotation. */
  promptExamples: string[]
}
