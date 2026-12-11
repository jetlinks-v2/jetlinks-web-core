import type { FormPropertyMetadata } from '../components/Form/metadata'
import type { FormValues } from '../components/Form/types'
import type { ObjectReference } from './types'

/** The default field adapter's content; independent business objects do not need a type application. */
export interface ObjectBusinessProfileTypeBinding {
  businessTypeId: string
  revision: number
  modelRevision: number
  properties: FormPropertyMetadata[]
  writeFields: string[]
  values: FormValues
}

/** A source-authorized business view. profileKey identifies a view definition, not an object type or semantic term. */
export interface ObjectBusinessProfile {
  id: string
  object: ObjectReference
  providerId: string
  profileKey: string
  name: string
  available: boolean
  /** Optional original business object; its presence implies neither navigation nor CRUD access. */
  record?: ObjectReference | null
  typeBinding?: ObjectBusinessProfileTypeBinding | null
}

export const objectBusinessProfileKey = (profile: ObjectBusinessProfile): string =>
  JSON.stringify([profile.object.type, profile.object.id, profile.providerId, profile.id])

export interface ObjectBusinessProfileSource {
  list(object: ObjectReference, signal?: AbortSignal): Promise<ObjectBusinessProfile[]>
  patch(object: ObjectReference, profile: ObjectBusinessProfile, patch: FormValues): Promise<Pick<ObjectBusinessProfileTypeBinding, 'revision' | 'values'>>
}

/** Authorized profile context; only type-application fields receive the host's save adapter. */
export interface ObjectBusinessProfilePageContext {
  profile: ObjectBusinessProfile
  save?: (patch: FormValues) => ReturnType<ObjectBusinessProfileSource['patch']>
}
