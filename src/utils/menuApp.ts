import type { RouteMeta, RouteRecordRaw } from 'vue-router'
import type {
  MenuAppCategoryOption,
  MenuAppI18nMap,
  MenuAppOption,
} from '@jetlinks-web-core/types/module'

export const DEFAULT_MENU_APP_CODE = 'default'
export const DEFAULT_MENU_APP_CATEGORY_CODE = 'general'

export const WORKSPACE_HOME_PATHS = ['/workbench', '/overview'] as const

export const PRESET_MENU_APP_CATEGORY_ORDER = [
  'daily',
  'monitoring',
  'resources',
  'ai',
  'config',
  'general',
] as const

export const MENU_APP_COLOR_PALETTE = [
  '#317CE7',
  '#48BA61',
  '#32ADE2',
  '#E5813B',
  '#6F67E1',
] as const

export interface ResolvedMenuAppCategory {
  code: string
  name: string
  sortIndex: number
}

export interface MenuAppItem {
  code: string
  name: string
  describe: string
  icon: string
  svgUrl?: string
  logoUrl?: string
  color: string
  sortIndex: number
  isDefault: boolean
  categories: ResolvedMenuAppCategory[]
  menus: RouteRecordRaw[]
  entryPath: string
  routeKeys: string[]
}

export interface MenuAppCategorySummary {
  key: string
  code: string
  name: string
  count: number
  sortIndex: number
}

export interface MenuAppCustomTag {
  id: string
  name: string
  appCodes: string[]
}

export interface MenuAppVisualPreset {
  code?: string
  name?: string
  color?: string
  svgUrl?: string
  fallbackIcon?: string
}

export interface AggregateMenusOptions {
  locale: string
  defaultAppName: string
  defaultAppDescribe?: string
  translateAppName?: (code: string) => string | undefined
  translateCategory?: (code: string) => string | undefined
  resolvePreset?: (target: { code: string; name: string }) => MenuAppVisualPreset | undefined
}

const asRecord = (value: unknown): Record<string, unknown> | undefined => (
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
)

const trimText = (value: unknown): string => (
  typeof value === 'string' ? value.trim() : ''
)

