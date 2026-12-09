import md5 from 'crypto-js/md5'
import { LocalStore } from '@jetlinks-web/utils'
import { getProjectIdFromLocation } from '../utils/project-path'
import { isProjectStorageEnabled } from '../utils/project-storage'
import { getRequestBaseApi } from '../utils/request-context'
import type { PersistedOperationBinding } from '../data-capability/types'
import type { ObjectFunctionMetadata, ObjectMember, ObjectReference, ObjectValueType } from './types'

const maximumEntries = 32, maximumBytes = 32768
interface Entry { key: string; schema: string; values: Record<string, unknown> }
function bucket() {
  const user = LocalStore.get('userId')
  return typeof user === 'string' && user ? `object-inputs:v1:${md5(JSON.stringify([user,
    isProjectStorageEnabled() ? getProjectIdFromLocation() : 'local', getRequestBaseApi()])).toString()}` : undefined
}

/** Preference eligibility only; the current model and form session still validate execution inputs. */
function rememberable(type: ObjectValueType, value: unknown): boolean {
  if (type.type === 'password') return false
  if (type.type === 'object') {
    if (!type.properties?.length || value != null && (typeof value !== 'object' || Array.isArray(value))) return false
    const record = value as Record<string, unknown> | null | undefined
    return type.properties.every(field => rememberable(field.valueType, record?.[field.id]))
      && Object.keys(record || {}).every(key => type.properties!.some(field => field.id === key))
  }
  if (type.type === 'array') return !!type.elementType && rememberable(type.elementType, undefined)
    && (value == null || Array.isArray(value) && value.every(item => rememberable(type.elementType!, item)))
  return ['string', 'text', 'boolean', 'date', 'enum', 'int', 'long', 'float', 'double', 'number'].includes(type.type)
    && (value == null || ['string', 'boolean', 'number'].includes(typeof value))
}

/** Mounted operation preference; it never stores bindings, resolved targets, receipts or credentials. */
export function operationInputMemory(object: ObjectReference | undefined, member: ObjectMember, binding?: PersistedOperationBinding) {
  const fields = (member.metadata as ObjectFunctionMetadata).inputs || []
  const key = JSON.stringify([object?.type, object?.id, member.ref.providerId, member.ref.kind, member.ref.id])
  let schema = ''
  try { schema = md5(JSON.stringify([binding, fields.map(field => [field.id, field.valueType, field.expands])])).toString() } catch { /* Non-JSON models have no browser preference. */ }
  let scope: string | undefined
  try { if (schema && object?.type && object.id) scope = bucket() } catch { /* Optional browser preferences. */ }
  function entries(): Entry[] {
    if (!scope || bucket() !== scope) return []
    const stored = LocalStore.get(scope)
    return Array.isArray(stored) ? stored.filter(row => row && typeof row.key === 'string' && typeof row.schema === 'string'
      && row.values && typeof row.values === 'object' && !Array.isArray(row.values)).slice(-maximumEntries) : []
  }
  function plain(values: Record<string, unknown>) {
    return Object.fromEntries(fields.filter(field => {
      return values[field.id] !== undefined && Object.hasOwn(values, field.id) && !Object.hasOwn(binding?.input || {}, field.id)
        && field.expands?.readOnly !== true && field.expands?.writable !== false && field.expands?.insertable !== false
        && rememberable(field.valueType, values[field.id])
    }).map(field => [field.id, values[field.id]]))
  }
  function read() {
    try {
      const entry = entries().find(row => row.key === key && row.schema === schema)
      return entry ? plain(entry.values) : {}
    } catch { return {} }
  }
  function remember(values: Record<string, unknown>) {
    try {
      if (!scope || bucket() !== scope) return
      const entry = { key, schema, values: plain(values) }
      if (!Object.keys(entry.values).length) { forget(); return }
      const encoded = JSON.stringify(entry)
      if (new TextEncoder().encode(encoded).byteLength > maximumBytes) return
      LocalStore.set(scope, [...entries().filter(row => row.key !== key), JSON.parse(encoded)].slice(-maximumEntries))
    } catch { /* Storage failure must not change the operation result or invite a duplicate dispatch. */ }
  }
  function forget() {
    try {
      const current = entries()
      if (scope && bucket() === scope && current.some(row => row.key === key)) LocalStore.set(scope, current.filter(row => row.key !== key))
    } catch { /* Optional preference. */ }
  }
  return { key: `${scope || ''}:${key}:${schema}`, read, remember, forget }
}
