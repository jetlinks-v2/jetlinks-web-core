<script setup lang="ts">
import { computed, ref, toRaw, watch } from 'vue'
import { isEqual } from 'lodash-es'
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
import type { FormLayout, FormValues } from '../Form/types'
import type { ObjectMember, ObjectPropertyMetadata, ObjectReference } from '../../object-capability/types'
import { objectOverviewMessages } from './messages'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectValuePresentation } from '../../object-capability/presentations'
import { valueSemantics } from '../../object-capability/valueDisplay'

const props = defineProps<{ fields: ObjectPropertyMetadata[]; modelValue: Record<string, unknown>; object?: ObjectReference; member?: ObjectMember; readonly?: boolean; disabled?: boolean; options?: Record<string, Array<{ value: string; label: string }>>; optionsLoading?: boolean }>()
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
let emitted: Record<string, unknown> | undefined
function publish(value: Record<string, unknown>) { emitted = value; emit('update:modelValue', value) }
function change(changes: FormValues) {
  if (locked.value) return
  const value = { ...props.modelValue, ...form.value.toPatch(changes) }
  if (!isEqual(value, props.modelValue)) publish(value)
}
watch(() => props.modelValue, value => {
  if (toRaw(value) === emitted) return
  renderer.value?.restore()
  refreshReferences()
})
/** The shared renderer accepts the active editor and validates the group; the host owns dispatch. */
function accept() {
  if (locked.value) return
  const values = renderer.value?.collect()
  if (!values) return
  const value = { ...props.modelValue, ...form.value.toPatch(values) }
  publish(value)
  return value
}
defineExpose({ accept })
</script>
<template>
  <FormRenderer ref="renderer" class="object-parameters" :fields="form.fields" :layout="layout" :values="form.values" :access="form.access" :validate="form.validate" :readonly="locked" :show-actions="false" @change="change" @dirty-change="emit('dirty-change', $event)">
    <template v-for="item in customFields" :key="item.key" #[`value-${item.renderer}`]="scope">
      <span v-if="scope.value == null">{{ t(readonly || disabled ? 'parameterOmitted' : field(item.key).expands?.required ? 'parameterRequired' : 'parameterUnset') }}</span>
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
</template>
<style scoped>
.object-parameters { min-width:0; }
.object-parameters__editing-actions { display:flex; justify-content:flex-end; gap:var(--space-2); margin-top:var(--space-2); }
</style>
