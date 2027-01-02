import type { ObjectFunctionMetadata, ObjectPresentationHints, ObjectPropertyMetadata, ObjectValueContext, ObjectValueType } from './types'
import dayjs from 'dayjs'
import { i18nText } from '../components/I18n/text'
import type { I18nMessages } from '../components/I18n/types'
import { presentationValue } from '../utils/presentationValue'
export { presentationValue, maskedValue } from '../utils/presentationValue'

export function valueFieldName(field: ObjectPropertyMetadata | ObjectFunctionMetadata | undefined, locale: string, fallback = '') {
  return i18nText(field?.name || field?.id || fallback, (field?.expands?.i18nMessages as I18nMessages | undefined)?.name, locale)
}

export const VALUE_BATCH_SIZE = 20
export const VALUE_PREVIEW_SIZE = 4
export const numericValueTypes = ['byte', 'short', 'int', 'long', 'float', 'double', 'number', 'decimal']
export const isValueRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
export function enumValueText(value: unknown, metadata?: ObjectValueType, locale = 'en'): string | undefined {
  const wrapped = metadata?.type === 'enum' && isValueRecord(value) && 'value' in value ? value : undefined
  const entry = metadata?.elements?.find(entry => String(entry.value) === String(wrapped ? wrapped.value : value))
  return entry ? i18nText(entry.text ?? String(entry.value), entry.textI18n, locale) : typeof wrapped?.text === 'string' ? wrapped.text : undefined
}
/** Called only for declared time fields; numeric date strings use the same milliseconds as core DateTimeType. */
export function dateValue(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string' || value === '') return
  const raw = typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value
  const parsed = typeof raw === 'number' && !Number.isSafeInteger(raw) ? undefined : dayjs(raw)
  return parsed?.isValid() ? parsed : undefined
}
/** Interpret declared boolean codes without treating unknown or missing values as false. */
export function booleanValue(value: unknown, metadata?: ObjectValueType): boolean | undefined {
  if (typeof value === 'boolean') return value
  if (metadata?.type !== 'boolean' || !['string', 'number'].includes(typeof value)) return
  if (metadata.trueValue != null && String(value) === String(metadata.trueValue)) return true
  if (metadata.falseValue != null && String(value) === String(metadata.falseValue)) return false
}
/** Inspect the rendered batch only; explicit enum/text schemas keep their own value display. */
export function isBooleanCollection(values: readonly unknown[], elementType?: ObjectValueType) {
  if (elementType?.type === 'boolean') return true
  if (elementType?.type && elementType.type !== 'unknown') return false
  return values.some(value => typeof value === 'boolean') && values.every(value => value == null || typeof value === 'boolean')
}
export function isStateFields(fields: readonly ObjectValueField[]) {
  return fields.length > 0 && fields.every(field => ['status', 'quality'].includes(fieldRole(field.metadata) || '')
    && !['object', 'array'].includes(field.metadata?.valueType.type || ''))
}
export const memberValueType = (metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata) =>
  (metadata as ObjectPropertyMetadata | undefined)?.valueType || (metadata as ObjectFunctionMetadata | undefined)?.output
export function fieldPresentation(metadata?: { expands?: Record<string, unknown> }): ObjectPresentationHints {
  const value = metadata?.expands?.presentation
  return isValueRecord(value) ? value : {}
}

