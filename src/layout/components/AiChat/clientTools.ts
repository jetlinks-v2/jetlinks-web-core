import type { Component } from 'vue';
import { cloneDeep } from 'lodash-es';
import type { AgentConversationClientToolEnvironment, AgentConversationSessionFileApi } from './agentConversationContracts';
import { withAiClientToolSilentRequest } from '@jetlinks-web-core/utils/ai-client-tool-request';
import i18n from '@jetlinks-web-core/locales';
import { aiClientToolRegistry } from './clientToolRegistry';
import { createClientToolSnapshotController } from './clientToolSnapshot';
import type { GeneralAgentMarkdownPresentationCapability } from './generalAgentExtensions';
import {
  createAiClientToolArtifact,
  deliverAiClientToolResult,
  type AiClientToolArtifact,
  type AiClientToolArtifactOptions,
  type AiClientToolResultBindingDefinition,
} from './clientToolResultDelivery';

export { createAiClientToolArtifact };
export type { AiClientToolArtifact, AiClientToolArtifactOptions };
import {
  createAiClientToolFailureResult,
  normalizeAiClientToolOutputBindings,
} from './clientToolResult';
import type {
  AiClientToolFailureDisposition,
  AiClientToolRepair,
  AiClientToolRecoveryAction,
} from './clientToolResult';
import {
  AI_CLIENT_TOOL_EFFECT_EXPAND_KEY,
  AI_CLIENT_TOOL_ROUTING_EXPAND_KEY,
  normalizeAiClientToolRoutingMetadata,
  sessionToolDisplayName,
  resolveAiClientToolCanonicalEffect,
} from './clientToolRouting';
import {
  mergeAiClientToolParameterSchema,
  type AiClientToolParameterSchema,
} from './clientToolParameterSchema';
import {
  AI_CLIENT_TOOL_CONTRACT_META_KEY,
  defineAiClientToolContract,
  isAiClientToolContractMetadata,
} from './clientToolContract';
import type {
  AiClientToolRoutingDataAccessMode,
  AiClientToolRoutingResultDelivery,
  AiClientToolRoutingCost,
  AiClientToolRoutingMetadata,
} from './clientToolRouting';

export type {
  AiClientToolRoutingExposure,
  AiClientToolRoutingKind,
  AiClientToolRoutingCost,
  AiClientToolRoutingStage,
  AiClientToolRoutingDataAccessMode,
  AiClientToolRoutingResultDelivery,
  AiClientToolEvidencePolicy,
  AiClientToolRoutingHelp,
  AiClientToolRoutingIntentSection,
  AiClientToolRoutingMetadata,
  AiClientToolProducerPort,
  AiClientToolConsumerPort,
  AiClientToolResourceType,
  AiClientToolOutputAudience,
  AiClientToolSourcePolicy,
} from './clientToolRouting';
export {
  AI_CLIENT_TOOL_EFFECT_EXPAND_KEY,
  AI_CLIENT_TOOL_PORT_VERSION,
  AI_CLIENT_TOOL_RESOURCE_TYPES,
  AI_CLIENT_TOOL_SOURCE_POLICIES,
  AI_CLIENT_TOOL_ROUTING_STAGES,
  AI_CLIENT_TOOL_DATA_ACCESS_MODES,
  AI_CLIENT_TOOL_RESULT_DELIVERIES,
  AI_CLIENT_TOOL_OUTPUT_AUDIENCES,
  defineAiClientToolRouting,
  validateAiClientToolRoutingMetadata,
  validateAiClientToolEffectMetadata,
  validateAiClientToolResultBindings,
  validateAiClientToolRoutingCatalog,
  resolveAiClientToolCanonicalEffect,
  toAiClientToolSessionDefinition,
  toAiClientToolSessionDefinitions,
} from './clientToolRouting';
export {
  AI_CLIENT_TOOL_CONTRACT_VERSION,
  AI_CLIENT_TOOL_CONTRACT_META_KEY,
  AI_CLIENT_TOOL_OUTPUT_KINDS,
  defineAiClientToolContract,
  createAiClientToolContractOutputBinding,
  withAiClientToolContractEvidence,
  isAiClientToolContractMetadata,
} from './clientToolContract';
export type {
  AiClientToolOutputKind,
  AiClientToolOutputContract,
  AiClientToolLookupOutput,
  AiClientToolRecordSetOutput,
  AiClientToolAggregateSeriesOutput,
  AiClientToolScalarMetricOutput,
  AiClientToolStateEventsOutput,
  AiClientToolArtifactOutput,
  AiClientToolContractDefinition,
  AiClientToolContractMetadata,
  AiClientToolContractFragment,
  AiClientToolContractOutputState,
  AiClientToolContractEvidenceOptions,
} from './clientToolContract';
export {
  AI_CLIENT_TOOL_CATALOG_REPORT_VERSION,
  AI_CLIENT_TOOL_CATALOG_SNAPSHOT_VERSION,
  createAiClientToolCatalogSnapshot,
  createAiClientToolCatalogReport,
} from './clientToolCatalog';
export type {
  AiClientToolCatalogAuthoringStatus,
  AiClientToolCatalogContractStatus,
  AiClientToolCatalogToolReport,
  AiClientToolCatalogReport,
  AiClientToolCatalogSnapshot,
  AiClientToolCatalogOptions,
} from './clientToolCatalog';
export {
  AI_CLIENT_TOOL_EVIDENCE_CONTRACT,
  createAiClientToolFailureResult,
  normalizeAiClientToolOrdering,
  resolveAiClientToolResultState,
  withAiClientToolEvidence,
} from './clientToolResult';
export {
  cleanupPartialFile,
  isAcceptedFileWrite,
  createAiClientToolArrayRecordSource,
  createAiClientToolRecordStream,
  createAiClientToolResultPath,
} from './clientToolResultDelivery';
export type {
  AiClientToolRecordConsumerContext,
  AiClientToolRecordDeliveryData,
  AiClientToolRecordDeliveryLimits,
  AiClientToolRecordLimitReason,
  AiClientToolRecordSource,
  AiClientToolRecordStream,
  AiClientToolRecordStreamOptions,
  AiClientToolResultOutputDefinition,
} from './clientToolResultDelivery';
export type {
  AiClientToolArtifactReference,
  AiClientToolAbsenceAuthority,
  AiClientToolClaim,
  AiClientToolEvidence,
  AiClientToolEvidenceOptions,
  AiClientToolExecutionStatus,
  AiClientToolMetricDescriptor,
  AiClientToolOrdering,
  AiClientToolOrderingDirection,
  AiClientToolOrderingKey,
  AiClientToolFailureDisposition,
  AiClientToolRecoveryAction,
  AiClientToolFieldSemanticRole,
  AiClientToolFailureOptions,
  AiClientToolOutputBinding,
  AiClientToolOutputField,
  AiClientToolRepair,
  AiClientToolResultCompleteness,
  AiClientToolResultState,
} from './clientToolResult';
export {
  CLIENT_TOOL_DEFINITION_META_KEY,
  CLIENT_TOOL_DEFINITION_VERSION,
  clientToolOutput,
  clientToolResult,
  defineClientToolAnalyticalProducer,
  defineClientToolBoundedAnalyticalProducer,
  defineClientTool,
  isCompiledClientToolDefinition,
} from './clientToolDefinition';
export type {
  ClientToolActivation,
  ClientToolAnalyticalAuthoring,
  ClientToolAnalyticalCoverage,
  ClientToolAnalyticalMeasure,
  ClientToolAnalyticalOrdering,
  ClientToolAnalyticalProducerDefinition,
  ClientToolArtifactOutput,
  ClientToolBoundedAnalyticalProducerDefinition,
  ClientToolConfirmation,
  ClientToolConsumedResource,
  ClientToolDefinition,
  ClientToolDescription,
  ClientToolDetailOutput,
  ClientToolEffect,
  ClientToolEffectKind,
  ClientToolExecutionResult,
  ClientToolExternalActionEffect,
  ClientToolIdempotency,
  ClientToolInput,
  ClientToolInputAlternative,
  ClientToolInputCondition,
  ClientToolLookupOutput,
  ClientToolOutput,
  ClientToolOwner,
  ClientToolPresentation,
  ClientToolPreparedConfirmation,
  ClientToolPreparedExecution,
  ClientToolPreparationResult,
  ClientToolReadEffect,
  ClientToolRecordSetOutput,
  ClientToolAggregateSeriesOutput,
  ClientToolStateChangeOutput,
  ClientToolSuccessOptions,
  ClientToolPartialOptions,
  ClientToolValueType,
  ClientToolWriteEffect,
  CompiledClientToolMetadata,
} from './clientToolDefinition';

export interface AiClientToolValueType {
  type: string;
  [key: string]: any;
}

/** Canonical root JSON Schema constraints merged with the generated client-tool input properties. */
export type { AiClientToolParameterSchema } from './clientToolParameterSchema';

