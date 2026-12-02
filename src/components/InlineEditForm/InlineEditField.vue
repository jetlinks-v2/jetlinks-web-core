<template>
  <div class="inline-edit-field" :class="{ 'inline-edit-field--wide': field.fullWidth, 'inline-edit-field--detail': mode === 'detail' }" @focusin="emit('focus', field.key)">
    <label :id="labelId" :for="inputId" class="inline-edit-field__label"><span v-if="mode === 'form' && field.required" class="inline-edit-field__required">*</span>{{ field.label }}</label>
    <div class="inline-edit-field__slot" :class="{ 'inline-edit-field__slot--content': contentSized && !field.readonly }">
    <div v-if="field.readonly || (mode === 'detail' && field.editTrigger === 'manual' && (!active || contentSized))" :id="active && !field.readonly ? undefined : inputId" ref="trigger" class="inline-edit-field__value" :class="{ 'is-editing': active && !field.readonly }" :aria-hidden="active && !field.readonly || undefined" :tabindex="field.readonly || active ? undefined : -1"><slot name="display" :field="field">{{ display }}</slot></div>
    <button v-else-if="mode === 'detail' && (!active || contentSized)" :id="active ? undefined : inputId" ref="trigger" type="button" class="inline-edit-field__trigger inline-edit-trigger" :class="{ 'is-editing': active, 'is-empty': empty }" :disabled="locked || active" :aria-hidden="active || undefined" :aria-labelledby="`${labelId} ${valueId}`" :aria-describedby="describedBy" @click="begin">
      <span :id="valueId" class="inline-edit-field__display"><slot name="display" :field="field"><span v-if="selectedOption?.icon" class="inline-edit-field__option-icon" aria-hidden="true"><AIcon :type="selectedOption.icon" /></span>{{ display }}</slot></span><DownOutlined v-if="field.editor === 'select'" class="inline-edit-field__arrow" aria-hidden="true" /><EditOutlined v-else class="inline-edit-trigger__icon" aria-hidden="true" />
    </button>
    <div v-if="active && !field.readonly" ref="editor" class="inline-edit-field__editor" :class="{ 'inline-edit-surface': mode === 'detail' && field.editor !== 'custom', 'inline-edit-field__editor--content': contentSized }" :aria-busy="pending" :aria-disabled="locked || undefined" :aria-invalid="error ? true : undefined" @keydown.capture="capturePopupKey" @keydown="onKeydown" @focusout="field.editor !== 'custom' && blur($event)">
      <div v-if="field.editor === 'custom'" :inert="locked || undefined"><slot name="editor" :field="field" :value="value" :update="update" :commit="commit" :cancel="cancel" :blur="blur" :disabled="locked" :loading="pending" :input-id="inputId" :label-id="labelId" :described-by="describedBy" :error="error" /></div>
      <Select v-else-if="field.editor === 'select'" v-bind="controlAttrs" :id="inputId" :value="selectValue" :options="field.options" :disabled="locked" :loading="pending || field.loading" :default-open="mode === 'detail'" :placeholder="field.placeholder" :status="error ? 'error' : undefined" allow-clear :get-popup-container="popupContainer" @update:value="update" @change="commit" @dropdown-visible-change="popupOpen = $event">
        <template #option="option"><SelectOption v-if="option.icon || option.description" :label="option.label" :icon="option.icon" :description="option.description" /><template v-else>{{ option.label }}</template></template>
      </Select>
      <InputNumber v-else-if="field.editor === 'number'" v-bind="controlAttrs" :id="inputId" :value="numberValue" :min="field.min" :max="field.max" :precision="field.precision" :placeholder="field.placeholder" :disabled="locked" :status="error ? 'error' : undefined" @update:value="update($event ?? undefined)" />
      <InputPassword v-else-if="field.editor === 'password'" v-bind="controlAttrs" :id="inputId" :value="textValue" :disabled="locked" :placeholder="field.placeholder" :status="error ? 'error' : undefined" autocomplete="new-password" @update:value="update" />
      <Textarea v-else-if="field.editor === 'textarea'" v-bind="controlAttrs" :id="inputId" :value="textValue" :disabled="locked" :maxlength="field.maxLength" :auto-size="{ minRows: 3, maxRows: 8 }" :status="error ? 'error' : undefined" @update:value="update" />
      <Input v-else v-bind="controlAttrs" :id="inputId" :value="textValue" :disabled="locked" :placeholder="field.placeholder" :maxlength="field.maxLength" :status="error ? 'error' : undefined" @update:value="update" />
      <div v-if="mode === 'detail' && field.editor === 'textarea'" class="inline-edit-field__actions">
        <a-button size="small" :disabled="locked" @click="cancel">{{ messages.cancel }}</a-button>
        <a-button type="primary" size="small" :disabled="locked" :loading="pending" @click="commit">{{ messages.save }}</a-button>
      </div>
    </div>
    </div>
    <p v-if="error" :id="errorId" class="inline-edit-field__error" role="alert">{{ error }}</p>
    <p v-else-if="field.hint" :id="hintId" class="inline-edit-field__hint">{{ field.hint }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch, type PropType } from 'vue'
