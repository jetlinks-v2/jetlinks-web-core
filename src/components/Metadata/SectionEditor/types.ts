import type { MetadataItem, MetadataType } from '../types'
import type { RuleItem } from 'async-validator'

export type ThingModelItem = MetadataItem
export const MODEL_TYPE_DRAFTS = Symbol('thing-model-type-drafts')
export type ThingModelFocus = 'name' | 'id' | 'type' | 'source' | 'details' | 'output' | 'add-input' | `input:${number}`
export interface ThingModelEditingState { active: boolean; focus: ThingModelFocus; request: number }

export interface ThingModelContext {
  kind: MetadataType
  scope: string
  readonly: boolean
  canAdd: boolean
  canEditExisting: boolean
  immutableIds: string[]
  isInherited?: (item: ThingModelItem) => boolean
  inheritedLabel?: string
  inheritedHint?: string
  showFavorite?: boolean
  showAccessModes?: boolean
  createItem?: (kind: MetadataType) => ThingModelItem
  copyItem?: (item: ThingModelItem) => ThingModelItem
  onSourceChange?: (item: ThingModelItem, source: string) => void
  eventLevelOptions?: {value:string;label:string;icon?:string}[]
  sourceOptions?: {value:string;label:string}[]
  unitOptions?: {value:string;label:string;symbol?:string}[]
}

export interface ThingModelColumn {
  dataIndex: string
  title?: string
  form?: { field?: string | string[]; rules?: RuleItem[]; required?: boolean }
}

export interface ThingModelGroup {
  id: string
  name: string
  messages: Record<string, Record<string, string>>
  implicit: boolean
  inherited: boolean
  items: ThingModelItem[]
}

export interface ThingModelValidationIssue {
  focus?:ThingModelFocus
  index: number
  field: string
  message: string
}
