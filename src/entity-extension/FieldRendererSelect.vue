<script setup lang="ts">
import { computed } from 'vue'
import { Select } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useFieldRenderers } from '../field-renderers/useFieldRenderers'

const props = defineProps<{ modelValue?: string; valueType: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | undefined] }>()
const registry = useFieldRenderers()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { editor: '编辑方式', automatic: '使用默认编辑方式', unavailable: '当前不可用' },
  en: { editor: 'Editor', automatic: 'Use the default editor', unavailable: 'Unavailable' },
} })
const options = computed(() => {
  const items = [...registry.value].flatMap(([id, definition]) => definition?.editor && definition.valueTypes.includes(props.valueType)
    ? [{ value: id, label: definition.label?.() || id, disabled: false }] : [])
  if (props.modelValue && !items.some(item => item.value === props.modelValue)) items.push({ value: props.modelValue, label: t('unavailable'), disabled: true })
  return items
})
function update(value: unknown) {
  if (value == null || typeof value === 'string') emit('update:modelValue', value ?? undefined)
}
</script>
<template>
  <label class="field-renderer-select"><span>{{ t('editor') }}</span>
    <Select :value="modelValue" :options="options" :disabled="disabled" :placeholder="t('automatic')" :aria-label="t('editor')" allow-clear @update:value="update" />
  </label>
</template>
<style scoped>.field-renderer-select { display:grid; grid-template-columns:8rem minmax(0,1fr); align-items:center; gap:12px; padding:8px 0; }</style>
