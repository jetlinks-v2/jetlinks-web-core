import type { Component } from 'vue'
import type { ObjectReference } from '../object-capability/types'
import type { ObjectBusinessProfilePageContext } from '../object-capability/business-profiles'

export interface ObjectPageContext {
  objectType: string
  businessTypeId?: string
  profile?: { providerId: string; profileKey: string }
}

export interface ObjectPageProps {
  object: ObjectReference
  businessTypeId?: string
  parameters: Readonly<Record<string, unknown>>
  active: boolean
  preview: boolean
  /** Reload request only; it must not execute a business action. */
  refreshKey: number
  /** Present only when this page is hosted as one independently saved profile. */
  profile?: ObjectBusinessProfilePageContext
}

export interface ObjectPageHandle {
  beforeLeave?: () => boolean | Promise<boolean>
  /** Optional shared title actions for a whole-profile editor. */
  save?: () => void | Promise<void>
  restore?: () => void
  saving?: boolean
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
  /** Explicit profile contract; instance IDs and display names never select pages. */
  businessProfile?: { providerId: string; profileKeys: readonly string[] }
  component: Component<ObjectPageProps>
  /** Emits update:modelValue into the host draft; it does not save configuration itself. */
  settings?: Component<ObjectPageSettingsProps>
}

export interface RegisteredObjectPage extends ObjectPageDefinition {
  id: string
  moduleId: string
}
