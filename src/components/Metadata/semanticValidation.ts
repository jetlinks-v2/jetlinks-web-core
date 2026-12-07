import type { MetadataDocument, MetadataItem, MetadataValueType } from './types'

/** Wire locations shared by semantic editing and authoring diagnostics. */
export const semanticFieldPaths = {
  observedAt:['presentation','observedAt'], quality:['presentation','quality'],
  contextProperty:['participation','contextProperty'], validFrom:['validity','from'],
  validTo:['validity','to'], labelProperty:['reference','labelProperty'],
} as const

export interface MetadataMappingError { field: string; mapping: string; target: string }

/** Authoring diagnostics only; a runtime record may legitimately omit authorized context or sample data. */
export function metadataMappingErrors(model: MetadataDocument): MetadataMappingError[] {
  const errors: MetadataMappingError[] = [], visited = new WeakSet<object>()
  function scope(fields: MetadataItem[], expands: Record<string, unknown> | undefined, path: string) {
    const byId = new Map(fields.map(field => [field.id, field]))
    function find(target: unknown) {
      if (typeof target !== 'string' || !target) return
      const parts = target.split('.')
      let field = byId.get(parts[0])
      for (const part of parts.slice(1)) {
        if (field?.valueType?.type !== 'object') return
        field = field.valueType.properties?.find((item: MetadataItem) => item.id === part)
      }
      return field
    }
    function check(owner: string, key: keyof typeof semanticFieldPaths, target: unknown, time = false) {
      const field = find(target)
      if (!field || time && !['long', 'date'].includes(field.valueType?.type)) {
        errors.push({ field: owner, mapping: semanticFieldPaths[key].join('.'), target: typeof target === 'string' ? target : '' })
      }
    }
    function validity(owner: string, value: unknown) {
      if (value == null) return
      const mapping = value as { from?: unknown; to?: unknown }
      check(owner, 'validFrom', mapping.from, true)
      if (mapping.to != null) check(owner, 'validTo', mapping.to, true)
    }
    validity(path, expands?.validity)
    for (const field of fields) {
      const owner = `${path}.${field.id}`, hints = field.expands
      validity(owner, hints?.validity)
      for (const key of ['observedAt', 'quality', 'labelProperty'] as const) {
        const [group, field] = semanticFieldPaths[key], target = hints?.[group]?.[field]
        if (target != null && !(key === 'labelProperty' && target === '')) check(owner, key, target, key === 'observedAt')
      }
      if (hints?.participation != null) {
        const target = hints.participation[semanticFieldPaths.contextProperty[1]]
        const context = typeof target === 'string' ? byId.get(target) : undefined
        if (!context?.expands?.reference?.targetType || !hints.reference?.targetType || !hints.semanticRole) {
          errors.push({ field: owner, mapping: semanticFieldPaths.contextProperty.join('.'), target: typeof target === 'string' ? target : '' })
        }
      }
      valueType(field.valueType, owner)
    }
  }
  function valueType(type: MetadataValueType | undefined, path: string) {
    if (!type || typeof type !== 'object' || visited.has(type)) return
    visited.add(type)
    if (type.type === 'array') valueType(type.elementType, `${path}[]`)
    else if (type.type === 'object') scope(type.properties || [], type.expands, path)
  }
  function document(value: MetadataDocument, path: string) {
    if (visited.has(value)) return
    visited.add(value)
    scope(value.properties || [], value.expands, `${path}properties`)
    for (const fn of value.functions || []) {
      scope(fn.inputs || [], undefined, `${path}functions.${fn.id}.inputs`)
      valueType(fn.output, `${path}functions.${fn.id}.output`)
    }
    for (const event of value.events || []) valueType(event.valueType, `${path}events.${event.id}`)
    if (Array.isArray(value.modules)) for (const module of value.modules) document(module, `${path}modules.${module.id}.`)
  }
  document(model, '')
  return errors
}
