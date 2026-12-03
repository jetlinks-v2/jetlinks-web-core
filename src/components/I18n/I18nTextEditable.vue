<template>
  <span ref="root" class="i18n-text-editable" :class="{ 'i18n-text-editable--multiline': textarea }">
    <InputEditable ref="inputEditor" :value="display" :label="label" trigger="text" action-placement="inside" :disabled="disabled || translationSaving" :mode="mode" :size="size" :text-style="textStyle" :placeholder="placeholder || label" :max-length="i18nMaxLength" :textarea="textarea" :fit-min-size="fitMinSize" :save="save && mode !== 'form' ? saveValue : undefined" :save-feedback="saveFeedback" @update:value="changeValue">
      <template v-if="!disabled" #action="scope">
        <a-popover :open="visible && !mobile" trigger="click" placement="bottomLeft" :title="label" @open-change="(open: boolean) => openTranslations(open, scope)">
          <a-button ref="translationTrigger" class="i18n-text-editable__action" :class="{ 'has-feedback': !!translationFeedback || !!scope.feedback, 'is-dirty': scope.feedback === 'unsaved' }" type="text" size="small" :disabled="translationSaving || scope.submitting" :aria-label="scope.feedback === 'unsaved' ? `${t('I18n.configure')} · ${t('Editable.unsaved')}` : t('I18n.configure')" :title="t('I18n.configure')" :aria-expanded="visible" aria-haspopup="dialog" @mousedown.prevent><SaveFeedback v-if="translationFeedback || scope.feedback === 'saving' || scope.feedback === 'saved'" :state="translationFeedback || (scope.feedback === 'saving' ? 'saving' : 'saved')" /><AIcon v-else type="GlobalOutlined" /></a-button>
          <template #content>
            <div class="i18n-text-editable__panel" :class="{ 'i18n-text-editable__panel--multiline': textarea }" role="dialog" :aria-label="label">
              <I18nTextEditor ref="translationEditor" :visible="visible && !mobile" :title="label" :data="messagesSource" :fallback-messages="{}" :display-value="value" :max-length="i18nMaxLength" :textarea="textarea" :save="save && mode !== 'form' ? saveTranslations : undefined" @confirm="translationEvent('confirm', $event)" @update:visible="translationEvent('update:visible', $event)" />
            </div>
          </template>
        </a-popover>
      </template>
    </InputEditable>
    <I18nTextDialog ref="translationDialog" v-if="mobile" :visible="visible" :title="label" :data="messagesSource" :fallback-messages="{}" :display-value="value" :max-length="i18nMaxLength" :textarea="textarea" :save="save && mode !== 'form' ? saveTranslations : undefined"
      @confirm="translationEvent('confirm', $event)" @update:visible="translationEvent('update:visible', $event)" />
  </span>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch, type CSSProperties } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementVisibility, useMediaQuery } from '@vueuse/core'
import InputEditable from '../Editable/InputEditable.vue'
import SaveFeedback from '../Editable/SaveFeedback.vue'
import { useSaveFeedback } from '../Editable/useSaveFeedback'
import { useI18nTextField } from './hooks/useI18nTextField'
import I18nTextEditor from './I18nTextEditor.vue'
import I18nTextDialog from './I18nTextDialog.vue'
import { i18nText, translatedI18nText, updateI18nText } from './text'
import type { I18nMessages, I18nTextMessages } from './types'
const props = withDefaults(defineProps<{
  value?: string; field: string; label: string; placeholder?: string; i18nMessages?: Record<string, Record<string, string>>; disabled?: boolean; i18nMaxLength?: number
  size?: 'small' | 'middle' | 'large'; textStyle?: CSSProperties; textarea?: boolean; fitMinSize?: number
  save?: (change: { value: string; i18nMessages: I18nMessages }) => boolean | Promise<boolean>
  saveFeedback?: boolean
  editRequest?: number
  mode?: 'detail' | 'form'
}>(), { value: '', i18nMessages: () => ({}), i18nMaxLength: 200, size: 'middle', textarea: false })
const emit = defineEmits<{
  (event: 'update:value', value: string): void
  (event: 'update:i18nMessages', value: Record<string, Record<string, string>>): void
  (event: 'change', value: { value: string; i18nMessages: Record<string, Record<string, string>> }): void
  (event: 'dirty-change', value: boolean): void
}>()
const { locale, t } = useI18n()
const root = ref<HTMLElement>()
const inputEditor = ref<InstanceType<typeof InputEditable>>()
const translationEditor = ref<InstanceType<typeof I18nTextEditor>>()
const translationDialog = ref<InstanceType<typeof I18nTextDialog>>()
const fieldVisible = useElementVisibility(root)
watch([() => props.editRequest, fieldVisible], async ([request, visible]) => { if (request && visible) { await nextTick(); await inputEditor.value?.edit() } }, { immediate: true })
const narrow = useMediaQuery('(max-width: 600px)')
const mobile = ref(narrow.value)
const { visible, fieldI18nMessages, handleValueChange, saveI18nMessages } = useI18nTextField(props, emit,
  (value, i18nMessages) => emit('change', { value, i18nMessages }))
