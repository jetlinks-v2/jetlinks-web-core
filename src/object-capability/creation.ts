import type { ObjectCreationModel, ObjectCreationRef, ObjectPropertyMetadata } from './types'
import { objectValueSchema } from './metadata'

/** Compare original source identifiers, including the absence of any instance binding. */
export function matchesCreation(expected: ObjectCreationRef, model: ObjectCreationModel) {
  const ref = model?.member
  return !!ref && !!expected.objectType && !!expected.providerId && !!expected.memberId &&
    expected.objectId == null && ref.objectId == null && ref.kind === 'action' && expected.kind === ref.kind &&
    expected.objectType === ref.objectType && expected.providerId === ref.providerId && expected.memberId === ref.memberId &&
    !!model.contract && model.metadata?.id === ref.memberId && model.metadata.expands?.objectCreate === true &&
    model.metadata.expands?.functionKind === 'action' && ['completed', 'accepted'].includes(model.operation?.completion)
}

export function supportsCreationInput(fields: ObjectPropertyMetadata[]): boolean {
  if (!Array.isArray(fields)) return false
  const ids = new Set<string>()
  return fields.every(field => {
    if (!field.id || ids.has(field.id) || !field.valueType) return false
    ids.add(field.id)
    const type = field.valueType
    const reference = field.expands?.reference
    if (reference && (type.type !== 'string' || !reference.targetType)) return false
    if (type.type === 'enum') return !!type.elements?.length
    if (type.type === 'object') return !!type.properties?.length && supportsCreationInput(type.properties)
    if (type.type === 'array') return !!type.elementType && supportsCreationInput([{ id: field.id, valueType: type.elementType }])
    return type.type === 'date' || !!objectValueSchema(type)
  })
}