import { Input, InputNumber, Select } from 'ant-design-vue'
import { DownOutlined, EditOutlined } from '@ant-design/icons-vue'
import type { InlineEditEditorScope, InlineEditFieldDefinition, InlineEditMessages, InlineEditSubmit } from './types'
import { useInlineEditField } from './useInlineEditField'
import SelectOption from '../SelectOption/index.vue'
const InputPassword = Input.Password
const Textarea = Input.TextArea
const props = defineProps({
  field: { type: Object as PropType<InlineEditFieldDefinition>, required: true },
  mode: { type: String as PropType<'detail' | 'form'>, default: 'detail' },
  disabled: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  messages: { type: Object as PropType<InlineEditMessages>, required: true },
  submit: { type: Function as PropType<InlineEditSubmit>, default: undefined },
})
const emit = defineEmits<{ (event: 'change', key: string, value: unknown): void; (event: 'focus' | 'cancel', key: string): void }>()
defineSlots<{ editor?: (scope: InlineEditEditorScope) => unknown; display?: (scope: { field: InlineEditFieldDefinition }) => unknown }>()
const { value, active, pending, locked, error, empty, display, begin: beginEdit, update, cancel, commit, blur, keydown } = useInlineEditField(props, (key, next) => emit('change', key, next), key => emit('cancel', key))
const trigger = ref<HTMLElement>()
let invoker: HTMLElement | undefined
function begin() {
  if (!active.value && !locked.value && typeof document !== 'undefined') invoker = document.activeElement as HTMLElement
  if (!locked.value && props.field.editor === 'select' && props.mode === 'detail') popupOpen.value = true
  beginEdit()
}
const inputId = useId()
const labelId = `${inputId}-label`
const valueId = `${inputId}-value`
const errorId = `${inputId}-error`
const hintId = `${inputId}-hint`
const describedBy = computed(() => error.value ? errorId : props.field.hint ? hintId : undefined)
const controlAttrs = computed(() => ({ bordered: props.mode === 'form', 'aria-describedby': describedBy.value, 'aria-invalid': error.value ? true : undefined }))
const editor = ref<HTMLElement>()
const popupOpen = ref(active.value && props.field.editor === 'select' && props.mode === 'detail')
let popupKey: KeyboardEvent | undefined
function capturePopupKey(event: KeyboardEvent) {
  popupKey = popupOpen.value && ['Escape', 'Enter'].includes(event.key) ? event : undefined
}
function onKeydown(event: KeyboardEvent) {
  if (popupKey === event) return
  if (event.key === 'Enter' && (event.target as HTMLElement | null)?.closest?.('button')) return
  if (popupOpen.value && ['Escape', 'Enter'].includes(event.key)) return
  keydown(event)
}
const textValue = computed(() => typeof value.value === 'string' ? value.value : '')
const numberValue = computed(() => typeof value.value === 'number' ? value.value : undefined)
const selectValue = computed(() => typeof value.value === 'string' || typeof value.value === 'number' ? value.value : undefined)
const selectedOption = computed(() => props.field.editor === 'select' ? props.field.options?.find(option => option.value === props.field.initialValue) : undefined)
const contentSized = computed(() => props.mode === 'detail' && !['custom', 'select', 'textarea'].includes(props.field.editor || 'text'))
const popupContainer = (element: HTMLElement) => element.parentElement || element
defineExpose({ begin })
watch(active, async open => {
  if (props.mode === 'form') return
  await nextTick()
  if (open) editor.value?.querySelector<HTMLElement>('input:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"])')?.focus({ preventScroll: true })
  // A successful operation may open another field; never steal focus back from that editor.
  else if (typeof document !== 'undefined' && document.activeElement === document.body) {
    const target = invoker?.isConnected ? invoker : trigger.value
    target?.focus({ preventScroll: true })
  }
})
</script>

