import type { RouteRecordRaw } from 'vue-router'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useBasicLayoutControllerContext } from './basicLayoutContext'
import { isNavigationDisabled } from './useProjectNavigation'

export type MenuSearchItem = {
  key: string
  name: string
  title: string
  icon?: string
  ancestors: { key: string; title: string }[]
  parentTitle: string
}

export type TitleSegment = {
  text: string
  match: boolean
}

export interface UseMenuSearchOptions {
  enableRecents?: boolean
  onSelect?: (item: MenuSearchItem) => void
}

const RECENT_STORAGE_KEY = 'jl.projectShell.recentMenus'
const MAX_RECENTS = 5

const readRecentKeys = (): string[] => {
  if (typeof sessionStorage === 'undefined') return []
  try {
    const parsed = JSON.parse(sessionStorage.getItem(RECENT_STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

const writeRecentKeys = (keys: string[]) => {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(keys.slice(0, MAX_RECENTS)))
  } catch {
    // 忽略无痕模式或存储配额异常
  }
}

/** 管理菜单搜索的层级结果、最近访问、键盘导航、展开状态与页面跳转。 */
export const useMenuSearch = (options: UseMenuSearchOptions = {}) => {
  const menuStore = useMenuStore()
  const { navigationMenus } = useBasicLayoutControllerContext()

  const keyword = ref('')
  const open = ref(false)
  const activeIndex = ref(-1)
  const rootRef = ref<HTMLElement>()
  const recentKeys = ref<string[]>(options.enableRecents ? readRecentKeys() : [])

  // 保留可见祖先，供分组标题和父级路径展示；隐藏节点不作为层级标签。
  const collectMenus = (
    menus: RouteRecordRaw[],
    result: MenuSearchItem[] = [],
    ancestors: MenuSearchItem['ancestors'] = [],
  ): MenuSearchItem[] => {
    menus.forEach((menu) => {
      if (isNavigationDisabled(menu)) return
      const meta = menu.meta || {}
      const key = String(menu.name || menu.path)
      const title = String(meta.title || '')
      const visible = meta.hideInMenu !== true && !!title
      if (visible) {
        result.push({
          key,
          name: String(menu.name || ''),
          title,
          icon: typeof meta.icon === 'string' ? meta.icon : undefined,
          ancestors,
          parentTitle: ancestors.map(parent => parent.title).join(' / ') || title,
        })
      }

      if (menu.children?.length) {
        collectMenus(
          menu.children,
          result,
          visible ? [...ancestors, { key, title }] : ancestors,
        )
      }
    })

    return result
  }

  const menuItems = computed(() => collectMenus(navigationMenus.value))

  const results = computed(() => {
    const searchText = keyword.value.trim().toLowerCase()
    if (!searchText) return []

    return menuItems.value.filter(item => (
      item.title.toLowerCase().includes(searchText)
      || item.parentTitle.toLowerCase().includes(searchText)
    ))
  })

  const recentItems = computed<MenuSearchItem[]>(() => {
    if (!options.enableRecents || !recentKeys.value.length) return []
    const itemMap = new Map(menuItems.value.map(item => [item.key, item]))
    return recentKeys.value
      .map(key => itemMap.get(key))
      .filter((item): item is MenuSearchItem => !!item)
  })

  // 按纯文本分段，避免将菜单名称或搜索词作为 HTML 注入。
  const highlightTitle = (title: string): TitleSegment[] => {
    const searchText = keyword.value.trim().toLowerCase()
    if (!searchText) return [{ text: title, match: false }]

    const segments: TitleSegment[] = []
    const lowerTitle = title.toLowerCase()
    let cursor = 0
    let index = lowerTitle.indexOf(searchText)

    while (index > -1) {
      if (index > cursor) {
        segments.push({ text: title.slice(cursor, index), match: false })
      }
      segments.push({ text: title.slice(index, index + searchText.length), match: true })
      cursor = index + searchText.length
      index = lowerTitle.indexOf(searchText, cursor)
    }

    if (cursor < title.length) {
      segments.push({ text: title.slice(cursor), match: false })
    }

    return segments
  }

  // 按最上层可见菜单分组，深层结果保留完整父级路径以区分同名菜单。
  const groups = computed(() => {
    const grouped = new Map<string, { key: string; title: string; items: MenuSearchItem[] }>()
    results.value.forEach((item) => {
      const root = item.ancestors[0] || item
      if (!grouped.has(root.key)) {
        grouped.set(root.key, { key: root.key, title: root.title, items: [] })
      }
      grouped.get(root.key)!.items.push(item)
    })
    return [...grouped.values()]
  })

  const flatNavigableItems = computed<MenuSearchItem[]>(() => {
    if (keyword.value.trim()) {
      return groups.value.flatMap(group => group.items)
    }
    return recentItems.value
  })

  const close = () => {
    open.value = false
    activeIndex.value = -1
  }

  const recordRecent = (item: MenuSearchItem) => {
    if (!options.enableRecents) return
    const next = [item.key, ...recentKeys.value.filter(key => key !== item.key)].slice(0, MAX_RECENTS)
    recentKeys.value = next
    writeRecentKeys(next)
  }

  // 复用菜单 store 的路由入口，并清空本次搜索。
  const handleSelect = (item: MenuSearchItem) => {
    recordRecent(item)
    keyword.value = ''
    close()
    menuStore.jumpPage(item.name)
    options.onSelect?.(item)
  }

  const moveActive = (delta: number) => {
    const list = flatNavigableItems.value
    if (!list.length) {
      activeIndex.value = -1
      return
    }
    if (!open.value) open.value = true
    const current = activeIndex.value
    if (current < 0) {
      activeIndex.value = delta > 0 ? 0 : list.length - 1
      return
    }
    activeIndex.value = (current + delta + list.length) % list.length
  }

  const selectActive = () => {
    const list = flatNavigableItems.value
    if (!list.length) return
    const target = activeIndex.value >= 0 ? list[activeIndex.value] : list[0]
    if (target) handleSelect(target)
  }

  // 点击搜索区域之外时收起结果。
  const handleDocumentMousedown = (event: MouseEvent) => {
    if (!rootRef.value?.contains(event.target as Node)) {
      close()
    }
  }

  // 本地菜单过滤无需异步防抖，避免延迟回调在关闭后重新打开面板。
  watch(keyword, (value) => {
    if (value.trim()) {
      open.value = true
      activeIndex.value = 0
    } else if (!options.enableRecents) {
      open.value = false
      activeIndex.value = -1
    } else {
      activeIndex.value = recentItems.value.length ? 0 : -1
    }
  })

  watch(open, (value) => {
    if (value) {
      document.addEventListener('mousedown', handleDocumentMousedown)
    } else {
      document.removeEventListener('mousedown', handleDocumentMousedown)
    }
  })

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', handleDocumentMousedown)
  })

  return {
    keyword,
    open,
    activeIndex,
    rootRef,
    groups,
    recentItems,
    flatNavigableItems,
    highlightTitle,
    close,
    handleSelect,
    moveActive,
    selectActive,
  }
}
