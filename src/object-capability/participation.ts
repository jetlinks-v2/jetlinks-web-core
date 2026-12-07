import type { ObjectLink, ObjectMember, ObjectPropertyMetadata, ObjectReference } from './types'

export function participationContext(member: ObjectMember, members: readonly ObjectMember[]) {
  const field = member.metadata as ObjectPropertyMetadata
  const mapping = field.expands?.participation as { contextProperty?: string } | undefined
  if (!mapping?.contextProperty || !field.expands?.semanticRole) return undefined
  return members.find(item => item.ref.providerId === member.ref.providerId && item.ref.kind === 'property'
    && item.ref.id === mapping.contextProperty && !!(item.metadata as ObjectPropertyMetadata).expands?.reference)
}

/** 与后端相同的原字段映射；属性快照没有给出的时间和历史保持未知。 */
export function participationLinks(member: ObjectMember, related: ObjectReference[], values: ReadonlyMap<string, unknown>,
  record: ObjectReference | undefined, members: readonly ObjectMember[]): ObjectLink[] | undefined {
  const field = member.metadata as ObjectPropertyMetadata
  const context = participationContext(member, members)
  if (!field.expands?.participation || !field.expands.semanticRole || !field.expands.reference) return undefined
  const reference = context ? (context.metadata as ObjectPropertyMetadata).expands!.reference! : undefined
  const id = context ? values.get(context.ref.id) : undefined
  return related.map(target => ({ relationId: field.expands?.reference?.relationId || member.ref.id,
    reverse: field.expands?.reference?.reverse,
    semantic: typeof field.expands?.semantic === 'string' ? field.expands.semantic : undefined,
    related: target, role: field.expands!.semanticRole, slotId: member.ref.id, record,
    context: reference && (typeof id === 'string' && !!id || typeof id === 'number') ? { type: reference.targetType, id: String(id) } : undefined,
  }))
}

/** 只接受公共载荷中的显式联系；普通对象字段或名字不构成事实。 */
export function objectLinks(value: unknown): ObjectLink[] {
  if (!value || typeof value !== 'object' || !('$metadata' in value)) return []
  const metadata = value.$metadata as { relations?: unknown }
  return Array.isArray(metadata?.relations) ? metadata.relations.filter((link): link is ObjectLink =>
    link && typeof link === 'object' && typeof link.relationId === 'string'
    && typeof link.related?.type === 'string' && typeof link.related?.id === 'string') : []
}
