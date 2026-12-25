import type { RouteMeta, RouteRecordRaw } from 'vue-router'
import i18n from '@jetlinks-web-core/locales'
import { USER_CENTER_MENU_DATA } from '../views/init-home/data/baseMenu'
import type { BuiltInLanguage } from '../locales/translation/languages'

type MenuLocaleItem = {
  code?: string
  name?: string
  describe?: string
  i18nName?: string
  i18nDescribe?: string
  i18nMessages?: Record<string, unknown>
}

type MenuTextField = 'name' | 'describe'
type MenuSourceLabels = { title?: string; desc?: string }

const menuSourceLabels = Symbol('menuSourceLabels')
const chineseLocales = ['zh', 'zh_CN', 'zh-CN', 'zh-Hans']

const asRecord = (value: unknown): Record<string, unknown> | undefined => (
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
)

const localizedText = (value: unknown, lang: 'en' | 'ja'): string | undefined => {
  const messages = asRecord(value)
  const text = lang === 'ja' ? (messages?.ja || messages?.ja_JP) : (messages?.en || messages?.en_US)
  return typeof text === 'string' && text.trim() ? text : undefined
}

const identity = (item: MenuLocaleItem, field: MenuTextField) => (
  JSON.stringify([item.code, item.name, field, item[field]])
)

/** 默认菜单补齐英/日文显示；名称或说明已被定制、服务端已有对应语种译文时，保留服务端结果。 */
export const createMenuLocaleResolver = (definitions: unknown[], getLocale: () => string) => {
  const defaults = { en: new Map<string, string>(), ja: new Map<string, string>() }
  const ambiguous = { en: new Set<string>(), ja: new Set<string>() }
  const collect = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(collect)
      return
    }
    const record = asRecord(value)
    if (!record) return
    const item = record as MenuLocaleItem
    if (item.code && item.name) {
      for (const field of ['name', 'describe'] as const) {
        if (!item[field]) continue
        const key = identity(item, field)
        for (const lang of ['en', 'ja'] as const) {
          const translated = localizedText(item.i18nMessages?.[field], lang)
          if (!translated) continue
          if (defaults[lang].has(key) && defaults[lang].get(key) !== translated) ambiguous[lang].add(key)
          defaults[lang].set(key, translated)
        }
      }
    }
    collect(record.children)
  }
  definitions.forEach(collect)

  return (item: MenuLocaleItem, field: MenuTextField = 'name') => {
    const localized = field === 'name' ? item.i18nName : item.i18nDescribe
    const original = item[field]
    const lang = getLocale().split(/[-_]/)[0]
    if (lang !== 'ja' && lang !== 'en') return localized || original

    const explicit = localizedText(item.i18nMessages?.[field], lang)
      || (field === 'name' ? localizedText(item.i18nMessages, lang) : undefined)
    if (explicit) return explicit
    if (localized && localized !== original) return localized

    const key = identity(item, field)
    return (!ambiguous[lang].has(key) && defaults[lang].get(key)) || localized || original
  }
}

const chineseText = (value: unknown): string | undefined => {
  const messages = asRecord(value)
  for (const locale of chineseLocales) {
    const text = messages?.[locale]
    if (typeof text === 'string' && text.trim()) return text
  }
}

/** 保留菜单的中文名称，用于识别未本地化的菜单文案。 */
export const retainMenuSourceLabels = (meta: RouteMeta | undefined, item: MenuLocaleItem): RouteMeta => {
  const title = chineseText(item.i18nMessages?.name) || chineseText(item.i18nMessages) || item.name
  const desc = chineseText(item.i18nMessages?.describe) || item.describe
  const labels: MenuSourceLabels = {}
  if (title?.trim()) labels.title = title
  if (desc?.trim()) labels.desc = desc
  return { ...meta, [menuSourceLabels]: labels }
}

/** 从当前展示菜单提取已本地化的文本，补足词库里没有的服务端菜单名。 */
export const getMenuSourceTexts = (menus: RouteRecordRaw[], language: BuiltInLanguage) => {
  const sourceTexts = new Set<string>()
  const visit = (menu: RouteRecordRaw) => {
    const labels = menu.meta?.[menuSourceLabels] as MenuSourceLabels | undefined
    if (labels) {
      for (const key of ['title', 'desc'] as const) {
        const text = menu.meta?.[key]
        if (typeof text === 'string' && text.trim() && (language === 'zh' ? text === labels[key] : text !== labels[key])) {
          sourceTexts.add(text.trim())
        }
      }
    }
    menu.children?.forEach(visit)
  }
  menus.forEach(visit)
  return sourceTexts
}

const baseMenus = import.meta.glob(
  ['../../../modules/**/baseMenu.json', '!../../../modules/**/dist/**', '!../../../modules/**/node_modules/**'],
  { eager: true, import: 'default' },
)

export const getMenuLocaleText = createMenuLocaleResolver(
  [USER_CENTER_MENU_DATA, ...Object.values(baseMenus)],
  () => i18n.global.locale.value,
)