export const normalizeMenuAppPath = (path?: string): string => {
  const raw = trimText(path)
  if (!raw) return ''
  const [withoutQuery] = raw.split(/[?#]/)
  const prefixed = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`
  const collapsed = prefixed.replace(/\/+/g, '/')
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed
}

export const isWorkspaceHomePath = (path?: string): boolean => {
  const normalized = normalizeMenuAppPath(path)
  return WORKSPACE_HOME_PATHS.some(home => (
    normalized === home || normalized.startsWith(`${home}/`)
  ))
}

export const isLogoImageSource = (icon?: string): boolean => {
  const raw = trimText(icon)
  if (!raw) return false
  return /^(https?:\/\/|data:image\/|\/|\.\/|\.\.\/)/i.test(raw)
}

export const pickAppColor = (code: string, explicitColor?: string): string => {
  const custom = trimText(explicitColor)
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(custom)) return custom
  if (code === DEFAULT_MENU_APP_CODE) return '#317CE7'
  let hash = 0
  for (let i = 0; i < code.length; i += 1) {
    hash = ((hash << 5) - hash + code.charCodeAt(i)) | 0
  }
  return MENU_APP_COLOR_PALETTE[Math.abs(hash) % MENU_APP_COLOR_PALETTE.length]
}

const localeCandidateKeys = (locale: string): string[] => {
  const normalized = trimText(locale).replace('-', '_')
  const lower = normalized.toLowerCase()
  const base = lower.split('_')[0]
  if (base === 'zh') return [normalized, 'zh_CN', 'zh-CN', 'zh', 'zh-Hans']
  if (base === 'en') return [normalized, 'en_US', 'en-US', 'en']
  if (base === 'ja') return [normalized, 'ja_JP', 'ja-JP', 'ja']
  return [normalized, base].filter(Boolean)
}

export const resolveMenuAppLocaleText = (
  messages: MenuAppI18nMap | undefined,
  fallback: string | undefined,
  locale: string,
): string => {
  const map = asRecord(messages) as MenuAppI18nMap | undefined
  if (map) {
    for (const key of localeCandidateKeys(locale)) {
      const hit = trimText(map[key])
      if (hit) return hit
    }
  }
  return trimText(fallback)
}

const readMenuAppOption = (menu: RouteRecordRaw): MenuAppOption | undefined => {
  const meta = asRecord(menu.meta)
  const raw = meta?.menuApp
  if (typeof raw === 'string') {
    const code = trimText(raw)
    return code ? { code } : undefined
  }
  const candidate = asRecord(raw)
  if (!candidate) return undefined
  const code = trimText(candidate.code)
  if (!code) return undefined
  return {
    ...(candidate as unknown as MenuAppOption),
    code,
  }
}

const resolveMenuFallbackName = (code: string, menus: RouteRecordRaw[]): string => {
  const exact = menus.find(menu => trimText(menu.name) === code)
  const exactTitle = trimText(asRecord(exact?.meta)?.title)
  if (exactTitle) return exactTitle
  if (menus.length === 1) {
    const singleTitle = trimText(asRecord(menus[0]?.meta)?.title)
    if (singleTitle) return singleTitle
  }
  return ''
}

const isMenuItemDisabled = (menu: RouteRecordRaw): boolean => {
  const meta = menu.meta as (RouteMeta & { disabled?: boolean; menuBadge?: { kind?: string } }) | undefined
  return meta?.disabled === true || meta?.menuBadge?.kind === 'comingSoon'
}

const findFirstLeafPath = (menus: RouteRecordRaw[]): string => {
  for (const menu of menus) {
    if (isMenuItemDisabled(menu)) continue
    if (menu.children?.length) {
      const childPath = findFirstLeafPath(menu.children)
      if (childPath) return childPath
    }
    const path = normalizeMenuAppPath(menu.path)
    if (path) return path
  }
  return ''
}

const collectRouteKeys = (menus: RouteRecordRaw[], out = new Set<string>()): string[] => {
  menus.forEach((menu) => {
    const path = normalizeMenuAppPath(menu.path)
    if (path) out.add(path)
    if (menu.children?.length) collectRouteKeys(menu.children, out)
  })
  return [...out]
}

const presetCategoryRank = (code: string): number => {
  const index = PRESET_MENU_APP_CATEGORY_ORDER.indexOf(
    code as typeof PRESET_MENU_APP_CATEGORY_ORDER[number],
  )
  return index >= 0 ? index : PRESET_MENU_APP_CATEGORY_ORDER.length + 10
}

export const normalizeAppCategories = (
  appOption: MenuAppOption | undefined,
  locale: string,
  translateCategory?: (code: string) => string | undefined,
): ResolvedMenuAppCategory[] => {
  const rawList: Array<string | MenuAppCategoryOption> = []
  if (appOption?.category) rawList.push(appOption.category)
  if (Array.isArray(appOption?.categories)) rawList.push(...appOption.categories)

  const dedup = new Map<string, ResolvedMenuAppCategory>()

  rawList.forEach((entry, idx) => {
    if (typeof entry === 'string') {
      const code = trimText(entry)
      if (!code || dedup.has(code)) return
      const translated = trimText(translateCategory?.(code))
      dedup.set(code, {
        code,
        name: translated || code,
        sortIndex: presetCategoryRank(code) * 100 + idx,
      })
      return
    }
    const rec = asRecord(entry) as MenuAppCategoryOption | undefined
    const code = trimText(rec?.code)
    if (!code || dedup.has(code)) return
    const localized = resolveMenuAppLocaleText(
      rec?.i18nMessages,
      trimText(rec?.name) || trimText(translateCategory?.(code)) || code,
      locale,
    )
    dedup.set(code, {
      code,
      name: localized || code,
      sortIndex: typeof rec?.sortIndex === 'number'
        ? rec.sortIndex
        : presetCategoryRank(code) * 100 + idx,
    })
  })

  if (!dedup.size) {
    const fallbackName = trimText(translateCategory?.(DEFAULT_MENU_APP_CATEGORY_CODE))
      || DEFAULT_MENU_APP_CATEGORY_CODE
    dedup.set(DEFAULT_MENU_APP_CATEGORY_CODE, {
      code: DEFAULT_MENU_APP_CATEGORY_CODE,
      name: fallbackName,
      sortIndex: presetCategoryRank(DEFAULT_MENU_APP_CATEGORY_CODE) * 100,
    })
  }

  return [...dedup.values()].sort((a, b) => a.sortIndex - b.sortIndex)
}

const mergeAppOptionMetadata = (
  current: MenuAppOption | undefined,
  incoming: MenuAppOption | undefined,
): MenuAppOption | undefined => {
  if (!current) return incoming
  if (!incoming) return current
  const categories = [
    ...(current.category ? [current.category] : []),
    ...(current.categories || []),
    ...(incoming.category ? [incoming.category] : []),
    ...(incoming.categories || []),
  ]
  return {
    code: current.code,
    name: current.name || incoming.name,
    describe: current.describe || incoming.describe,
    icon: current.icon || incoming.icon,
    color: current.color || incoming.color,
    sortIndex: current.sortIndex ?? incoming.sortIndex,
    categories: categories.length ? categories : undefined,
    i18nMessages: {
      name: { ...(incoming.i18nMessages?.name || {}), ...(current.i18nMessages?.name || {}) },
      describe: { ...(incoming.i18nMessages?.describe || {}), ...(current.i18nMessages?.describe || {}) },
    },
  }
}

interface AppBucket {
  code: string
  option?: MenuAppOption
  menus: RouteRecordRaw[]
  order: number
}

const hasAnyDescendantAppOption = (menus: RouteRecordRaw[] | undefined): boolean => {
  if (!menus?.length) return false
  return menus.some(item => !!readMenuAppOption(item) || hasAnyDescendantAppOption(item.children))
}

/**
 * 纯菜单驱动聚合：
 * - 排除 /workbench 与 /overview 内置工作区入口
 * - 按 options.app.code 分组；父节点声明 options.app 时，未单独声明的子节点自动继承
 * - 没有任何 options.app.code 声明的菜单合并到默认应用 (code: 'default')
 */
export const aggregateMenusToApps = (
  siderMenus: RouteRecordRaw[],
  options: AggregateMenusOptions,
): MenuAppItem[] => {
  const buckets = new Map<string, AppBucket>()
  let orderCounter = 0

  const ensureBucket = (code: string, appOption?: MenuAppOption): AppBucket => {
    const existing = buckets.get(code)
    if (existing) {
      existing.option = mergeAppOptionMetadata(existing.option, appOption)
      return existing
    }
    const bucket: AppBucket = {
      code,
      option: appOption,
      menus: [],
      order: orderCounter++,
    }
    buckets.set(code, bucket)
    return bucket
  }

  const assignNode = (node: RouteRecordRaw, inherited?: MenuAppOption) => {
    const normalizedPath = normalizeMenuAppPath(node.path)
    if (isWorkspaceHomePath(normalizedPath)) return

    const own = readMenuAppOption(node)
    const effective = own || inherited

    if (effective) {
      // 子节点若声明了不同的 app.code，将其拆到对应应用，其余留在当前应用树中
      if (node.children?.length) {
        const keptChildren: RouteRecordRaw[] = []
        node.children.forEach((child) => {
          const childOwn = readMenuAppOption(child)
          if (childOwn && childOwn.code !== effective.code) {
            assignNode(child, childOwn)
          } else {
            keptChildren.push(child)
          }
        })
        if (keptChildren.length || !node.children.length) {
          ensureBucket(effective.code, effective).menus.push({
            ...node,
            children: keptChildren.length ? keptChildren : undefined,
          })
        }
      } else {
        ensureBucket(effective.code, effective).menus.push(node)
      }
      return
    }

    // 当前节点无 options.app，但子节点中存在显式 options.app：按应用拆分并保留父级分组包装
    if (node.children?.length && hasAnyDescendantAppOption(node.children)) {
      const groupedChildren = new Map<string, { option?: MenuAppOption; children: RouteRecordRaw[] }>()
      node.children.forEach((child) => {
        const childOwn = readMenuAppOption(child)
        const targetCode = childOwn?.code || DEFAULT_MENU_APP_CODE
        const group = groupedChildren.get(targetCode) || { option: childOwn, children: [] }
        group.option = mergeAppOptionMetadata(group.option, childOwn)
        group.children.push(child)
        groupedChildren.set(targetCode, group)
      })
      groupedChildren.forEach((group, targetCode) => {
        ensureBucket(targetCode, group.option).menus.push({
          ...node,
          children: group.children,
        })
      })
      return
    }

    ensureBucket(DEFAULT_MENU_APP_CODE).menus.push(node)
  }

  ;(siderMenus || []).forEach(node => assignNode(node))

  const result: MenuAppItem[] = []
  buckets.forEach((bucket) => {
    const isDefault = bucket.code === DEFAULT_MENU_APP_CODE
    const opt = bucket.option
    const explicitName = resolveMenuAppLocaleText(opt?.i18nMessages?.name, opt?.name, options.locale)
    const menuFallbackName = resolveMenuFallbackName(bucket.code, bucket.menus)
    const preset = options.resolvePreset?.({ code: bucket.code, name: explicitName || menuFallbackName })
    const translatedAppName = trimText(options.translateAppName?.(bucket.code))
      || (preset?.code ? trimText(options.translateAppName?.(preset.code)) : '')
    const name = isDefault
      ? options.defaultAppName
      : explicitName
        || translatedAppName
        || menuFallbackName
        || trimText(preset?.name)
        || bucket.code
    const describe = isDefault
      ? (options.defaultAppDescribe || '')
      : resolveMenuAppLocaleText(opt?.i18nMessages?.describe, opt?.describe || '', options.locale)
    const rawIcon = trimText(opt?.icon)
    const svgUrl = trimText(preset?.svgUrl) || undefined
    const logoUrl = !svgUrl && isLogoImageSource(rawIcon) ? rawIcon : undefined
    const icon = logoUrl ? '' : (trimText(preset?.fallbackIcon) || rawIcon || 'AppstoreOutlined')
    const color = pickAppColor(bucket.code, preset?.color || opt?.color)
    const sortIndex = typeof opt?.sortIndex === 'number'
      ? opt.sortIndex
      : isDefault ? 9999 : 100 + bucket.order

    result.push({
      code: bucket.code,
      name,
      describe,
      icon,
      svgUrl,
      logoUrl,
      color,
      sortIndex,
      isDefault,
      categories: normalizeAppCategories(opt, options.locale, options.translateCategory),
      menus: bucket.menus,
      entryPath: findFirstLeafPath(bucket.menus),
      routeKeys: collectRouteKeys(bucket.menus),
    })
  })

  return result.sort((a, b) => a.sortIndex - b.sortIndex)
}

export const collectMenuAppCategories = (apps: MenuAppItem[]): MenuAppCategorySummary[] => {
  const map = new Map<string, MenuAppCategorySummary>()
  apps.forEach((app) => {
    app.categories.forEach((cat) => {
      const existing = map.get(cat.code)
      if (existing) {
        existing.count += 1
      } else {
        map.set(cat.code, {
          key: `cat:${cat.code}`,
          code: cat.code,
          name: cat.name,
          count: 1,
          sortIndex: cat.sortIndex,
        })
      }
    })
  })
  return [...map.values()].sort((a, b) => a.sortIndex - b.sortIndex)
}

export const findActiveAppByPath = (
  apps: MenuAppItem[],
  routePath: string,
  breadcrumbPaths: string[] = [],
  preferredAppCode?: string | null,
): MenuAppItem | null => {
  const normalizedPath = normalizeMenuAppPath(routePath)
  if (!normalizedPath || isWorkspaceHomePath(normalizedPath)) return null

  const normalizedCrumbs = breadcrumbPaths.map(normalizeMenuAppPath).filter(Boolean)
  const matchesApp = (app: MenuAppItem): number => {
    let best = 0
    for (const key of app.routeKeys) {
      if (normalizedPath === key) return key.length + 1000
      if (normalizedCrumbs.includes(key)) best = Math.max(best, key.length + 500)
      if (key !== '/' && normalizedPath.startsWith(`${key}/`)) best = Math.max(best, key.length)
    }
    return best
  }

  if (preferredAppCode) {
    const preferred = apps.find(app => app.code === preferredAppCode)
    if (preferred && matchesApp(preferred) > 0) return preferred
  }

  let winner: MenuAppItem | null = null
  let bestScore = 0
  apps.forEach((app) => {
    const score = matchesApp(app)
    if (score > bestScore) {
      bestScore = score
      winner = app
    }
  })

  return winner
}

export const filterMenuApps = (
  apps: MenuAppItem[],
  tagKey: string,
  keyword: string,
  favorites: string[],
  customTags: MenuAppCustomTag[],
): MenuAppItem[] => {
  const q = trimText(keyword).toLowerCase()
  const customTag = tagKey.startsWith('my:')
    ? customTags.find(item => `my:${item.id}` === tagKey)
    : undefined
  const categoryCode = tagKey.startsWith('cat:') ? tagKey.slice(4) : ''

  const matched = apps.filter((app) => {
    if (tagKey === 'fav' && !favorites.includes(app.code)) return false
    if (customTag && !customTag.appCodes.includes(app.code)) return false
    if (categoryCode && !app.categories.some(cat => cat.code === categoryCode)) return false
    if (q) {
      const tagNames = customTags
        .filter(tag => tag.appCodes.includes(app.code))
        .map(tag => tag.name)
      const haystack = [
        app.name,
        app.code,
        app.describe,
        ...app.categories.map(cat => cat.name),
        ...tagNames,
      ].join(' ').toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })

  if (tagKey === 'fav') {
    return matched.sort((a, b) => favorites.indexOf(a.code) - favorites.indexOf(b.code))
  }

  return matched.sort((a, b) => {
    const fa = favorites.indexOf(a.code)
    const fb = favorites.indexOf(b.code)
    const aFav = fa >= 0 ? 0 : 1
    const bFav = fb >= 0 ? 0 : 1
    if (aFav !== bFav) return aFav - bFav
    if (fa >= 0 && fb >= 0) return fa - fb
    return a.sortIndex - b.sortIndex
  })
}

export const buildMenuAppAccessUrl = (entryPath: string): string => {
  const normalized = normalizeMenuAppPath(entryPath)
  if (!normalized || typeof window === 'undefined') return normalized
  const { origin, pathname } = window.location
  const cleanPath = pathname.endsWith('/') ? pathname : `${pathname}`
  return `${origin}${cleanPath}#${normalized}`
}
