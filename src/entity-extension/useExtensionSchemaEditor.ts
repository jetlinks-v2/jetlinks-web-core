import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { Modal } from 'ant-design-vue'
import { cloneDeep, isEqual } from 'lodash-es'
import { extensionFieldValueType, extensionSchemaPageSize, type ExtensionField, type ExtensionFieldKind, type ExtensionSchema, type ExtensionTarget, type ExtensionSchemaApi } from './schema'
import { useFieldRenderers } from '../field-renderers/useFieldRenderers'
import { resolveFieldRenderer } from '../field-renderers/registry'
import { createUuid } from '../utils/uuid'

/** 字段定义使用原扩展接口独立保存；类别切换和迟到响应不能覆盖另一类别的草稿。 */
export function useExtensionSchemaEditor(options: { api: ExtensionSchemaApi; text: (key: string) => string }, type: Readonly<Ref<string>>, target: Readonly<Ref<ExtensionTarget | undefined>>, enabled: Readonly<Ref<boolean>>, pending: Readonly<Ref<boolean>> = ref(false)) {
  const t = options.text, extensionSchemaApi = options.api
  const renderers = useFieldRenderers()
  const schemas = ref<ExtensionSchema[]>([]), draft = ref<ExtensionSchema>(), baseline = shallowRef<ExtensionSchema>()
  const conditionBlocked = ref(false)
  const fieldId = ref(''), error = ref(''), loading = ref(false), saving = ref(false), pageIndex = ref(0), total = ref(0)
  const fieldEditing = ref(false), fieldKey = ref(''), fieldError = ref('')
  const fieldBackup = shallowRef<ExtensionField>()
  const schemaKey = ref(''), schemaKeyError = ref('')
  const newGroupOrigin = shallowRef<ExtensionSchema>()
  let generation = 0
  const dirty = computed(() => !!draft.value && (pending.value || !isEqual(draft.value, baseline.value)
    || fieldEditing.value && fieldKey.value !== fieldId.value
    || schemaKey.value !== draft.value.schemaKey))
  const editable = computed(() => enabled.value && !!target.value && !saving.value && !loading.value)
  const selectedField = computed(() => draft.value?.fields[fieldId.value])
  const collections = computed(() => {
    const rows = schemas.value.map(item => draft.value && item.id === draft.value.id ? draft.value : item)
    return draft.value && !rows.some(item => item.id === draft.value?.id) ? [...rows, draft.value] : rows
  })

  function closeField() { fieldEditing.value = false; fieldId.value = ''; fieldKey.value = ''; fieldError.value = ''; fieldBackup.value = undefined }
  watch(fieldId, value => { fieldKey.value = value }, { flush: 'sync' })
  function closeGroup() { schemaKey.value = draft.value?.schemaKey || ''; schemaKeyError.value = '' }
  function discard() {
    baseline.value ||= cloneDeep(newGroupOrigin.value)
    draft.value = cloneDeep(baseline.value); newGroupOrigin.value = undefined
    closeField(); closeGroup(); error.value = ''
  }
  function finishGroup() {
    if (!editable.value || !draft.value) return false
    schemaKeyError.value = baseline.value ? '' : setSchemaKey(schemaKey.value)
    if (schemaKeyError.value) return false
    return true
  }
  function finishField() {
    if (!fieldEditing.value) return true
    if (!editable.value || !selectedField.value) return false
    const field = selectedField.value
    if (field.expands?.ui?.renderer) {
      const resolution = resolveFieldRenderer(field.expands.ui.renderer, {
        property: { id: field.id, name: field.name, valueType: { type: extensionFieldValueType(field.type) }, expands: field.expands },
        path: ['customFields', draft.value!.schemaKey, field.id], options: field.expands.ui.options,
      }, renderers.value)
      if (resolution.status !== 'available') { fieldError.value = t('invalidEditor'); return false }
    }
    if (selectedField.value.expands?.reference && !selectedField.value.expands.reference.targetType) {
      fieldError.value = t('selectReferenceType')
      return false
    }
    if (selectedField.value.expands?.participation && (!selectedField.value.expands.semanticRole?.trim()
      || !draft.value?.fields[selectedField.value.expands.participation.contextProperty]?.expands?.reference?.targetType)) {
      fieldError.value = t('participationRequired')
      return false
    }
    fieldError.value = Object.keys(baseline.value?.fields || {}).includes(fieldId.value) ? '' : setFieldKey(fieldKey.value)
    if (fieldError.value) return false
    fieldEditing.value = false; fieldBackup.value = undefined; fieldKey.value = fieldId.value
    return true
  }
  function editField(id: string) {
    if (!editable.value || !draft.value || !Object.keys(draft.value.fields).includes(id) || fieldEditing.value && fieldId.value === id) return
    if (!finishGroup() || !finishField()) return
    fieldBackup.value = cloneDeep(draft.value.fields[id]); fieldId.value = id; fieldEditing.value = true
  }
  function cancelField() {
    if (!editable.value || !draft.value || !fieldEditing.value) return
    replaceField(cloneDeep(fieldBackup.value))
    closeField()
  }
  // 改名和撤销都保留原位置，同组参与声明跟随字段，避免旧标识复用后指向另一字段。
  function replaceField(next?: ExtensionField) {
    const schema = draft.value!
    schema.fields = Object.fromEntries(Object.entries(schema.fields).flatMap(([key, field]) => {
      if (key === fieldId.value) return next ? [[next.id, next]] : []
      const participation = field.expands?.participation
      if (next && participation?.contextProperty === fieldId.value) participation.contextProperty = next.id
      return [[key, field]]
    }))
  }
  async function beforeLeave() {
    if (saving.value) return false
    if (!dirty.value) return true
    return new Promise<boolean>(resolve => Modal.confirm({ title: t('discardChanges'),
      okText: t('discard'), cancelText: t('continue'),
      onOk: () => { discard(); resolve(true) }, onCancel: () => resolve(false) }))
  }
  async function load() {
    const token = ++generation
    loading.value = true; error.value = ''
    try {
      const value = enabled.value && target.value ? await extensionSchemaApi.list(target.value, pageIndex.value) : { data: [], total: 0 }
      if (token !== generation) return
      schemas.value = value.data; total.value = value.total
    } catch (cause) { if (token === generation) error.value = cause instanceof Error ? cause.message : String(cause) }
    finally { if (token === generation) loading.value = false }
  }
  watch(() => JSON.stringify([type.value, target.value, enabled.value]), () => {
    generation++; schemas.value = []; draft.value = undefined; baseline.value = undefined
    closeField(); closeGroup(); newGroupOrigin.value = undefined; pageIndex.value = 0; total.value = 0; saving.value = false
    void load()
  }, { immediate: true })
  async function select(schema: ExtensionSchema) {
    if (schema.id === draft.value?.id || !(await beforeLeave())) return
    baseline.value = cloneDeep(schema); draft.value = cloneDeep(schema); closeField(); closeGroup(); newGroupOrigin.value = undefined; error.value = ''
  }
  async function selectBusiness() {
    if (!(await beforeLeave())) return
    draft.value = undefined; baseline.value = undefined; closeField(); closeGroup(); newGroupOrigin.value = undefined; error.value = ''
  }
  async function create() {
    if (!editable.value || !target.value || !(await beforeLeave())) return
    newGroupOrigin.value = cloneDeep(baseline.value); baseline.value = undefined; closeField(); closeGroup(); error.value = ''
    draft.value = { id: createUuid(), schemaKey: `info_${createUuid().slice(0, 8)}`,
      assetType: target.value.target, bindingKey: target.value.bindingKeys[0],
      name: t('newFieldSet'), fields: {}, enabled: true, version: 0 }
    closeGroup()
  }
  function addField(fieldType: ExtensionFieldKind) {
    if (!draft.value || !editable.value || !finishGroup() || !finishField()) return
    const id = `field_${createUuid().slice(0, 8)}`
    draft.value.fields[id] = { id, name: t('newField'), type: fieldType === 'REFERENCE' ? 'STRING' : fieldType, required: false,
      ...(fieldType === 'REFERENCE' ? { expands: { reference: { targetType: '' } } } : {}),
      ...(fieldType === 'ENUM' ? { optionSource: { type: 'custom', items: [] } as const } : {}) }
    fieldBackup.value = undefined; fieldId.value = id; fieldEditing.value = true
  }
  function setSchemaKey(value: string): string {
    if (!draft.value || !editable.value || baseline.value) return t('savedKey')
    if (!/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(value)) return t('schemaKeyFormat')
    draft.value.schemaKey = value
    schemaKey.value = value
    return ''
  }
  function setFieldKey(value: string): string {
    if (!draft.value || !selectedField.value || !editable.value || Object.keys(baseline.value?.fields || {}).includes(fieldId.value)) return t('savedKey')
    if (!value.trim() || value.length > 64) return t('fieldKeyFormat')
    if (value === fieldId.value) return ''
    if (Object.keys(draft.value.fields).includes(value)) return t('duplicateFieldKey')
    replaceField({ ...selectedField.value, id: value })
    fieldId.value = value
    return ''
  }
  function addOption() {
    if (editable.value && selectedField.value?.optionSource?.type === 'custom') selectedField.value.optionSource.items.push({ value: createUuid(), text: t('newOption'), enabled: true })
  }
  async function save() {
    if (conditionBlocked.value || !draft.value || !dirty.value || !editable.value || !finishGroup() || !finishField()) return false
    const token = generation
    saving.value = true; error.value = ''
    try {
      const value = await extensionSchemaApi.save(cloneDeep(draft.value))
      if (token !== generation) return false
      if (!schemas.value.some(item => item.id === value.id)) total.value++
      schemas.value = [...schemas.value.filter(item => item.id !== value.id), value]
      draft.value = cloneDeep(value); baseline.value = cloneDeep(value); newGroupOrigin.value = undefined
      return true
    } catch (cause) { if (token === generation) error.value = cause instanceof Error ? cause.message : String(cause); return false }
    finally { if (token === generation) saving.value = false }
  }
  async function movePage(index: number) {
    if (!(await beforeLeave())) return
    pageIndex.value = index; draft.value = undefined; baseline.value = undefined; closeField(); closeGroup(); newGroupOrigin.value = undefined
    await load()
  }
  function preventUnload(event: BeforeUnloadEvent) {
    if (dirty.value || saving.value) { event.preventDefault(); event.returnValue = '' }
  }
  if (typeof window !== 'undefined') window.addEventListener('beforeunload', preventUnload)
  onBeforeUnmount(() => { generation++; if (typeof window !== 'undefined') window.removeEventListener('beforeunload', preventUnload) })
  return { schemas, collections, conditionBlocked, draft, baseline, fieldId, selectedField, fieldEditing, fieldKey, fieldError, dirty, editable, error, loading, saving,
    schemaKey, schemaKeyError, finishGroup,
    pageIndex, pageSize: extensionSchemaPageSize, total, load, select, selectBusiness, create, addField, editField, finishField, cancelField, setSchemaKey, setFieldKey, addOption, save, discard, beforeLeave, movePage }
}