export interface AiClientToolInput {
  id: string;
  name?: string;
  description?: string;
  required?: boolean;
  /** Provider-neutral default; the session boundary projects it into tool schema metadata. */
  defaultValue?: unknown;
  valueType?: string | AiClientToolValueType;
  [key: string]: any;
}

export interface AiClientToolUserInputResolution {
  version: 'user-input-resolution/v1';
  interactionId?: string;
  requirementFingerprint?: string;
  optionId?: string;
  optionTitle?: string;
  toolCallId: string;
  /** Server binding to this one execution; values must not affect a later model invocation. */
  executionToolCallId?: string;
  values?: Record<string, unknown>;
}

export interface AiClientToolExecutionContext {
  responseId?: string;
  logicalToolCallId?: string;
  turnSeq?: number;
  /** Server clock at the start of this turn, in epoch milliseconds. */
  turnStartedAt?: number;
  /** BCP 47 locale for this answer, independent of the page locale. */
  locale?: string;
  userMessage?: string;
  userInputResolution?: AiClientToolUserInputResolution;
}

export interface AiClientToolCall {
  id: string;
  toolName: string;
  arguments?: Record<string, any>;
  executionContext?: AiClientToolExecutionContext;
  /** Session-scoped browser facts supplied by the conversation host, never model arguments. */
  environment?: AgentConversationClientToolEnvironment;
  sessionFiles?: AiClientToolSessionFileApi;
  /** Installed renderer contracts for generic post-execution delivery; they never select a producer. */
  presentationCapabilities?: readonly GeneralAgentMarkdownPresentationCapability[];
  /** Aborted when the conversation turn, socket, or client-tool request is cancelled. */
  signal?: AbortSignal;
  /** Real page-tool lifecycle progress. This is presentation-only and is never model input. */
  reportProgress?: (progress: AiClientToolProgress) => void;
  requestInput?: (request: AiClientToolInputRequest) => Promise<AiClientToolInputResponse>;
  requestConfirmation?: (
    request: AiClientToolConfirmationRequest,
  ) => Promise<AiClientToolConfirmationResponse | void> | AiClientToolConfirmationResponse | void;
  raw?: Record<string, any>;
}

export interface AiClientToolProgress {
  version: 'client-tool-progress/v1';
  stepId: string;
  status: 'pending' | 'running' | 'completed' | 'blocked' | 'failed';
  label: string;
  completed: number;
  total: number;
  targets?: string[];
  elapsedMs?: number;
}

/** Read-only choice within the current client call; it never grants effect approval. */
export interface AiClientToolInputRequest {
  question: string;
  options: readonly { id: string; title: string; description?: string; parentId?: string }[];
  cancelText: string;
  /** Local name lookup only; the owning tool resolves text through its authorized directory. */
  search?: { placeholder: string; submitText: string };
  /** Local registered tool code may request the existing business scope tree; never a model component name. */
  editor?: 'scope-tree' | 'navigation';
}

export interface AiClientToolInputResponse {
  optionId?: string;
  /** Mutually exclusive with optionId; never a resource identifier or edited tool arguments. */
  searchText?: string;
}

export interface AiClientToolConfirmationRequest {
  /** Live form slot. Never serialize this on a message or send it to the model. */
  confirmationTarget?: HTMLElement;
  id: string;
  toolId: string;
  toolName: string;
  title: string;
  content: string;
  okText: string;
  cancelText: string;
  arguments: Record<string, any>;
  /** Prepared arguments are validated facts and must not be edited after the confirmation is rendered. */
  allowArgumentEdits?: boolean;
}

export interface AiClientToolConfirmationResponse {
  approved?: boolean;
  optionId?: string;
  arguments?: Record<string, any>;
}

export interface AiClientToolConfirmOptions<TContext = Record<string, any>> {
  title?: string | ((args: Record<string, any>, context: TContext, call: AiClientToolCall) => string);
  content?: string | ((args: Record<string, any>, context: TContext, call: AiClientToolCall) => string);
  okText?: string;
  cancelText?: string;
  localConfirmation?: boolean;
  /** Require a positive decision, including for hosts with legacy void confirmation handlers. */
  requireExplicitApproval?: boolean;
  risk?: AiClientToolRisk;
  when?: (args: Record<string, any>, context: TContext, call: AiClientToolCall) => boolean;
}

export interface AiClientToolPreparedConfirmation {
  confirmationTarget?: () => HTMLElement | undefined;
  title?: string;
  content?: string;
}

/** Result of the validation phase that runs before a side-effect confirmation is requested. */
export interface AiClientToolPreparedCall {
  arguments: Record<string, any>;
  confirmation?: AiClientToolPreparedConfirmation;
  /** For an already completed action or an explicit click on its exact navigation target. */
  skipConfirmation?: boolean;
  /** Releases owner-side prepared state when execution never starts. */
  cancel?: () => Promise<void> | void;
}

export type AiClientToolPreparationResult =
  | AiClientToolPreparedCall
  | ReturnType<typeof createAiClientToolFailureResult>;

export interface AiClientToolRisk {
  needsApproval?: boolean;
  readOnly?: boolean;
  parallelSafe?: boolean;
  deleteThreshold?: number;
  [key: string]: any;
}

/**
 * Declares how a client tool reads business data so the conversation layer can
 * plan bounded queries without inferring semantics from tool names.
 *
 * - `aggregate`: server-side counts, trends, distributions, rankings, or summaries.
 * - `records`: bounded record lists or result pages used as evidence or samples.
 * - `detail`: one known object's detail or a navigation action targeting it.
 * - `discovery`: available capabilities, scenes, labels, or other query vocabulary.
 */
export type AiClientToolDataAccessMode = AiClientToolRoutingDataAccessMode;

/** Declares whether a client tool returns inline data or materializes it in the session container. */
export type AiClientToolResultDelivery = AiClientToolRoutingResultDelivery;

/** Minimal session-file contract used by page-level tools without exposing session credentials. */
export interface AiClientToolSessionFileApi {
  capabilities?: () => Record<string, any>;
  toUri: (path: string) => string;
  /** Bounded reads use the conversation host's existing session-scoped transport. */
  readText?: AgentConversationSessionFileApi['readText'];
  upload: (
    path: string,
    body: ArrayBuffer | Blob | string,
    options?: { append?: boolean; charset?: string; maxBytes?: number; signal?: AbortSignal },
  ) => Promise<{ path?: string; uri?: string; size?: number; mimeType?: string; ok?: boolean }>;
  remove: (
    path: string,
    options?: { recursive?: boolean; ignoreMissing?: boolean },
  ) => Promise<{
    ok?: boolean;
    path?: string;
    uri?: string;
    recursive?: boolean;
    ignoreMissing?: boolean;
  }>;
}

/** Browser-runtime metadata. It must never be inferred into model-facing routing semantics. */
export interface AiClientToolMetadata {
  /** Browser-only revocation of this published contract/binding; never a server field. */
  executionSignal?: AbortSignal;
  /** Compiler provenance pairs adapted handlers with the original authored functions. */
  executionHandlers?: readonly unknown[];
  ownerModule?: string;
  capabilityGroup?: string;
  /** Local execution/delivery classification; model routing must declare its own routing contract. */
  dataAccessMode?: AiClientToolDataAccessMode;
  /** Explicit result-delivery semantics; file-backed tools must not expose model-driven paging. */
  resultDelivery?: AiClientToolResultDelivery;
  /** Stable model-facing output shape used for progressive step selection. */
  outputShape?: string | string[];
  /** Relative execution cost; it never changes permission or confirmation policy. */
  cost?: AiClientToolRoutingCost;
  /** Generic preconditions that should already be available before selection. */
  prerequisites?: string[];
  /** Exact inline result paths backing routing.produces; browser-only and never serialized to the server. */
  resultBindings?: AiClientToolResultBindingDefinition[];
  [key: string]: any;
}

export interface AiClientToolDefinition<TContext = Record<string, any>> {
  /** Stable registration owner for contributions that rebuild wrappers. Replace it on rebinding. */
  executionBinding?: object | symbol;
  /** Local presentation capability only; never serialized into a model/server tool declaration. */
  resolveInputEditor?: () => Component | undefined;
  id: string;
  name?: string;
  displayName?: string;
  title?: string;
  label?: string;
  progressText?: string;
  progressDescription?: string;
  description?: string;
  help?: string | ((tool: AiClientToolDefinition<TContext>) => string);
  inputs?: AiClientToolInput[];
  /** Root constraints that cannot be represented by independent JetLinks input metadata. */
  parameterSchema?: AiClientToolParameterSchema;
  output?: AiClientToolValueType | Record<string, any>;
  confirm?: boolean | AiClientToolConfirmOptions<TContext>;
  annotations?: Record<string, any>;
  risk?: AiClientToolRisk;
  routing?: AiClientToolRoutingMetadata;
  expands?: Record<string, any>;
  _meta?: AiClientToolMetadata;
  prepare?: (
    args: Record<string, any>,
    context: TContext,
    call: AiClientToolCall,
  ) => Promise<AiClientToolPreparationResult> | AiClientToolPreparationResult;
  execute: (
    args: Record<string, any>,
    context: TContext,
    call: AiClientToolCall,
  ) => Promise<any> | any;
  [key: string]: any;
}

