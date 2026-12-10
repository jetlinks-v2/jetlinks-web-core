import type { FormPropertyMetadata } from '../components/Form/metadata'
import type { FormValues } from '../components/Form/types'
import type { ObjectReference } from './types'

/** One authorized source/application owns one schema, value revision and save action. */
export interface ObjectBusinessProfile {
  id: string
  object: ObjectReference
  businessTypeId: string
  name: string
  revision: number
  modelRevision: number
  available: boolean
  properties: FormPropertyMetadata[]
  writeFields: string[]
  values: FormValues
}

export interface ObjectBusinessProfileSource {
  list(object: ObjectReference, signal?: AbortSignal): Promise<ObjectBusinessProfile[]>
  patch(object: ObjectReference, profile: ObjectBusinessProfile, patch: FormValues): Promise<Pick<ObjectBusinessProfile, 'revision' | 'values'>>
}

/** A module edits only this authorized application; the host owns persistence and leave protection. */
export interface ObjectBusinessProfilePageContext {
  profile: ObjectBusinessProfile
  save(patch: FormValues): ReturnType<ObjectBusinessProfileSource['patch']>
}
