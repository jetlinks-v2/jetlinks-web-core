interface ValueSchema {
  type: string
  elementType?: ValueSchema
  properties?: ReadonlyArray<{ id: string; valueType: ValueSchema }>
}

export const maskedValue = '••••••'

function sensitiveType(metadata?: ValueSchema): boolean {
  return metadata?.type === 'password' || !!metadata?.properties?.some(field => sensitiveType(field.valueType))
    || !!metadata?.elementType && sensitiveType(metadata.elementType)
}

/** Display extensions never receive schema-declared passwords; ordinary values retain their identity. */
export function presentationValue(value: unknown, metadata?: ValueSchema): unknown {
  if (!sensitiveType(metadata)) return value
  if (metadata?.type === 'password') return value == null ? value : maskedValue
  if (Array.isArray(value)) return value.map(item => presentationValue(item, metadata?.elementType))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([id, item]) => [id,
    presentationValue(item, metadata?.properties?.find(field => field.id === id)?.valueType)]))
}