export const AI_CLIENT_TOOL_FACTORY_KIND = 'ai-client-tool-factory/v1' as const;

/** Lazy authoring contribution materialized once into the request-local runtime snapshot. */
export interface AiClientToolFactory<TContext = Record<string, any>> {
  kind: typeof AI_CLIENT_TOOL_FACTORY_KIND;
  id: string;
  build: () => AiClientToolDefinition<TContext>;
  executionBinding?: object | symbol;
}

export type AiClientToolSource<TContext = Record<string, any>> =
  | AiClientToolDefinition<TContext>
  | AiClientToolFactory<TContext>;

export const defineAiClientToolFactory = <TContext = Record<string, any>>(
  id: string,
  build: () => AiClientToolDefinition<TContext>,
): AiClientToolFactory<TContext> => ({
  kind: AI_CLIENT_TOOL_FACTORY_KIND,
  id: String(id || '').trim(),
  build,
});

export const isAiClientToolFactory = <TContext>(
  source: AiClientToolSource<TContext>,
): source is AiClientToolFactory<TContext> => (
  source?.kind === AI_CLIENT_TOOL_FACTORY_KIND && typeof source.build === 'function'
);

export type AiClientToolConfirmRuleMatcher<TTool> =
  | string
  | string[]
  | ((tool: TTool, type: string) => boolean);

export type AiClientToolConfirmRuleText<TContext, TTool> =
  | string
  | ((args: Record<string, any>, context: TContext, call: AiClientToolCall, tool: TTool) => string);

export interface AiClientToolConfirmRule<TTool, TContext = Record<string, any>> {
  match?: AiClientToolConfirmRuleMatcher<TTool>;
  title?: AiClientToolConfirmRuleText<TContext, TTool>;
  content?: AiClientToolConfirmRuleText<TContext, TTool>;
  okText?: string;
  cancelText?: string;
  localConfirmation?: boolean;
  risk?: AiClientToolRisk;
  when?: (args: Record<string, any>, context: TContext, call: AiClientToolCall, tool: TTool) => boolean;
}

export interface AiClientToolConfirmResolverOptions<TTool, TContext = Record<string, any>> {
  shouldConfirm?: (tool: TTool) => boolean;
  getType?: (tool: TTool) => string | undefined;
  getId?: (tool: TTool) => string | undefined;
  rules?: AiClientToolConfirmRule<TTool, TContext>[];
  defaultRule?: AiClientToolConfirmRule<TTool, TContext> | false;
}

export interface AiClientToolResultGuardOptions {
  enabled?: boolean;
  maxJsonLength?: number;
  maxStringLength?: number;
  maxArrayLength?: number;
  maxObjectKeys?: number;
  maxDepth?: number;
}

export interface AiClientToolRuntimeOptions<TContext = Record<string, any>> {
  toolsName?: string;
  toolsDescription?: string;
  registeredToolScopes?: string | string[];
  extraTools?: AiClientToolSource<TContext>[] | (() => AiClientToolSource<TContext>[]);
  includeHelpTool?: boolean;
  helpToolId?: string;
  getContext?: () => TContext;
  resultGuard?: AiClientToolResultGuardOptions | false;
  riskDefaults?: AiClientToolRisk;
}

export interface AiClientToolRuntime {
  readonly clientTools: Array<Record<string, any>>;
  readonly clientToolsVersion: number;
  clientToolsName: string;
  clientToolsDescription: string;
  handleClientToolCall: (call: AiClientToolCall) => Promise<any>;
  getToolHelp: (toolName: string) => string;
  getAllToolHelp: () => string;
  /** Publishes contract and binding changes immediately; retained bindings keep their lifetime. */
  refreshClientTools: () => void;
  subscribeClientTools: (listener: (version: number) => void) => () => void;
  dispose: () => void;
}

const DEFAULT_HELP_TOOL_ID = 'client_tool_help';
/**
 * Keeps factual answers and their visual encodings on one model-facing evidence chain.
 * The same text is reused by the Home Agent prompt, runtime description, and on-demand help.
 */
export const AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT = [
  'EVIDENCE-NARRATIVE-v1:',
  '1. Trace every factual claim to an explicit tool-result field or a stated calculation over those fields. Keep observed facts, derived calculations, and explanatory inferences distinct; label inferences as hypotheses and state when evidence is insufficient.',
  '2. Do not extend observations beyond their support. requestedRange is the user-requested interval, effectiveRange is the subset actually evaluated, and observedRange is only the minimum-to-maximum span of returned observations. coverage.exhausted=true means the producer exhausted the effectiveRange; it does not prove continuous observations, values for missing points, or behavior outside the observedRange. Sparse points alone do not establish continuity, acceleration, or a whole-interval trend.',
  '3. Equality or correlation does not establish uniqueness, exclusivity, or causation. Preserve the producer-declared meaning of every measure: a difference, ratio, aggregate, or other derived value must not be renamed as a different business concept unless the tool explicitly defines that meaning.',
  '4. Reuse delivered charts. For another chart, reference the admitted source; never transcribe or estimate measured points. Keep chart titles, legends, series, styles and prose on the same actual fields, scope and calculations. Bucket averages need weights for a raw-sample average; their maximum is not a raw-sample peak. Request required measures together when supported.',
].join('\n');

const DEFAULT_RESULT_GUARD: Required<AiClientToolResultGuardOptions> = {
  enabled: true,
  maxJsonLength: 96 * 1024,
  maxStringLength: 4096,
  maxArrayLength: 40,
  maxObjectKeys: 80,
  maxDepth: 6,
};

/** Appends the shared evidence discipline without letting custom runtime copy replace it. */
const withEvidenceNarrativeContract = (value: unknown) => [
  String(value || '').trim(),
  AI_CLIENT_TOOL_EVIDENCE_NARRATIVE_CONTRACT,
].filter(Boolean).join('\n\n');

const normalizeValueType = (valueType?: string | AiClientToolValueType) => {
  if (!valueType) {
    return { type: 'string' };
  }
  return typeof valueType === 'string' ? { type: valueType } : valueType;
};

const normalizeInput = (input: AiClientToolInput) => ({
  ...input,
  name: input.name || input.id,
  valueType: normalizeValueType(input.valueType),
});

const RISK_KEYS = ['needsApproval', 'readOnly', 'parallelSafe', 'deleteThreshold'] as const;

const isRecord = (value: unknown): value is Record<string, any> => (
  !!value && typeof value === 'object' && !Array.isArray(value)
);

const pickRisk = (risk?: AiClientToolRisk): Record<string, any> => {
  if (!isRecord(risk)) {
    return {};
  }
  const result: Record<string, any> = {};
  RISK_KEYS.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(risk, key)) {
      result[key] = risk[key];
    }
  });
  return result;
};

const pickConfirmRisk = <TContext>(confirm?: AiClientToolDefinition<TContext>['confirm']) => (
  confirm && confirm !== true && isRecord(confirm.risk)
    ? pickRisk(confirm.risk)
    : {}
);

const riskFromAnnotations = (annotations?: Record<string, any>) => {
  const result: Record<string, any> = {};
  if (annotations?.destructiveHint === true || annotations?.readOnlyHint === false) {
    result.readOnly = false;
    result.parallelSafe = false;
  }
  if (annotations?.destructiveHint === true) {
    result.needsApproval = true;
  }
  if (annotations?.readOnlyHint === true) {
    result.readOnly = true;
    result.parallelSafe = true;
    result.needsApproval = false;
  }
  return result;
};

const resolveToolExpands = <TContext>(
  tool: AiClientToolDefinition<TContext>,
  options: AiClientToolRuntimeOptions<TContext>,
) => {
  const explicitExpands = mergeAiClientToolParameterSchema(
    tool.id,
    tool.parameterSchema,
    tool.expands,
  );
  const routing = normalizeAiClientToolRoutingMetadata(tool);
  const canonicalEffect = resolveAiClientToolCanonicalEffect(tool);
  const toolRisk = pickRisk(tool.risk);
  const clientConfirmation = !!tool.confirm;
  const confirmationRisk = clientConfirmation ? { needsApproval: false, parallelSafe: false } : {};
  const resolved: Record<string, any> = {
    ...pickRisk(options.riskDefaults),
    ...riskFromAnnotations(tool.annotations),
    ...confirmationRisk,
    ...pickConfirmRisk(tool.confirm),
    ...toolRisk,
    ...explicitExpands,
    ...(canonicalEffect
      ? { [AI_CLIENT_TOOL_EFFECT_EXPAND_KEY]: canonicalEffect }
      : {}),
    ...(routing ? { [AI_CLIENT_TOOL_ROUTING_EXPAND_KEY]: routing } : {}),
  };

  // Client tools are confirmed by the shared frontend component. The backend sees them as
  // non-HITL tools so it never renders a generic confirmation without page context.
  if (clientConfirmation) {
    resolved.needsApproval = false;
    resolved.parallelSafe = false;
  } else if (tool.annotations?.destructiveHint === true
    || resolved.readOnly === false
    || resolved.needsApproval === true) {
    resolved.parallelSafe = false;
  }

  return Object.keys(resolved).length ? resolved : undefined;
};

