<template>
  <div
    :class="[
      'basic-layout-page',
      `basic-layout-page--${layoutVariant}`,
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
          `cloud-layout-variant-${layoutVariant}`,
          'project-shell',
          {
            'project-shell--collapsed': state.collapsed && !narrow,
            'project-shell--narrow': narrow,
            'project-shell--has-topbar-back': topbarContext.canGoBack,
            'cloud-project--collapsed': state.collapsed,
            'cloud-project--narrow': narrow,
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

          <div ref="mainElement" class="project-shell__main" @scroll.capture.passive="onMainScroll">
            <div
              id="layout-main-content"
              tabindex="-1"
              class="project-layout__content"
              :class="{
                'project-layout__content--settings': settingsActive,
                'project-layout__content--panel': routeContentPanel.enabled,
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
                :class="{ 'project-layout__route-content--panel': routeContentPanel.enabled }"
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
import { AiChat } from '../components'
import ProjectSecondaryMenu from '../components/ProjectSecondaryMenu.vue'
import RouteContentSurface from '../components/RouteContentSurface/index.vue'
import ProjectShellHeader from '../components/project-shell/ProjectShellHeader.vue'
import ProjectShellSider from '../components/project-shell/ProjectShellSider.vue'
import { useProjectLayoutPage } from '../hooks/useProjectLayoutPage'
import { useProjectProLayoutContext } from '../hooks/useProjectProLayoutContext'
import { provideContentPanelShell } from '../hooks/useRouteContentPanel'

defineOptions({ name: 'ProjectLayoutPage' })

const props = defineProps<{ appLogo?: string }>()

provideContentPanelShell(true)

const {
  layoutVariant, mainElement, onMainScroll, routeLayoutClassName, headerScrolled, antdThemeConfig, state, narrow, brandInfo, siderNavigation,
  siderLayout, toggleCollapsed, expandSider, navigateWorkbench, navigateGroup, navigateArea,
  closeMobileSider, topbarContext, headerState, navigateTab, goBack, onClick, settingsActive,
  routeContentPanel, visibleSecondaryGrouped, effectiveSecondaryTabPosition, effectiveSecondaryItems,
  effectiveSecondarySelectedKey, handleSecondarySelect,
} = useProjectLayoutPage({ appLogo: () => props.appLogo })

useProjectProLayoutContext({ back: goBack, headerHeight: 64 })
</script>

<style scoped lang="less" src="./ProjectLayoutPage.less"></style>
