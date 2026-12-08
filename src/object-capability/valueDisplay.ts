import type { ObjectFunctionMetadata, ObjectPropertyMetadata, ObjectValueContext, ObjectValueType } from './types'
import { i18nText } from '../components/I18n/text'
import type { I18nMessages } from '../components/I18n/types'

export const memberValueType = (metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata) =>
  (metadata as ObjectPropertyMetadata | undefined)?.valueType || (metadata as ObjectFunctionMetadata | undefined)?.output

/** Custom renderers receive the same password masking as generic values, including nested fields. */
export function presentationValue(value: unknown, metadata?: ObjectValueType): unknown {
  if (!sensitiveType(metadata)) return value
  if (metadata?.type === 'password') return value == null ? value : '••••••'
  if (Array.isArray(value)) return value.map(item => presentationValue(item, metadata?.elementType))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([id, item]) => [id,
    presentationValue(item, metadata?.properties?.find(field => field.id === id)?.valueType)]))
}
function sensitiveType(metadata?: ObjectValueType): boolean {
  return metadata?.type === 'password' || !!metadata?.properties?.some(field => sensitiveType(field.valueType))
    || !!metadata?.elementType && sensitiveType(metadata.elementType)
}

export function valueFieldName(field: ObjectPropertyMetadata | undefined, locale: string, fallback = '') {
  return i18nText(field?.name || field?.id || fallback, (field?.expands?.i18nMessages as I18nMessages | undefined)?.name, locale)
}

export function childValueContext(context: ObjectValueContext | undefined, segment: string | number, field?: ObjectPropertyMetadata): ObjectValueContext {
  return { ...context, field, path: [...(context?.path || []), segment] }
}

export function booleanValue(value: unknown, metadata?: ObjectValueType): boolean | undefined {
  if (typeof value === 'boolean') return value
  if (metadata?.type !== 'boolean' || !['string', 'number'].includes(typeof value)) return
  if (metadata.trueValue != null && String(value) === String(metadata.trueValue)) return true
  if (metadata.falseValue != null && String(value) === String(metadata.falseValue)) return false
}
