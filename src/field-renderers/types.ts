import type { Component } from 'vue'
import type { FormPropertyMetadata } from '../components/Form/metadata'

/** A field receives its own metadata and value context, never an entity save callback. */
export interface FieldRenderContext {
  property: FormPropertyMetadata
  path: ReadonlyArray<string | number>
  options?: Readonly<Record<string, unknown>>
  subject?: { type: string; id?: string }
  businessTypeId?: string
  active?: boolean
  preview?: boolean
  readonly?: boolean
  mode?: 'current' | 'history' | 'aggregate' | 'query'
  application?: { id: string; businessTypeId: string; modelRevision: number }
}

export interface FieldDisplayProps {
  value: unknown
  context: FieldRenderContext
}

export interface FieldEditorProps {
  modelValue: unknown
  context: FieldRenderContext
  disabled?: boolean
  readonly?: boolean
}

/** Module code owns components; persisted metadata only references moduleId/localKey. */
export interface FieldRendererDefinition {
  label?: () => string
  valueTypes: readonly string[]
  display?: Component<FieldDisplayProps>
  editor?: Component<FieldEditorProps>
  validate?: (value: unknown, context: FieldRenderContext) => string | undefined
  validateOptions?: (options: Readonly<Record<string, unknown>>) => string | undefined
}

export interface FieldRendererModule {
  moduleId: string
  fieldRenderers?: Record<string, FieldRendererDefinition>
}

export type FieldRendererRegistry = ReadonlyMap<string, FieldRendererDefinition | undefined>
export type FieldRendererResolution =
  | { status: 'available'; definition: FieldRendererDefinition }
  | { status: 'missing' | 'conflict' | 'incompatible' | 'invalid' }
