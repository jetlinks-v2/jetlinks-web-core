import { computed, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'
import { i18nText } from '../text'
import type { I18nTextDialogEmits, I18nTextDialogProps, I18nTextMessages } from '../types'
import { languageOptions } from '../../../locales/languages'

/** 独立翻译草稿：切换语言不提交，应用一次回写，关闭丢弃本次输入。 */
export function useI18nTextDialog(props: Readonly<I18nTextDialogProps>, emit: I18nTextDialogEmits) {
  const { t, locale } = useI18n()
  const mobile = useMediaQuery('(max-width: 600px)')
  const editor = ref<{ focus: (options?: FocusOptions) => void }>()
  const formData = reactive<I18nTextMessages>({})
  const initial = ref<I18nTextMessages>({})
  const normalized = (messages: I18nTextMessages) => Object.fromEntries(Object.entries(messages).flatMap(([language, value]) => value.trim() ? [[language, value.trim()]] : []))
  const dirty = computed(() => {
    const next = normalized(formData)
    return props.visible && Object.keys({ ...initial.value, ...next }).some(language => next[language] !== initial.value[language])
  })
  const activeLanguage = ref('zh')
  const attempted = ref(false)
  const saving = ref(false), failure = ref('')
  let active = false
  let session = 0
  let trigger: HTMLElement | null = null
  const currentLanguage = computed(() => {
    const current = String(locale.value || 'zh').replace(/_/g, '-').toLowerCase()
    return [...Object.keys(props.data ?? {}), ...Object.keys(props.fallbackMessages ?? {})].find(key => key.replace(/_/g, '-').toLowerCase() === current) ?? current.split('-')[0]
  })
  const languages = computed(() => [...new Set([...languageOptions.map(language => language.value), ...Object.keys(props.data ?? {}), ...Object.keys(props.fallbackMessages ?? {}), currentLanguage.value])].map(code => ({
    code, label: languageOptions.find(language => language.value === code)?.label ?? code,
  })))
  const invalidLanguage = computed(() => languages.value.find(language => (formData[language.code]?.length ?? 0) > (props.maxLength ?? 200))?.code)
  const error = computed(() => attempted.value && invalidLanguage.value ? t('I18n.maxLength', { max: props.maxLength ?? 200 }) : failure.value)
  const defaultText = computed(() => i18nText(props.displayValue, props.fallbackMessages, activeLanguage.value))
  const preview = computed(() => i18nText(defaultText.value, formData, activeLanguage.value))
  const focusEditor = () => {
    const version = session
    return nextTick(() => { if (active && version === session) editor.value?.focus({ preventScroll: true }) })
  }

  // 只在打开时初始化；保留额外语言，宿主刷新不会覆盖当前翻译草稿。
  watch(() => props.visible, visible => {
    ++session
    active = visible
    saving.value = false
    failure.value = ''
    if (!visible) return
    trigger = typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null
    Object.keys(formData).forEach(language => delete formData[language])
    Object.assign(formData, props.data ?? {})
    activeLanguage.value = currentLanguage.value
    if (!props.fallbackMessages && !formData[activeLanguage.value] && props.displayValue) formData[activeLanguage.value] = props.displayValue
    initial.value = normalized(formData)
    attempted.value = false
  }, { immediate: true })
  watch(activeLanguage, focusEditor)
  watch(editor, focusEditor, { flush: 'post' })

  function close() {
    active = false
    ++session
    emit('update:visible', false)
    // 调用方可能在确认事件中卸载面板；在DOM更新后归还到仍存在的触发项。
    nextTick(() => { if (trigger?.isConnected) trigger.focus({ preventScroll: true }) })
  }
  function handleCancel() { if (!saving.value) close() }
  async function handleOk() {
    if (!props.visible || !active || saving.value) return
    attempted.value = true
    if (invalidLanguage.value) { activeLanguage.value = invalidLanguage.value; focusEditor(); return false }
    const result = normalized(formData)
    const version = session
    failure.value = ''
    saving.value = !!props.save
    try {
      if (props.save && !await props.save(result)) {
        if (active && version === session) failure.value = t('Editable.saveFailed')
        return false
      }
      if (!active || version !== session) return false
      saving.value = false
      emit('confirm', result)
      close()
      return true
    } catch (cause) {
      if (active && version === session) failure.value = cause instanceof Error ? cause.message : t('Editable.saveFailed')
      return false
    } finally { if (version === session) saving.value = false }
  }
  onScopeDispose(() => { active = false; ++session })
  return { t, mobile, editor, formData, languages, activeLanguage, defaultText, preview, error, dirty, saving, handleCancel, handleOk, focusEditor }
}
