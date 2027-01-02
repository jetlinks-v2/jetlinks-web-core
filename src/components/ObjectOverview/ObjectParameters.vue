<script setup lang="ts">
import { computed, ref, toRaw, watch } from 'vue'
import { isEqual } from 'lodash-es'
import { compareNumber, isInteger, isNumber, isSafeNumber, splitNumber } from 'lossless-json'
import { isSourceNumber } from '../../data-capability/sourceSchema'
import { useI18n } from 'vue-i18n'
import FormRenderer from '../Form/FormRenderer.vue'
import { createMetadataForm } from '../Form/metadata'
import { useFormLocale } from '../Form/locale'
import { objectFormValueType } from '../../object-capability/editing'
import { useObjectParameterReferences } from '../../object-capability/useObjectParameterReferences'
import ObjectMemberValue from './ObjectMemberValue.vue'
import ObjectInputValue from './ObjectInputValue.vue'
import ObjectReferenceSelect from './ObjectReferenceSelect.vue'
import ObjectReferenceDisplay from './ObjectReferenceDisplay.vue'
import type { FormLayout, FormValidate, FormValues } from '../Form/types'
import type { ObjectMember, ObjectPropertyMetadata, ObjectReference } from '../../object-capability/types'
import { objectOverviewMessages } from './messages'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectValuePresentation } from '../../object-capability/presentations'
import { numericValueTypes, valueSemantics } from '../../object-capability/valueDisplay'
import { useObjectInputValidation } from '../../object-capability/useObjectInputValidation'

const props = defineProps<{ fields: ObjectPropertyMetadata[]; modelValue: Record<string, unknown>; object?: ObjectReference; member?: ObjectMember; readonly?: boolean; disabled?: boolean; inlineArrays?: boolean; options?: Record<string, Array<{ value: string; label: string }>>; optionsLoading?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: Record<string, unknown>]; 'dirty-change': [dirty: boolean] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const { t: formText } = useFormLocale()
const renderer = ref<InstanceType<typeof FormRenderer>>()
const context = useObjectPresentationContext(() => ({ ...(props.object ? { object: props.object } : {}), member: props.member,
  readonly: props.readonly, ...(props.disabled ? { active: false } : {}) }))
