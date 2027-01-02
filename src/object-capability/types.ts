import type { Component } from 'vue'
import type { CapabilitySchema, DataCapabilityRuntime, PersistedDataBinding, PersistedOperationBinding } from '../data-capability/types'
import type { VariableObjectSpec } from '../types/relation'

export interface ObjectReference {
  type: string
  id: string
  name?: string
}

/** One displayed mapping, valid only for the operation being confirmed. */
export interface ObjectBindingCondition {
  objectType: string
  objectId: string
  bindingId: string
  bindingRevision: number
}

/** 原来源的可选上下文角色投影；不表示已执行或获得权限。 */
export interface ObjectLink {
  relationId?: string | null
  semantic?: string
  related: ObjectReference
  reverse?: boolean
  context?: ObjectReference
  role?: string
  slotId?: string
  record?: ObjectReference
  evidence?: ObjectReference[]
  occurredAt?: number
  validity?: { from: number; to?: number | null; openEnd?: boolean }
  attributes?: Record<string, unknown>
}
export interface ObjectAssociationEndpoint { usageId: string; ownerType: string; query?: ObjectFunctionMetadata }
export interface ObjectAssociationReference {
  id: string; usageId: string; owner: ObjectReference; target: ObjectReference
  businessTypeId?: string; name?: string; historical: boolean; link?: ObjectLink
}
export interface ObjectAssociationPage { data: ObjectAssociationReference[]; nextCursor?: string }

/** The original ID value refers to another object; it is not a second relation definition. */
export interface PropertyReferenceMapping {
  targetType: string
  defaultNavigation?: boolean
  relationId?: string
  reverse?: boolean
  /** Scalar input must match the selected target's current relation. */
  matchCurrent?: boolean
  labelProperty?: string
  /** Property of the target object; labelProperty remains a companion on the source. */
  displayProperty?: { providerId: string; id: string }
}
export interface ObjectReferenceValue {
  items: Array<ObjectReference & { unavailable?: boolean; display?: { value: unknown; metadata: ObjectPropertyMetadata }; displayUnavailable?: boolean }>
  limited: boolean
  displayProperty?: PropertyReferenceMapping['displayProperty']
  links?: ObjectLink[]
  roleLabel?: string
}

/** An explicit original action and segmented input path; a declaration never grants write permission. */
export interface PropertyEditMapping { providerId: string; command: string; inputPath: string[] }

/** Wire hints from core @Presentation and @Observation, under expands.presentation. */
export interface ObjectPresentationHints {
  primary?: boolean
  icon?: string
  hideWhenZero?: boolean
  attention?: string
  observedAt?: string
  quality?: string
}
/** Original metadata projection. Execution Schema is derived once, never used to replace it. */
export interface ObjectValueType {
  type: string
  expands?: Record<string, unknown> & { appliesTo?: ObjectApplicability; semanticTypes?: string[] }
  unit?: string
  elements?: Array<{ value: unknown; text?: string; textI18n?: Record<string, string> }>
  trueText?: string
  falseText?: string
  trueValue?: string | number | boolean
  falseValue?: string | number | boolean
  properties?: ObjectPropertyMetadata[]
  elementType?: ObjectValueType
  [key: string]: unknown
}
export interface ObjectValueContext {
  object?: ObjectReference
  businessTypeId?: string
  active?: boolean
  preview?: boolean
  readonly?: boolean
  mode?: 'current' | 'history' | 'aggregate' | 'query'
  member?: ObjectMember
  field?: ObjectPropertyMetadata | ObjectFunctionMetadata
  path?: ReadonlyArray<string | number>
}
export interface ObjectValuePresentation {
  semanticType: string
  /** Uses the same registered atomic display/editor as forms and operation parameters. */
  renderer: string
}
/** Ordered predicates describe a candidate. The originating service decides instance membership. */
export interface ObjectApplicability { terms: Array<Record<string, unknown>> }
export interface ObjectPropertyMetadata {
  id: string
  name?: string
  i18nName?: string
  i18nDescription?: string
  description?: string
  valueType: ObjectValueType
  expands?: Record<string, unknown> & { appliesTo?: ObjectApplicability; semanticRole?: string; semanticTypes?: string[]; presentation?: ObjectPresentationHints; reference?: PropertyReferenceMapping; edit?: PropertyEditMapping }
}
/** References to read-only commands in the same logical source; relation owns the wire contract. */
export interface ObjectDataAccess {
  /** Same-source query for interactive acquisition; discovery and metric reads never execute it. */
  prepare?: string
  history?: string
  aggregate?: string
  operations: Array<{ id: string; name: string; valueType: ObjectValueType }>
  pageSize: number
  /** Source-native time grouping, using its declared zone; explicit zone buckets require a separate source contract. */
  groupByTime?: { column: string; timeZone: string }
}
export type ObjectDataQuery = {
  dataMode: 'history'
  from: number
  to: number
  pageIndex: number
  pageSize: number
} | { dataMode: 'aggregate'; aggregationQuery: import('../types/aggregation').AggregationQueryParam }
export interface ObjectDataSample { timestamp: number; value: unknown }
export interface ObjectFunctionMetadata {
  id: string
  name?: string
  i18nName?: string
  i18nDescription?: string
  description?: string
  inputs?: ObjectPropertyMetadata[]
  output?: ObjectValueType
  expands?: Record<string, unknown> & { appliesTo?: ObjectApplicability }
}
export interface ObjectEventMetadata {
  id: string
  name?: string
  description?: string
  valueType?: ObjectValueType
  expands?: Record<string, unknown>
}
export interface ObjectModel {
  expands?: Record<string, unknown> & { appliesTo?: ObjectApplicability; semanticTypes?: string[] }
  properties?: ObjectPropertyMetadata[]
  functions?: ObjectFunctionMetadata[]
  events?: ObjectEventMetadata[]
  modules?: ObjectModel[]
  [key: string]: unknown
}
export interface ObjectProviderModel {
  providerId: string
  name: string
  identity: boolean
  status?: 'available' | 'unavailable'
  metadata: ObjectModel
}
export interface ObjectMemberState { status: 'loading' | 'ready' | 'failed'; value?: unknown; references?: ObjectReferenceValue; refreshError?: boolean }
export interface ObjectContentEntry {
  selection: ObjectMemberSelection
  member?: ObjectMember
  presentation?: ObjectMemberPresentation
  state: ObjectMemberState
  related?: boolean
}
/** 与对象服务的 ObjectMemberReference 对应。 */
interface ObjectCommandReference {
  objectType: string
  providerId: string
  memberId: string
  objectId?: string
}
export interface ObjectActionReference extends ObjectCommandReference { kind: 'action' }
export interface ObjectQueryReference extends ObjectCommandReference { kind: 'query' }
export interface ObjectQueryMember {
  member: ObjectQueryReference
  metadata: ObjectFunctionMetadata
}
export interface ObjectQuerySource {
  member: ObjectQueryReference
  arguments?: Record<string, unknown>
}
export type ObjectQueryTarget =
  | { objectType: string; source?: never; input?: never }
  | { source: ObjectQuerySource; input?: string; objectType?: never }