<style scoped>
.inline-edit-field { min-width: 0; }
.inline-edit-field--wide { grid-column: 1 / -1; }
.inline-edit-field__label { display: block; margin-bottom: var(--space-2); font-size: var(--fs-12); color: var(--text-color-secondary); }
.inline-edit-field__required { color: var(--ant-color-error, var(--error-color)); margin-right: var(--space-1); }
.inline-edit-field__trigger { display: inline-flex; align-items: center; gap: var(--space-2); max-width: 100%; min-height:32px; padding: var(--space-1) var(--space-2); margin-left: calc(-1 * var(--space-2)); border: 0; color: var(--jet-theme-text-title); background: transparent; font: inherit; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; cursor: pointer; }
.inline-edit-field__trigger, .inline-edit-field__value, .inline-edit-field__editor { font-size: var(--fs-14); }
.inline-edit-field__display { min-width: 0; }
.inline-edit-field__option-icon { margin-inline-end: var(--space-2); }
.inline-edit-field__arrow { flex: none; font-size: var(--fs-12); line-height: 1; }
.inline-edit-field__trigger:disabled { cursor: default; }
.inline-edit-field__trigger.is-empty:not(:disabled) .inline-edit-trigger__icon { opacity:1; }
.inline-edit-field__trigger:focus-visible { outline: 2px solid var(--ant-color-primary, var(--jet-primary-color)); outline-offset: 2px; }
.inline-edit-field__value { overflow-wrap: anywhere; white-space: pre-wrap; }
.inline-edit-field__editor { min-width: 0; }
.inline-edit-field__slot { display:contents; min-width:0; }
.inline-edit-field__slot--content { position:relative; display:inline-grid; grid-template-columns:minmax(0,1fr); min-width:min(4.5rem,100%); max-width:min(100%,var(--inline-edit-max-width,100%)); margin-inline-start:calc(-1 * var(--space-2)); vertical-align:baseline; }
.inline-edit-field__slot--content .inline-edit-field__trigger { width:100%; margin:0; }
.inline-edit-field__slot--content .inline-edit-field__value { display:flex; align-items:center; min-height:32px; padding:var(--space-1) var(--space-2); }
.inline-edit-field__slot--content .inline-edit-field__display { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.inline-edit-field__trigger.is-editing,.inline-edit-field__value.is-editing { visibility:hidden; }
.inline-edit-field__editor--content { position:absolute; inset:0; height:100%; }
.inline-edit-field__editor--content :deep(.ant-input), .inline-edit-field__editor--content :deep(.ant-input-affix-wrapper), .inline-edit-field__editor--content :deep(.ant-input-number) { width:100%; min-width:0; height:100%; padding-block:0; padding-inline:var(--space-2); border:0; border-radius:0; box-shadow:none; font:inherit; color:inherit; }
.inline-edit-field__editor--content :deep(.ant-input-affix-wrapper > .ant-input) { padding:0; }
.inline-edit-field__editor--content :deep(.ant-input-number-input-wrap), .inline-edit-field__editor--content :deep(.ant-input-number-input) { height:100%; }
.inline-edit-field__editor--content :deep(.ant-input-number-input) { padding-inline:0 var(--space-6); font:inherit; }
.inline-edit-field__editor :deep(.ant-input-number), .inline-edit-field__editor :deep(.ant-select) { width: 100%; }
.inline-edit-field__actions { display:flex; justify-content:flex-end; gap:var(--space-2); padding-top:var(--space-2); }
.inline-edit-field__hint, .inline-edit-field__error { margin: var(--space-1) 0 0; font-size: var(--fs-12); line-height: 1.75; overflow-wrap: anywhere; }
.inline-edit-field__hint { color: var(--text-color-secondary); }
.inline-edit-field__error { color: var(--ant-color-error, var(--error-color)); }
@media (pointer:coarse) {
  .inline-edit-field__trigger { min-height:44px; }
  .inline-edit-field__slot--content .inline-edit-field__value { min-height:44px; }
  .inline-edit-field__actions :deep(.ant-btn) { min-width:44px; min-height:44px; }
}
</style>
<style src="../Editable/inline-edit.css" />