const locked = computed(() => !!(context.value.readonly || context.value.preview || context.value.active === false))
const presentations = useObjectPresentationRegistry(() => context.value.businessTypeId)
const { references, refresh: refreshReferences } = useObjectParameterReferences(() => props)
const form = computed(() => {
  const model = createMetadataForm(props.fields.map(property => {
    const original = property.valueType
    // Boolean wire values may be 0/1 or strings; standard typed choices retain the source protocol.
    const valueType = original.type === 'boolean' ? { ...original, type: 'enum', elements: [
      { value: original.trueValue ?? true, text: original.trueText || t('trueValue') },
      { value: original.falseValue ?? false, text: original.falseText || t('falseValue') },
    ] } : original
    const explicit = (property.expands?.ui as { renderer?: string } | undefined)?.renderer
    const renderer = explicit || objectValuePresentation(props.object?.type || props.member?.ref.type,
      valueSemantics({ field: property }, original), presentations.value)?.renderer
    return { key: property.id, path: [property.id], property: { ...property, valueType: objectFormValueType(valueType) }, renderer,
      options: props.options?.[property.id]?.map(option => ({ value: option.value, label: option.label })),
    }
  }), props.modelValue, { operation: 'create', access: Object.fromEntries(props.fields.map(field => [field.id, 'write' as const])),
    message: (issue, params) => params ? formText(issue, params) : formText(issue),
  })
  return { ...model, fields: model.fields.map(field => ({ ...field,
    inlineElement: props.inlineArrays && !field.renderer ? arrayElement(field.key) : undefined,
    renderContext: field.renderContext && { ...context.value, ...field.renderContext, subject: props.object },
    type: props.options && field.key in props.options ? 'enum' as const : field.type,
    renderer: field.type === 'custom' ? field.key : field.renderer,
  })) }
})
const layout = computed<FormLayout>(() => ({ version: 1, sections: [{ id: 'parameters', label: '', items: form.value.fields.map(field => ({
  key: field.key, span: field.type === 'custom' || field.type === 'textarea' ? 2 : 1,
})) }] }))
const customFields = computed(() => form.value.fields.filter(field => field.type === 'custom'))
const field = (id: string) => props.fields.find(item => item.id === id)!
const reference = (id: string) => field(id).valueType.type === 'string' ? field(id).expands?.reference : undefined
const referenceValue = (value: unknown) => typeof value === 'string' ? value : undefined
const arrayError = ref<string>()
const { validation } = useObjectInputValidation(error => { arrayError.value = error })
function arrayElement(id: string) {
  const { type, elementType } = field(id).valueType
  if (type !== 'array' || !elementType || elementType.type === 'array' || elementType.type === 'object') return
  return { id, valueType: elementType }
}
// The initial blank input is a placeholder, never a value in the submitted array.
function rows(value: unknown): unknown[] {
  return Array.isArray(value) && value.length ? value : [undefined]
}
function setItem(key: string, index: number, value: unknown) {
  const next = [...rows(props.modelValue[key])]
  const { valueType, expands } = field(key)
  const type = valueType.elementType?.type
  // 数值编辑器保留原文。仅在可无损还原时转回普通数值，长整数和高精度文本沿用原协议。
  next[index] = type && numericValueTypes.includes(type) && type !== 'long' && expands?.numericRepresentation !== 'decimal'
    && typeof value === 'string' && isNumber(value) && isSafeNumber(value) ? Number(value) : value
  change({ [key]: next })
}
// InputNumber can restore its last accepted value on blur, without emitting an update for invalid text.
function checkNumber(item: ObjectPropertyMetadata, index: number, event: Event) {
  if (!numericValueTypes.includes(item.valueType.type) || !(event.target instanceof HTMLInputElement)) return
  const text = event.target.value.trim()
  if (text && !Number.isFinite(Number(text))) setItem(item.id, index, undefined)
}
const validate: FormValidate = (value, current, values) => {
  const error = form.value.validate(value, current, values)
  if (error || !props.inlineArrays || !Array.isArray(value)) return error
  const element = form.value.fields.find(item => item.key === current.key)?.inlineElement?.valueType
  if (!element || !numericValueTypes.includes(element.type)) return
  const { type, min, max, scale } = element
  const decimal = field(current.key).expands?.numericRepresentation === 'decimal'
  for (const [index, item] of value.entries()) {
    const text = String(item)
    const invalid = (reason = formText('invalidNumber')) => t('rowNumber', { index: index + 1 }) + ' · ' + reason
    if (type === 'long' && typeof item === 'string') {
      if (!isInteger(item) || compareNumber(item, '-9223372036854775808') < 0 || compareNumber(item, '9223372036854775807') > 0) return invalid()
    } else if (decimal && typeof item === 'string') {
      if (!/^-?\d+(?:\.\d+)?$/.test(item)) return invalid()
      if (type !== 'double' && type !== 'float' && (!isSafeNumber(item) || !isSourceNumber(Number(item), type))) return invalid()
    } else if (typeof item !== 'number' || !isSourceNumber(item, type)) return invalid()
    if (min != null && compareNumber(text, String(min)) < 0) return invalid(formText('minimum', { value: String(min) }))
    if (max != null && compareNumber(text, String(max)) > 0) return invalid(formText('maximum', { value: String(max) }))
    if (typeof scale === 'number') {
      const { digits, exponent } = splitNumber(text)
      if (digits.length - 1 - exponent > scale) return invalid()
    }
  }
}
function removeItem(key: string, index: number) {
  validation(key + ':' + index)
  change({ [key]: rows(props.modelValue[key]).filter((_, position) => position !== index) })
}
let emitted: Record<string, unknown> | undefined
function publish(value: Record<string, unknown>) { emitted = value; emit('update:modelValue', value) }
function change(changes: FormValues) {
  if (locked.value) return
  const value = { ...props.modelValue, ...form.value.toPatch(changes) }
  if (!isEqual(value, props.modelValue)) publish(value)
  return value
}
watch(() => props.modelValue, value => {
  if (toRaw(value) === emitted) return
  renderer.value?.restore()
  refreshReferences()
})
/** The shared renderer accepts the active editor and validates the group; the host owns dispatch. */
function accept() {
  if (locked.value || arrayError.value) return
  // Validate the whole form, but keep untouched wire values when their editor uses a different representation.
  const changes = renderer.value?.collectChanges()
  if (changes) return change(changes)
}
defineExpose({ accept })
</script>
<template>
  <FormRenderer ref="renderer" class="object-parameters" :fields="form.fields" :layout="layout" :values="form.values" :access="form.access" :validate="validate" :readonly="locked" :show-actions="false" @change="change" @dirty-change="emit('dirty-change', $event)">
    <template v-for="item in customFields" :key="item.key" #[`value-${item.renderer}`]="scope">
      <div v-if="item.inlineElement && scope.edit && !locked" class="object-parameters__list">
        <div v-for="(value, index) in rows(scope.value)" :key="index" class="object-parameters__item">
          <label :aria-label="item.label" @input="checkNumber(item.inlineElement, index, $event)">
            <ObjectInputValue preserve-number :field="item.inlineElement" :model-value="value" :context="{ object, member, path: [item.key, index] }"
              @update:model-value="setItem(item.key, index, $event)" @validation="validation(item.key + ':' + index, $event)" />
          </label>
          <a-button v-if="rows(scope.value).length > 1" type="text" size="small" shape="circle"
            :aria-label="t('removeRow', { index: index + 1 })"
            @click="removeItem(item.key, index)">
            <AIcon type="MinusOutlined" />
          </a-button>
          <a-button v-if="index === rows(scope.value).length - 1" type="text" size="small" shape="circle"
            :aria-label="t('addRow')" @click="setItem(item.key, index + 1, undefined)">
            <AIcon type="PlusOutlined" />
          </a-button>
        </div>
      </div>
      <button v-else-if="scope.value == null && scope.edit && !locked" type="button" class="object-parameters__empty" @click="scope.edit">
        {{ t(field(item.key).expands?.required ? 'parameterRequired' : 'parameterUnset') }}
      </button>
      <span v-else-if="scope.value == null">{{ t('parameterOmitted') }}</span>
      <ObjectReferenceDisplay v-else-if="reference(item.key) && references[item.key]?.items[0]?.id === scope.value" :value="references[item.key]" :interactive="false" />
      <ObjectMemberValue v-else :value="scope.value" :metadata="field(item.key)" :object="object" compact />
    </template>
    <template v-for="item in customFields" :key="item.key" #[`editor-${item.renderer}`]="scope">
      <ObjectReferenceSelect v-if="reference(item.key)" :reference="reference(item.key)!" :owner="object" :value="referenceValue(scope.value)" :label="item.label" :disabled="locked" :required="item.required" @update:value="scope.update" @confirm="scope.confirm()" @cancel="scope.cancel" />
      <template v-else>
        <ObjectInputValue :field="field(item.key)" :model-value="scope.value" :aria-label="item.label" v-bind="{ context: { object, member, field: field(item.key) } }" @update:model-value="scope.update" @validation="scope.setError" />
        <div class="object-parameters__editing-actions"><a-button type="text" size="small" @click="scope.cancel">{{ t('cancel') }}</a-button><a-button type="text" size="small" @click="scope.confirm()">{{ t('parameterDone') }}</a-button></div>
      </template>
    </template>
  </FormRenderer>
  <small v-if="arrayError" role="alert" class="object-parameters__error">{{ arrayError }}</small>
</template>
<style scoped>
.object-parameters { min-width:0; }
.object-parameters:has(.object-parameters__list) { --fw-field-row-gap: var(--space-3); }
.object-parameters__error { color: var(--ant-color-error); }
.object-parameters :deep(.fw-value-target:has(.object-parameters__list)),
.object-parameters :deep(.fw-value-target:has(.object-parameters__list) > div) { width: 100%; }
.object-parameters :deep(.fw-value-target:has(.object-parameters__list) > .fw-edit-icon) { display: none; }
.object-parameters__list { display: grid; gap: var(--space-2); }
.object-parameters__item { display: flex; gap: var(--space-1); align-items: center; }
.object-parameters__item label { flex: 1; min-width: 0; }
.object-parameters__item :deep(.ant-select) { width: 100%; }
.object-parameters__item > .ant-btn { flex: none; color: var(--text-color-secondary); }
.object-parameters__empty { padding:0; border:0; background:transparent; color:var(--ant-color-link); font:inherit; cursor:pointer; }
.object-parameters__editing-actions { display:flex; justify-content:flex-end; gap:var(--space-2); margin-top:var(--space-2); }
</style>
