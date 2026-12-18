<script setup lang="ts">
import FieldSelectPanel from './FieldSelectPanel.vue'
import type { ConditionFilterChangePayload, ConditionFilterLegacySearchPayload, ConditionFilterTerm } from './types'
import { useConditionFilter, conditionFilterProps } from './useConditionFilter'

import ConditionTerms from './ConditionTerms.vue'
defineOptions({ name: 'ConditionFilter' })
const props = defineProps(conditionFilterProps)
const emit = defineEmits<{
  (e: 'update:modelValue', value: ConditionFilterTerm[]): void
  (e: 'update:where', value: string): void
  (e: 'change', value: ConditionFilterChangePayload): void
  (e: 'search', value: ConditionFilterLegacySearchPayload): void
}>()
const editor = useConditionFilter(props, emit)
const {
  $t, resolvedPlaceholder, termsModel, rootRef, contentRef, overflowMoreRef, editorMode, fieldKeyword,
  onFieldCompositionStart, fieldSchemasLoading, fieldSchemasError, reloadFields, fieldSuggestionsLoading,
  fieldSuggestionsError, fieldSuggestionsHasMore, loadMoreFields, fieldOptions, activeFieldOption,
  hasAnyTerms, summary, compactExpanded, compactSummary, compactFocusOut, openCompactEditor,
  finishCompactEditor, onCompactFocusIn, fieldPanelVisible, onSelectField, triggerSearch, onClearAll,
  exposeApi, onFieldOptionHover, onShellClick, onTailFocus, onTailActivate, onTailBlur, onTailInput,
  onTailKeydown, onFieldPanelOpenChange, onFieldCompositionEnd
} = editor
defineExpose(exposeApi)
</script>

<template>
  <div class="condition-filter" :class="{ 'condition-filter--disabled': disabled, 'condition-filter--compact': compact, 'condition-filter--expanded': compactExpanded, 'condition-filter--summary': compactSummary }">
    <div ref="rootRef" class="condition-filter__shell" @click="onShellClick" @focusin="onCompactFocusIn" @focusout="compactFocusOut">
      <div ref="contentRef" class="condition-filter__content">
        <ConditionTerms :editor="editor" :disabled="disabled">
          <template v-if="$slots['value-editor']" #value-editor="scope">
            <slot name="value-editor" v-bind="scope" />
          </template>
        </ConditionTerms>

        <a-dropdown
          v-if="!disabled && editorMode === 'tail'"
          :open="fieldPanelVisible"
          trigger="click"
          placement="bottomLeft"
          @openChange="onFieldPanelOpenChange"
        >
          <div class="condition-filter__tail" @click.stop>
            <span class="condition-filter__tail-prefix" aria-hidden="true">
              <AIcon type="PlusOutlined" />
            </span>
            <input
              key="tail"
              class="condition-filter__text-input condition-filter__text-input--tail"
              :value="fieldKeyword"
              :placeholder="resolvedPlaceholder"
              data-condition-focusable="true"
              @blur="onTailBlur"
              @click="onTailActivate"
              @focus="onTailFocus"
              @input="onTailInput"
              @compositionstart="onFieldCompositionStart"
              @compositionend="onFieldCompositionEnd"
              @keydown="onTailKeydown"
            />
          </div>
          <template #overlay>
            <FieldSelectPanel
              :fields="fieldOptions"
              :active-key="activeFieldOption?.optionKey || activeFieldOption?.dataIndex"
              :loading="fieldSuggestionsLoading"
              :error="fieldSuggestionsError"
              :has-more="fieldSuggestionsHasMore"
              :keyword="fieldKeyword"
              :showSearch="false"
              @hover="onFieldOptionHover"
              @select="onSelectField"
              @load-more="loadMoreFields"
            />
          </template>
        </a-dropdown>

        <span
          v-else-if="disabled && !termsModel.length"
          class="condition-filter__placeholder"
        >
          {{ resolvedPlaceholder }}
        </span>
      </div>

      <button v-if="compactSummary" ref="overflowMoreRef" class="condition-filter__chip condition-filter__overflow-more" type="button" :disabled="disabled" :aria-label="$t('components.ConditionFilter.summary.edit')" :title="summary" @click.stop="openCompactEditor">{{ $t('components.ConditionFilter.summary.expand') }}</button>
      <div v-if="!disabled" class="condition-filter__actions" @click.stop>
        <button v-if="fieldSchemasError" type="button" class="condition-filter__action" role="alert"
          :title="$t('components.ConditionFilter.fieldSelect.loadFailed')" :aria-label="$t('components.ConditionFilter.fieldSelect.loadFailed')" @click="reloadFields">
          <AIcon type="WarningOutlined" />
        </button>
        <button
          class="condition-filter__action condition-filter__action--clear"
          type="button"
          :disabled="!hasAnyTerms"
          @click="onClearAll"
        >
          <AIcon type="CloseCircleOutlined" />
        </button>
        <span class="condition-filter__action-divider" aria-hidden="true" />
        <button
          class="condition-filter__action condition-filter__action--search"
          type="button"
          @mousedown.prevent
          @click="triggerSearch"
        >
          <a-spin v-if="fieldSchemasLoading" size="small" :aria-label="$t('components.ConditionFilter.fieldSelect.loading')" />
          <AIcon v-else type="SearchOutlined" />
        </button>
      </div>
      <div v-if="compactExpanded" class="condition-filter__floating-footer"><a-button type="link" size="small" @mousedown.prevent @click.stop="finishCompactEditor">{{ $t('components.ConditionFilter.summary.done') }}</a-button></div>
    </div>
  </div>
</template>

<style scoped lang="less" src="./condition-filter.less"></style>
