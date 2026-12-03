<template>
  <span ref="rootRef" class="input-editable" :class="[`input-editable--${size}`, { 'input-editable--text': trigger === 'text' || mode === 'form', 'input-editable--has-action': !!$slots.action, 'input-editable--multiline': textarea, 'input-editable--has-feedback': saveFeedback || actionPlacement === 'inside' && !!$slots.action, 'input-editable--action-inside': actionPlacement === 'inside' && !!$slots.action }]" :style="textStyle" @focusout="blur">
    <span class="input-editable__value" :class="{ 'is-editing': editing }" :aria-hidden="editing || undefined">
      <button v-if="textarea" ref="triggerRef" type="button" class="input-editable__text inline-edit-trigger" :disabled="disabled || isEdit || submitting" :aria-label="label" @click="startEdit"><span class="input-editable__paragraph">{{ _value || placeholder || $t('comm.table.empty') }}</span></button>
        <button v-else ref="triggerRef" type="button" class="input-editable__text inline-edit-trigger" :disabled="disabled || isEdit || submitting" :aria-label="label" @click="startEdit">
          <AutoFitText v-if="fitMinSize !== undefined" :text="readingValue" :min-size="fitMinSize" max-size="inherit" :tooltip="false" />
          <template v-else>{{ readingValue }}</template>
        </button>
    </span>
    <span v-if="editing" class="input-editable__control inline-edit-surface" :data-edit-mode="mode" :aria-disabled="disabled || submitting || undefined" :aria-invalid="currentError ? true : undefined">
      <a-textarea v-if="textarea" ref="inputRef" :value="_value" @update:value="updateDraft" :bordered="false" :maxlength="maxLength" :placeholder="placeholder" :disabled="disabled || submitting" :status="currentError ? 'error' : undefined" :aria-label="label" @keydown="keydown" />
      <a-input v-else ref="inputRef" :value="_value" @update:value="updateDraft" :bordered="false" :size="size" :maxLength="maxLength" :placeholder="placeholder"
        @press-enter="mode !== 'form' && !$event.isComposing && submit()" @keydown="keydown" :disabled="disabled || submitting" :status="currentError ? 'error' : undefined" :aria-label="label" />
    </span>
    <SaveFeedback v-if="actionPlacement !== 'inside' || !$slots.action" :state="feedback" class="input-editable__status" />
    <span v-if="$slots.action" class="input-editable__action"><slot name="action" :value="_value" :editing="isEdit" :feedback="feedback" :submitting="submitting" :cancel="() => cancel(false)" /></span>
    <a-button v-else-if="trigger === 'icon' && mode !== 'form'" class="input-editable__action" :class="{ 'input-editable__action--hidden': disabled || isEdit }" type="link"
      :disabled="disabled || isEdit" :tabindex="disabled || isEdit ? -1 : 0" :aria-label="label || $t('Editable.edit')" @click="startEdit" size="small">
      <AIcon type="EditOutlined" />
    </a-button>
    <a-typography-text v-if="isEdit && currentError" class="input-editable__error" type="danger" role="alert">{{ currentError }}</a-typography-text>
    <span v-if="textarea && isEdit" class="input-editable__footer">
      <a-button size="small" :disabled="submitting" @click="cancel()">{{ $t('Editable.cancel') }}</a-button>
      <a-button type="primary" size="small" :loading="submitting" :disabled="disabled" @click="submit()">{{ $t('Editable.save') }}</a-button>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import { useI18n } from 'vue-i18n'
