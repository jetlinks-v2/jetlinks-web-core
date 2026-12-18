<script setup lang="ts">
import ValueItem from '../Search/Filter/ValueItem.vue'
import type { ConditionFilterTerm } from './types'
import { useConditionInlineComposer, conditionInlineComposerProps } from './useConditionInlineComposer'

const props = defineProps(conditionInlineComposerProps)
const emit = defineEmits<{
  (e: 'submit', value: ConditionFilterTerm): void
  (e: 'cancel'): void
  (e: 'columnChange', value?: string): void
}>()
const {
  rootRef, draftColumn, draftTermType, draftValue, currentColumn, isDirectInputMode, needsValueInput,
  resolvedPlaceholder, valuePlaceholder, fieldOptions, termTypeOptions, showTermType, filterFieldOption,
  setDraftValue, onDirectInput, onColumnSelect, onTermTypeChange, onApply
} = useConditionInlineComposer(props, emit)
</script>

<template>
  <div ref="rootRef" class="condition-inline-composer" :class="{ 'condition-inline-composer--direct': isDirectInputMode }">
    <a-select
      :value="draftColumn"
      class="condition-inline-composer__field"
      :placeholder="resolvedPlaceholder"
      :options="fieldOptions"
      :disabled="disabled"
      :bordered="false"
      show-search
      :filter-option="filterFieldOption"
      :dropdownMatchSelectWidth="false"
      @change="onColumnSelect"
    />
    <a-select
      v-if="showTermType"
      :value="draftTermType"
      class="condition-inline-composer__term"
      :options="termTypeOptions"
      :disabled="disabled"
      :bordered="false"
      :dropdownMatchSelectWidth="false"
      @change="onTermTypeChange"
    />
    <div v-if="needsValueInput" class="condition-inline-composer__value">
      <div class="condition-inline-composer__value-content">
        <slot
          name="value"
          :field="currentColumn"
          :term="term"
          :column="draftColumn"
          :termType="draftTermType"
          :value="draftValue"
          :setValue="setDraftValue"
          :submit="onApply"
        >
          <a-input
            v-if="isDirectInputMode"
            :value="draftValue"
            :placeholder="valuePlaceholder"
            :bordered="false"
            @input="onDirectInput"
            @pressEnter="onApply"
          />
          <ValueItem
            v-else
            :value="draftValue"
            :column="draftColumn"
            :termType="draftTermType"
            :show-action="false"
            embedded
            @update:value="setDraftValue"
          />
        </slot>
      </div>
    </div>
    <button class="condition-inline-composer__clear" type="button" :disabled="disabled" @click="emit('cancel')">
      <AIcon type="CloseOutlined" />
    </button>
  </div>
</template>

