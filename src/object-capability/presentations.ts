import type { ObjectPresentation } from '../types/object-presentation'
import type { ObjectMemberRef, ObjectReference, ObjectLink } from './types'
import { objectMemberPresentations, objectSectionPresentations, objectValuePresentations, objectLinkPresentations } from './sections'

/** One projection for every host; collisions never depend on module loading order. */
export function objectPresentationRegistry(entries: ObjectPresentation[], businessTypeId?: string): Map<string, ObjectPresentation> {
  entries = entries.filter(entry => !entry.businessTypes?.length || !!businessTypeId && entry.businessTypes.includes(businessTypeId))
  const result = new Map<string, ObjectPresentation>()
  for (const typeId of new Set(entries.map(entry => entry.typeId))) {
    const owners = entries.filter(entry => entry.typeId === typeId)
    const unique = <T>(read: (entry: ObjectPresentation) => T[], key: string): T | undefined => {
      const scoped = owners.filter(entry => entry.businessTypes?.length).flatMap(read)
      const values = scoped.length ? scoped : owners.filter(entry => !entry.businessTypes?.length).flatMap(read)
      if (values.length > 1) console.warn('Conflicting object presentation registrations', { type: typeId, key })
      return values.length === 1 ? values[0] : undefined
    }
    const fields = owners.flatMap(entry => entry.fields)
    const queries = owners.flatMap(entry => Object.entries(entry.queries || {}))
    const entry: ObjectPresentation = {
      typeId,
      ...(owners.some(entry => entry.create) ? {
        create: unique(entry => entry.create ? [entry.create] : [], 'create') ?? null
      } : {}),
      fields: [...new Set(fields.map(field => field.key))].flatMap(key => {
        const field = unique(entry => entry.fields.filter(field => field.key === key), `field:${key}`)
        return field ? [field] : []
      }),
      queries: Object.fromEntries([...new Set(queries.map(([key]) => key))].flatMap(key => {
        const query = unique(entry => Object.entries(entry.queries || {}).filter(([id]) => id === key).map(([, value]) => value), `query:${key}`)
        return query ? [[key, query]] : []
      })),
      members: objectMemberPresentations(typeId, entries, businessTypeId),
      values: objectValuePresentations(typeId, entries, businessTypeId),
      sections: objectSectionPresentations(typeId, entries, businessTypeId),
      links: objectLinkPresentations(typeId, entries, businessTypeId),
      directorySearchById: owners.some(entry => entry.directorySearchById),
      directorySubtitle: unique(entry => entry.directorySubtitle ? [entry.directorySubtitle] : [], 'directorySubtitle'),
      directory: unique(entry => entry.directory ? [entry.directory] : [], 'directory'),
      detail: unique(entry => entry.detail ? [entry.detail] : [], 'detail'),
      preview: unique(entry => entry.preview ? [entry.preview] : [], 'preview'),
      record: unique(entry => entry.record ? [entry.record] : [], 'record'),
      goals: unique(entry => entry.goals ? [entry.goals] : [], 'goals'),
      open: unique(entry => entry.open ? [entry.open] : [], 'open'),
      lineage: owners.some(entry => entry.lineage)
    }
    result.set(typeId, entry)
  }
  return result
}

/** Multiple declared meanings must not pick a renderer by registration or field order. */
export function objectValuePresentation(type: string | undefined, semantics: readonly string[], registry: Map<string, ObjectPresentation>) {
  const matches = objectPresentation(type, registry)?.values?.filter(value => semantics.includes(value.semanticType)) || []
  if (matches.length > 1) console.warn('Conflicting semantic value presentations; using the generic view', { type, semantics })
  return matches.length === 1 ? matches[0] : undefined
}

export function objectPresentation(type: string | undefined, registry: Map<string, ObjectPresentation>) {
  return registry.get(type || '') || registry.get('*')
}

export function objectMemberPresentation(member: ObjectMemberRef, registry: Map<string, ObjectPresentation>) {
  return objectPresentation(member.type, registry)?.members?.find(item =>
    item.ref.providerId === member.providerId && item.ref.kind === member.kind && item.ref.id === member.id)
}

export function objectLinkPresentation(object: ObjectReference, link: ObjectLink, registry: Map<string, ObjectPresentation>) {
  const source = link.reverse ? link.related.type : object.type
  const target = link.reverse ? object.type : link.related.type
  return objectPresentation(object.type, registry)?.links?.find(item => item.relation.objectType === source &&
    item.relation.targetType === target && item.relation.id === link.relationId)
}
