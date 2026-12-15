<template>
  <div
    :class="[
      'basic-layout-page',
      'basic-layout-page--project',
      'project-layout-page',
      routeLayoutClassName,
      { 'basic-layout-page--header-scrolled': headerScrolled },
    ]"
  >
    <a-config-provider :theme="antdThemeConfig">
      <div v-if="state.pure" class="project-shell__pure">
        <RouteContentSurface />
      </div>

      <div
        v-else
        :class="[
          'ant-pro-basicLayout',
          'cloud-project',
          'cloud-layout-variant-project',
          'project-shell',
          {
            'project-shell--collapsed': state.collapsed && !narrow,
            'project-shell--narrow': narrow,
            'cloud-project--collapsed': state.collapsed,
            'cloud-project--narrow': narrow,
            'cloud-project--workspace-home': isFrameless,
          },
        ]"
      >
        <ProjectShellSider
          :brand="brandInfo"
          :navigation="siderNavigation"
          :layout="siderLayout"
          @toggle-collapse="toggleCollapsed"
          @expand="expandSider"
          @navigate-workbench="navigateWorkbench"
          @select-group="navigateGroup"
          @select-area="navigateArea"
          @close-mobile="closeMobileSider"
        />

        <div class="project-shell__workspace">
          <ProjectShellHeader
            :context="topbarContext"
            :shell="headerState"
            @select-tab="navigateTab"
            @back="goBack"
            @toggle-mobile-menu="toggleCollapsed"
            @layout-registry-click="onClick"
          />

          <div class="project-shell__main">
            <div
              id="layout-main-content"
              tabindex="-1"
              class="project-layout__content"
              :class="{
                'project-layout__content--settings': settingsActive,
                'project-layout__content--frameless': isFrameless,
                'project-layout__content--panel': routeContentPanel.enabled && !isFrameless,
                'project-layout__content--grouped-page-navigation': visibleSecondaryGrouped && effectiveSecondaryTabPosition === 'left',
              }"
            >
              <ProjectSecondaryMenu
                v-if="effectiveSecondaryItems.length"
                :items="effectiveSecondaryItems"
                :grouped="visibleSecondaryGrouped"
                :selectedKey="effectiveSecondarySelectedKey"
                :tabPosition="effectiveSecondaryTabPosition"
                @select="handleSecondarySelect"
              />
              <div
                class="project-layout__route-content"
                :class="{ 'project-layout__route-content--panel': routeContentPanel.enabled && !isFrameless }"
              >
                <RouteContentSurface />
              </div>
            </div>
          </div>
        </div>
      </div>
    </a-config-provider>

    <AiChat />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter, type RouteRecordRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import { AiChat } from '../components'
import ProjectSecondaryMenu from '../components/ProjectSecondaryMenu.vue'
import RouteContentSurface from '../components/RouteContentSurface/index.vue'
import ProjectShellHeader, { type ProjectShellHeaderState } from '../components/project-shell/ProjectShellHeader.vue'
import ProjectShellSider, {
  type ProjectShellBrand,
  type ProjectShellSiderLayout,
  type ProjectShellSiderNavigation,
} from '../components/project-shell/ProjectShellSider.vue'
import { useBasicLayoutControllerContext } from '../hooks/basicLayoutContext'
import { useProjectProLayoutContext } from '../hooks/useProjectProLayoutContext'
import { useProjectShellNavigation } from '../hooks/useProjectShellNavigation'
import { useProjectShellTheme } from '../hooks/useProjectShellTheme'
import { useRouteContentPanel } from '../hooks/useRouteContentPanel'

defineOptions({ name: 'ProjectLayoutPage' })

const COLLAPSE_STORAGE_KEY = 'jl.projectShell.siderCollapsed'

const route = useRoute()
const router = useRouter()
const { t: $t } = useI18n()
const menuStore = useMenuStore()

const controller = useBasicLayoutControllerContext('side')
const routeContentPanel = useRouteContentPanel()
const { antdThemeConfig } = useProjectShellTheme()

const {
  goBack,
  headerScrolled,
  hideHeaderRight,
  isProjectWorkspaceHome,
  layout,
  narrow,
  onClick,
  routeLayoutClassName,
  secondaryTabPosition,
  selectVisibleSecondaryItem,
  settingsActive,
  state,
  systemInfo,
  visibleSecondaryGrouped,
  visibleSecondaryItems,
  visibleSecondarySelectedKey,
} = controller

