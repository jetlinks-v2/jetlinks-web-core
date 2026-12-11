import type { FieldRenderContext, FieldRendererModule, FieldRendererRegistry, FieldRendererResolution } from './types'

/** Duplicate declarations remain unusable; module loading order never chooses an owner. */
export function fieldRendererRegistry(modules: readonly FieldRendererModule[]): FieldRendererRegistry {
  const result = new Map<string, NonNullable<FieldRendererModule['fieldRenderers']>[string] | undefined>()
  for (const module of modules) for (const [name, definition] of Object.entries(module.fieldRenderers || {})) {
    const id = `${module.moduleId}/${name}`
    result.set(id, result.has(id) ? undefined : definition)
  }
  return result
}

export function resolveFieldRenderer(id: string, context: FieldRenderContext, registry: FieldRendererRegistry): FieldRendererResolution {
  if (!registry.has(id)) return { status: 'missing' }
  const definition = registry.get(id)
  if (!definition) return { status: 'conflict' }
  if (!definition.valueTypes?.includes(context.property.valueType.type)) return { status: 'incompatible' }
  try {
    if (definition.validateOptions?.(context.options || {})) return { status: 'invalid' }
  } catch { return { status: 'invalid' } }
  return { status: 'available', definition }
}
