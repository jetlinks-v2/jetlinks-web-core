import type { ObjectModel } from './types'

/** Event declarations are a catalog, never a polling or execution selection. */
export function objectModelSections(model: ObjectModel) {
  return [
    { id: 'properties', kind: 'properties' as const, items: model.properties || [] },
    { id: 'query', kind: 'functions' as const, items: model.functions?.filter(item => item.expands?.functionKind === 'query') || [] },
    { id: 'action', kind: 'functions' as const, items: model.functions?.filter(item => item.expands?.functionKind === 'action') || [] },
    { id: 'events', kind: 'events' as const, items: model.events || [] },
    { id: 'functions', kind: 'functions' as const, items: model.functions?.filter(item => !['query', 'action'].includes(String(item.expands?.functionKind))) || [] },
  ].filter(section => section.items.length)
}
