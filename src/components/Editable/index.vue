<template>
  <span ref="rootRef" class="editable-field" :class="{ 'editable-field--number': type === 'number', 'editable-field--picker': picker, 'editable-field--range': rangePicker, 'editable-field--empty': __value == null || __value === '', 'editable-field--multiple': multiple, 'editable-field--adorned': type === 'select' || picker }" @keydown.capture="capturePopupKey" @keydown="onKeydown" @focusout="onFocusout">
    <span v-if="editing" ref="inputRef" class="editable-field__control inline-edit-surface" :data-edit-mode="mode" :aria-disabled="disabled || undefined" :aria-invalid="componentProps.status === 'error' || undefined">
      <label v-if="componentProps['aria-label']" class="editable-field__label" :for="controlId">{{ componentProps['aria-label'] }}</label>
      <component
        ref="componentRef"
        :is="componentObj[type]"
        :value="_value"
        @update:value="updateDraft"
        style="width: 100%; height:100%"
        :bordered="false"
        :show-arrow="type === 'select' ? true : undefined"
        :max-tag-count="multiple ? 0 : undefined"
        :max-tag-placeholder="multiple ? () => draftLabel : undefined"
        :separator="rangePicker ? ' — ' : undefined"
        :dropdown-align="type === 'select' ? { overflow: { adjustX: 1, adjustY: 1 } } : undefined"
        v-bind="controlProps"
        :dropdown-class-name="['editable-field__popup', componentProps.dropdownClassName].filter(Boolean).join(' ')"
        :get-popup-container="typeof componentProps.getPopupContainer === 'function' ? componentProps.getPopupContainer : selectTypes.includes(type) ? popupContainer : undefined"
        :dropdown-match-select-width="componentProps.dropdownMatchSelectWidth ?? (type === 'select' && (creatable || richOptions || $slots.option) ? false : undefined)"
        :dropdown-style="type === 'select' ? dropdownStyle : componentProps.dropdownStyle"
        :options="creatable ? selectOptions : componentProps.options"
        :show-search="creatable ? true : componentProps.showSearch"
        :search-value="creatable ? searchValue : componentProps.searchValue"
        :option-label-prop="creatable ? 'title' : componentProps.optionLabelProp"
        :filter-option="creatable ? filterCustomOptions : componentProps.filterOption"
        :open="type === 'select' ? popupOpen : undefined"
        :default-open="false"
        :id="controlId"
        v-on="getEventHandlers()"
      >
        <template v-if="type === 'select' && ($slots.option || richOptions || creatable)" #option="option">
          <slot name="option" v-bind="option"><SelectOption :label="option.label" :icon="option.icon" :description="option.description" /></slot>
        </template>
        <template v-if="multiple" #dropdownRender="{ menuNode }">
          <component :is="menuNode" />
          <div class="editable-field__actions" @mousedown.prevent>
            <a-button size="small" @click="cancel()">{{ $t('Editable.cancel') }}</a-button>
            <a-button type="primary" size="small" :disabled="disabled" @click="onValueChange()">{{ $t('Editable.save') }}</a-button>
          </div>
        </template>
      </component>
    </span>
    <span ref="triggerRef" :class="['text', 'inline-edit-trigger', { disabled, editing }]" :aria-disabled="disabled || undefined" :role="disabled || editing ? undefined : 'button'" :tabindex="disabled || editing ? undefined : 0" :aria-hidden="editing || undefined" :aria-label="componentProps['aria-label'] as string | undefined" @click="enterEdit">
      <slot :value="isEdit ? value : _value">
        <AIcon v-if="selectedOption?.icon" :type="selectedOption.icon" />
        {{ __value ?? componentProps.placeholder ?? $t('comm.table.empty') }}
      </slot>
      <component :is="type === 'select' ? DownOutlined : type.startsWith('time') ? ClockCircleOutlined : CalendarOutlined" v-if="type === 'select' || picker" class="editable-field__arrow" aria-hidden="true" />
    </span>
  </span>
