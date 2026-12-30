import {
  COMING_SOON_MENU_BADGE_TYPE,
  DEFAULT_COMING_SOON_MENU_BADGE_I18N_KEY,
} from '@jetlinks-web-core/utils/menuBadge'
import type { ProjectNavigationItem } from '../hooks/useProjectNavigation'
import type { ProjectTopbarContext, ProjectTopbarTab } from '../hooks/useProjectShellNavigation'

export const resolveNavigationItemBadgeText = (
  item: ProjectNavigationItem,
  translate: (key: string) => unknown,
): string | undefined => {
  const badge = item.menuBadge
  if (!badge) return undefined
  if (badge.i18nKey) return String(translate(badge.i18nKey))
  if (badge.text) return badge.text
  if (badge.type === COMING_SOON_MENU_BADGE_TYPE) {
    return String(translate(DEFAULT_COMING_SOON_MENU_BADGE_I18N_KEY))
  }
  return undefined
}

export const toHeaderContextTabs = (
  items: readonly ProjectNavigationItem[],
  translate: (key: string) => unknown,
): ProjectTopbarTab[] => items.map((item) => {
  const comingSoon = item.menuBadge?.type === COMING_SOON_MENU_BADGE_TYPE
  return {
    key: item.key,
    name: item.code,
    label: item.label,
    icon: item.icon,
    path: item.key,
    entryPath: item.key,
    disabled: Boolean(item.disabled) || comingSoon,
    comingSoon,
    badgeText: resolveNavigationItemBadgeText(item, translate),
  }
})

export const buildHeaderContextFromNavigationItems = (
  items: readonly ProjectNavigationItem[],
  selectedKey: string,
  translate: (key: string) => unknown,
  areaLabel = '',
): ProjectTopbarContext => {
  const tabs = toHeaderContextTabs(items, translate)
  const activeTab = tabs.find(tab => tab.key === selectedKey)
  const fallbackLabel = activeTab?.label || tabs[0]?.label || areaLabel
  return {
    mode: tabs.length > 1 ? 'tabs' : 'title',
    areaLabel: areaLabel || fallbackLabel,
    title: fallbackLabel,
    tabs,
    activeTabKey: activeTab?.key || '',
    isDetail: false,
    detailTitle: '',
    canGoBack: false,
  }
}
