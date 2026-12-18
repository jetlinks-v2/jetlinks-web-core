import type { objectCapabilitiesApi } from './api'
import type { ObjectPropertyMetadata, ObjectReferenceValue, PropertyReferenceMapping } from './types'
import { objectMembers } from './metadata'

/** Display selection never changes the stored ID or bypasses target-provider authorization. */
export async function readReferenceDisplay(type: string, ids: string[], property: NonNullable<PropertyReferenceMapping['displayProperty']>,
  api: ReturnType<typeof objectCapabilitiesApi>, signal?: AbortSignal) {
  const result = new Map<string, { value: unknown; metadata: ObjectPropertyMetadata }>()
  if (signal?.aborted) return result
  const models = await api.models(type, undefined, signal)
  const metadata = objectMembers(type, models).find(member => member.ref.kind === 'property' && member.ref.providerId === property.providerId && member.ref.id === property.id)?.metadata as ObjectPropertyMetadata | undefined
  if (!metadata || metadata.valueType.type === 'password') return result
  // Serialize one authorized read per target; cancellation stops the remainder of this request-local batch.
  for (const id of [...new Set(ids)]) {
    if (signal?.aborted) break
    try {
      const rows = await api.properties({ type, id }, property.providerId, [property.id], signal)
      const row = rows.find(row => row.property === property.id)
      if (row?.value != null && row.value !== '') result.set(id, { value: row.value, metadata })
    } catch { /* Retain the ordinary object summary when a display property cannot be read. */ }
  }
  return result
}

export async function resolveReferenceDisplays(values: ObjectReferenceValue[], api: ReturnType<typeof objectCapabilitiesApi>, signal?: AbortSignal) {
  const groups = new Map<string, { type: string; property: NonNullable<PropertyReferenceMapping['displayProperty']>; ids: Set<string> }>()
  for (const value of values) for (const item of value.items) {
    if (!value.displayProperty || item.unavailable) continue
    const key = JSON.stringify([item.type, value.displayProperty])
    if (!groups.has(key)) groups.set(key, { type: item.type, property: value.displayProperty, ids: new Set() })
    groups.get(key)!.ids.add(item.id)
  }
  const displays = new Map<string, Awaited<ReturnType<typeof readReferenceDisplay>>>()
  for (const [key, group] of groups) {
    if (signal?.aborted) break
    try { displays.set(key, await readReferenceDisplay(group.type, [...group.ids], group.property, api, signal)) }
    catch { displays.set(key, new Map()) }
  }
  return values.map(value => !value.displayProperty ? value : { ...value, items: value.items.map(item => {
    if (item.unavailable) return item
    const display = displays.get(JSON.stringify([item.type, value.displayProperty]))?.get(item.id)
    return { ...item, display, displayUnavailable: !display }
  }) })
}
