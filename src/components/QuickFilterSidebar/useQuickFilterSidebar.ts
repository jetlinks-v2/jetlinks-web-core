import type { PropType } from 'vue'
import {
  cloneTerms,
  isSameTerms,
  normalizeInputTerms,
  type ConditionFilterField,
  type ConditionFilterTerm
} from '../ConditionFilter'
import type {
  QuickFilterSidebarItem,
  QuickFilterSidebarSection,
  QuickFilterSidebarShortcut,
  QuickFilterSidebarVariant
} from './types'
import { ref, computed, watch, type ExtractPropTypes } from 'vue'

export const quickFilterSidebarProps = {
  title: {
    type: String,
    default: ''
  },
  variant: {
    type: String as PropType<QuickFilterSidebarVariant>,
    default: 'list'
  },
  allowDeselect: {
    type: Boolean,
    default: false
  },
  sections: {
    type: Array as PropType<QuickFilterSidebarSection[]>,
    default: () => []
  },
  fields: {
    type: Array as PropType<ConditionFilterField[]>,
    default: () => []
  },
  modelValue: {
    type: Array as PropType<ConditionFilterTerm[]>,
    default: () => []
  },
  openKeys: {
    type: Array as PropType<string[]>,
    default: undefined
  },
  defaultOpenKeys: {
    type: Array as PropType<string[]>,
    default: () => []
  }
}

export type QuickFilterSidebarEvents = {
  (e: 'select', sectionKey: string, item: QuickFilterSidebarItem): void
  (e: 'update:modelValue', value: ConditionFilterTerm[]): void
  (e: 'change', value: { terms: ConditionFilterTerm[]; sectionKey: string; item: QuickFilterSidebarItem }): void
  (e: 'update:openKeys', value: string[]): void
  (e: 'toggleSection', sectionKey: string, opened: boolean): void
  (e: 'headerAction', sectionKey: string, actionKey: string): void
  (e: 'itemAction', sectionKey: string, actionKey: string, item: QuickFilterSidebarItem): void
}

