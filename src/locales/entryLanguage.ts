import { deleteRouteQueryParam, getRouteQueryParam } from '@jetlinks-web-core/utils/application-scope'
import { frontLanguagePreferenceKey, langKey, ruleEditorKey } from '@jetlinks-web-core/utils/consts'
import { isFrontLanguage } from './languageOptions'

/** 词库创建前接收跨站入口语言；后续仍由平台策略决定实际可用语言。 */
export const consumeEntryLanguage = () => {
  const url = new URL(window.location.href)
  const language = getRouteQueryParam(url, 'lang')
  if (language === null) return

  if (isFrontLanguage(language)) {
    const storage = window.localStorage
    storage.setItem(langKey, language)
    storage.setItem(ruleEditorKey, language)
    storage.setItem(frontLanguagePreferenceKey, language)
  }

  // 入口参数只消费一次，避免手动切换后的刷新再次恢复入口语言。
  deleteRouteQueryParam(url, 'lang')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}