const normalizeTool = <TContext>(
  tool: AiClientToolDefinition<TContext>,
  options: AiClientToolRuntimeOptions<TContext>,
) => {
  const expands = resolveToolExpands(tool, options);
  return {
    id: tool.id,
    ...(typeof tool.resolveInputEditor === 'function' ? { resolveInputEditor: tool.resolveInputEditor } : {}),
    // The session tool identity must not change with locale or display copy.
    name: tool.id,
    ...(tool.displayName ? { displayName: tool.displayName } : {}),
    ...(tool.title ? { title: tool.title } : {}),
    ...(tool.label ? { label: tool.label } : {}),
    ...(tool.progressText ? { progressText: tool.progressText } : {}),
    ...(tool.progressDescription ? { progressDescription: tool.progressDescription } : {}),
    description: tool.description,
    inputs: (tool.inputs || []).map(normalizeInput),
    output: tool.output || { type: 'object' },
    ...(tool.annotations ? { annotations: tool.annotations } : {}),
    ...(expands ? { expands } : {}),
    ...(tool._meta ? { _meta: tool._meta } : {}),
  };
};

const createToolHelp = <TContext>(tool: AiClientToolDefinition<TContext>) => {
  if (typeof tool.help === 'function') {
    return withEvidenceNarrativeContract(tool.help(tool));
  }
  if (typeof tool.help === 'string' && tool.help.trim()) {
    return withEvidenceNarrativeContract(tool.help);
  }

  const lines = [
    `## ${tool.name || tool.id}`,
    '',
    tool.description || '',
  ].filter(Boolean);

  const inputs = tool.inputs || [];
  if (inputs.length) {
    lines.push('', `### ${i18n.global.t('components.AiChat.toolHelp.parameters')}`);
    inputs.forEach((input) => {
      const required = input.required ? i18n.global.t('components.AiChat.toolHelp.requiredSuffix') : '';
      const valueType = normalizeValueType(input.valueType);
      const typeLabel = i18n.global.t('components.AiChat.toolHelp.inputType', [valueType.type, required]);
      lines.push(`- ${input.id}: ${input.description || input.name || ''}${typeLabel}`);
    });
  }

  return withEvidenceNarrativeContract(lines.join('\n'));
};

const HELP_CATALOG_PAGE_LIMIT = 12;
const HELP_CATALOG_TEXT_LIMIT = 4096;
const HELP_TOOL_PAGE_DEFAULT_LIMIT = 2048;
const HELP_TOOL_PAGE_MAX_LIMIT = 4096;
const HELP_CATALOG_ITEM_DESCRIPTION_LIMIT = 240;

const normalizePageOffset = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const normalizePageLimit = (value: unknown, fallback: number, maximum: number) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return Math.min(Math.floor(parsed), maximum);
};

const normalizeHelpQuery = (value: unknown) => String(value || '').trim();

const createHelpCatalogPage = <TContext>(
  sourceTools: AiClientToolDefinition<TContext>[],
  args: Record<string, any> = {},
) => {
  const query = normalizeHelpQuery(args.query);
  const normalizedQuery = query.toLowerCase();
  const candidates = sourceTools.filter((tool) => {
    if (!normalizedQuery) return true;
    return [tool.id, tool.name, tool.displayName, tool.description]
      .some(value => String(value || '').toLowerCase().includes(normalizedQuery));
  });
  const requestedOffset = normalizePageOffset(args.offset);
  const offset = Math.min(requestedOffset, candidates.length);
  const limit = normalizePageLimit(args.limit, HELP_CATALOG_PAGE_LIMIT, HELP_CATALOG_PAGE_LIMIT);
  const items = candidates.slice(offset, offset + limit).map(tool => ({
    toolName: tool.id,
    description: String(tool.description || tool.displayName || tool.name || tool.id)
      .trim()
      .slice(0, HELP_CATALOG_ITEM_DESCRIPTION_LIMIT),
  }));
  const nextOffset = offset + items.length;
  const complete = nextOffset >= candidates.length;
  const help = items
    .map(item => `- ${item.toolName}: ${item.description}`)
    .join('\n')
    .slice(0, HELP_CATALOG_TEXT_LIMIT);

  return {
    mode: 'catalog',
    ...(query ? { query } : {}),
    offset,
    limit,
    totalCount: candidates.length,
    items,
    help,
    complete,
    truncated: !complete,
    ...(!complete ? { nextOffset } : {}),
  };
};

const selectHelpSection = (help: string, section: string) => {
  if (!section) return help;
  const expected = section.toLowerCase();
  const lines = help.split('\n');
  let start = -1;
  let level = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(lines[index]);
    if (match && match[2].trim().toLowerCase() === expected) {
      start = index;
      level = match[1].length;
      break;
    }
  }
  if (start < 0) return '';
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const match = /^(#{1,6})\s+/.exec(lines[index]);
    if (match && match[1].length <= level) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join('\n').trim();
};

const filterHelpByQuery = (help: string, query: string) => {
  if (!query) return help;
  const normalizedQuery = query.toLowerCase();
  return help
    .split('\n')
    .filter(line => line.toLowerCase().includes(normalizedQuery))
    .join('\n');
};

const createSingleToolHelpPage = <TContext>(
  toolName: string,
  sourceMap: Map<string, AiClientToolDefinition<TContext>>,
  args: Record<string, any> = {},
) => {
  const section = normalizeHelpQuery(args.section);
  const query = normalizeHelpQuery(args.query);
  const tool = sourceMap.get(toolName);
  const sourceHelp = tool
    ? filterHelpByQuery(selectHelpSection(createToolHelp(tool), section), query)
    : i18n.global.t('components.AiChat.toolHelp.notFound', [toolName]);
  const requestedOffset = normalizePageOffset(args.offset);
  const offset = Math.min(requestedOffset, sourceHelp.length);
  const limit = normalizePageLimit(
    args.limit,
    HELP_TOOL_PAGE_DEFAULT_LIMIT,
    HELP_TOOL_PAGE_MAX_LIMIT,
  );
  const help = sourceHelp.slice(offset, offset + limit);
  const nextOffset = offset + help.length;
  const complete = nextOffset >= sourceHelp.length;

  return {
    mode: 'tool',
    toolName,
    ...(section ? { section } : {}),
    ...(query ? { query } : {}),
    offset,
    limit,
    totalLength: sourceHelp.length,
    help,
    complete,
    truncated: !complete,
    ...(!complete ? { nextOffset } : {}),
  };
};

export const defineAiClientTools = <
  TContext = Record<string, any>,
  TTool extends AiClientToolSource<TContext> = AiClientToolSource<TContext>,
>(tools: TTool[]) => tools;

/** Builds browser-only binding metadata from owning-tool JSON paths without inferring result fields at runtime. */
export type AiClientToolResultBindingMetadata = Omit<
  AiClientToolResultBindingDefinition,
  'name' | 'path' | 'shape'
>;

/** Canonical producer ports own binding identity; this helper only joins their types to owning-tool result paths. */
export const defineAiClientToolResultBindings = (
  routing: AiClientToolRoutingMetadata,
  paths: Readonly<Record<string, string>>,
  metadata: Readonly<Record<string, AiClientToolResultBindingMetadata>> = {},
): AiClientToolResultBindingDefinition[] => {
  const produces = routing.produces || [];
  const shapes = routing.outputShapes || [];
  const producerPorts = new Map((routing.producerPorts || []).map(port => [port.name, port]));
  return produces.flatMap((name, index) => {
    const path = String(paths[name] || '').trim();
    const producerPort = producerPorts.get(name);
    const shape = String(
      producerPort ? producerPort.shape : (shapes.length === 1 ? shapes[0] : shapes[index] || ''),
    ).trim();
    if (!path || !shape) return [];
    if (!producerPort) return [{ name, path, shape, ...(metadata[name] || {}) }];
    const additionalMetadata: Partial<AiClientToolResultBindingDefinition> = { ...(metadata[name] || {}) };
    delete additionalMetadata.name;
    delete additionalMetadata.type;
    delete additionalMetadata.path;
    delete additionalMetadata.shape;
    delete additionalMetadata.mediaType;
    delete additionalMetadata.audience;
    return [{
      ...additionalMetadata,
      name,
      type: producerPort.type,
      path,
      shape: producerPort.shape,
      mediaType: producerPort.mediaType,
      ...(producerPort.audience ? { audience: producerPort.audience } : {}),
    }];
  });
};

