import { computed } from 'vue'
import type { ObjectValueContext, ObjectValueType } from './types'
import { useObjectPresentationContext } from './useObjectPresentationContext'
import { useObjectPresentationRegistry } from './useObjectPresentationRegistry'
import { objectValuePresentation } from './presentations'
import { valueSemantics } from './valueDisplay'
import { objectFormValueType } from './editing'
import { useFieldRenderers } from '../field-renderers/useFieldRenderers'
import { resolveFieldRenderer } from '../field-renderers/registry'

/** Forms, data and operation parameters use one atomic renderer and the original field semantics. */
export function useObjectFieldRenderer(valueType: () => ObjectValueType | undefined, local: () => ObjectValueContext) {
  const context = useObjectPresentationContext(local)
  const presentations = useObjectPresentationRegistry(() => context.value.businessTypeId), renderers = useFieldRenderers()
  const renderContext = computed(() => ({ ...context.value,
    property: { ...context.value.field, id: context.value.field?.id || context.value.member?.ref.id || '',
      valueType: objectFormValueType(valueType() || { type: 'unknown' }) },
    path: context.value.path || [], subject: context.value.object,
    options: (context.value.field?.expands?.ui as { options?: Record<string, unknown> } | undefined)?.options,
  }))
  const id = computed(() => (context.value.field?.expands?.ui as { renderer?: string } | undefined)?.renderer ||
    objectValuePresentation(context.value.object?.type || context.value.member?.ref.type,
      valueSemantics(context.value, valueType()), presentations.value)?.renderer)
  const resolution = computed(() => id.value ? resolveFieldRenderer(id.value, renderContext.value, renderers.value) : undefined)
  const definition = computed(() => resolution.value?.status === 'available' ? resolution.value.definition : undefined)
  return { context, renderContext, id, resolution, definition, presentations }
}