import SaveFeedback from './SaveFeedback.vue'
import AutoFitText from '../AutoFitText/index.vue'
import { useSaveFeedback } from './useSaveFeedback'
const props = withDefaults(defineProps<{
  value?: string
  disabled?: boolean
  maxLength?: number
  textarea?: boolean
  placeholder?: string
  textStyle?: CSSProperties
  size?: 'small' | 'middle' | 'large'
  trigger?: 'icon' | 'text'
  label?: string
  error?: string
  /** 返回 false 保留编辑态，由调用方提供字段错误。 */
  save?: (value: string) => boolean | Promise<boolean>
  saveFeedback?: boolean
  actionPlacement?: 'outside' | 'inside'
  /** 仅缩放单行阅读文字，输入继续使用宿主字号。 */
  fitMinSize?: number
  /** 连续录入仅同步宿主草稿，提交与取消由宿主处理。 */
  mode?: 'detail' | 'form'
}>(), { value: '', disabled: false, textarea: false, textStyle: () => ({}), size: 'middle', trigger: 'icon', error: '', saveFeedback: false, actionPlacement: 'outside' })
const emit = defineEmits<{
  (event: 'update:value' | 'change', value: string): void
  (event: 'dirty-change', value: boolean): void
}>()
defineSlots<{ action?: (scope: { value: string; editing: boolean; feedback: string; submitting: boolean; cancel: () => void }) => unknown }>()
const _value = ref('')
const isEdit = ref(false)
const editing = computed(() => props.mode === 'form' || isEdit.value)
const isDirty = computed(() => isEdit.value && _value.value !== props.value)
watch(isDirty, value => emit('dirty-change', value), { flush: 'sync' })
const submitting = ref(false)
const failure = ref('')
const currentError = computed(() => props.error || failure.value)
const { t } = useI18n()
const readingValue = computed(() => (isEdit.value ? props.value : _value.value) || props.placeholder || t('comm.table.empty'))
const { feedback, resetFeedback: clearSavedFeedback, markSaved, minimumFeedback } = useSaveFeedback({ enabled: () => props.saveFeedback, saving: () => submitting.value, dirty: () => isDirty.value })
const rootRef = ref<HTMLElement>()
const inputRef = ref<{ focus(options?: FocusOptions): void }>()
const triggerRef = ref<HTMLButtonElement>()
let generation = 0

function restoreFocus() {
  void nextTick(() => {
    const target = triggerRef.value
    const document = target?.ownerDocument
    if (target && (!document || document.activeElement === document.body || rootRef.value?.contains(document.activeElement))) target.focus({ preventScroll: true })
  })
}

async function startEdit() {
  if (props.disabled || submitting.value) return
  if (props.mode === 'form') { inputRef.value?.focus({ preventScroll: true }); return }
  if (isEdit.value) { inputRef.value?.focus({ preventScroll: true }); return }
  const version = ++generation
  failure.value = ''
  clearSavedFeedback()
  _value.value = props.value
  isEdit.value = true
  await nextTick()
  if (version === generation) inputRef.value?.focus({ preventScroll: true })
}
async function commit() {
  await submit(false)
  return !isEdit.value && !submitting.value
}
defineExpose({ edit: startEdit, commit, dirty: isDirty })

async function submit(returnFocus = true) {
  if (!isEdit.value || props.disabled || submitting.value) return
  const value = _value.value
  if (value === props.value) { ++generation; isEdit.value = false; if (returnFocus) restoreFocus(); return }
  const version = ++generation
  submitting.value = true
  failure.value = ''
  const feedbackWait = props.save ? minimumFeedback() : undefined
  try {
    // Enter 随后可能触发失焦，提交期间只接受首次操作。
    const accepted = props.save ? await props.save(value) : true
    if (feedbackWait) await feedbackWait
    if (version !== generation) return
    if (!accepted) { failure.value = t('Editable.saveFailed'); return }
    if (props.save) markSaved()
    isEdit.value = false
    emit('update:value', value)
    emit('change', value)
    if (returnFocus) restoreFocus()
  } catch {
    if (feedbackWait) await feedbackWait
    if (version === generation) failure.value = t('Editable.saveFailed')
  } finally {
    if (version === generation) { ++generation; submitting.value = false }
  }
}

async function blur(event: FocusEvent) {
  if (props.textarea || props.mode === 'form') return
  const scope = event.currentTarget as HTMLElement
  if (scope.contains(event.relatedTarget as Node | null)) return
  const version = generation
  await nextTick()
  if (version === generation && !scope.contains(scope.ownerDocument.activeElement)) await submit(false)
}

function cancel(returnFocus = true) {
  if (submitting.value) return
  ++generation
  _value.value = props.value
  isEdit.value = false
  failure.value = ''
  clearSavedFeedback()
  if (returnFocus) restoreFocus()
}

function keydown(event: KeyboardEvent) {
  if (event.isComposing || props.mode === 'form') return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancel()
  } else if (!props.textarea && event.key === 'Enter') {
    event.preventDefault()
  } else if (props.textarea && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    void submit()
  }
}

function updateDraft(value: string) {
  if (props.disabled || submitting.value) return
  _value.value = value
  if (props.mode === 'form') {
    emit('update:value', value)
    emit('change', value)
  }
}

watch(() => props.value, value => { _value.value = value }, { immediate: true })
watch(() => props.disabled, disabled => { if (disabled) cancel(false) })
watch(_value, () => { failure.value = '' })
onBeforeUnmount(() => { ++generation; clearSavedFeedback() })
</script>

