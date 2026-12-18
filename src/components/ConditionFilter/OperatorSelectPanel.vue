<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ConditionFilterField, ConditionTermOption } from './types'

const props = defineProps<{ options: ConditionTermOption[]; selected?: string; field?: ConditionFilterField }>()
defineEmits<{ select: [value: string] }>()
const { t } = useI18n()
const symbols: Record<string, string> = { eq: '=', not: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', in: '∈', nin: '∉', btw: '↔', nbtw: '↮' }
const icons: Record<string, string> = { like: 'SearchOutlined', nlike: 'StopOutlined', isnull: 'MinusOutlined', notnull: 'CheckCircleOutlined', exists: 'CheckCircleOutlined', missing: 'MinusCircleOutlined' }
function example(option: ConditionTermOption) {
  const key = `components.ConditionFilter.operatorExample.${option.value}`
  const search = props.field?.search
  const unit = search?.componentProps?.addonAfter
  const value = search?.type === 'number' ? `40${typeof unit === 'string' ? ` ${unit}` : ''}`
    : ['date', 'time', 'timeRange', 'rangePicker'].includes(search?.type || '') ? '2026-01-01'
      : String(Array.isArray(search?.options) ? search.options[0]?.label ?? 'abc' : 'abc')
  const text = t(key, { field: props.field?.title || '', value })
  return text === key ? option.shortDescription || '' : text
}
</script>

<template>
  <div class="condition-operators" role="menu">
    <button v-for="option in options" :key="option.value" type="button" role="menuitemradio"
      :aria-checked="selected === option.value" :title="option.description"
      class="condition-operators__option" :class="{ 'is-selected': selected === option.value }"
      @click.stop="$emit('select', option.value)">
      <span class="condition-operators__icon" aria-hidden="true"><span v-if="symbols[option.value]">{{ symbols[option.value] }}</span><AIcon v-else :type="icons[option.value] || 'FilterOutlined'" /></span>
      <span class="condition-operators__copy"><span class="condition-operators__label">{{ option.readableLabel || option.label }}</span><span v-if="example(option)" class="condition-operators__example">{{ example(option) }}</span></span>
      <AIcon v-if="selected === option.value" class="condition-operators__check" type="CheckOutlined" />
    </button>
  </div>
</template>

<style scoped>
.condition-operators { display:grid; width:280px; max-width:calc(100vw - 32px); max-height:min(480px,70vh); overflow:auto; padding:var(--space-1,4px); border:1px solid var(--color-jet-border-secondary); border-radius:var(--radius-jet-lg); background:var(--color-jet-bg-elevated); box-shadow:var(--jet-theme-shadow); }
.condition-operators__option { display:flex; align-items:center; gap:var(--space-3,12px); width:100%; padding:var(--space-2,8px); border:0; border-radius:var(--radius-jet-sm,4px); background:transparent; color:var(--color-jet-text); text-align:start; cursor:pointer; font:inherit; }
.condition-operators__option:hover, .condition-operators__option:focus-visible { background:var(--color-jet-fill-tertiary); outline:0; }
.condition-operators__option:focus-visible { outline:2px solid var(--color-jet-primary); outline-offset:-2px; }
.condition-operators__option.is-selected { background:var(--jet-theme-color-primary-bg,var(--color-jet-fill-tertiary)); }
.condition-operators__icon { display:flex; justify-content:center; align-items:center; width:24px; flex:none; color:var(--color-jet-text-secondary); font-size:18px; }
.condition-operators__copy { display:grid; gap:2px; min-width:0; flex:1; }
.condition-operators__label { font-size:14px; line-height:20px; }
.condition-operators__example { color:var(--color-jet-text-secondary); font-size:12px; line-height:18px; overflow-wrap:anywhere; }
.condition-operators__check, .is-selected .condition-operators__icon, .is-selected .condition-operators__label { color:var(--color-jet-primary); }
</style>