/** 重点属性优先使用明确的展示声明，包含显式关闭。旧标记只在缺少声明时读取。 */
export function isKeyMetricProperty(property?: Record<string, unknown> | null): boolean {
  if (!property) return false
  const expands = isValueRecord(property.expands) ? property.expands : property
  const presentation = fieldPresentation({ expands })
  if (Object.hasOwn(presentation, 'primary')) return presentation.primary === true
  return [
    expands.focus, expands.focused, expands.attention, expands.concern,
    expands.keyMetric, expands.isKeyMetric, expands.showInOverview, property.isKeyMetric
  ].some(value => value === true || value === 'true' || value === 1 || value === '1')
}
export function fieldRole(metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata): string | undefined {
  const role = metadata?.expands?.semanticRole
  return role === 'value' ? 'result' : typeof role === 'string' ? role : undefined
}
/** Only for plotting and comparison. Keep the original reading for display. */
export function numericReading(value: unknown): number | undefined {
  const number = typeof value === 'string' && /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value) ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) ? number : undefined
}
export function presentationAttention(value: unknown, metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata) {
  const level = fieldPresentation(metadata).attention
  if (level !== 'info' && level !== 'warning' && level !== 'error') return
  const number = typeof value === 'number' || numericValueTypes.includes(memberValueType(metadata)?.type || '') ? numericReading(value) : undefined
  return value === true || (number !== undefined && number > 0) ? level : undefined
}
export interface ObjectValueField { id: string; metadata?: ObjectPropertyMetadata; value: unknown }
/** Only closed summaries may omit an explicitly declared numeric zero. Details keep every field. */
export function summaryValueFields(fields: ObjectValueField[]) {
  const visible = fields.filter(field => !(fieldPresentation(field.metadata).hideWhenZero === true &&
    (field.value === 0 || (typeof field.value === 'string' && numericValueTypes.includes(field.metadata?.valueType.type || '') && /^-?0+(?:\.0+)?$/.test(field.value)))))
  return [...visible.filter(field => fieldPresentation(field.metadata).primary === true), ...visible.filter(field => fieldPresentation(field.metadata).primary !== true)]
}

/** Preserve schema order and undeclared fields; keys remain whole segments. */
export function valueFields(value: Record<string, unknown>, metadata?: ObjectValueType): ObjectValueField[] {
  const fields = metadata?.properties || []
  const byId = new Map(fields.map(field => [field.id, field]))
  return [...new Set([...fields.map(field => field.id), ...Object.keys(value)])].map(id => ({
    id, metadata: byId.get(id), value: value[id]
  }))
}
export function childValueContext(context: ObjectValueContext | undefined, segment: string | number, field?: ObjectPropertyMetadata): ObjectValueContext {
  return { ...context, field, path: [...(context?.path || []), segment] }
}
export function valueSemantics(context?: ObjectValueContext, metadata?: ObjectValueType): string[] {
  const declared = context?.field?.expands?.semanticTypes
  return [...new Set([...(Array.isArray(declared) ? declared.filter((item): item is string => typeof item === 'string') : []),
    ...(metadata?.expands?.semanticTypes || [])])]
}
export function memberPresentationValue(value: unknown, member?: import('./types').ObjectMember, metadata = member?.metadata) {
  const type = memberValueType(metadata)
  return member && member.ref.kind !== 'property' && Array.isArray(value)
    ? value.map(item => presentationValue(item, type)) : presentationValue(value, type)
}
/** A result's observation paths are relative to its containing record and require declared object fields. */
export function observationFields(field: ObjectPropertyMetadata, value: Record<string, unknown>, metadata?: ObjectValueType) {
  const presentation = field.expands?.presentation as { observedAt?: unknown; quality?: unknown } | undefined
  function resolve(path: unknown) {
    if (typeof path !== 'string' || !path) return
    let current: unknown = value, type = metadata
    for (const segment of path.split('.')) {
      const property = type?.properties?.find(item => item.id === segment)
      if (!property || property.valueType.type === 'password' || !isValueRecord(current)) return
      current = current[segment]; type = property.valueType
    }
    return { value: current, metadata: type }
  }
  return { observedAt: resolve(presentation?.observedAt), quality: resolve(presentation?.quality) }
}

/** Object tables require a declared common element schema; mixed arrays retain their indices. */
export function valueTableColumns(metadata?: ObjectValueType, locale = 'en') {
  return metadata?.properties?.map(field => ({ key: `field:${field.id}`, title: valueFieldName(field, locale) })) || []
}
export function otherValueFields(value: Record<string, unknown>, metadata?: ObjectValueType) {
  return Object.fromEntries(Object.entries(value).filter(([id]) => !metadata?.properties?.some(field => field.id === id)))
}
