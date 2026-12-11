<script setup lang="ts">
import { computed, ref } from 'vue'
import FormRenderer from '../components/Form/FormRenderer.vue'
import { useFormLocale } from '../components/Form/locale'
import type { FormMetadataBinding } from '../components/Form/metadata'
import type { FormAccess, FormValues } from '../components/Form/types'
import type { EntityFormMode, EntityFormSubmit } from './types'
import { createEntityForm } from './model'
import { useEntityFormExtensions } from './useEntityFormExtensions'

const props = withDefaults(defineProps<{
  point: string; mode: EntityFormMode; bindings: readonly FormMetadataBinding[]; values: FormValues; access?: FormAccess
  submit?: EntityFormSubmit; readonly?: boolean; showActions?: boolean; hideSingleSectionTitle?: boolean; fieldLayout?: 'stack' | 'inline'
  businessTypeId?: string
  context?: Pick<import('../field-renderers/types').FieldRenderContext, 'subject' | 'application'>
}>(), { showActions: true })
const emit = defineEmits<{ change: [patch: FormValues]; 'dirty-change': [dirty: boolean]; saved: [values: FormValues]; 'external-change': [keys: string[]] }>()
const { t: formText } = useFormLocale()
const contributions = useEntityFormExtensions()
const form = computed(() => createEntityForm({ point: props.point, mode: props.mode, bindings: props.bindings, values: props.values,
  businessTypeId: props.businessTypeId, context: props.context,
  access: props.access, contributions: contributions.value, basicLabel: formText('basicInformation'), extensionLabel: formText('additionalInformation'), conflictMessage: formText('fieldSetConflict'),
  message: (issue, params) => formText(issue, params || {}),
}))
const renderer = ref<InstanceType<typeof FormRenderer>>()
const submit = computed(() => props.submit ? async (changes: FormValues) => props.submit!(form.value.toPatch(changes)) : undefined)
function collect(options: { partial?: boolean } = {}) {
  const values = props.mode === 'create' ? renderer.value?.collect(options) : renderer.value?.collectChanges(options)
  return values ? form.value.toPatch(values) : undefined
}
defineExpose({ collect, restore: () => renderer.value?.restore(), save: () => renderer.value?.save(),
  saving: computed(() => renderer.value?.saving ?? false) })
</script>

<template>
  <FormRenderer ref="renderer" :fields="form.fields" :layout="form.layout" :values="form.values" :access="form.access"
    :validate="form.validate" :readonly="readonly || mode === 'view'" :submission="mode === 'create' ? 'create' : 'patch'"
    :submit="submit" :show-actions="showActions" :hide-single-section-title="hideSingleSectionTitle" :field-layout="fieldLayout" @change="emit('change', form.toPatch($event))" @dirty-change="emit('dirty-change', $event)"
    @saved="emit('saved', $event)" @external-change="emit('external-change', $event)" />
</template>
