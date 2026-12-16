import type { FormMetadataBinding, FormMetadataOptions } from '../components/Form/metadata'
import type { FormSubmitResult, FormValues } from '../components/Form/types'

export type EntityFormMode = 'create' | 'update' | 'view'

/** Contributes UI for an existing authorized field set, never declares persistence or saves. */
export interface EntityFormExtension {
  point: string
  /** Where the field set is stored. Omission preserves existing registrations. */
  scope?: 'subject' | 'application'
  /** Applies only to these explicit business types; omitted keeps the original entity-wide contribution. */
  businessTypeIds?: readonly string[]
  contractVersion: 1
  source: { extensionKey: string }
  label: () => string
  order?: number
  modes?: EntityFormMode[]
  fieldUI?: Record<string, { renderer?: string; options?: Readonly<Record<string, unknown>> }>
}

export interface EntityFormContribution extends EntityFormExtension { id: string }

export interface EntityFormOptions extends FormMetadataOptions {
  point: string
  businessTypeId?: string
  context?: Pick<import('../field-renderers/types').FieldRenderContext, 'subject' | 'application'>
  mode: EntityFormMode
  bindings: readonly FormMetadataBinding[]
  values: FormValues
  contributions: readonly EntityFormContribution[]
  basicLabel: string
  extensionLabel: string
  conflictMessage: string
}

/** The owner receives authorized creation values or one sparse update; errors remain UI-keyed. */
export type EntityFormSubmit = (patch: FormValues) => Promise<FormSubmitResult | void>
