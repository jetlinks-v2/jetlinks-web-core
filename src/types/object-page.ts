import type { Component } from 'vue'
import type { ObjectReference } from '../object-capability/types'

export interface ObjectPageContext {
  objectType: string
  businessTypeId?: string
}

export interface ObjectPageProps {
  object: ObjectReference
  businessTypeId?: string
  parameters: Readonly<Record<string, unknown>>
  active: boolean
  preview: boolean
  /** Reload request only; it must not execute a business action. */
  refreshKey: number
}

export interface ObjectPageHandle {
  beforeLeave?: () => boolean | Promise<boolean>
}

export interface ObjectPageSettingsProps {
  modelValue: Record<string, unknown>
  context: ObjectPageContext
  disabled: boolean
}

/** Registered under a stable objectPages key; selection hints never grant access. */
export interface ObjectPageDefinition {
  name: () => string
  description?: () => string
  icon?: string
  objectTypes?: readonly string[]
  businessTypes?: readonly string[]
  /** Used only when this is the sole applicable business default and the host has no selected page. */
  default?: boolean
  component: Component<ObjectPageProps>
  /** Emits update:modelValue into the host draft; it does not save configuration itself. */
  settings?: Component<ObjectPageSettingsProps>
}

export interface RegisteredObjectPage extends ObjectPageDefinition {
  id: string
  moduleId: string
}