const translationSaving = ref(false)
const confirming = ref(false)
const failedConfirmation = ref(false)
const { feedback: translationFeedback, resetFeedback, markSaved, minimumFeedback } = useSaveFeedback({ enabled: () => !!props.saveFeedback, saving: () => translationSaving.value, dirty: () => false })

function saveValue(value: string) {
  const messages = updateI18nText(fieldI18nMessages.value, String(locale.value), value)
  return props.save!({ value, i18nMessages: { ...props.i18nMessages, [props.field]: messages } })
}
async function saveTranslations(messages: I18nTextMessages) {
  const value = translatedI18nText(messages, String(locale.value)) ?? props.value
  const payload = { value, i18nMessages: { ...props.i18nMessages, [props.field]: messages } }
  translationSaving.value = true
  const wait = minimumFeedback()
  try {
    const accepted = await props.save!(payload)
    await wait
    if (accepted) markSaved()
    return accepted
  } finally { await wait; translationSaving.value = false }
}
// 打开期间不更换容器，避免旋转屏幕时重建翻译草稿。
watch([visible, narrow], ([, value], [wasOpen]) => { if (!wasOpen) mobile.value = value }, { flush: 'sync' })
const display = computed(() => i18nText(props.value, fieldI18nMessages.value, String(locale.value)))
function changeValue(value: string) { if (!props.disabled) handleValueChange(value) }
const translationTrigger = ref<{ $el: HTMLButtonElement }>()
const messagesSource = ref<I18nTextMessages>({})
const dirty = computed(() => !!inputEditor.value?.dirty || visible.value && (
  !!(mobile.value ? translationDialog.value?.dirty : translationEditor.value?.dirty)
  || Object.keys({ ...messagesSource.value, ...fieldI18nMessages.value }).some(language => messagesSource.value[language] !== fieldI18nMessages.value[language])
))
watch(dirty, value => emit('dirty-change', value), { flush: 'sync' })
async function commit() {
  if (translationSaving.value || confirming.value) return false
  if (visible.value) {
    confirming.value = true
    try {
      const accepted = !!await (mobile.value ? translationDialog.value?.commit() : translationEditor.value?.confirm())
      failedConfirmation.value = !accepted
      return accepted
    }
    finally { confirming.value = false }
  }
  return await inputEditor.value?.commit() ?? true
}
defineExpose({ edit: () => inputEditor.value?.edit(), commit })
function translationEvent(event: 'update:visible', value: boolean): void
function translationEvent(event: 'confirm', value: I18nTextMessages): void
function translationEvent(event: 'update:visible' | 'confirm', value: boolean | I18nTextMessages) {
  if (event === 'confirm' && typeof value !== 'boolean') {
    if (!props.disabled) saveI18nMessages(value, props.value)
  } else if (typeof value === 'boolean') {
    if (translationSaving.value) return
    failedConfirmation.value = false
    visible.value = value
    if (!value) void nextTick(() => translationTrigger.value?.$el?.focus({ preventScroll: true }))
  }
}
function openTranslations(open: boolean, scope: { value: string; editing: boolean; cancel: () => void }) {
  if (translationSaving.value || confirming.value) return
  if (!open) { if (!failedConfirmation.value) visible.value = false; return }
  failedConfirmation.value = false
  resetFeedback()
  messagesSource.value = { ...fieldI18nMessages.value }
  if (scope.editing && scope.value !== display.value) {
    const language = String(locale.value).replace('_', '-').split('-')[0]
    messagesSource.value[language] = scope.value
  }
  scope.cancel()
  visible.value = true
}
watch([() => props.disabled, () => props.field], () => { visible.value = false })
</script>
<style scoped>
.i18n-text-editable { display:inline-flex; align-items:center; min-width:0; max-width:100%; vertical-align:middle }
.i18n-text-editable--multiline { display:block; width:100% }
.i18n-text-editable > .input-editable { flex:0 1 auto; min-width:0 }
.i18n-text-editable__action { position:relative; width:24px; height:24px; padding:0; color:var(--ink-2); opacity:0 }
.i18n-text-editable__action.is-dirty::after { content:''; position:absolute; inset-inline-end:2px; bottom:2px; width:4px; height:4px; border-radius:50%; background:var(--jet-theme-primary); }
.i18n-text-editable:hover .i18n-text-editable__action,.i18n-text-editable:focus-within .i18n-text-editable__action,.i18n-text-editable__action[aria-expanded="true"],.i18n-text-editable__action.has-feedback { opacity:1 }
.i18n-text-editable__panel { width:min(22rem, calc(100vw - 48px)); max-height:calc(100dvh - 160px); overflow:auto }
.i18n-text-editable__panel--multiline { width:min(36rem, calc(100vw - 48px)) }
@media(hover:none) { .i18n-text-editable__action { opacity:1 } }
@media(pointer:coarse) { .i18n-text-editable__action { min-width:44px; min-height:44px; } }
</style>