const normalizeConfirmRuleText = <TTool, TContext>(
  value: AiClientToolConfirmRuleText<TContext, TTool> | undefined,
  tool: TTool,
) => {
  if (typeof value !== 'function') {
    return value;
  }
  return (
    args: Record<string, any>,
    context: TContext,
    call: AiClientToolCall,
  ) => value(args, context, call, tool);
};

const normalizeConfirmRuleWhen = <TTool, TContext>(
  value: AiClientToolConfirmRule<TTool, TContext>['when'],
  tool: TTool,
) => {
  if (!value) {
    return undefined;
  }
  return (
    args: Record<string, any>,
    context: TContext,
    call: AiClientToolCall,
  ) => value(args, context, call, tool);
};

const confirmRuleToOptions = <TTool, TContext>(
  rule: AiClientToolConfirmRule<TTool, TContext>,
  tool: TTool,
): AiClientToolConfirmOptions<TContext> => ({
  title: normalizeConfirmRuleText(rule.title, tool),
  content: normalizeConfirmRuleText(rule.content, tool),
  okText: rule.okText,
  cancelText: rule.cancelText,
  localConfirmation: rule.localConfirmation,
  risk: rule.risk,
  when: normalizeConfirmRuleWhen(rule.when, tool),
});

const matchConfirmRule = <TTool, TContext>(
  rule: AiClientToolConfirmRule<TTool, TContext>,
  tool: TTool,
  type: string,
  id: string,
) => {
  const matcher = rule.match;
  if (!matcher) {
    return true;
  }
  if (typeof matcher === 'function') {
    return matcher(tool, type);
  }
  const candidates = Array.isArray(matcher) ? matcher : [matcher];
  return candidates.some((candidate) => candidate === type || candidate === id);
};

/**
 * Creates a reusable mapper from page-level tool metadata to AiChat confirmation options.
 *
 * Business modules keep their action labels and argument formatting in local rule config, while
 * AiChat owns the shared confirmation contract, risk metadata and local-confirmation switch.
 */
export const createAiClientToolConfirmResolver = <
  TTool extends Record<string, any>,
  TContext = Record<string, any>,
>(
  options: AiClientToolConfirmResolverOptions<TTool, TContext>,
) => (tool: TTool): AiClientToolConfirmOptions<TContext> | false => {
  if (options.shouldConfirm && !options.shouldConfirm(tool)) {
    return false;
  }

  const id = String(options.getId?.(tool) || tool.id || tool.name || '').trim();
  const type = String(options.getType?.(tool) || id).trim();
  const rules = options.rules || [];
  const matched = rules.find((rule) => matchConfirmRule(rule, tool, type, id));
  if (matched) {
    return confirmRuleToOptions(matched, tool);
  }
  if (options.defaultRule === false || !options.defaultRule) {
    return false;
  }
  return confirmRuleToOptions(options.defaultRule, tool);
};

const mergeToolDefinitions = <TContext = Record<string, any>>(
  tools: AiClientToolDefinition<TContext>[],
) => {
  const result: AiClientToolDefinition<TContext>[] = [];
  const indexMap = new Map<string, number>();
  tools.forEach((tool) => {
    if (!tool?.id) {
      return;
    }
    const index = indexMap.get(tool.id);
    if (index === undefined) {
      indexMap.set(tool.id, result.length);
      result.push(tool);
    } else {
      throw new Error(`Duplicate client tool id: ${tool.id}`);
    }
  });
  return result;
};