<style scoped>
.input-editable { --input-editable-height:32px; position:relative; display:inline-grid; grid-template-columns:minmax(0,auto) 24px; grid-template-rows:var(--input-editable-height); align-items:center; column-gap:var(--space-2,8px); width:fit-content; min-width:0; max-width:min(100%,var(--inline-edit-max-width,100%)); font:inherit; vertical-align:middle }
.input-editable--small { --input-editable-height:24px }
.input-editable--large { --input-editable-height:40px }
.input-editable--text:not(.input-editable--has-action) { grid-template-columns:minmax(0,auto) }
.input-editable__value { grid-area:1/1; display:flex; align-items:center; min-width:0; height:100%; overflow:hidden; white-space:pre }
.input-editable__value.is-editing { visibility:hidden }
.input-editable--has-feedback:not(.input-editable--multiline) .input-editable__value::after { content:''; flex:0 0 var(--input-editable-tail-width,20px) }
.input-editable__status { grid-area:1/1; justify-self:end; align-self:start; z-index:1; height:var(--input-editable-height); margin-inline-end:4px }
.input-editable__control { position:absolute; inset:0 32px auto 0; height:var(--input-editable-height); max-width:calc(100% - 32px) }
.input-editable--text:not(.input-editable--has-action) .input-editable__control { right:0; max-width:100% }
.input-editable :deep(.ant-input) { min-width:0; width:100%; height:100%; font:inherit; padding:0; border:0; border-radius:0; box-shadow:none }
.input-editable--has-feedback :deep(.ant-input) { padding-inline-end:var(--input-editable-tail-width,20px) }
.input-editable__text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0; border:0; background:transparent; font:inherit; color:inherit; text-align:start; cursor:pointer }
.input-editable__text:disabled { cursor:default }
.input-editable__text:focus-visible { outline:2px solid var(--jet-theme-primary); outline-offset:3px }
.input-editable__action { width:24px; height:24px; padding:0 }
.input-editable__action--hidden { visibility:hidden }
.input-editable--action-inside { --input-editable-tail-width:24px; grid-template-columns:minmax(0,auto); column-gap:0; }
.input-editable--action-inside .input-editable__action { position:absolute; inset-inline-end:0; top:0; width:var(--input-editable-tail-width); height:var(--input-editable-height); display:inline-flex; align-items:center; justify-content:center; }
.input-editable--action-inside .input-editable__control { right:0; max-width:100%; }
.input-editable--action-inside.input-editable--multiline .input-editable__paragraph { padding-inline-end:var(--input-editable-tail-width); box-sizing:border-box; }
.input-editable__error { grid-column:1 / -1; grid-row:2 }
.input-editable--multiline { display:grid; width:100%; grid-template-rows:auto; align-items:start }
.input-editable--multiline .input-editable__value { grid-area:1/1; display:block; height:auto; min-height:var(--input-editable-height); max-height:var(--inline-edit-max-height,16rem); white-space:pre-wrap; overflow:auto }
.input-editable--multiline .input-editable__text { display:flex; align-items:flex-start; width:100%; min-height:var(--input-editable-height); line-height:inherit; white-space:pre-wrap; overflow-wrap:anywhere }
.input-editable__paragraph { width:100%; min-width:0 }
.input-editable__paragraph::after { content:'\200b' }
.input-editable--multiline .input-editable__control { position:relative; inset:auto; grid-area:1/1; width:100%; max-width:100%; height:auto; min-height:0; align-self:stretch; overflow:hidden }
.input-editable--multiline :deep(textarea.ant-input) { position:absolute; inset:0; display:block; height:100%; min-height:0; line-height:inherit; resize:none; overflow:auto }
.input-editable--multiline .input-editable__action { grid-column:2; grid-row:1 }
.input-editable__footer { grid-column:1 / -1; display:flex; justify-content:flex-end; gap:var(--space-2,8px); padding-top:var(--space-2,8px) }
@media (pointer:coarse) {
  .input-editable--action-inside { --input-editable-tail-width:44px; }
  .input-editable { --input-editable-height:44px; grid-template-columns:minmax(0,auto) 44px; }
  .input-editable--text:not(.input-editable--has-action) { grid-template-columns:minmax(0,auto); }
  .input-editable__action,.input-editable__footer :deep(.ant-btn) { min-width:44px; min-height:44px; }
  .input-editable__control { inset-inline-end:52px; max-width:calc(100% - 52px); }
  .input-editable--action-inside .input-editable__control { inset-inline-end:0; max-width:100%; }
  .input-editable--multiline .input-editable__control { inset:auto; max-width:100%; }
}
</style>
<style src="./inline-edit.css" />
