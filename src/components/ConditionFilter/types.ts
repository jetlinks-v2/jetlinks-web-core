import type { Component, Ref, VNode, VNodeChild } from 'vue'
import type { ObjectPropertyMetadata, QuerySpec } from '../../object-capability/types'

export type ConditionLogicType = 'and' | 'or'

export interface ConditionClause {
  column: string
  termType: string
  value?: any | any[]
  type?: ConditionLogicType
  key?: string
}

export interface ConditionGroup {
  terms: ConditionExpressionNode[]
  type?: ConditionLogicType
  key?: string
}

export type ConditionExpressionNode = ConditionClause | ConditionGroup

export type ConditionExpression = ConditionExpressionNode[]

export type ConditionTerm = {
  column?: ConditionClause['column']
  termType?: ConditionClause['termType']
  terms?: ConditionTerm[]
  value?: ConditionClause['value']
  type?: ConditionLogicType | string
  key?: string
}

/** 输入更新可防抖；选择或确认提交立即生效。仅影响调度，不进入查询参数。 */
export interface ConditionFilterSubmitOptions {
  close?: boolean
  allowEmpty?: boolean
  source?: 'input' | 'commit'
}

export interface ConditionTermOption {
  label: string
  value: string
  /** 操作符独立声明的参数模型，不沿用被筛选字段的编辑器。 */
  valueField?: ObjectPropertyMetadata
  nestedFields?: ConditionFieldSchema[]
  readableLabel?: string
  shortDescription?: string
  description?: string
  isArray?: boolean
  isNullary?: boolean
}

export type ConditionOptionDisplayFieldResolver = string | ((item: Record<string, any>) => any)

export interface ConditionOptionDisplayFields {
  value?: ConditionOptionDisplayFieldResolver
  label?: ConditionOptionDisplayFieldResolver
  name?: ConditionOptionDisplayFieldResolver
  description?: ConditionOptionDisplayFieldResolver
  icon?: ConditionOptionDisplayFieldResolver
}

export interface ConditionFieldQuickSuggestion {
  score: number
  termType?: string
  value?: any
  description?: string
  panelKeyword?: string
  /** 值编辑器的初始草稿；确认前不进入查询和路由。 */
  draftValue?: any
}

export type ConditionFieldSuggestion = Omit<ConditionFieldQuickSuggestion, 'score'> & {
  key: string
  title: string
  score?: number
  /** 候选可提供自己的标准字段，复用现有操作符和值编辑器。 */
  field?: ConditionFieldSchema
}

export interface ConditionFieldSuggestionPage {
  items: ConditionFieldSuggestion[]
  hasMore: boolean
}

export type ConditionFieldResolver = (columns: string[], context: { signal: AbortSignal }) => Promise<ConditionFieldSchema[]>

export type ConditionFilterRouteVersion = 'v1' | 'v2' | 'v3'

export type ConditionFilterRouteTermTuple = [string, string, any, string?]

export interface ConditionFilterRouteGroupNode {
  g: ConditionFilterRouteNode[]
  t?: ConditionLogicType
}

export type ConditionFilterRouteNode = ConditionFilterRouteTermTuple | ConditionFilterRouteGroupNode

export interface ConditionOptionPanelLoadOptionsParams {
  pageIndex?: number
  pageSize?: number
}

export interface ConditionOptionPanelConfig {
  multiple?: boolean
  width?: number
  hideTitle?: boolean
  showSearch?: boolean
  showCheckAll?: boolean
  queryDebounce?: number
  pageSize?: number
  keywordPlaceholder?: string
  emptyText?: string
  hintText?: string
  optionFields?: ConditionOptionDisplayFields
  loadOptions?: (keyword?: string, params?: ConditionOptionPanelLoadOptionsParams) => Promise<any[]>
  loadSelectedOptions?: (values?: any[]) => Promise<any[]>
}

export interface ConditionFieldSchema {
  dataIndex: string
  title: string
  description?: string
  icon?: string
  /** 仅作选择提示，不作为条件值提交。 */
  example?: string
  /** 按需展示的字段说明；来源读取与导航由字段提供方负责。 */
  help?: () => VNodeChild
  search?: ConditionFieldSearchConfig
  [key: string]: any
}

