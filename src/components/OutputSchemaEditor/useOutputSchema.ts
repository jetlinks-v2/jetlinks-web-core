import { computed } from 'vue'
import type { OutputSchemaField, OutputSchemaFieldType } from './types'

export interface OutputSchemaProps {
  modelValue?: OutputSchemaField[]
  readonly?: boolean
}

export type OutputSchemaEvents = {
  (e: 'update:modelValue', value: OutputSchemaField[]): void
}

/** 管理输出字段草稿和校验。 */
export function useOutputSchema(
  props: Readonly<OutputSchemaProps & Required<Pick<OutputSchemaProps, 'modelValue' | 'readonly'>>>,
  emit: OutputSchemaEvents
) {
  const FIELD_TYPES: OutputSchemaFieldType[] = ['boolean', 'number', 'string', 'enum', 'bbox', 'array', 'object']

  const fields = computed(() => props.modelValue)

  function cloneFields(): OutputSchemaField[] {
    return props.modelValue.map((field) => ({
      ...field,
      enumValues: field.enumValues ? [...field.enumValues] : undefined
    }))
  }

  function updateField(index: number, patch: Partial<OutputSchemaField>) {
    if (props.readonly) return
    const next = cloneFields()
    next[index] = normalizeField({ ...next[index], ...patch })
    emit('update:modelValue', next)
  }

  function updateType(index: number, type: OutputSchemaFieldType) {
    if (props.readonly) return
    const patch: Partial<OutputSchemaField> = { type }
    if (type !== 'enum') patch.enumValues = undefined
    if (type !== 'number') {
      patch.min = undefined
      patch.max = undefined
    }
    updateField(index, patch)
  }

  function updateEnum(index: number, text: string) {
    if (props.readonly) return
    updateField(index, {
      enumValues: text
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    })
  }

  function updateNumber(index: number, key: 'min' | 'max', value: string) {
    if (props.readonly) return
    const n = Number(value)
    updateField(index, { [key]: value.trim() === '' || Number.isNaN(n) ? undefined : n })
  }

  function addField() {
    if (props.readonly) return
    const next = cloneFields()
    const count = next.length + 1
    next.push({
      key: `field_${count}`,
      label: `字段 ${count}`,
      type: 'string'
    })
    emit('update:modelValue', next)
  }

  function deleteField(index: number) {
    if (props.readonly || props.modelValue.length <= 1) return
    const next = cloneFields()
    next.splice(index, 1)
    emit('update:modelValue', next)
  }

  function normalizeField(field: OutputSchemaField): OutputSchemaField {
    return {
      ...field,
      key: field.key.trim(),
      label: field.label.trim(),
      description: field.description?.trim() || undefined
    }
  }

  function enumText(field: OutputSchemaField): string {
    return field.enumValues?.join(', ') ?? ''
  }

  function inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value
  }

  return {
    FIELD_TYPES,
    fields,
    updateField,
    updateType,
    updateEnum,
    updateNumber,
    addField,
    deleteField,
    enumText,
    inputValue
  }
}
