import {
  createHomeAgentRuntime,
  homeAgentCapabilityRegistry,
  type HomeAgentCapability,
  type HomeAgentCapabilityContext,
  type HomeAgentCapabilityProvider,
  type HomeAgentContextAdapter,
  type HomeAgentRuntime,
  type HomeAgentRuntimeOptions,
  type HomeAgentWorkflowGuide,
} from './homeAgentCapabilities';

export const PROJECT_GENERAL_AGENT_CLIENT_ID = 'projectAiSearchHub';
export const PROJECT_GENERAL_AGENT_SUBJECT_TYPE = 'project';

export type GeneralAgentRuntimeContext =
  | { kind: 'project'; projectId: string }
  | { kind: 'system' };

/** 按实际项目身份选择会话范围，无项目入口使用当前系统上下文。 */
export const resolveGeneralAgentRuntimeContext = (
  projectId: unknown,
): GeneralAgentRuntimeContext => {
  const id = typeof projectId === 'string' ? projectId.trim() : '';
  return id ? { kind: 'project', projectId: id } : { kind: 'system' };
};

/** 项目会话延续原有后缀，系统会话使用固定部署点以恢复历史。 */
export const createGeneralAgentSessionClientId = (context: GeneralAgentRuntimeContext): string => {
  return context.kind === 'project'
    ? `${PROJECT_GENERAL_AGENT_CLIENT_ID}:${context.projectId}`
    : PROJECT_GENERAL_AGENT_CLIENT_ID;
};

export type GeneralAgentCapability = HomeAgentCapability;
export type GeneralAgentContext = HomeAgentCapabilityContext;
export type GeneralAgentCapabilityProvider = HomeAgentCapabilityProvider;
export type GeneralAgentContextAdapter = HomeAgentContextAdapter;
export type GeneralAgentRuntime = HomeAgentRuntime;
export type GeneralAgentRuntimeOptions = HomeAgentRuntimeOptions;
export type GeneralAgentWorkflowGuide = HomeAgentWorkflowGuide;
export { resolveHomeAgentConversationContext } from './homeAgentConversationContext';

export const createGeneralAgentRuntime = (options: GeneralAgentRuntimeOptions = {}) => (
  createHomeAgentRuntime({
    ...options,
    providerScopes: ['general'],
  })
);

export const registerGeneralAgentCapabilityProvider = (
  provider: GeneralAgentCapabilityProvider,
) => homeAgentCapabilityRegistry.register(provider, 'general');
