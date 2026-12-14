import { computed, ref, type Ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { cloneDeep } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import { isValueRecord, valueFieldName } from './valueDisplay'
import type { ObjectPropertyMetadata } from './types'
import { isFileValueType } from './fileValue'

const actionWidth = 144
const minFieldWidth = 144

export function useObjectArrayInput(
  field: Readonly<Ref<ObjectPropertyMetadata>>,
  value: Readonly<Ref<unknown>>,
  update: (value: unknown[]) => void
) {
  const container = ref<HTMLElement>()
  const { width } = useElementSize(container)
  const { locale } = useI18n()
  const element = computed(() => field.value.valueType.elementType || { type: 'string' })
  const rows = computed(() => (Array.isArray(value.value) ? value.value : []))
  const properties = computed(() => (isFileValueType(element.value) ? [] : element.value.properties || []))
  // Size by the available field area, including when the host's splitter moves.
  const compact = computed(
    () => width.value > 0 && width.value < Math.max(600, properties.value.length * minFieldWidth + actionWidth)
  )
  // A semantic row can have its own registered editor. Keep it and nested editors intact.
  const inline = computed(
    () =>
      element.value.type === 'object' &&
      !element.value.expands?.semanticTypes?.length &&
      properties.value.every(
        ({ valueType }) => !['object', 'array', 'file', 'geoPoint', 'date'].includes(valueType.type)
      )
  )
  const columns = computed(() => [
    ...properties.value.map((property, index) => ({
      key: index,
      dataIndex: ['value', property.id],
      title: valueFieldName(property, locale.value),
      customCell: ({ key }: { key: number }) =>
        !inline.value && editing.value === key ? { colSpan: index === 0 ? properties.value.length : 0 } : {}
    })),
    { key: properties.value.length, width: actionWidth }
  ])
  const records = computed(() => rows.value.map((value, index) => ({ key: index, value })))
  const editing = ref<number>(),
    draft = ref<unknown>(),
    baseline = ref<unknown[]>([])
  const editorField = computed(() => ({ id: field.value.id, valueType: element.value }))
  function edit(index: number) {
    baseline.value = cloneDeep(rows.value)
    editing.value = index
    draft.value = cloneDeep(rows.value[index])
  }
  function add() {
    baseline.value = cloneDeep(rows.value)
    editing.value = rows.value.length
    draft.value =
      element.value.type === 'object'
        ? {}
        : element.value.type === 'array'
          ? []
          : element.value.type === 'string'
            ? ''
            : undefined
    updateDraft(draft.value)
  }
  function finish() {
    editing.value = undefined
    draft.value = undefined
  }
  function cancel() {
    update(cloneDeep(baseline.value))
    finish()
  }
  function updateDraft(value: unknown) {
    if (editing.value === undefined) return
    draft.value = value
    const next = [...rows.value]
    next[editing.value] = cloneDeep(value)
    update(next)
  }
  function updateCell(id: string, value: unknown) {
    updateDraft({ ...(isValueRecord(draft.value) ? draft.value : {}), [id]: value })
  }
  function remove(index: number) {
    update(rows.value.filter((_, position) => position !== index))
    finish()
  }
  return {
    container,
    compact,
    inline,
    element,
    rows,
    properties,
    columns,
    records,
    editorField,
    editing,
    draft,
    edit,
    add,
    cancel,
    confirm: finish,
    updateDraft,
    updateCell,
    remove
  }
}
