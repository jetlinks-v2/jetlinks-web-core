import type { ObjectReference } from './types'

export interface ObjectUsageDefinition { id: string; name: string; description?: string; i18nMessages?: Record<string, Record<string, string>> }
export interface ObjectUsageType {
  id: string
  name: string
  description?: string
  /** Only a selection hint. Absent on older directories, empty when no source is configured. */
  sourceTypes?: string[] | null
}
export interface ObjectUsageScope { businessTypeId: string; usageId?: string }
export interface ObjectUsageMember {
  objectType: string; objectId: string; businessTypeId?: string | null; name?: string
  bindingId?: string | null; revision: number; modelRevision: number
  mappingCoverage: string; modelConformance: string; sourceStatus: string
}
export interface ObjectUsagePage<T> { data: T[]; nextCursor?: string | null }
export interface ObjectUsageSelection extends ObjectReference { businessTypeId?: string; name?: string }
export type { ObjectAssociationEndpoint, ObjectAssociationReference } from './types'

/** Only a UI option key; original type/id remains the stored identity. */
export const objectUsageKey = (object: ObjectReference) => JSON.stringify([object.type, object.id])
export const objectUsageSelection = (member: ObjectUsageMember): ObjectUsageSelection => ({
  type: member.objectType, id: member.objectId, ...(member.businessTypeId ? {businessTypeId:member.businessTypeId} : {}), name: member.name,
})
