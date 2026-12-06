import type { ObjectPropertyMetadata, ObjectValueContext, ObjectValueType } from './types'

export function childValueContext(context: ObjectValueContext | undefined, segment: string | number, field?: ObjectPropertyMetadata): ObjectValueContext {
  return { ...context, field, path: [...(context?.path || []), segment] }
}

export function booleanValue(value: unknown, metadata?: ObjectValueType): boolean | undefined {
  if (typeof value === 'boolean') return value
  if (metadata?.type !== 'boolean' || !['string', 'number'].includes(typeof value)) return
  if (metadata.trueValue != null && String(value) === String(metadata.trueValue)) return true
  if (metadata.falseValue != null && String(value) === String(metadata.falseValue)) return false
}