const safeJsonStringify = (value: unknown) => {
  const seen = new WeakSet<object>();
  try {
    const json = JSON.stringify(value, (_key, item) => {
      if (item instanceof Error) {
        return {
          name: item.name,
          message: item.message,
          stack: item.stack,
        };
      }
      if (typeof item === 'bigint') {
        return String(item);
      }
      if (typeof item === 'function') {
        return '[function]';
      }
      if (item && typeof item === 'object') {
        if (seen.has(item)) {
          return '[circular]';
        }
        seen.add(item);
      }
      return item;
    });
    return typeof json === 'string' ? json : String(json);
  } catch (error) {
    return JSON.stringify({
      unserializable: true,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

const normalizeResultGuardOptions = (
  options?: AiClientToolResultGuardOptions | false,
): Required<AiClientToolResultGuardOptions> | false => {
  if (options === false || options?.enabled === false) {
    return false;
  }
  return {
    ...DEFAULT_RESULT_GUARD,
    ...options,
    enabled: true,
  };
};

const createClientToolConfirmationRejectedResult = (
  toolName: string,
  response?: AiClientToolConfirmationResponse,
) => ({
  ...createAiClientToolFailureResult({
    code: 'client_tool.user_rejected',
    message: String(i18n.global.t('components.AiChat.confirm.rejected')),
    failureDisposition: 'permission/user',
    recoveryAction: 'terminal',
    retryable: false,
  }),
  ok: false,
  toolName,
  status: 'rejected',
  rejected: true,
  cancelledByUser: true,
  reason: 'user_rejected_confirmation',
  optionId: response?.optionId,
});

const CLIENT_TOOL_FAILURE_DISPOSITIONS = new Set<AiClientToolFailureDisposition>([
  'request', 'tool', 'dependency', 'permission/user',
]);
const CLIENT_TOOL_RECOVERY_ACTIONS = new Set<AiClientToolRecoveryAction>([
  'retry', 'repair', 'clarify', 'terminal',
]);

const failureRecord = (value: unknown) => (
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, any>
    : {}
);

export const isAiClientToolCancellationError = (error: unknown) => {
  const source = failureRecord(error);
  const code = String(source.code || source.name || '').trim().toLowerCase();
  return code === 'aborterror'
    || code === 'client_tool_aborted'
    || code === 'err_canceled'
    || code === 'err_cancelled';
};

const normalizeClientToolExecutionError = (
  error: any,
  toolName: string,
  executionStarted: boolean,
) => {
  if (error?.code === 'CLIENT_TOOL_CONFIRM_CANCELLED') {
    return createClientToolConfirmationRejectedResult(toolName);
  }
  const responseData = failureRecord(error?.response?.data);
  const status = Number(error?.status || error?.response?.status);
  const code = String(error?.code || responseData.code || 'client_tool.execution_failed');
  const message = String(error?.message || responseData.message || error);
  const permissionFailure = status === 401 || status === 403;
  const repairableRequest = status === 400 || status === 409 || status === 422;
  const retryableDependency = status === 408 || status === 429 || status >= 500;
  const explicitDisposition = String(
    error?.failureDisposition || responseData.failureDisposition || '',
  ).trim().toLowerCase() as AiClientToolFailureDisposition;
  const explicitRecoveryAction = String(
    error?.recoveryAction || responseData.recoveryAction || '',
  ).trim().toLowerCase() as AiClientToolRecoveryAction;
  const failureDisposition: AiClientToolFailureDisposition = CLIENT_TOOL_FAILURE_DISPOSITIONS.has(explicitDisposition)
    ? explicitDisposition
    : permissionFailure
    ? 'permission/user'
    : repairableRequest
      ? 'request'
      : retryableDependency
        ? 'dependency'
        : 'tool';
  const recoveryAction: AiClientToolRecoveryAction = CLIENT_TOOL_RECOVERY_ACTIONS.has(explicitRecoveryAction)
    ? explicitRecoveryAction
    : permissionFailure
    ? 'terminal'
    : repairableRequest
      ? 'repair'
      : retryableDependency
        ? 'retry'
        : 'terminal';
  const explicitRepair = failureRecord(error?.repair || responseData.repair);
  const repair = explicitRepair.field
    || Array.isArray(explicitRepair.preserveArguments)
    || Number.isFinite(explicitRepair.maxAttempts)
    ? explicitRepair as AiClientToolRepair
    : recoveryAction === 'repair' ? { maxAttempts: 1 } : undefined;
  return {
    ...createAiClientToolFailureResult({
      code,
      message,
      failureDisposition,
      recoveryAction,
      retryable: typeof error?.retryable === 'boolean'
        ? error.retryable
        : typeof responseData.retryable === 'boolean'
          ? responseData.retryable
          : retryableDependency || repairableRequest,
      ...(repair ? { repair } : {}),
      details: {
        ...(isRecord(error?.details) ? error.details : {}),
        name: error?.name,
        ...(Number.isFinite(status) ? { status } : {}),
        type: responseData.errorType || responseData.type,
        ...(isRecord(error?.inputRequest) ? {
          inputRequest: {
            question: error.inputRequest.question,
            status: error.inputRequest.status,
            total: error.inputRequest.total,
            complete: error.inputRequest.complete,
            options: Array.isArray(error.inputRequest.options)
              ? error.inputRequest.options.map((option: any) => ({
                  id: option?.id, title: option?.title, description: option?.description,
                })) : [],
          },
        } : {}),
      },
    }),
    // A failure before tool.execute cannot make the external effect uncertain.
    ...(!executionStarted ? { effectState: 'not-started', externalExecutionStarted: false } : {}),
    ok: false,
    toolName,
  };
};

const resolveToolResultBindings = <TContext>(
  tool: AiClientToolDefinition<TContext>,
): AiClientToolResultBindingDefinition[] => {
  const declared = Array.isArray(tool._meta?.resultBindings)
    ? tool._meta.resultBindings
    : [];
  return declared;
};

const resolveToolResultOutputs = <TContext>(tool: AiClientToolDefinition<TContext>) => {
  const contract = tool._meta?.[AI_CLIENT_TOOL_CONTRACT_META_KEY];
  if (!isAiClientToolContractMetadata(contract)) return undefined;
  return contract.outputs.map(output => ({
    name: output.name,
    type: output.type || 'structured-data',
    shape: output.shape,
    mediaType: output.mediaType || 'application/json',
    audience: output.audience,
    delivery: output.delivery || (output.kind === 'artifact' ? 'file' : 'inline'),
  }));
};

const resolveConfirmText = <TContext>(
  value: AiClientToolConfirmOptions<TContext>['title'] | AiClientToolConfirmOptions<TContext>['content'],
  args: Record<string, any>,
  context: TContext,
  call: AiClientToolCall,
) => (typeof value === 'function' ? value(args, context, call) : value);

const resolveToolDisplayName = <TContext>(tool: AiClientToolDefinition<TContext>) => (
  String(tool.displayName || tool.title || tool.label || tool.name || tool.id || '').trim()
);

const PREPARED_CONFIRMATION_TITLE_LIMIT = 160;
const PREPARED_CONFIRMATION_CONTENT_LIMIT = 1200;

const preparedText = (value: unknown) => String(value || '').trim() || undefined;

const createClientToolPreparationInvalidError = () => {
  const error = new Error('client tool prepare result is invalid');
  (error as any).code = 'CLIENT_TOOL_PREPARE_RESULT_INVALID';
  return error;
};

const normalizeAiClientToolPreparationFailure = (
  value: unknown,
): (Record<string, unknown> & { success: false }) | undefined => {
  if (!isRecord(value) || (value.success !== false && value.ok !== false)) {
    return undefined;
  }
  return {
    ...value,
    success: false,
  };
};

const normalizeAiClientToolPreparedCall = (value: unknown): AiClientToolPreparedCall => {
  if (!isRecord(value) || !isRecord(value.arguments)) {
    throw createClientToolPreparationInvalidError();
  }
  const confirmation = isRecord(value.confirmation)
    ? {
        confirmationTarget: typeof value.confirmation.confirmationTarget === 'function'
          ? value.confirmation.confirmationTarget : undefined,
        title: preparedText(value.confirmation.title),
        content: preparedText(value.confirmation.content),
      }
    : undefined;
  const normalizedConfirmation = confirmation?.title || confirmation?.content
    ? confirmation
    : undefined;
  return {
    arguments: { ...value.arguments },
    ...(normalizedConfirmation ? { confirmation: normalizedConfirmation } : {}),
    ...(value.skipConfirmation === true ? { skipConfirmation: true } : {}),
    ...(typeof value.cancel === 'function' ? { cancel: value.cancel as AiClientToolPreparedCall['cancel'] } : {}),
  };
};

const createClientToolConfirmationHandlerMissingError = () => {
  const error = new Error('client tool confirmation handler unavailable');
  (error as any).code = 'CLIENT_TOOL_CONFIRM_HANDLER_UNAVAILABLE';
  return error;
};

const requestAiClientToolConfirmation = async <TContext>(
  tool: AiClientToolDefinition<TContext>,
  args: Record<string, any>,
  context: TContext,
  call: AiClientToolCall,
  preparedConfirmation?: AiClientToolPreparedConfirmation,
  allowArgumentEdits = true,
): Promise<AiClientToolConfirmationResponse | undefined> => {
  if (!tool.confirm) {
    return undefined;
  }

  const options: AiClientToolConfirmOptions<TContext> = tool.confirm === true ? {} : tool.confirm;
  if (!options.requireExplicitApproval && !preparedConfirmation && options.when && !options.when(args, context, call)) {
    return undefined;
  }
  const title = preparedConfirmation?.title
    || resolveConfirmText(options.title, args, context, call)
    || resolveToolDisplayName(tool);
  const content = preparedConfirmation?.content
    || resolveConfirmText(options.content, args, context, call)
    || '';

  // A prepared action must either show the complete change or return to the page.
  // Its owner has already registered cleanup, including for this refusal.
  if (tool.prepare && (title.length > PREPARED_CONFIRMATION_TITLE_LIMIT || content.length > PREPARED_CONFIRMATION_CONTENT_LIMIT)) {
    throw Object.assign(new Error(i18n.global.t('components.AiChat.confirmationTooLong')), {
      code: 'CLIENT_TOOL_CONFIRMATION_TOO_LONG', recoveryAction: 'terminal',
    });
  }
  if (!call.requestConfirmation) {
    throw createClientToolConfirmationHandlerMissingError();
  }

  const target = preparedConfirmation?.confirmationTarget?.();
  const response = await call.requestConfirmation({
    ...(target?.isConnected ? { confirmationTarget: target } : {}),
    id: call.id,
    toolId: tool.id,
    toolName: tool.name || tool.id,
    title,
    content,
    okText: options.okText || i18n.global.t('verify.confirm'),
    cancelText: options.cancelText || i18n.global.t('verify.cancel'),
    arguments: allowArgumentEdits ? args : cloneDeep(args),
    allowArgumentEdits,
  });

  if (options.requireExplicitApproval || preparedConfirmation) {
    return { approved: response?.approved === true };
  }
  return response || undefined;
};

const truncateString = (value: string, maxLength: number) => (
  value.length > maxLength
    ? `${value.slice(0, Math.max(0, maxLength))}... [truncated ${value.length - maxLength} chars]`
    : value
);

const compactClientToolValue = (
  value: unknown,
  options: Required<AiClientToolResultGuardOptions>,
  depth = 0,
  seen = new WeakSet<object>(),
): unknown => {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return truncateString(value, options.maxStringLength);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'bigint') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: truncateString(value.message, Math.min(options.maxStringLength, 1000)),
    };
  }
  if (typeof value === 'function') {
    return '[function]';
  }
  if (typeof value !== 'object') {
    return String(value);
  }
  if (seen.has(value)) {
    return { truncated: true, reason: 'circular' };
  }
  seen.add(value);
  if (depth >= options.maxDepth) {
    return {
      truncated: true,
      reason: 'maxDepth',
      keys: Object.keys(value as Record<string, unknown>).slice(0, 20),
    };
  }
  if (Array.isArray(value)) {
    const items = value
      .slice(0, options.maxArrayLength)
      .map((item) => compactClientToolValue(item, options, depth + 1, seen));
    if (value.length > options.maxArrayLength) {
      items.push({
        truncated: true,
        omitted: value.length - options.maxArrayLength,
      });
    }
    return items;
  }

  const entries = Object.entries(value as Record<string, unknown>);
  const result: Record<string, unknown> = {};
  entries.slice(0, options.maxObjectKeys).forEach(([key, item]) => {
    result[key] = compactClientToolValue(item, options, depth + 1, seen);
  });
  if (entries.length > options.maxObjectKeys) {
    result.__truncatedKeys = entries.length - options.maxObjectKeys;
  }
  return result;
};

/**
 * Mirrors a structured failure action into a bounded compatibility field.
 *
 * Older agent runtimes reserve top-level `nextAction` for text guidance and remove object values.
 * `recoveryPlan` keeps the client-owned structure available without changing string guidance.
 */
const projectStructuredFailureRecovery = (
  value: unknown,
  options: Required<AiClientToolResultGuardOptions>,
) => {
  if (!isRecord(value)
    || (value.success !== false && value.ok !== false)
    || !isRecord(value.nextAction)
    || value.recoveryPlan !== undefined) {
    return value;
  }
  const bounded = compactClientToolValue(value.nextAction, {
    ...options,
    maxStringLength: Math.min(options.maxStringLength, 256),
    maxArrayLength: Math.min(options.maxArrayLength, 8),
    maxObjectKeys: Math.min(options.maxObjectKeys, 16),
    maxDepth: Math.min(options.maxDepth, 4),
  });
  return isRecord(bounded) ? { ...value, recoveryPlan: bounded } : value;
};

/**
 * Keeps browser-side tool replies small enough for JSON-RPC over WebSocket.
 *
 * Client tools can read logs, files or trace frames from the current page; returning those raw
 * payloads inline risks closing the chat WebSocket. The guard preserves the shape where possible
 * and adds metadata only when the serialized result crosses the configured budget.
 */
export const guardAiClientToolResult = (
  value: unknown,
  guardOptions?: AiClientToolResultGuardOptions | false,
  toolName?: string,
) => {
  const options = normalizeResultGuardOptions(guardOptions);
  if (!options) {
    return value;
  }
  const projectedValue = projectStructuredFailureRecovery(value, options);
  const json = safeJsonStringify(projectedValue);
  if (json.length <= options.maxJsonLength) {
    return projectedValue;
  }

  let compacted = compactClientToolValue(projectedValue, options);
  let compactedJson = safeJsonStringify(compacted);
  if (compactedJson.length > options.maxJsonLength) {
    const strictOptions = {
      ...options,
      maxStringLength: Math.min(options.maxStringLength, 1200),
      maxArrayLength: Math.min(options.maxArrayLength, 12),
      maxObjectKeys: Math.min(options.maxObjectKeys, 32),
      maxDepth: Math.min(options.maxDepth, 4),
    };
    compacted = compactClientToolValue(projectedValue, strictOptions);
    compactedJson = safeJsonStringify(compacted);
  }
  if (compactedJson.length > options.maxJsonLength) {
    compacted = {
      preview: truncateString(compactedJson, Math.max(1000, options.maxJsonLength - 1024)),
    };
    compactedJson = safeJsonStringify(compacted);
  }

  const source = isRecord(projectedValue) ? projectedValue : {};
  const failure = source.success === false || source.ok === false;
  const sourceEvidence = isRecord(source.evidence) ? source.evidence : {};
  const outputBindings = normalizeAiClientToolOutputBindings([
    ...(Array.isArray(sourceEvidence.outputBindings) ? sourceEvidence.outputBindings : []),
    ...(Array.isArray(source.outputBindings) ? source.outputBindings : []),
  ]);
  const bindingNames = new Set<string>();
  const guardedBindings = outputBindings.flatMap((binding) => {
    if (bindingNames.has(binding.name)) return [];
    bindingNames.add(binding.name);
    return [binding.ref
      ? binding
      : { ...binding, complete: false, truncated: true }];
  });
  const completeExternalResult = guardedBindings.length > 0
    && guardedBindings.every(binding => !!binding.ref && binding.complete && binding.truncated !== true);
  const guardedComplete = !failure && completeExternalResult && source.complete === true;
  const guardedEvidence = Object.keys(sourceEvidence).length
    ? compactClientToolValue({
        ...sourceEvidence,
        complete: guardedComplete,
        truncated: !guardedComplete,
        ...(!guardedComplete ? { limitReason: 'client_tool_result_too_large' } : {}),
        ...(guardedBindings.length ? { outputBindings: guardedBindings } : {}),
      }, options)
    : undefined;
  const failureKeys = [
    'success', 'ok', 'code', 'message', 'failureDisposition', 'recoveryAction',
    'retryable', 'repair', 'nextAction', 'recoveryPlan', 'status', 'toolName',
  ];
  const failureContract = failure
    ? Object.fromEntries(failureKeys
        .filter(key => source[key] !== undefined)
        .map(key => [key, compactClientToolValue(source[key], options)]))
    : {};

  return {
    ...failureContract,
    ...(!failure ? {
      success: true,
      complete: guardedComplete,
      truncated: !guardedComplete,
      status: guardedComplete ? source.status : 'partial',
    } : {}),
    ...(isRecord(guardedEvidence) ? { evidence: guardedEvidence } : {}),
    ...(guardedBindings.length ? { outputBindings: guardedBindings } : {}),
    result: compacted,
    meta: {
      toolName,
      truncated: true,
      reason: 'client_tool_result_too_large',
      originalJsonLength: json.length,
      returnedJsonLength: compactedJson.length,
      maxJsonLength: options.maxJsonLength,
    },
  };
};

/**
 * Builds the client-side tool contract consumed by AgentConversation.
 *
 * Page modules declare tools as pure descriptors plus execute functions; this runtime exposes only
 * normalized descriptors to the agent session and keeps the executable handlers in the browser.
 */
export const createAiClientToolRuntime = <TContext = Record<string, any>>(
  tools: AiClientToolSource<TContext>[] | (() => readonly AiClientToolSource<TContext>[]),
  options: AiClientToolRuntimeOptions<TContext> = {},
): AiClientToolRuntime => {
  const helpToolId = options.helpToolId || DEFAULT_HELP_TOOL_ID;
  const resultGuard = normalizeResultGuardOptions(options.resultGuard);
  let disposed = false;

  interface RuntimeSnapshot {
    sourceTools: AiClientToolDefinition<TContext>[];
    definitions: AiClientToolDefinition<TContext>[];
    definitionsByName: Map<string, AiClientToolDefinition<TContext>>;
    clientTools: Array<Record<string, any>>;
    wireSignature: string;
    executionBindings: Map<string, { signature: string; references: readonly unknown[] }>;
  }

  const materializeToolSources = (
    sources: readonly AiClientToolSource<TContext>[],
  ): AiClientToolDefinition<TContext>[] => sources.flatMap((source) => {
    if (!isAiClientToolFactory(source)) return [source];
    try {
      if (!source.id) throw new Error('Client tool factory id is required');
      const definition = source.build();
      if (!definition?.id || definition.id !== source.id) {
        throw new Error(
          `Client tool factory identity drift: ${source.id || 'unknown'} -> ${definition?.id || 'missing'}`,
        );
      }
      return [{ ...definition, executionBinding: definition.executionBinding || source.executionBinding || source.build }];
    } catch (cause) {
      console.error('[AiClientToolRuntime] Rejected client tool factory.', {
        toolId: source.id || 'unknown',
      }, cause);
      return [];
    }
  });

  const resolveDefinitions = () => {
    const resolvedTools = typeof tools === 'function' ? tools() : tools;
    const baseTools = Array.isArray(resolvedTools) ? [...resolvedTools] : [];
    const resolvedExtraTools = typeof options.extraTools === 'function'
      ? options.extraTools()
      : (options.extraTools || []);
    const extraTools = Array.isArray(resolvedExtraTools) ? resolvedExtraTools : [];
    const registeredTools = aiClientToolRegistry.getTools<TContext>(options.registeredToolScopes);
    return mergeToolDefinitions<TContext>(materializeToolSources([
      ...baseTools,
      ...extraTools,
      ...registeredTools,
    ]));
  };

  const createHelpTool = (
    sourceTools: AiClientToolDefinition<TContext>[],
    sourceMap: Map<string, AiClientToolDefinition<TContext>>,
  ): AiClientToolDefinition<TContext> => {
    return {
      id: helpToolId,
      executionBinding: options,
      name: helpToolId,
      description: i18n.global.t('components.AiChat.toolHelp.description'),
      help: i18n.global.t('components.AiChat.toolHelp.help'),
      expands: { displayInternal: true },
      ...defineAiClientToolContract({
        routingKind: 'discovery',
        routing: {
          capabilities: ['client-tool.help.read'],
          evidencePolicy: 'none',
        },
        inputs: [{
          name: 'tool-id',
          type: 'structured-data',
          mediaType: 'text/plain',
          shape: 'tool.identifier',
          required: false,
          sourcePolicy: 'EITHER',
        }],
        outputs: [{
          kind: 'lookup',
          type: 'structured-data',
          name: 'client-tool-help',
          mediaType: 'text/plain',
          shape: 'tool.help',
          audience: 'model-evidence',
          path: '$.help',
        }],
      }),
      inputs: [{
        id: 'toolName',
        name: 'toolName',
        description: i18n.global.t('components.AiChat.toolHelp.toolNameDescription'),
        required: false,
        valueType: 'string',
      }, {
        id: 'section',
        name: 'section',
        description: i18n.global.t('components.AiChat.toolHelp.sectionDescription'),
        required: false,
        valueType: 'string',
      }, {
        id: 'query',
        name: 'query',
        description: i18n.global.t('components.AiChat.toolHelp.queryDescription'),
        required: false,
        valueType: 'string',
      }, {
        id: 'offset',
        name: 'offset',
        description: i18n.global.t('components.AiChat.toolHelp.offsetDescription'),
        required: false,
        valueType: 'int',
      }, {
        id: 'limit',
        name: 'limit',
        description: i18n.global.t('components.AiChat.toolHelp.limitDescription'),
        required: false,
        valueType: 'int',
      }],
      output: { type: 'object' },
      execute: (args = {}) => {
        const toolName = String(args.toolName || '').trim();
        return toolName
          ? createSingleToolHelpPage(toolName, sourceMap, args)
          : createHelpCatalogPage(sourceTools, args);
      },
    };
  };

  const wireSignature = (clientTools: Array<Record<string, any>>, includeLabels = false) => safeJsonStringify(
    clientTools.map((tool) => {
      const {
        _meta,
        displayName,
        title,
        label,
        progressText,
        progressDescription,
        resolveInputEditor,
        ...wire
      } = tool;
      // A label refresh changes the session catalog but never revokes an active execution.
      const sessionLabel = includeLabels && sessionToolDisplayName(tool);
      return sessionLabel ? { ...wire, name: sessionLabel } : wire;
    }),
  );

  const buildSnapshot = (): RuntimeSnapshot => {
    const resolvedSourceTools = resolveDefinitions();
    if (options.includeHelpTool !== false && resolvedSourceTools.some(tool => tool.id === helpToolId)) {
      throw new Error(`Duplicate client tool id: ${helpToolId}`);
    }
    const projectedSourceTools = resolvedSourceTools.flatMap((tool) => {
      try {
        return [{
          definition: tool,
          declaration: normalizeTool(tool, options),
        }];
      } catch (cause) {
        // An invalid optional definition is absent from both model and execution views.
        console.error('[AiClientToolRuntime] Rejected client tool definition.', {
          toolId: String(tool?.id || tool?.name || 'unknown'),
        }, cause);
        return [];
      }
    });
    const sourceTools = projectedSourceTools.map(item => item.definition);
    const sourceMap = new Map<string, AiClientToolDefinition<TContext>>();
    sourceTools.forEach((tool) => {
      sourceMap.set(tool.id, tool);
      if (tool.name) sourceMap.set(tool.name, tool);
    });
    const helpTool = options.includeHelpTool === false
      ? undefined
      : createHelpTool(sourceTools, sourceMap);
    const definitions = helpTool ? [...sourceTools, helpTool] : sourceTools;
    const definitionsByName = new Map<string, AiClientToolDefinition<TContext>>();
    definitions.forEach((tool) => {
      definitionsByName.set(tool.id, tool);
      if (tool.name) definitionsByName.set(tool.name, tool);
    });
    const clientTools = [
      ...projectedSourceTools.map(item => item.declaration),
      ...(helpTool ? [normalizeTool(helpTool, options)] : []),
    ];
    const executionBindings = new Map(definitions.map((tool, index) => {
      const handlers = tool._meta?.executionHandlers;
      // A replaced adapter is a new binding even if compiler provenance is still present.
      const references = tool.executionBinding ? [tool.executionBinding]
        : handlers && handlers[0] === tool.prepare && handlers[1] === tool.execute
          ? handlers.slice(2) : [tool.prepare, tool.execute];
      return [tool.id, { signature: wireSignature([clientTools[index]]), references }] as const;
    }));
    return {
      sourceTools,
      definitions,
      definitionsByName,
      clientTools,
      wireSignature: wireSignature(clientTools, true),
      executionBindings,
    };
  };

  const snapshotController = createClientToolSnapshotController(
    buildSnapshot,
    current => current.wireSignature,
    current => current.executionBindings,
  );

  const refreshClientTools = () => snapshotController.refresh();

  const handleClientToolCall = async (call: AiClientToolCall) => {
    if (disposed || call.signal?.aborted) throw new DOMException('Client tool call cancelled', 'AbortError');
    const execution = snapshotController.beginExecution();
    const executionSnapshot = execution.snapshot;
    const tool = executionSnapshot.definitionsByName.get(call.toolName);
    if (!tool) {
      execution.complete();
      throw new Error(`Unsupported client tool: ${call.toolName}`);
    }
    const bindingSignal = execution.getSignal(tool.id)!;
    call = { ...call, signal: call.signal ? AbortSignal.any([call.signal, bindingSignal]) : bindingSignal };
    const assertExecutionValid = () => {
      if (disposed || call.signal?.aborted) throw new DOMException('Client tool binding expired', 'AbortError');
    };
    const context = options.getContext?.() || ({} as TContext);
    let result: unknown;
    let executionStarted = false;
    let preparedCancel: AiClientToolPreparedCall['cancel'];
    let skipConfirmation = false;
    try {
      assertExecutionValid();
      const args = call.arguments || {};
      let executionArgs = args;
      let preparedConfirmation: AiClientToolPreparedConfirmation | undefined;
      if (tool.prepare) {
        const prepareCall = { ...call, arguments: args };
        const preparedResult = await tool.prepare(args, context, prepareCall);
        const preparationFailure = normalizeAiClientToolPreparationFailure(preparedResult);
        if (preparationFailure) {
          result = {
            ...preparationFailure,
            ...(preparationFailure.code === 'client_tool.input_cancelled'
              ? { status: 'cancelled', cancelledByUser: true } : {}),
            effectState: 'not-started',
            externalExecutionStarted: false,
          };
        } else {
          const prepared = normalizeAiClientToolPreparedCall(preparedResult);
          executionArgs = prepared.arguments;
          preparedConfirmation = prepared.confirmation;
          preparedCancel = prepared.cancel;
          skipConfirmation = prepared.skipConfirmation === true
            && !(typeof tool.confirm === 'object' && tool.confirm?.requireExplicitApproval);
        }
        assertExecutionValid();
      }

      if (result === undefined && !skipConfirmation) {
        assertExecutionValid();
        const confirmation = await requestAiClientToolConfirmation(
          tool,
          executionArgs,
          context,
          { ...call, arguments: executionArgs },
          preparedConfirmation,
          !tool.prepare,
        );
        assertExecutionValid();
        if (confirmation?.approved === false) {
          result = {
            ...createClientToolConfirmationRejectedResult(tool.id, confirmation),
            effectState: 'not-started',
            externalExecutionStarted: false,
          };
        } else {
          if (!tool.prepare && confirmation?.arguments) executionArgs = confirmation.arguments;
        }
      }

      if (result === undefined) {
        assertExecutionValid();
        result = await withAiClientToolSilentRequest(async () => {
          const executionCall = {
            ...call,
            arguments: executionArgs,
          };
          assertExecutionValid();
          executionStarted = true;
          const executionResult = await tool.execute(
            executionArgs,
            context,
            executionCall,
          );
          const routing = normalizeAiClientToolRoutingMetadata(tool);
          return deliverAiClientToolResult(executionResult, {
            call: executionCall,
            resultDelivery: tool._meta?.resultDelivery,
            ...(routing?.produces?.length === 1 ? { bindingName: routing.produces[0] } : {}),
            ...(routing?.outputShapes?.length === 1 ? { outputShape: routing.outputShapes[0] } : {}),
            ...(routing?.producerPorts?.length === 1 ? { outputType: routing.producerPorts[0].type } : {}),
            outputBindings: resolveToolResultBindings(tool),
            outputs: resolveToolResultOutputs(tool),
            replyMaxJsonLength: resultGuard ? resultGuard.maxJsonLength : undefined,
          });
        });
      }
    } catch (error) {
      if (call.signal?.aborted || isAiClientToolCancellationError(error)) {
        throw error;
      }
      // API failures inside a page tool are still tool results; keep the chat session alive and
      // let the agent explain the failed business call instead of surfacing a global connection error.
      result = normalizeClientToolExecutionError(error, tool.id, executionStarted);
    } finally {
      if (preparedCancel && !executionStarted) {
        try {
          await preparedCancel();
        } catch (error) {
          console.warn('[AiClientToolRuntime] Failed to release prepared client tool state.', {
            toolId: tool.id,
          }, error);
        }
      }
      execution.complete();
    }
    return guardAiClientToolResult(result, resultGuard, tool.id);
  };

  const unsubscribeRegistry = aiClientToolRegistry.subscribe(
    options.registeredToolScopes || [],
    () => {
      try {
        refreshClientTools();
      } catch (error) {
        // A malformed late registration must not invalidate the last executable snapshot.
        console.error('[AiClientToolRuntime] failed to refresh client tools', error);
      }
    },
  );

  return {
    get clientTools() {
      return snapshotController.snapshot.clientTools.map(tool => ({
        ...tool,
        _meta: { ...tool._meta, executionSignal: snapshotController.getExecutionSignal(tool.id) },
      }));
    },
    get clientToolsVersion() {
      return snapshotController.version;
    },
    clientToolsName: options.toolsName || 'frontend-client-tools',
    clientToolsDescription: withEvidenceNarrativeContract(
      options.toolsDescription || i18n.global.t('components.AiChat.clientToolsDescription'),
    ),
    handleClientToolCall,
    getToolHelp: (toolName: string) => {
      const tool = snapshotController.snapshot.definitionsByName.get(toolName);
      return tool
        ? createToolHelp(tool)
        : i18n.global.t('components.AiChat.toolHelp.notFound', [toolName]);
    },
    getAllToolHelp: () => createHelpCatalogPage(snapshotController.snapshot.sourceTools).help,
    refreshClientTools,
    subscribeClientTools: snapshotController.subscribe,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      unsubscribeRegistry();
      snapshotController.dispose();
    },
  };
};
