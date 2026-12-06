<script setup lang="ts">
import { computed, ref, toRaw, watch } from 'vue'
import { cloneDeep } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import InlineEditForm from '../InlineEditForm/index.vue'
import type { InlineEditFieldDefinition } from '../InlineEditForm/types'
import { i18nText } from '../I18n/text'
import type { I18nMessages } from '../I18n/types'
import ObjectMemberValue from './ObjectMemberValue.vue'
import ObjectInputValue from './ObjectInputValue.vue'
import ObjectReferenceSelect from './ObjectReferenceSelect.vue'
import type { ObjectMember, ObjectPropertyMetadata, ObjectReference } from '../../object-capability/types'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ fields: ObjectPropertyMetadata[]; modelValue: Record<string, unknown>; object?: ObjectReference; member?: ObjectMember; readonly?: boolean; disabled?: boolean; options?: Record<string, Array<{ value: string; label: string }>>; optionsLoading?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: Record<string, unknown>] }>()
const { t, locale } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const draft = ref(cloneDeep(props.modelValue)), accepted = ref(cloneDeep(props.modelValue)), revision = ref(0)
const names = ref<Record<string, { id: string; type?: string; name?: string }>>({})
let emitted: Record<string, unknown> | undefined
watch(() => props.modelValue, value => {
  if (toRaw(value) === emitted) return
  draft.value = cloneDeep(value); accepted.value = cloneDeep(value)
  names.value = Object.fromEntries(Object.entries(names.value).filter(([id, item]) => item.id === value[id] && props.fields.find(field => field.id === id)?.expands?.reference?.targetType === item.type))
  revision.value++
})
const field = (id: string) => props.fields.find(item => item.id === id)!
const label = (item: ObjectPropertyMetadata) => i18nText(item.name || item.id, (item.expands?.i18nMessages as I18nMessages | undefined)?.name, locale.value)
const groups = computed(() => [{ key: 'parameters', fields: props.fields.map(item => ({
  key: item.id, label: label(item), editor: 'custom', value: draft.value[item.id], initialValue: accepted.value[item.id],
  readonly: props.readonly, emptyText: t(item.expands?.required ? 'parameterRequired' : 'parameterUnset'),
} satisfies InlineEditFieldDefinition)) }])
const messages = computed(() => ({ save: t('parameterDone'), cancel: t('cancel'), empty: t('parameterUnset'), saving: t('loading'), failed: t('unavailable') }))
function publish(value: Record<string, unknown>) { emitted = value; emit('update:modelValue', value) }
function commit(id: string, value: unknown) {
  accepted.value = { ...accepted.value, [id]: cloneDeep(value) }
  publish(cloneDeep(accepted.value))
  return Promise.resolve({ ok: true })
}
/** Accept the current local drafts before an explicit query or prepare; never submit a business operation. */
function accept() {
  const value = cloneDeep(draft.value)
  accepted.value = cloneDeep(value); revision.value++; publish(value)
  return value
}
function choices(id: string) {
  const type = field(id).valueType
  const options: Array<{ value: unknown; text?: string; textI18n?: Record<string, string> }> = type.type === 'boolean' ? [
    { value: type.trueValue ?? true, text: type.trueText || t('trueValue') },
    { value: type.falseValue ?? false, text: type.falseText || t('falseValue') },
  ] : type.type === 'enum' ? type.elements || [] : []
  return options.length <= 5 && options.every(item => ['string', 'number', 'boolean'].includes(typeof item.value))
    ? options.map(item => ({ ...item, text: i18nText(item.text || String(item.value), item.textI18n, locale.value) })) : []
}
function summary(id: string) {
  const value = accepted.value[id], type = field(id).valueType
  if (value == null) return t(props.readonly ? 'parameterOmitted' : field(id).expands?.required ? 'parameterRequired' : 'parameterUnset')
  if (type.type === 'password') return value === '' ? t(props.readonly ? 'parameterOmitted' : 'parameterUnset') : '••••••'
  const option = props.options?.[id]?.find(item => item.value === value)
  if (option) return option.label
  if (type.type === 'array' && Array.isArray(value)) return t('itemCount', { count: value.length })
  if (type.type === 'object' && typeof value === 'object') return t('itemCount', { count: Object.keys(value).length })
  if (field(id).expands?.reference && names.value[id]?.id === value) return names.value[id].name || String(value)
}
const reference = (id: string) => field(id).valueType.type === 'string' ? field(id).expands?.reference : undefined
const referenceValue = (value: unknown) => typeof value === 'string' ? value : undefined
defineExpose({ accept })
</script>
<template>
  <InlineEditForm :key="revision" class="object-parameters" layout="rows" :groups="groups" :messages="messages" :disabled="disabled" :submit="commit" @change="(id, value) => draft = { ...draft, [id]: value }">
    <template #display="{ field: item }">
      <span v-if="summary(item.key) !== undefined">{{ summary(item.key) }}</span>
      <ObjectMemberValue v-else :value="accepted[item.key]" :metadata="field(item.key)" :object="object" compact />
    </template>
    <template #editor="scope">
      <a-select v-if="options && scope.field.key in options" :id="scope.inputId" :value="referenceValue(scope.value)" :options="options[scope.field.key]" :loading="optionsLoading" :disabled="scope.disabled" :aria-labelledby="scope.labelId" show-search option-filter-prop="label" default-open @update:value="value => { scope.update(value); scope.commit() }" />
      <a-radio-group v-else-if="choices(scope.field.key).length" :id="scope.inputId" :value="scope.value" :disabled="scope.disabled" :aria-labelledby="scope.labelId" @update:value="value => { scope.update(value); scope.commit() }">
        <a-radio-button v-for="(option, index) in choices(scope.field.key)" :key="index" :value="option.value as string | number | boolean">{{ option.text }}</a-radio-button>
      </a-radio-group>
      <ObjectReferenceSelect v-else-if="reference(scope.field.key)" :reference="reference(scope.field.key)!" :value="referenceValue(scope.value)" :label="scope.field.label" :disabled="scope.disabled" :required="!!field(scope.field.key).expands?.required" @update:value="scope.update" @select="item => { if (item) names[scope.field.key] = item }" @confirm="scope.commit" @cancel="scope.cancel" />
      <template v-else>
        <ObjectInputValue :field="field(scope.field.key)" :model-value="scope.value" v-bind="{ context: { object, member, field: field(scope.field.key) } }" @update:model-value="scope.update" />
        <div class="object-parameters__editing-actions"><a-button type="text" size="small" @click="scope.cancel">{{ t('cancel') }}</a-button><a-button type="text" size="small" @click="scope.commit">{{ t('parameterDone') }}</a-button></div>
      </template>
    </template>
  </InlineEditForm>
</template>
<style scoped>
.object-parameters { min-width:0; }
.object-parameters__editing-actions { display:flex; justify-content:flex-end; gap:var(--space-2); margin-top:var(--space-2); }
</style>
