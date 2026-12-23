<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ObjectInputValue from '../ObjectOverview/ObjectInputValue.vue'
import type { ObjectPropertyMetadata } from '../../object-capability/types'
import { sourceScalarType } from '../../data-capability/sourceSchema'
import { matchesValue, valueHint } from './catalog'

const props = defineProps<{ field: ObjectPropertyMetadata; value?: unknown; unit?: string; incomplete?: boolean; required?: boolean }>()
const emit = defineEmits<{ change: [value: unknown]; enter: [] }>()
const { t } = useI18n()
const numeric = computed(() => props.field.valueType.type !== 'enum' && sourceScalarType(props.field.valueType) === 'number')
// 数字和原位按钮使用相同的字宽和水平留白，前后语序由翻译决定。
const width = computed(() => numeric.value && props.value != null && props.value !== ''
  ? `min(12em, calc(${String(props.value).length}ch + 16px))` : undefined)
const error = computed(() => {
  const { field, value } = props
  if (value == null || value === '') {
    if (!props.required || !props.incomplete) return
  } else if (matchesValue(value, field)) return
  const hint = valueHint(field, value)
  return hint ? t('components.ProcessEditor.' + hint.key, hint.args)
    : t('components.ProcessEditor.complete', { name: field.name || field.id })
})
function enter(event: KeyboardEvent) {
  if (event.isComposing || event.defaultPrevented || (event.target as HTMLElement).closest('[role=combobox]')) return
  event.preventDefault()
  emit('enter')
}
</script>

<template>
  <a-tooltip :open="!!error" placement="topLeft" :trigger="[]" color="var(--ant-color-error, #cf1322)">
    <template #title><span role="alert">{{ error }}</span></template>
    <span class="step-value" :class="{ numeric, choice: ['boolean', 'enum'].includes(field.valueType.type), invalid: error }" @keydown.enter="enter">
      <span class="value-control" :style="{ width }">
        <ObjectInputValue preserve-number :field="field" :model-value="value" @update:model-value="emit('change', $event)" />
      </span>
      <span v-if="unit">{{ unit }}</span>
    </span>
  </a-tooltip>
</template>

<style scoped>
.step-value { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; vertical-align: middle; line-height: 1.6; white-space: nowrap; }
.value-control { display: inline-flex; min-width: 0; width: 9em; }
.choice .value-control { width: auto; max-width: 100%; }
.numeric .value-control { width: 4em; font-variant-numeric: tabular-nums; }
.numeric :deep(.ant-input-number-input-wrap) { display: flex; }
.step-value.invalid { --word-color: var(--ant-color-error, #cf1322); }
</style>
