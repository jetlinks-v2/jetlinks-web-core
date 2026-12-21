import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import router from '@jetlinks-web-core/router'
import i18n from '@jetlinks-web-core/locales'
import { resolveAppIconPreset } from '@jetlinks-web-core/assets/app-icons'
import { getApplicationIdFromLocation, getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import {
  aggregateMenusToApps,
  buildMenuAppAccessUrl,
  collectMenuAppCategories,
  filterMenuApps,
  findActiveAppByPath,
  isWorkspaceHomePath,
  normalizeMenuAppPath,
  type MenuAppCustomTag,
  type MenuAppItem,
} from '@jetlinks-web-core/utils/menuApp'
import {
  clearMenuAppCache,
  readMenuAppPersistentCache,
  readMenuAppTabCache,
  recordAppRouteVisit,
  resolveAppRestoreTarget,
  writeMenuAppPersistentCache,
  writeMenuAppTabCache,
  type CachedMenuAppMeta,
  type MenuAppPersistentCache,
} from '@jetlinks-web-core/utils/menuAppCache'
import { useMenuStore } from './menu'
import { useUserStore } from './user'

const readJson = <T>(storage: Storage | undefined, key: string, fallback: T): T => {
  if (!storage) return fallback
  try {
    const raw = storage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

const writeJson = (storage: Storage | undefined, key: string, value: unknown) => {
  if (!storage) return
  try {
    storage.setItem(key, JSON.stringify(value))
  } catch {
    // 忽略隐私模式或配额不足异常
  }
}

const copyText = async (text: string): Promise<boolean> => {
  if (!text || typeof document === 'undefined') return false
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fallback below
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }
  textarea.remove()
  return copied
}

const toAppMeta = (app: MenuAppItem): CachedMenuAppMeta => ({
  code: app.code,
  name: app.name,
  icon: app.icon,
  svgUrl: app.svgUrl,
  logoUrl: app.logoUrl,
  color: app.color,
})

export const useMenuAppStore = defineStore('menu-app', () => {
  const menuStore = useMenuStore()
  const userStore = useUserStore()

  const storageScope = computed(() => {
    const entryKey = getApplicationIdFromLocation() || getProjectCodeFromLocation() || 'global'
    const userId = userStore.userInfo?.id || userStore.userInfo?.username || 'anonymous'
    return `${entryKey}.${userId}`
  })

  const favStorageKey = computed(() => `jl.menuApp.fav.${storageScope.value}`)
  const tagsStorageKey = computed(() => `jl.menuApp.tags.${storageScope.value}`)

  const favorites = ref<string[]>([])
  const customTags = ref<MenuAppCustomTag[]>([])
  const preferredAppCode = ref<string>('')
  const cachedActiveAppMeta = ref<CachedMenuAppMeta | null>(null)
  const persistentCache = ref<MenuAppPersistentCache>({
    lastAppCode: null,
    lastRouteByApp: {},
    recentAppCodes: [],
    updatedAt: 0,
  })

  const syncStorageState = () => {
    const local = typeof localStorage !== 'undefined' ? localStorage : undefined
    const storedFavs = readJson<unknown>(local, favStorageKey.value, [])
    favorites.value = Array.isArray(storedFavs)
      ? storedFavs.filter((item): item is string => typeof item === 'string' && !!item.trim())
      : []

    const storedTags = readJson<unknown>(local, tagsStorageKey.value, [])
    customTags.value = Array.isArray(storedTags)
      ? storedTags.filter((item): item is MenuAppCustomTag => (
        !!item
        && typeof item === 'object'
        && typeof (item as MenuAppCustomTag).id === 'string'
        && typeof (item as MenuAppCustomTag).name === 'string'
        && Array.isArray((item as MenuAppCustomTag).appCodes)
      ))
      : []

    // 优先读取当前标签页缓存（sessionStorage），回退读取跨会话缓存（localStorage）
    const tabCache = readMenuAppTabCache(storageScope.value)
    const persist = readMenuAppPersistentCache(storageScope.value)
    persistentCache.value = persist
    preferredAppCode.value = tabCache.activeAppCode || persist.lastAppCode || ''
    cachedActiveAppMeta.value = tabCache.activeAppMeta || null
  }

  watch(storageScope, syncStorageState, { immediate: true })

  const persistFavorites = () => {
    const local = typeof localStorage !== 'undefined' ? localStorage : undefined
    writeJson(local, favStorageKey.value, favorites.value)
  }

  const persistCustomTags = () => {
    const local = typeof localStorage !== 'undefined' ? localStorage : undefined
    writeJson(local, tagsStorageKey.value, customTags.value)
  }

  const translateAppName = (code: string): string | undefined => {
    const key = `projectMenuApp.apps.${code}`
    return i18n.global.te(key) ? String(i18n.global.t(key)) : undefined
  }

  const translateCategory = (code: string): string | undefined => {
    const key = `projectMenuApp.categories.${code}`
    return i18n.global.te(key) ? String(i18n.global.t(key)) : undefined
  }

  const apps = computed<MenuAppItem[]>(() => {
    const locale = String(i18n.global.locale.value || 'zh')
    return aggregateMenusToApps(menuStore.siderMenus, {
      locale,
      defaultAppName: String(i18n.global.t('projectMenuApp.default.name')),
      defaultAppDescribe: String(i18n.global.t('projectMenuApp.default.describe')),
      translateAppName,
      translateCategory,
      resolvePreset: target => resolveAppIconPreset(target),
    })
  })

  const categories = computed(() => collectMenuAppCategories(apps.value))

  const activeApp = computed<MenuAppItem | null>(() => {
    const currentRoute = router.currentRoute.value
    const breadcrumb = Array.isArray(currentRoute.meta?.breadcrumb)
      ? currentRoute.meta.breadcrumb
      : Array.isArray(currentRoute.meta?.breadcrumbCache)
        ? currentRoute.meta.breadcrumbCache
        : []
    const breadcrumbPaths = (breadcrumb as Array<{ path?: string }>)
      .map(item => item?.path || '')
      .filter(Boolean)

    return findActiveAppByPath(
      apps.value,
      currentRoute.path,
      breadcrumbPaths,
      preferredAppCode.value || undefined,
    )
  })

  /** 刷新首帧菜单尚未加载完成时，用浏览器缓存的元数据平滑占位避免左上角闪烁。 */
  const displayActiveApp = computed<CachedMenuAppMeta | null>(() => {
    if (activeApp.value) return toAppMeta(activeApp.value)
    const currentPath = router.currentRoute.value.path
    if (!currentPath || isWorkspaceHomePath(currentPath)) return null
    if (!apps.value.length && cachedActiveAppMeta.value) {
      const cached = cachedActiveAppMeta.value
      const preset = resolveAppIconPreset(cached)
      return preset
        ? {
            ...cached,
            svgUrl: preset.svgUrl || cached.svgUrl,
            logoUrl: preset.svgUrl ? undefined : cached.logoUrl,
            color: preset.color || cached.color,
            icon: preset.fallbackIcon || cached.icon,
          }
        : cached
    }
    return null
  })

  const activeAppMenus = computed(() => activeApp.value?.menus || [])

  // 路由变化时同步浏览器缓存：工作台/概览清除当前标签页激活应用；应用内自动记录当前应用与最近路由。
  watch(
    [() => router.currentRoute.value.fullPath, activeApp],
    ([fullPath, currentApp]) => {
      const normalized = normalizeMenuAppPath(router.currentRoute.value.path)
      if (!normalized) return

      if (isWorkspaceHomePath(normalized)) {
        preferredAppCode.value = ''
        cachedActiveAppMeta.value = null
        writeMenuAppTabCache(storageScope.value, { activeAppCode: null, activeAppMeta: null })
        return
      }

      if (currentApp) {
        const meta = toAppMeta(currentApp)
        preferredAppCode.value = currentApp.code
        cachedActiveAppMeta.value = meta
        writeMenuAppTabCache(storageScope.value, {
          activeAppCode: currentApp.code,
          activeAppMeta: meta,
        })
        const nextPersist = recordAppRouteVisit(persistentCache.value, currentApp.code, fullPath)
        persistentCache.value = nextPersist
        writeMenuAppPersistentCache(storageScope.value, nextPersist)
      }
    },
    { immediate: true },
  )

  const getApp = (code: string) => apps.value.find(item => item.code === code)

  const setPreferredAppCode = (code: string) => {
    preferredAppCode.value = code
    const target = code ? getApp(code) : undefined
    const meta = target ? toAppMeta(target) : null
    cachedActiveAppMeta.value = meta
    writeMenuAppTabCache(storageScope.value, {
      activeAppCode: code || null,
      activeAppMeta: meta,
    })
  }

  const enterApp = async (code: string): Promise<boolean> => {
    const target = getApp(code)
    if (!target || !target.entryPath) return false
    setPreferredAppCode(target.code)
    const restoredPath = resolveAppRestoreTarget(
      persistentCache.value.lastRouteByApp[target.code],
      target.routeKeys,
      target.entryPath,
    )
    if (router.currentRoute.value.fullPath !== restoredPath) {
      await router.push(restoredPath)
    }
    return true
  }

  const resetCache = () => {
    preferredAppCode.value = ''
    cachedActiveAppMeta.value = null
    persistentCache.value = {
      lastAppCode: null,
      lastRouteByApp: {},
      recentAppCodes: [],
      updatedAt: 0,
    }
    clearMenuAppCache(storageScope.value)
  }

  const openAppInNewTab = (code: string): boolean => {
    const target = getApp(code)
    if (!target?.entryPath || typeof window === 'undefined') return false
    window.open(buildMenuAppAccessUrl(target.entryPath), '_blank', 'noopener,noreferrer')
    return true
  }

  const getAppAccessUrl = (code: string): string => {
    const target = getApp(code)
    return target?.entryPath ? buildMenuAppAccessUrl(target.entryPath) : ''
  }

  const copyAppLink = async (code: string): Promise<boolean> => {
    const url = getAppAccessUrl(code)
    if (!url) return false
    return copyText(url)
  }

  const isFavorite = (code: string) => favorites.value.includes(code)

  const toggleFavorite = (code: string): boolean => {
    const exists = favorites.value.includes(code)
    favorites.value = exists
      ? favorites.value.filter(item => item !== code)
      : [...favorites.value, code]
    persistFavorites()
    return !exists
  }

  const setFavorite = (code: string, enabled: boolean) => {
    const next = favorites.value.filter(item => item !== code)
    if (enabled) next.push(code)
    favorites.value = next
    persistFavorites()
  }

  const validateTagName = (rawName: string, selfId?: string): { value?: string; error?: string } => {
    const name = rawName.trim()
    if (!name) {
      return { error: String(i18n.global.t('projectHeader.appLauncher.tagNameRequired')) }
    }
    const reserved = [
      String(i18n.global.t('projectHeader.appLauncher.favorites')),
      String(i18n.global.t('projectHeader.appLauncher.all')),
      ...categories.value.map(cat => cat.name),
    ]
    const duplicated = reserved.includes(name)
      || customTags.value.some(tag => tag.name === name && tag.id !== selfId)
    if (duplicated) {
      return { error: String(i18n.global.t('projectHeader.appLauncher.tagNameDuplicate', { name })) }
    }
    return { value: name }
  }

  const createCustomTag = (name: string): MenuAppCustomTag | null => {
    const checked = validateTagName(name)
    if (!checked.value) return null
    const tag: MenuAppCustomTag = {
      id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      name: checked.value,
      appCodes: [],
    }
    customTags.value = [...customTags.value, tag]
    persistCustomTags()
    return tag
  }

  const renameCustomTag = (id: string, name: string): boolean => {
    const checked = validateTagName(name, id)
    if (!checked.value) return false
    customTags.value = customTags.value.map(tag => (
      tag.id === id ? { ...tag, name: checked.value! } : tag
    ))
    persistCustomTags()
    return true
  }

  const deleteCustomTag = (id: string): MenuAppCustomTag[] => {
    const snapshot = customTags.value.map(tag => ({ ...tag, appCodes: [...tag.appCodes] }))
    customTags.value = customTags.value.filter(tag => tag.id !== id)
    persistCustomTags()
    return snapshot
  }

  const restoreCustomTags = (snapshot: MenuAppCustomTag[]) => {
    customTags.value = snapshot.map(tag => ({ ...tag, appCodes: [...tag.appCodes] }))
    persistCustomTags()
  }

  const toggleAppInCustomTag = (tagId: string, appCode: string) => {
    customTags.value = customTags.value.map((tag) => {
      if (tag.id !== tagId) return tag
      const exists = tag.appCodes.includes(appCode)
      return {
        ...tag,
        appCodes: exists
          ? tag.appCodes.filter(code => code !== appCode)
          : [...tag.appCodes, appCode],
      }
    })
    persistCustomTags()
  }

  const getAppTagLabels = (app: MenuAppItem): string[] => {
    const customNames = customTags.value
      .filter(tag => tag.appCodes.includes(app.code))
      .map(tag => tag.name)
    return [...app.categories.map(cat => cat.name), ...customNames]
  }

  const filterApps = (tagKey: string, keyword = ''): MenuAppItem[] => (
    filterMenuApps(apps.value, tagKey, keyword, favorites.value, customTags.value)
  )

  return {
    apps,
    categories,
    activeApp,
    displayActiveApp,
    activeAppMenus,
    favorites,
    customTags,
    preferredAppCode,
    recentAppCodes: computed(() => persistentCache.value.recentAppCodes),
    getApp,
    setPreferredAppCode,
    enterApp,
    resetCache,
    openAppInNewTab,
    getAppAccessUrl,
    copyAppLink,
    isFavorite,
    toggleFavorite,
    setFavorite,
    validateTagName,
    createCustomTag,
    renameCustomTag,
    deleteCustomTag,
    restoreCustomTags,
    toggleAppInCustomTag,
    getAppTagLabels,
    filterApps,
  }
})
