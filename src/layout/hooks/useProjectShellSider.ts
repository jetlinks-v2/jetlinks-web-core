import { computed, nextTick, ref } from 'vue'
import type { ProjectSiderEmit, ProjectSiderProps } from '../components/project-shell/ProjectShellSider.vue'
import type { ProjectSiderItemState } from '../components/project-shell/ProjectSiderMenuItem.vue'
import type {
  ProjectSiderArea,
  ProjectSiderContentSection,
  ProjectSiderGroup,
} from './useProjectShellNavigation'

interface SiderSection {
  position: 'pinned' | 'scroll' | 'bottom'
  groups: ProjectSiderGroup[]
  contentSections?: ProjectSiderContentSection[]
  showWorkbench?: boolean
  divider?: boolean
  loading?: boolean
  error?: boolean
  empty?: boolean
}

/** 三区复用同一菜单项和选中态，窄屏仅在选中实际目标后收起。 */
export function useProjectShellSider(props: ProjectSiderProps, emit: ProjectSiderEmit) {
  const menuSearchRef = ref<{ focusInput: () => void }>()

  const isRailMode = computed(() => props.layout.collapsed && !props.layout.narrow)

  const brandInitial = computed(() => (props.brand.title || 'J').trim().charAt(0).toUpperCase())

  const itemState = computed<ProjectSiderItemState>(() => ({
    activeGroupKey: props.navigation.activeGroupKey,
    activeAreaKey: props.navigation.activeAreaKey,
    openGroupKey: props.navigation.openGroupKey,
    collapsed: isRailMode.value,
  }))

  const handleExpandAndFocus = async () => {
    emit('expand')
    await nextTick()
    menuSearchRef.value?.focusInput?.()
  }

  const handleSearchSelect = () => {
    if (props.layout.narrow) emit('close-mobile')
  }

  const handleWorkbenchClick = () => {
    emit('navigate-workbench')
    if (props.layout.narrow) emit('close-mobile')
  }

  const handleGroupSelect = (group: ProjectSiderGroup) => {
    emit('select-group', group)
    if (props.layout.narrow && group.kind === 'single') emit('close-mobile')
  }

  const handleAreaSelect = (area: ProjectSiderArea) => {
    emit('select-area', area)
    if (props.layout.narrow) emit('close-mobile')
  }

  const sections = computed(() => {
    const {
      pinnedTopGroups,
      mainSiderGroups,
      mainSiderSections,
      pinnedBottomGroups,
      showWorkbench,
      loading,
      error,
    } = props.navigation
    const resolvedContentSections: ProjectSiderContentSection[] = mainSiderSections
      ?? (mainSiderGroups.length
        ? [{ key: 'platform', kind: 'platform', showHeading: false, groups: mainSiderGroups }]
        : [])
    const mainCount = resolvedContentSections.reduce((sum, block) => sum + block.groups.length, 0)
    const hasMenus = pinnedTopGroups.length + mainCount + pinnedBottomGroups.length > 0
    const result: SiderSection[] = []
    if (showWorkbench || pinnedTopGroups.length) {
      result.push({
        position: 'pinned', groups: pinnedTopGroups, showWorkbench,
        divider: Boolean(mainCount || pinnedBottomGroups.length),
      })
    }
    result.push({
      position: 'scroll',
      groups: mainSiderGroups,
      contentSections: resolvedContentSections,
      loading: loading && !hasMenus,
      error: error && !hasMenus,
      empty: !hasMenus && !showWorkbench && !isRailMode.value,
    })
    if (pinnedBottomGroups.length) result.push({ position: 'bottom', groups: pinnedBottomGroups })
    return result
  })

  return {
    menuSearchRef, isRailMode, brandInitial, itemState, sections, handleExpandAndFocus,
    handleSearchSelect, handleWorkbenchClick, handleGroupSelect, handleAreaSelect,
  }
}