export interface QuerySpec {
  properties: Array<ObjectPropertyMetadata & {
    operators: string[]
    operatorMetadata?: ObjectFunctionMetadata[]
  }>
  operands?: Record<string, 'none' | 'single' | 'list' | 'range'>
  /** 仅表示存在动态字段，来源选择和参数绑定由服务端处理。 */
  fieldSources?: readonly unknown[]
}
export interface ObjectCreationRef extends ObjectActionReference {
  objectId?: never
}

export interface ObjectMemberRef {
  type: string
  providerId: string
  kind: 'property' | 'query' | 'action'
  id: string
}
export interface ObjectMember {
  ref: ObjectMemberRef
  name: string
  sourceName: string
  identitySource?: boolean
  /** Classification of this provider's model fragment, not of the whole business object. */
  sourceSemanticTypes?: string[]
  sourceAppliesTo?: ObjectApplicability
  description?: string
  metadata: ObjectPropertyMetadata | ObjectFunctionMetadata
  schema?: CapabilitySchema
}
export interface ObjectOperationViewProps {
  member: ObjectMember
  object?: ObjectReference
  binding?: PersistedOperationBinding
  runtime: () => DataCapabilityRuntime | undefined
  context?: ObjectValueContext
}
export interface ObjectMemberViewProps {
  member?: ObjectMember
  value: unknown
  live?: boolean
  metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata
  context: ObjectValueContext
}
export interface ObjectMemberPresentation {
  ref: Omit<ObjectMemberRef, 'type'>
  label?: () => string
  /** Verb inside the sentence only. Menus keep the full action label. */
  verb?: () => string
  /** Localized action text with {target}, {action}, {value:inputId} and optional {field:inputId}. */
  sentence?: () => string
  /** One target's output, including arrays, with schema-declared passwords masked; the host owns read state. */
  component?: Component<ObjectMemberViewProps>
  /** Whether the semantic renderer shows an empty state, for compact host layout. */
  isEmpty?: (value: unknown) => boolean
  /** Configuration contributes arguments and their declared result model; it never executes the operation. */
  configuration?: {
    component?: Component<ObjectOperationConfigurationProps>
    inputs?: string[]
    describe?: (context: ObjectOperationConfigurationProps, signal?: AbortSignal) => Promise<ObjectFunctionMetadata | undefined>
  }
}
export interface ObjectOperationConfigurationProps {
  object: { type: string; id?: string }
  metadata: ObjectFunctionMetadata
  /** Only literal arguments are available to a configuration-time description. */
  parameters: Record<string, unknown>
}
export interface ObjectMemberSelection {
  object?: VariableObjectSpec
  member: ObjectMemberRef
  binding: PersistedDataBinding | PersistedOperationBinding
}
export interface ObjectCapabilityValue {
  /** Available only for one resolved object; multi-object reads retain values without scalar coercion. */
  value?: unknown
  values: Array<{ object: ObjectReference; value: unknown; metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata }>
  limited: boolean
}