<style scoped>
.condition-inline-composer {
  display: inline-flex;
  align-items: center;
  flex: 0 1 auto;
  min-height: 1.875rem;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  gap: var(--space-1);
}
.condition-inline-composer__field,
.condition-inline-composer__term {
  min-width: 0;
  flex: 0 0 auto;
  max-width: 11.25rem;
}
.condition-inline-composer__value {
  display: inline-flex;
  align-items: center;
  flex: 0 1 auto;
  min-width: 3.75rem;
  max-width: 15rem;
  background: var(--color-jet-primary-soft);
  border: 1px solid var(--color-jet-primary-soft);
  border-radius: var(--radius-jet);
}
.condition-inline-composer__value-content {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  padding: 0 0.5rem;
}
.condition-inline-composer__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 1.5rem;
  height: 1.5rem;
  margin-right: 0.1875rem;
  color: var(--color-jet-text-disabled);
  background: transparent;
  border: 0;
  border-radius: 62.4375rem;
  cursor: pointer;
  transition: color 0.2s ease, background-color 0.2s ease;
}
.condition-inline-composer__clear:hover:not(:disabled) {
  color: var(--color-jet-text-disabled);
  background: color-mix(in srgb, var(--color-jet-text-secondary) 8%, transparent);
}
.condition-inline-composer__clear:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
.condition-inline-composer :deep(.ant-select) {
  display: flex;
  align-items: stretch;
}
.condition-inline-composer :deep(.ant-select-selector) {
  height: 1.875rem !important;
  padding: 0 0.625rem !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: var(--radius-jet) !important;
  box-shadow: none !important;
}
.condition-inline-composer :deep(.ant-select-selection-item),
.condition-inline-composer :deep(.ant-select-selection-placeholder) {
  display: flex;
  align-items: center;
  height: 1.875rem;
  font-size: var(--fs-14);
}
.condition-inline-composer :deep(.ant-select-selection-placeholder) {
  color: var(--color-jet-text-disabled);
}
.condition-inline-composer__field :deep(.ant-select-selector) {
  padding-inline-end: 1.75rem !important;
  background: var(--color-jet-primary-soft) !important;
  border: 1px solid var(--color-jet-primary-soft) !important;
}
.condition-inline-composer__field :deep(.ant-select-selection-item) {
  color: var(--color-jet-primary);
  font-weight: 500;
}
.condition-inline-composer__field :deep(.ant-select-arrow) {
  color: var(--color-jet-primary);
  right: 0.625rem;
}
.condition-inline-composer__term :deep(.ant-select-selector) {
  height: 1.875rem !important;
  padding: 0 1.375rem 0 0.625rem !important;
  background: var(--color-jet-primary-soft) !important;
  border: 1px solid var(--color-jet-primary-soft) !important;
}
.condition-inline-composer__term :deep(.ant-select-selection-item) {
  color: var(--color-jet-text-secondary);
  font-size: var(--fs-14);
  font-weight: 500;
}
.condition-inline-composer__term :deep(.ant-select-arrow) {
  color: var(--color-jet-text-secondary);
  right: 0.5rem;
  transform: scale(0.9);
}
.condition-inline-composer__value :deep(.filter-terms-value-item) {
  width: 100%;
  padding: 0;
  background: transparent;
  box-shadow: none;
}
.condition-inline-composer__value :deep(.ant-input),
.condition-inline-composer__value :deep(.ant-input-affix-wrapper),
.condition-inline-composer__value :deep(.ant-input-number),
.condition-inline-composer__value :deep(.ant-select-selector),
.condition-inline-composer__value :deep(.ant-picker) {
  background: transparent;
  border: 0;
  box-shadow: none;
}
.condition-inline-composer__value :deep(.ant-input) {
  height: 1.875rem;
  padding: 0;
  color: var(--color-jet-text);
  font-size: var(--fs-14);
}
.condition-inline-composer__value :deep(.ant-input::placeholder) {
  color: var(--color-jet-text-disabled);
}
.condition-inline-composer__value :deep(.ant-input:focus),
.condition-inline-composer__value :deep(.ant-input-focused),
.condition-inline-composer__value :deep(.ant-input-affix-wrapper-focused) {
  box-shadow: none;
}
.condition-inline-composer__value :deep(.ant-input-number) {
  width: 100%;
}
.condition-inline-composer__value :deep(.ant-select-selector),
.condition-inline-composer__value :deep(.ant-picker) {
  background: transparent !important;
}
.condition-inline-composer__value :deep(.ant-select-selection-item),
.condition-inline-composer__value :deep(.ant-picker-input input) {
  color: var(--color-jet-text);
  font-size: var(--fs-14);
}
.condition-inline-composer--direct .condition-inline-composer__value {
  background: transparent;
}
.condition-inline-composer--direct .condition-inline-composer__value-content {
  padding-right: 0;
}
.condition-inline-composer--direct :deep(.ant-input),
.condition-inline-composer--direct :deep(.ant-input:hover),
.condition-inline-composer--direct :deep(.ant-input:focus) {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
@media (max-width: 48rem) {
  .condition-inline-composer {
    gap: 0.375rem;
  }
  .condition-inline-composer__field,
  .condition-inline-composer__term,
  .condition-inline-composer__value {
    min-width: 0;
    max-width: none;
  }
  .condition-inline-composer__field {
    max-width: 9.375rem;
  }
}</style>
