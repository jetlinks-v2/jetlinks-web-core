<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { useConditionOptions, conditionOptionsProps } from './useConditionOptions'

const props = defineProps(conditionOptionsProps)
const emit = defineEmits<{
  (e: 'update:value', value: any): void
  (e: 'submit', options?: { close?: boolean; allowEmpty?: boolean }): void
}>()
const {
  $t, rootRef, keyword, innerLoading, loadingMore, showSearch, showCheckAll, keywordPlaceholder,
  emptyText, hintText, getOptionDescription, getOptionIcon, isImageIcon, displayOptions, checkedValueSet,
  visibleEnabledOptions, checkAllStatus, toggleOption, onToggleAll, onListScroll
} = useConditionOptions(props, emit)
</script>

<template>
  <div ref="rootRef" class="condition-option-panel">
    <div v-if="showSearch" class="condition-option-panel__search">
      <a-input
        v-model:value="keyword"
        allow-clear
        :placeholder="keywordPlaceholder"
      >
        <template #prefix>
          <AIcon type="SearchOutlined" />
        </template>
      </a-input>
    </div>

    <div
      v-if="showCheckAll && visibleEnabledOptions.length"
      class="condition-option-panel__toolbar"
    >
      <a-checkbox
        :checked="checkAllStatus.checked"
        :indeterminate="checkAllStatus.indeterminate"
        @change="onToggleAll"
      >
        {{ $t('components.ConditionFilter.optionPanel.selectAll') }}
      </a-checkbox>
    </div>

    <a-spin :spinning="innerLoading">
      <div class="condition-option-panel__list" @scroll.passive="onListScroll">
        <button
          v-for="option in displayOptions"
          :key="String(option.value)"
          class="condition-option-panel__item"
          :class="{ 'condition-option-panel__item--checked': checkedValueSet.has(String(option.value)) }"
          type="button"
          :disabled="option.disabled"
          @mousedown.prevent
          @click="toggleOption(option)"
        >
          <a-checkbox
            :checked="checkedValueSet.has(String(option.value))"
            :disabled="option.disabled"
          />
          <span v-if="getOptionIcon(option)" class="condition-option-panel__icon">
            <img v-if="isImageIcon(getOptionIcon(option))" :src="getFileReadUrl(getOptionIcon(option))" alt="" />
            <AIcon v-else :type="getOptionIcon(option)" />
          </span>
          <span class="condition-option-panel__content">
            <span class="condition-option-panel__label">{{ option.label }}</span>
            <span v-if="getOptionDescription(option)" class="condition-option-panel__description">
              {{ getOptionDescription(option) }}
            </span>
          </span>
        </button>

        <div v-if="!displayOptions.length && !innerLoading" class="condition-option-panel__empty">
          {{ emptyText }}
        </div>

        <div v-else-if="loadingMore" class="condition-option-panel__more">
          {{ $t('components.ConditionFilter.optionPanel.loadingMore') }}
        </div>
      </div>
    </a-spin>

    <div v-if="hintText" class="condition-option-panel__hint">
      {{ hintText }}
    </div>
  </div>
</template>

<style scoped>
.condition-option-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.condition-option-panel__search :deep(.ant-input-affix-wrapper) {
  border-radius: var(--radius-jet-lg);
}
.condition-option-panel__toolbar {
  padding: 0 0.125rem;
}
.condition-option-panel__list {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  max-height: 16.25rem;
  overflow-y: auto;
  margin: 0 -0.25rem;
}
.condition-option-panel__item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 2.375rem;
  padding: var(--space-2) var(--space-3);
  color: var(--color-jet-text);
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: var(--radius-jet-lg);
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.condition-option-panel__item:hover:not(:disabled) {
  background: var(--color-jet-primary-soft);
}
.condition-option-panel__item:disabled {
  cursor: not-allowed;
  opacity: 0.56;
}
.condition-option-panel__item--checked {
  background: var(--color-jet-primary-soft);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-jet-primary) 35%, var(--color-jet-bg-container));
}
.condition-option-panel__label {
  font-size: var(--fs-14);
  line-height: 1.25rem;
}
.condition-option-panel__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  gap: 0.125rem;
}
.condition-option-panel__description {
  overflow: hidden;
  color: var(--color-jet-text-disabled);
  font-size: var(--fs-12);
  line-height: 1.125rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.condition-option-panel__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.125rem;
  height: 1.125rem;
  color: var(--color-jet-primary);
  flex-shrink: 0;
}
.condition-option-panel__icon img {
  width: 1.125rem;
  height: 1.125rem;
  object-fit: cover;
  border-radius: 50%;
}
.condition-option-panel__empty,
.condition-option-panel__more,
.condition-option-panel__hint {
  padding: var(--space-1) var(--space-2) 0;
  color: var(--color-jet-text-disabled);
  font-size: var(--fs-12);
  line-height: 1.125rem;
}
.condition-option-panel__hint {
  padding-top: 0;
}</style>
