import { computed, ref, type Ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { cloneDeep } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import { i18nText } from '../components/I18n/text'
import type { I18nMessages } from '../components/I18n/types'
import type { ObjectPropertyMetadata } from './types'
import { isFileValueType } from './fileValue'

export function useObjectArrayInput(
  field: Readonly<Ref<ObjectPropertyMetadata>>,
  value: Readonly<Ref<unknown>>,
  update: (value: unknown[]) => void
) {
  const container = ref<HTMLElement>()
  const { width } = useElementSize(container)
  const { locale } = useI18n()
  const compact = computed(() => width.value > 0 && width.value < 600)
  const element = computed(() => field.value.valueType.elementType || { type: 'string' })
  const rows = computed(() => (Array.isArray(value.value) ? value.value : []))
  const properties = computed(() => isFileValueType(element.value) ? [] : element.value.properties || [])
  const columns = computed(() => [
    ...properties.value.map((field, index) => ({
      key: index,
      title: i18nText(
        field.name || field.id,
        (field.expands?.i18nMessages as I18nMessages | undefined)?.name,
        locale.value
      )
    })),
    { key: properties.value.length, width: 100 }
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
  function remove(index: number) {
    update(rows.value.filter((_, position) => position !== index))
    finish()
  }
  return {
    container,
    compact,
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
    remove
  }
}
