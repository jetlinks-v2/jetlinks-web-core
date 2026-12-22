import type { ObjectCreationRef } from './types'
import { actionMemberRef, sameObjectMember } from './metadata'

export function isCreationRef(ref: ObjectCreationRef | undefined, type: string): ref is ObjectCreationRef {
  return !!ref && ref.kind === 'action' && ref.objectId == null && ref.objectType === type &&
    [type, ref.providerId, ref.memberId].every(value => typeof value === 'string' && !!value.trim())
}

export function sameCreation(a: ObjectCreationRef, b: ObjectCreationRef) {
  return isCreationRef(a, b.objectType) && isCreationRef(b, a.objectType) &&
    sameObjectMember(actionMemberRef(a), actionMemberRef(b))
}
