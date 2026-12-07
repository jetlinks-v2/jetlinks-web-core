import type { ObjectPropertyMetadata, ObjectValueContext, ObjectValueType } from './types'
import { i18nText } from '../components/I18n/text'
import type { I18nMessages } from '../components/I18n/types'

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