</template>

<script setup lang="ts">
import { CalendarOutlined, ClockCircleOutlined, DownOutlined } from '@ant-design/icons-vue'
import SelectOption from '../SelectOption/index.vue'
import { useEditableField, type EditableFieldProps, type EditableFieldEvents } from './useEditableField'

const props = withDefaults(defineProps<EditableFieldProps>(), { type: 'string', componentProps: () => ({}) })
const emit = defineEmits<EditableFieldEvents>()
const {
  controlProps, componentObj, isEdit, editing, _value, rootRef, triggerRef, inputRef, componentRef,
  popupOpen, searchValue, dropdownStyle, controlId, capturePopupKey, selectTypes, multiple, creatable,
  selectOptions, filterCustomOptions, picker, rangePicker, popupContainer, disabled, richOptions,
  selectedOption, draftLabel, __value, updateDraft, enterEdit, onValueChange, cancel, onFocusout,
  onKeydown, getEventHandlers, exposed
} = useEditableField(props, emit)
defineExpose(exposed)
</script>

<style lang="less" scoped>
.editable-field { --editable-field-height:32px; position:relative; display:inline-block; vertical-align:middle; height:var(--editable-field-height); min-width:0; max-width:min(100%,var(--inline-edit-max-width,100%)); font:inherit }
// 阅读与编辑共用可用数字槽位，避免步进按钮挤掉数值或控件遮住相邻语句。
.editable-field--number,.editable-field--empty { min-width:min(4.5rem,100%); }
.editable-field--number .text { padding-inline-end:28px; }
// 范围控件平分两端输入宽度；阅读态同步使用等宽数字，避免一端被压缩。
.editable-field--picker { font-variant-numeric:tabular-nums; }
.editable-field--picker.editable-field--empty { min-width:min(100%,calc(12ch + 34px)); }
.editable-field--range.editable-field--empty { min-width:min(100%,calc(24ch + 34px)); }
.editable-field--adorned .text { position:relative; padding-inline-end:28px; }
.editable-field__arrow { position:absolute; inset-inline-end:6px; top:50%; transform:translateY(-50%); color:var(--ink-3); font-size:12px; pointer-events:none; }
// 展示文本继续占位，编辑控件只覆盖同一槽位，避免句子重新换行。
.editable-field__control { position:absolute; inset:0; display:block; width:100%; height:100%; min-width:0; line-height:var(--editable-field-height); }
.editable-field__control :deep(.ant-input),.editable-field__control :deep(.ant-input-number-input) { padding-inline:6px; font:inherit; color:inherit; }
.editable-field__control :deep(.ant-input) { padding-block:0; border:0; box-shadow:none; }
.editable-field__control :deep(.ant-input-affix-wrapper) { display:flex; height:100%; padding:0; border:0; border-radius:0; background:transparent; box-shadow:none; }
.editable-field__control :deep(.ant-input-affix-wrapper > .ant-input) { height:100%; }
.editable-field__control :deep(.ant-select),.editable-field__control :deep(.ant-picker),.editable-field__control :deep(.ant-input-number) { font:inherit; color:inherit; }
.editable-field__control :deep(.ant-input-number) { border:0; border-radius:0; box-shadow:none; }
.editable-field__control :deep(.ant-input-number-input-wrap),.editable-field__control :deep(.ant-input-number-input) { height:100%; }
.editable-field__control :deep(.ant-input-number-input) { padding-inline-end:28px; }
.editable-field__control :deep(.ant-input-number-handler-wrap) { display:flex; flex-direction:column; inset-inline-end:0; width:24px; height:calc(100% - 2px); background:transparent; border:0; border-radius:0; }
.editable-field__control :deep(.ant-input-number:is(:hover,:focus-within) .ant-input-number-handler-wrap) { opacity:1; }
.editable-field__control :deep(.ant-input-number-handler-wrap .ant-input-number-handler) { display:flex; flex:1 1 0; align-items:center; justify-content:center; min-height:0; height:auto; border:0; border-radius:0; background:transparent; transition:none; }
.editable-field__control :deep(.ant-input-number-handler-wrap .ant-input-number-handler-up-inner),.editable-field__control :deep(.ant-input-number-handler-wrap .ant-input-number-handler-down-inner) { position:static; width:1em; height:1em; margin:0; font-size:10px; line-height:1; }
.editable-field__control :deep(.ant-select .ant-select-selector) { height:100%; padding:0 6px; border:0; border-radius:0; font:inherit; box-shadow:none; overflow:hidden; }
.editable-field__control :deep(.ant-select-single .ant-select-selection-item) { padding-inline-end:22px; line-height:var(--editable-field-height); color:inherit; }
.editable-field__control :deep(.ant-select-arrow) { inset-inline-end:6px; width:12px; height:12px; margin-top:-6px; font-size:12px; line-height:12px; color:var(--ink-3); transition:none; }
.editable-field__control :deep(.ant-select-clear) { inset-inline-end:1px; top:0; display:flex; align-items:center; justify-content:center; width:24px; height:100%; margin-top:0; background:transparent; font-size:14px; transition:none; }
.editable-field__control :deep(.ant-select:has(> .ant-select-clear):is(:hover,:focus-within) > .ant-select-arrow) { opacity:0; }
.editable-field__control :deep(.ant-select:is(:hover,:focus-within) > .ant-select-clear) { opacity:1; }
.editable-field__control :deep(.ant-select-single .ant-select-selection-search) { inset-inline-start:6px; inset-inline-end:28px; }
.editable-field__control :deep(.ant-picker) { padding:0 6px; border:0; border-radius:0; box-shadow:none; }
.editable-field__control :deep(.ant-picker-input > input) { padding:0; font:inherit; color:inherit; }
.editable-field__control :deep(.ant-picker-suffix) { margin-inline-start:8px; color:var(--ink-3); font-size:12px; }
.editable-field__control :deep(.ant-picker-range-separator) { padding:0; font:inherit; white-space:pre; }
.editable-field__control :deep(.ant-picker-separator) { width:auto; color:inherit; white-space:pre; }
.editable-field__control :deep(.ant-select-selection-overflow) { flex-wrap:nowrap; width:100%; height:100%; }
.editable-field__control :deep(.ant-select-selection-overflow-item-rest),.editable-field__control :deep(.ant-select-selection-overflow-item-suffix) { flex:0 1 auto; min-width:0; max-width:100%; }
.editable-field__control :deep(.ant-select-multiple .ant-select-selector) { padding-inline-end:28px; }
.editable-field__control :deep(.ant-select-multiple .ant-select-selection-search),.editable-field__control :deep(.ant-select-multiple .ant-select-selection-search-input) { max-width:100%; }
.editable-field__control :deep(.ant-select-multiple .ant-select-selection-item) { height:var(--editable-field-height); margin:0; padding:0; border:0; border-radius:0; background:transparent; font:inherit; }
.editable-field__control :deep(.ant-select-multiple .ant-select-selection-item-content) { margin:0; }
.editable-field__label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.editable-field--multiple { min-width:min(10rem,100%); }
.editable-field__actions { display:flex; justify-content:flex-end; gap:var(--space-2); padding:var(--space-2); }
.text {
  display:block;
  cursor: pointer;
  padding: 0 6px;
  height:var(--editable-field-height);
  line-height:var(--editable-field-height);
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;

  &.editing { visibility:hidden }

  &:focus-visible {
    outline: 2px solid var(--accent, #1677ff);
    outline-offset: -2px;
  }

  &.disabled {
    cursor: not-allowed;
    color: rgba(0, 0, 0, 0.25);

    &:hover {
      background-color: transparent;
    }
  }
}
@media (pointer:coarse) {
  .editable-field { --editable-field-height:44px; }
  .editable-field__actions :deep(.ant-btn) { min-width:44px; min-height:44px; }
}
</style>
<style src="./inline-edit.css" />