useProjectProLayoutContext({ back: goBack })

const projectMenus = computed(() => menuStore.siderMenus as RouteRecordRaw[])
const workbenchLabel = computed(() => $t('projectHeader.nav.workbench'))

const {
  siderGroups,
  hasWorkbenchInMenus,
  isWorkbenchActive,
  activeGroupKey,
  activeAreaKey,
  openGroupKey,
  topbarContext,
  fourthLevelItems,
  fourthLevelSelectedKey,
  navigateWorkbench,
  navigateGroup,
  navigateArea,
  navigateTab,
  navigateToTarget,
} = useProjectShellNavigation({
  menus: projectMenus,
  route,
  router,
  workbenchLabel,
})

const brandInfo = computed<ProjectShellBrand>(() => {
  const code = getProjectCodeFromLocation()
  const storage = code ? getProjectStorage(code) : undefined
  const title = storage?.projectName?.trim()
    || storage?.name?.trim()
    || layout.value.title
    || workbenchLabel.value
  return {
    logo: layout.value.logo || '',
    title,
  }
})

const siderNavigation = computed<ProjectShellSiderNavigation>(() => ({
  groups: siderGroups.value,
  activeGroupKey: activeGroupKey.value,
  activeAreaKey: activeAreaKey.value,
  openGroupKey: openGroupKey.value,
  showWorkbench: !hasWorkbenchInMenus.value,
  workbenchActive: isWorkbenchActive.value,
  loading: menuStore.loading,
}))

const siderLayout = computed<ProjectShellSiderLayout>(() => ({
  collapsed: state.collapsed,
  narrow: narrow.value,
}))

const headerState = computed<ProjectShellHeaderState>(() => ({
  narrow: narrow.value,
  collapsed: state.collapsed,
  scrolled: headerScrolled.value,
  hideHeaderRight: Boolean(hideHeaderRight),
  showResources: Boolean(systemInfo.value?.front?.resources),
}))

const effectiveSecondaryItems = computed(() => (
  visibleSecondaryItems.value.length ? visibleSecondaryItems.value : fourthLevelItems.value
))

const effectiveSecondarySelectedKey = computed(() => (
  visibleSecondaryItems.value.length ? visibleSecondarySelectedKey.value : fourthLevelSelectedKey.value
))

const effectiveSecondaryTabPosition = computed<'top' | 'left'>(() => {
  if (visibleSecondaryItems.value.length) return secondaryTabPosition.value
  return 'top'
})

const isFrameless = computed(() => (
  isProjectWorkspaceHome.value || (!routeContentPanel.value.enabled && !effectiveSecondaryItems.value.length)
))

const persistDesktopCollapsed = (collapsed: boolean) => {
  if (narrow.value || typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(COLLAPSE_STORAGE_KEY, collapsed ? '1' : '0')
  } catch {
    // 忽略无痕模式异常
  }
}

const toggleCollapsed = () => {
  state.collapsed = !state.collapsed
  persistDesktopCollapsed(state.collapsed)
}

const expandSider = () => {
  state.collapsed = false
  persistDesktopCollapsed(false)
}

const closeMobileSider = () => {
  if (narrow.value) state.collapsed = true
}

const handleSecondarySelect = (key: string) => {
  if (visibleSecondaryItems.value.length) {
    selectVisibleSecondaryItem(key)
    return
  }
  navigateToTarget(key)
}

onMounted(() => {
  if (narrow.value || typeof sessionStorage === 'undefined') return
  try {
    if (sessionStorage.getItem(COLLAPSE_STORAGE_KEY) === '1') {
      state.collapsed = true
    }
  } catch {
    // 保持默认展开
  }
})

watch(narrow, (isNarrow) => {
  if (isNarrow) return
  if (typeof sessionStorage === 'undefined') return
  try {
    state.collapsed = sessionStorage.getItem(COLLAPSE_STORAGE_KEY) === '1'
  } catch {
    state.collapsed = false
  }
})
</script>

<style scoped lang="less" src="./ProjectLayoutPage.less"></style>
