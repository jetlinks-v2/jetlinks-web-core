import { objectMemberContentGroup } from '../../object-capability/content'
import type { ObjectMember, ObjectPropertyMetadata } from '../../object-capability/types'

/** One semantic glyph for member menus, field cards and inline choices. */
export function getObjectMemberIcon(member: ObjectMember | string): string {
  if (typeof member !== 'string') {
    if (member.ref.kind === 'action') return 'ThunderboltOutlined'
    if (member.ref.kind === 'query') return 'DatabaseOutlined'
    if (objectMemberContentGroup(member) === 'references') return 'LinkOutlined'
  }
  const type = (typeof member === 'string' ? member : (member.metadata as ObjectPropertyMetadata).valueType?.type || '').toLowerCase()
  if (['int', 'long', 'float', 'double', 'decimal', 'number'].includes(type)) return 'FieldNumberOutlined'
  return ({ reference: 'LinkOutlined', date: 'ClockCircleOutlined', datetime: 'ClockCircleOutlined', boolean: 'CheckSquareOutlined', enum: 'UnorderedListOutlined', object: 'CodeOutlined', json: 'CodeOutlined', array: 'UnorderedListOutlined' } as Record<string, string>)[type] || 'FontSizeOutlined'
}
