import { createMetadataForm, type FormMetadataBinding, type FormPropertyMetadata } from '../components/Form/metadata'
import type { FormLayout } from '../components/Form/types'
import type { EntityFormContribution, EntityFormExtension, EntityFormOptions } from './types'

/** Only the two protocol separators are structural; dots inside a field ID stay intact. */
export function entityFieldPath(id: string): readonly string[] {
  if (!id.startsWith('customFields.')) return [id]
  const separator = id.indexOf('.', 'customFields.'.length)
  if (separator < 0 || separator === id.length - 1) throw new Error('Invalid entity extension field path')
  return ['customFields', id.slice('customFields.'.length, separator), id.slice(separator + 1)]
}

export function bindEntityProperties(properties: readonly FormPropertyMetadata[], sourceId: string): FormMetadataBinding[] {
  return properties.map(property => ({ key: JSON.stringify([sourceId, property.id]), property, path: entityFieldPath(property.id) }))
}

export function entityFormContributions(modules: readonly { moduleId: string; entityFormExtensions?: Record<string, EntityFormExtension> }[]): EntityFormContribution[] {
  return modules.flatMap(module => Object.entries(module.entityFormExtensions || {}).map(([key, entry]) => ({ ...entry, id: `${module.moduleId}/${key}` })))
}

/** A type model only lists candidates. The source resolves conditional members on an authorized instance. */
export function availableForForm(property: Pick<FormPropertyMetadata, 'expands'>, mode: EntityFormOptions['mode']) {
  return mode !== 'create' || !Object.prototype.hasOwnProperty.call(property.expands ?? {}, 'appliesTo')
}

/** A pure projection: one metadata model, one value patch, and deterministic ownership of field sets. */
export function createEntityForm(options: EntityFormOptions) {
  const scope = options.context?.application || options.businessTypeId ? 'application' : 'subject'
  const contributions = options.contributions.filter(entry => entry.point === options.point && entry.contractVersion === 1
    && (!entry.scope || entry.scope === scope)
    && (!entry.businessTypeIds || (!!options.businessTypeId && entry.businessTypeIds.includes(options.businessTypeId)))
    && (!entry.modes || entry.modes.includes(options.mode)))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id, 'en'))
  const groups = new Map<string, FormMetadataBinding[]>()
  for (const binding of options.bindings) {
    if (!availableForForm(binding.property, options.mode)) continue
    const group = binding.path[0] === 'customFields' ? binding.path[1] : ''
    groups.set(group, [...(groups.get(group) || []), binding])
  }
  const conflicts = new Set<string>()
  const claimed = new Set<string>()
  const bindings: FormMetadataBinding[] = []
  const sections: FormLayout['sections'] = []
  function append(id: string, label: string, items: readonly FormMetadataBinding[], contribution?: EntityFormContribution) {
    if (!items.length) return
    const current = items.map(binding => {
      const ui = contribution?.fieldUI?.[binding.path.at(-1)!]
      const context = options.context ? { ...binding.context, ...options.context } : binding.context
      return { ...binding, context, ...(ui ? { renderer: ui.renderer ?? binding.renderer, rendererOptions: ui.options ?? binding.rendererOptions } : {}) }
    })
    bindings.push(...current)
    sections.push({ id, label, items: current.map(binding => ({ key: binding.key })) })
  }
  append('basic', options.basicLabel, groups.get('') || [])
  for (const contribution of contributions) {
    const group = contribution.source?.extensionKey
    if (!group || claimed.has(group)) continue
    claimed.add(group)
    const items = groups.get(group) || []
    const duplicate = contributions.filter(item => item.source?.extensionKey === group).length > 1
    if (duplicate) items.forEach(item => conflicts.add(item.key))
    append(contribution.id, contribution.label(), items, duplicate ? undefined : contribution)
  }
  for (const [group, items] of groups) if (group && !claimed.has(group)) append(`extension:${group}`, options.extensionLabel, items)
  const access = options.mode === 'view' ? Object.fromEntries(Object.entries(options.access || {}).map(([key, access]) =>
    [key, typeof access === 'object' ? { ...access, writable: false } : access === 'write' ? 'read' : access])) : options.access
  const form = createMetadataForm(bindings, options.values, { ...options, access, operation: options.mode === 'create' ? 'create' : 'update' })
  return { ...form, fields: form.fields.map(field => conflicts.has(field.key) ? { ...field, editorUnavailable: options.conflictMessage } : field),
    layout: { version: 1, sections } satisfies FormLayout, conflicts: [...conflicts],
    toPatch(changes: Parameters<typeof form.toPatch>[0]) {
      if (Object.keys(changes).some(key => conflicts.has(key))) throw new Error(options.conflictMessage)
      return form.toPatch(changes)
    },
  }
}
