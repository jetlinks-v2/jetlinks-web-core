import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { frontLanguagePreferenceKey, langKey, ruleEditorKey } from '@jetlinks-web-core/utils/consts'
import i18n from './index'
import { defaultFrontLanguages, frontLanguageLabels, isFrontLanguage, parseFrontLanguages, type FrontLanguage } from './languageOptions'
import { builtInLanguage } from './translation/languages'
const dateLocales = { zh: 'zh-cn', en: 'en', ja: 'ja' }
const htmlLocales = { zh: 'zh-CN', en: 'en', ja: 'ja' }

const syncHtmlLang = (value: string) => {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = htmlLocales[value as FrontLanguage] ?? value
  }
}

export type FrontLanguageSource = 'public' | 'session' | 'save'

export const createFrontLanguageState = (supportsPolicy: (source: FrontLanguageSource) => boolean) => {
  const storage = window.localStorage
  const language = ref<FrontLanguage>(builtInLanguage(i18n.global.locale.value) ?? 'zh')
  syncHtmlLang(language.value)
  // 在宿主的通用 locale 监听之后，按内置词库同步日期语言（含英文）。
  watch(language, value => dayjs.locale(dateLocales[value]), { immediate: true, flush: 'post' })
  const configured = ref<FrontLanguage[]>()
  const hasFrontLanguagePolicy = computed(() => !!configured.value?.length)
  const available = computed(() => configured.value?.length ? configured.value : defaultFrontLanguages)
  const languageOptions = computed(() => available.value.map(value => ({ value, label: frontLanguageLabels[value] })))
  const languageLabel = computed(() => frontLanguageLabels[language.value])
  const browserLocale = (navigator.language || 'en').toLocaleLowerCase()
  const browserLanguage = builtInLanguage(browserLocale)

  const setLocale = (value: FrontLanguage) => {
    language.value = value
    i18n.global.locale.value = value
    syncHtmlLang(value)
  }

  const syncLanguage = (value: FrontLanguage) => {
    setLocale(value)
    storage.setItem(langKey, value)
    storage.setItem(ruleEditorKey, value)
  }

  const applyFrontLanguages = (value: unknown, source: FrontLanguageSource) => {
    if (!supportsPolicy(source)) return
    const languages = parseFrontLanguages(value)
    const previous = configured.value
    // 保存后回读同一列表时，不用浏览器语言重新覆盖刚切换的语言。
    if (previous && previous.length === languages.length && previous.every((language, index) => language === languages[index])) return
    const storedPreference = storage.getItem(frontLanguagePreferenceKey)
    const preferred = storedPreference ?? storage.getItem(langKey)
    configured.value = languages

    if (!languages.length) {
      if (storedPreference === null) return
      // 移除配置时恢复手动偏好或原有浏览器默认值，不保留之前的环境回退值。
      storage.removeItem(frontLanguagePreferenceKey)
      i18n.global.fallbackLocale.value = browserLanguage ? browserLocale : 'zh'
      if (isFrontLanguage(preferred)) {
        syncLanguage(preferred)
      } else {
        storage.removeItem(langKey)
        storage.removeItem(ruleEditorKey)
        setLocale(browserLanguage ?? 'zh')
      }
      return
    }

    const next = source === 'save'
      ? (languages.includes(language.value) ? language.value : languages[0])
      : isFrontLanguage(preferred) && languages.includes(preferred) ? preferred
        : browserLanguage && languages.includes(browserLanguage) ? browserLanguage
          : languages[0]

    storage.setItem(frontLanguagePreferenceKey, isFrontLanguage(preferred) ? preferred : '')
    i18n.global.fallbackLocale.value = languages
    syncLanguage(next)
  }

  const selectLanguage = (value: unknown) => {
    if (!isFrontLanguage(value) || !available.value.includes(value)) return
    if ((configured.value?.length || supportsPolicy('public')) && storage.getItem(frontLanguagePreferenceKey) !== null) {
      storage.setItem(frontLanguagePreferenceKey, value)
    }
    if (value === language.value && value === i18n.global.locale.value) return
    syncLanguage(value)
    window.location.reload()
  }

  return { language, languageOptions, languageLabel, hasFrontLanguagePolicy, applyFrontLanguages, selectLanguage }
}
