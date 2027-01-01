<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isRangeTermType } from '../Search/Filter/setting'
import { durationMillis, durationUnit, durationUnits } from './duration'

const props = withDefaults(defineProps<{ value?: number | number[]; termType?: string; range?: boolean }>(), { range: undefined })
const emit = defineEmits<{ (e: 'update:value', value: number | number[] | undefined): void }>()
const { t } = useI18n()
const unitOptions = computed(() => durationUnits.map(item => ({ value: item.value, label: t(item.labelKey) })))
const unit = ref(durationUnit(props.value))
const amounts = ref<Array<number | undefined>>([])
const range = computed(() => props.range ?? isRangeTermType(props.termType))
let emitted: unknown
watch(() => props.value, value => {
  if (JSON.stringify(value) === JSON.stringify(emitted) && amounts.value.length) return
  unit.value = durationUnit(value)
  amounts.value = (Array.isArray(value) ? value : [value]).map(item => typeof item === 'number' ? item / unit.value : undefined)
}, { immediate: true, deep: true })

const update = (index: number, value: unknown) => {
  amounts.value[index] = typeof value === 'number' ? value : undefined
  const values = amounts.value.map(amount => durationMillis(amount, unit.value))
  const valid = range.value ? values.length >= 2 && values[0] !== undefined && values[1] !== undefined && values[0] <= values[1] : values[0] !== undefined
  emitted = valid ? range.value ? values.slice(0, 2) : values[0] : undefined
  emit('update:value', emitted as number | number[] | undefined)
}
const changeUnit = (next: unknown) => {
  if (typeof next !== 'number' || !durationUnits.some(item => item.value === next)) return
  unit.value = next
  update(0, amounts.value[0])
}
</script>

<template>
  <div class="condition-duration-value">
    <a-input-number :value="amounts[0]" :min="0" :max="Number.MAX_SAFE_INTEGER / unit" :aria-label="t('components.ConditionFilter.duration.value')" @change="value => update(0, value)" />
    <template v-if="range">
      <span>{{ t('components.SearchFilter.valueItem.rangeTo') }}</span>
      <a-input-number :value="amounts[1]" :min="0" :max="Number.MAX_SAFE_INTEGER / unit" :aria-label="t('components.ConditionFilter.duration.end')" @change="value => update(1, value)" />
    </template>
    <a-select :value="unit" :aria-label="t('components.ConditionFilter.duration.unit')" :options="unitOptions" @change="changeUnit" />
  </div>
</template>

<style scoped>
.condition-duration-value { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.condition-duration-value .ant-input-number { flex: 1; min-width: 0; }
.condition-duration-value .ant-select { flex: none; min-width: 4.5rem; width: max-content; max-width: 100%; }
</style>