export interface ConditionFieldSearchConfig {
  type: string
  /** 兼容旧 Search 的日期展示格式；适配为 componentProps.format。 */
  format?: string
  dictId?: string
  fixed?: boolean
  rename?: string
  routeAlias?: string
  matchTokens?: string[]
  defaultTermType?: string
  defaultValue?: any
  /** 仅首次初始化时使用，调用 clear 后不会恢复。 */
  defaultOnceValue?: any
  first?: boolean
  /** 兼容旧 Search 字段顺序；不影响 ConditionFilter 的布局。 */
  sortIndex?: number
  /** 兼容旧 Search 的栅格配置；ConditionFilter 不使用该布局属性。 */
  span?: number
  termTypeOptions?: string[]
  termOptions?: Array<ConditionTermOption | string>
  /** 当前字段声明的操作数形态。未提供时使用原有操作符配置。 */
  operands?: QuerySpec['operands']
  termFilter?: string[]
  /** 自定义数组值操作符，兼容旧 Search 的 isBtw。 */
  isBtw?: string[]
  components?: Component | VNode
  componentProps?: Record<string, any>
  /** 数值编辑、快捷输入和表达式解析共用的十进制转换。 */
  parseNumber?: (value: string) => number | string
  optionPanel?: ConditionOptionPanelConfig
  options?: any[] | Ref<any[]> | (() => any[] | Promise<any[]>)
  nestedFields?: ConditionFieldSchema[]
  /** 此操作符以字段内条件树为值，复用标准条件模型。 */
  nestedTermType?: string
  nestedPlaceholder?: string
  formatValueTooltip?: (value: any, term: ConditionTerm, field: ConditionFieldSchema) => string
  resolveQuickSuggestion?: (
    keyword: string,
    field: ConditionFieldSchema,
    context: {
      options: ConditionTermOption[]
    },
  ) => ConditionFieldQuickSuggestion | undefined
  /** 空关键词用于浏览首批；分页从 0 开始。返回数组表示一次性候选。 */
  loadSuggestions?: (keyword: string, context: {
    field: ConditionFieldSchema
    terms: ConditionTerm[]
    signal: AbortSignal
    pageIndex: number
  }) => Promise<ConditionFieldSuggestion[] | ConditionFieldSuggestionPage>
  resolveFields?: ConditionFieldResolver
  handleValue?: (value: any, term: ConditionTerm) => any
  handleTerms?: (term: ConditionTerm) => ConditionTerm | undefined
  handleParamsItem?: (record: Record<string, any>, params: ConditionTerm[]) => ConditionTerm
  recommendTermType?: string | ((field: ConditionFieldSchema, context: { options: ConditionTermOption[] }) => string | undefined)
  formatValuePreview?: (value: any, term: ConditionTerm, field: ConditionFieldSchema) => string
}

export type ConditionFilterField = ConditionFieldSchema

export type ConditionFilterTerm = ConditionTerm

export type ConditionFilterClause = ConditionClause

export type ConditionFilterGroup = ConditionGroup

export type ConditionFilterExpressionNode = ConditionExpressionNode

export type ConditionFilterExpression = ConditionExpression

export type ConditionFilterCommonField =
  | string
  | {
      label?: string
      value: string
    }

export interface ConditionFilterChangePayload {
  terms: ConditionFilterTerm[]
  filter: {
    terms: ConditionFilterTerm[]
  }
  where: string
}

/** 兼容旧 Search 的 search 事件根分组结构。 */
export interface ConditionFilterLegacySearchPayload {
  terms: Array<{
    terms: ConditionFilterTerm[]
  }>
}

export interface ConditionFilterExpose {
  getTerms: () => ConditionFilterTerm[]
  getFilter: () => ConditionFilterChangePayload['filter']
  getWhere: () => string
  /** 字段尚未就绪时返回 undefined，空条件返回空字符串。 */
  getRouteQuery: () => string | undefined
  setTerms: (terms?: ConditionFilterTerm[]) => void
  setFilter: (filter?: ConditionFilterChangePayload['filter']) => void
  setWhere: (where?: string) => void
  clear: () => void
}
