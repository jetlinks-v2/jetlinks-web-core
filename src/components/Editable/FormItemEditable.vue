<template>
  <a-form-item :rules="rules" :name="name" validate-first>
    <template #label>
      <slot name="label">{{ label }}</slot>
    </template>
    <Editable
        :value="value"
        :type="type"
        :componentProps="componentProps"
        @change="onChange"
    />
  </a-form-item>
</template>

<script setup lang="ts">
import type { FormItemProps } from 'ant-design-vue'
import Editable from './index.vue'
import type { EditableFieldProps } from './useEditableField'

withDefaults(defineProps<EditableFieldProps & { label?: string; rules?: FormItemProps['rules']; name?: FormItemProps['name'] }>(), {
  type: 'string', componentProps: () => ({}), label: '', rules: () => []
})
const emit = defineEmits<{ 'update:value': [value: unknown]; change: [value: unknown] }>()
function onChange(value: unknown) {
  emit('update:value', value)
  emit('change', value)
}
</script>