/** 按分组计算快捷条件和展开状态，不提交页面查询。 */
export function useQuickFilterSidebar(
  props: Readonly<ExtractPropTypes<typeof quickFilterSidebarProps>>,
  emit: QuickFilterSidebarEvents
) {
  const uncontrolledOpenSections = ref<string[]>([])
  const isControlled = computed(() => Array.isArray(props.openKeys))
  const openSections = computed<string[]>(() => {
    if (isControlled.value) {
      return props.openKeys || []
    }

    return uncontrolledOpenSections.value
  })

  watch(
    () => [props.defaultOpenKeys, props.sections] as const,
    ([keys, sections]) => {
      if (isControlled.value || uncontrolledOpenSections.value.length) {
        return
      }

      uncontrolledOpenSections.value = keys?.length ? [...keys] : (sections || []).map((item) => item.key)
    },
    { immediate: true }
  )

  const isSectionOpen = (key: string) => openSections.value.includes(key)

  const toggleSection = (key: string) => {
    const section = props.sections.find((item) => item.key === key)
    if (section?.collapsible === false) {
      return
    }

    const nextOpenSections = isSectionOpen(key)
      ? openSections.value.filter((item) => item !== key)
      : [...openSections.value, key]

    if (isControlled.value) {
      emit('update:openKeys', nextOpenSections)
    } else {
      uncontrolledOpenSections.value = nextOpenSections
    }

    emit('toggleSection', key, nextOpenSections.includes(key))
  }

  const resolveItemKey = (sectionKey: string, item: QuickFilterSidebarItem) => {
    return `${sectionKey}:${String(item.key ?? item.value ?? item.label)}`
  }

  const getHeaderActions = (section: QuickFilterSidebarSection) => {
    return section.extraActions?.length ? section.extraActions : section.extraAction ? [section.extraAction] : []
  }

  const getItemActions = (item: QuickFilterSidebarItem) => {
    return item.actions?.length ? item.actions : item.action ? [item.action] : []
  }

  const handleSelect = (section: QuickFilterSidebarSection, item: QuickFilterSidebarItem) => {
    if (item.disabled) {
      return
    }

    emit('select', section.key, item)

    if (item.shortcut) {
      // 标签型快捷筛选允许再次点击当前项还原该字段，同时保留其他筛选条件。
      const nextTerms =
        props.allowDeselect && isShortcutActive(item.shortcut)
          ? applyShortcut(props.modelValue || [], {
              removeColumns: collectShortcutColumns(item.shortcut)
            })
          : applyShortcut(props.modelValue || [], item.shortcut)
      emit('update:modelValue', nextTerms)
      emit('change', {
        terms: nextTerms,
        sectionKey: section.key,
        item
      })
    }
  }

  const isSameValue = (left: QuickFilterSidebarItem['value'], right: QuickFilterSidebarItem['value']) => {
    return Object.is(left, right)
  }

  const normalizeTerms = (terms: ConditionFilterTerm[] = []): ConditionFilterTerm[] => {
    return normalizeInputTerms(cloneTerms(terms), props.fields || [])
  }

  const collectShortcutColumns = (shortcut?: QuickFilterSidebarShortcut): string[] => {
    const columns = new Set<string>()

    ;(shortcut?.removeColumns || []).forEach((item) => {
      if (item) {
        columns.add(item)
      }
    })

    ;(shortcut?.terms || []).forEach((item) => {
      if (item?.column) {
        columns.add(String(item.column))
      }
    })

    return Array.from(columns)
  }

  const toNestedTerms = (terms: ConditionFilterTerm[]): NonNullable<ConditionFilterTerm['terms']> => {
    // ConditionFilter 的编辑态 term 类型比嵌套表达式宽松，这里只在递归边界收窄已规范化的条件。
    return terms as NonNullable<ConditionFilterTerm['terms']>
  }

  const extractTermsByColumns = (terms: ConditionFilterTerm[] = [], columns: string[] = []): ConditionFilterTerm[] => {
    if (!columns.length) {
      return []
    }

    return terms.reduce<ConditionFilterTerm[]>((acc, item) => {
      if (!item) {
        return acc
      }

      if (item.column && columns.includes(String(item.column))) {
        acc.push(...cloneTerms([item]))
        return acc
      }

      if (Array.isArray(item.terms) && item.terms.length) {
        const nextTerms = extractTermsByColumns(item.terms, columns)

        if (nextTerms.length) {
          acc.push({
            ...item,
            terms: toNestedTerms(nextTerms)
          })
        }
      }

      return acc
    }, [])
  }

  const removeTermsByColumns = (terms: ConditionFilterTerm[] = [], columns: string[] = []): ConditionFilterTerm[] => {
    if (!columns.length) {
      return cloneTerms(terms)
    }

    return terms.reduce<ConditionFilterTerm[]>((acc, item) => {
      if (!item || (item.column && columns.includes(String(item.column)))) {
        return acc
      }

      if (Array.isArray(item.terms) && item.terms.length) {
        const nextTerms = removeTermsByColumns(item.terms, columns)

        if (nextTerms.length) {
          acc.push({
            ...item,
            terms: toNestedTerms(nextTerms)
          })
        }

        return acc
      }

      acc.push(...cloneTerms([item]))
      return acc
    }, [])
  }

  const applyShortcut = (
    terms: ConditionFilterTerm[] = [],
    shortcut?: QuickFilterSidebarShortcut
  ): ConditionFilterTerm[] => {
    if (!shortcut) {
      return normalizeTerms(terms)
    }

    const columns = collectShortcutColumns(shortcut)
    const baseTerms = removeTermsByColumns(terms, columns)
    const shortcutTerms: ConditionFilterTerm[] = cloneTerms(shortcut.terms || [])

    shortcutTerms.forEach((item, index) => {
      if (!item.type) {
        item.type = baseTerms.length || index ? 'and' : undefined
      }
    })

    return normalizeTerms([...baseTerms, ...shortcutTerms])
  }

  const isShortcutActive = (shortcut?: QuickFilterSidebarShortcut): boolean => {
    if (!shortcut) {
      return false
    }

    const columns = collectShortcutColumns(shortcut)
    const currentTerms = normalizeTerms(extractTermsByColumns(props.modelValue || [], columns))
    const expectedTerms = normalizeTerms(shortcut.terms || [])

    return isSameTerms(currentTerms, expectedTerms)
  }

  const isItemActive = (section: QuickFilterSidebarSection, item: QuickFilterSidebarItem) => {
    if (typeof item.active === 'boolean') {
      return item.active
    }

    if (item.shortcut) {
      return isShortcutActive(item.shortcut)
    }

    if (section.activeValues?.length) {
      return section.activeValues.some((value) => isSameValue(value, item.value))
    }

    return isSameValue(section.activeValue, item.value)
  }

  const handleHeaderAction = (
    section: QuickFilterSidebarSection,
    action?: QuickFilterSidebarSection['extraAction']
  ) => {
    if (action?.disabled) {
      return
    }

    emit('headerAction', section.key, action?.key || 'action')
  }

  const handleItemAction = (
    section: QuickFilterSidebarSection,
    item: QuickFilterSidebarItem,
    action?: QuickFilterSidebarItem['action']
  ) => {
    if (action?.disabled) {
      return
    }

    emit('itemAction', section.key, action?.key || 'action', item)
  }

  const getSectionItems = (section: QuickFilterSidebarSection) => {
    return section.allOption ? [section.allOption, ...(section.items || [])] : section.items || []
  }

  return {
    isSectionOpen,
    toggleSection,
    resolveItemKey,
    getHeaderActions,
    getItemActions,
    handleSelect,
    isItemActive,
    handleHeaderAction,
    handleItemAction,
    getSectionItems
  }
}
