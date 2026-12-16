<script setup lang="ts">
import { onErrorCaptured, ref, watch } from 'vue'
import type { FieldEditorProps, FieldRendererDefinition } from './types'

const props = defineProps<FieldEditorProps & { definition: FieldRendererDefinition; unavailableMessage: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: unknown]; validation: [message: string | undefined] }>()
const failed = ref(false)
const pending = ref(false)
const inputError = ref<string>()
const semanticError = ref<string>()
function report() { emit('validation', failed.value || pending.value ? props.unavailableMessage : inputError.value || semanticError.value) }
function validation(message?: string) { inputError.value = message; report() }
function loading(value: boolean) { pending.value = value; report() }
watch(() => props.definition, () => { failed.value = false; inputError.value = undefined; report() })
watch([() => props.modelValue, () => props.definition, () => props.context], () => {
  try { semanticError.value = props.definition.validate?.(props.modelValue, props.context) }
  catch { semanticError.value = props.unavailableMessage }
  report()
}, { immediate: true, deep: true })
onErrorCaptured(() => { failed.value = true; report(); return false })
</script>

<template>
  <span v-if="failed" role="alert">{{ unavailableMessage }}</span>
  <Suspense v-else @pending="loading(true)" @resolve="loading(false)">
    <component :is="definition.editor" :model-value="modelValue" :context="context" :disabled="disabled" :readonly="readonly"
      @update:model-value="emit('update:modelValue', $event)" @validation="validation" />
    <template #fallback><span role="status">{{ unavailableMessage }}</span></template>
  </Suspense>
</template>
