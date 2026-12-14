<script setup lang="ts">
import { Input } from 'ant-design-vue'
import type { FieldEditorProps } from '../../src/field-renderers'
defineProps<FieldEditorProps>()
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>()
</script>
<template>
  <Input.TextArea :value="typeof modelValue === 'string' ? modelValue : ''" :aria-label="context.property.name"
    :disabled="disabled" :readonly="readonly" :auto-size="{ minRows: 2, maxRows: 5 }"
    @update:value="emit('update:modelValue', $event)" />
</template>
