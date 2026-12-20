<template>
  <div
    ref="shellRootRef"
    :class="[
      'basic-layout-page',
      `basic-layout-page--${variant}`,
      routeLayoutClassName,
      { 'basic-layout-page--header-scrolled': headerScrolled },
    ]"
  >
    <j-pro-layout
      v-bind="config"
      :openKeys="layoutOpenKeys"
      v-model:collapsed="state.collapsed"
      :selectedKeys="layoutSelectedKeys"
      :breadcrumb="{ routes: [] }"
      :pure="state.pure"
      :layoutType="layoutType"
      :collapsedButtonRender="false"
      :menuExtraRender="showMenuSearch ? undefined : false"
      :menuItemRender="renderMenuItem"
      :subMenuItemRender="layoutMode === 'top'
        ? subMenuItemRender
        : layoutMode === 'side' && variant !== 'project' && !state.collapsed
          ? renderPrimaryMenuGroup
          : undefined"
      @update:openKeys="handleOpenKeysChange"
      @backClick="goBack"
    >
      <template #menuHeaderRender>
        <div
          ref="headerBrand"
          class="project-layout__brand"
          :style="variant === 'project' || layoutMode === 'top' ? undefined : logoWidth"
        >
          <AppQuickSwitcher v-if="variant === 'project'" />
          <RouterLink v-else class="project-layout__brand-main" :to="brandHomePath" :aria-label="layout.title" :title="layout.title">
            <img class="project-layout__brand-logo" :src="layout.logo" alt="" width="28" height="28" />
            <span class="project-layout__brand-title" translate="no" data-no-translate>{{ layout.title }}</span>
          </RouterLink>
          <a-button
            v-if="narrow && (variant !== 'project' || projectHasSider)"
            class="project-layout__brand-collapse"
            type="text"
            :aria-label="$t(state.collapsed ? 'components.LayoutSidebarUser.expand' : 'components.LayoutSidebarUser.collapse')"
            :aria-expanded="!state.collapsed"
            @click.stop="state.collapsed = !state.collapsed"
          >
            <template #icon>
              <AIcon :type="state.collapsed ? 'MenuUnfoldOutlined' : 'MenuFoldOutlined'" aria-hidden="true" />
            </template>
          </a-button>
        </div>
      </template>
      <template #linksRender>
        <div class="shell-sider-footer">
          <div class="shell-sider-divider" aria-hidden="true" />
          <a-tooltip :title="state.collapsed ? $t('components.LayoutSidebarUser.expand') : ''" placement="right">
            <button
              type="button"
              class="shell-sider-collapse"
              :aria-label="$t(state.collapsed ? 'components.LayoutSidebarUser.expand' : 'components.LayoutSidebarUser.collapse')"
              :aria-expanded="!state.collapsed"
              @click="state.collapsed = !state.collapsed"
            >
              <AIcon :type="state.collapsed ? 'MenuUnfoldOutlined' : 'MenuFoldOutlined'" aria-hidden="true" />
              <span class="shell-sider-collapse__label">{{ $t('components.LayoutSidebarUser.collapse') }}</span>
            </button>
          </a-tooltip>
        </div>
      </template>
      <template #leftContentRender>
        <RegistryComponent pageCode="layout" code="layout" @click="onClick" />
      </template>
      <template #rightContentRender>
        <div class="right-content" :style="{ '--layout-header-navigation-width': `${headerBrandWidth}px` }">
          <RegistryComponent pageCode="layout" code="headerRight">
            <RouterLink
              v-if="variant === 'tenant'"
              class="project-layout__back-workbench"
              to="/console/index"
            >
              <AIcon type="AppstoreOutlined" aria-hidden="true" />
              <span>{{ $t('Error404.backToWorkbench') }}</span>
            </RouterLink>
            <MenuSource key="menuSearch" />
            <template v-if="!hideHeaderRight">
              <Resource v-if="systemInfo?.front?.resources" key="resource" />
              <Language key="Language" />
              <Notice key="notice" />
            </template>
<!--            <a-tooltip-->
<!--              v-if="variant === 'project' && settingsVisible"-->
<!--              :title="$t('layout.project.settings')"-->
<!--            >-->
<!--              <a-button-->
<!--                class="project-layout__header-action"-->
<!--                :class="{ 'project-layout__header-action&#45;&#45;active': settingsActive }"-->
<!--                type="text"-->
<!--                :aria-label="$t('layout.project.settings')"-->
<!--                @click="enterSettings"-->
<!--              >-->
<!--                <template #icon><AIcon type="SettingOutlined" /></template>-->
<!--              </a-button>-->
<!--            </a-tooltip>-->
            <LayoutSidebarUser key="user" :collapsed="state.collapsed" />
          </RegistryComponent>
        </div>
      </template>
      <div
        id="layout-main-content"
        tabindex="-1"
        class="project-layout__content"
        :class="{
          'project-layout__content--settings': settingsActive,
          'project-layout__content--frameless': isProjectWorkspaceHome,
          'project-layout__content--panel': routeContentPanel.enabled,
          'project-layout__content--grouped-page-navigation': visibleSecondaryGrouped && secondaryTabPosition === 'left',
        }"
      >
        <ProjectSecondaryMenu
          v-if="visibleSecondaryItems.length"
          :items="visibleSecondaryItems"
          :grouped="visibleSecondaryGrouped"
          :selectedKey="visibleSecondarySelectedKey"
          :tabPosition="secondaryTabPosition"
          @select="selectVisibleSecondaryItem"
        />
        <div
          class="project-layout__route-content"
          :class="{ 'project-layout__route-content--panel': routeContentPanel.enabled }"
        >
          <RouteContentSurface />
        </div>
      </div>
    </j-pro-layout>
    <AiChat />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef, watchEffect, type PropType, type VNode } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'
import type { RouteRecordRaw } from 'vue-router'
import type { LayoutMode } from '@jetlinks-web-core/store/system'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import {
  AiChat,
  AppQuickSwitcher,
  BusinessApplicationSwitcher,
  Language,
  LayoutSidebarUser,
  Notice,
  Resource,
} from '../components'
import ProjectSecondaryMenu from '../components/ProjectSecondaryMenu.vue'
import RouteContentSurface from '../components/RouteContentSurface/index.vue'
import { useBasicLayoutControllerContext } from '../hooks/basicLayoutContext'
import { useRouteContentPanel } from '../hooks/useRouteContentPanel'
import { useShellMenuSlider } from '../hooks/useShellMenuSlider'
import { createLayoutMenuItemRenderer } from '../utils/projectMenuRender'
import type { BasicLayoutVariant } from '../runtime/layoutVariant'
import MenuSource from '../components/MenuSearch.vue'

defineOptions({ name: 'BasicLayoutShell' })

const shellRootRef = ref<HTMLElement>()
const headerBrand = ref<HTMLElement>()
const { width: headerBrandWidth } = useElementSize(headerBrand, { width: 0, height: 0 }, { box: 'border-box' })

type LayoutMenuRouteRecord = RouteRecordRaw & {
  key?: string
}

type SubMenuItemRender = (context: {
  item: LayoutMenuRouteRecord
  children: VNode[]
}) => VNode

const props = defineProps({
  variant: {
    type: String as PropType<BasicLayoutVariant>,
    required: true,
  },
  layout: {
    type: String as PropType<LayoutMode>,
  },
  expandSecondaryMenu: {
    type: Boolean,
    default: false,
  },
  subMenuItemRender: {
    type: Function as PropType<SubMenuItemRender>,
    default: undefined,
  },
})

const brandHomePath = computed(() => (props.variant === 'tenant' ? '/console/index' : '/'))

const controller = useBasicLayoutControllerContext(props.layout)

// 面板只在项目布局生效（见 `isContentPanelLayout`），项目布局内再由模块的
// `getContentPanelOverrides()` 声明决定；租户端复用本壳层但拿到 `enabled: false`，
// 内容区保持引入面板前的结构。
const routeContentPanel = useRouteContentPanel()

watchEffect(() => {
  controller.expandSecondaryMenu.value = props.expandSecondaryMenu
})

const renderMenuItem = createLayoutMenuItemRenderer(path => controller.handlePrimaryMenuClick({ key: path }))

const {
  businessApplicationRuntime,
  config,
  enterSettings,
  goBack,
  handleOpenKeysChange,
  headerScrolled,
  hideHeaderRight,
  layout,
  layoutMode,
  layoutOpenKeys,
  layoutSelectedKeys,
  layoutType,
  logoWidth,
  onClick,
  renderPrimaryMenuGroup,
  routeLayoutClassName,
  secondaryTabPosition,
  selectVisibleSecondaryItem,
  showMenuSearch,
  isProjectWorkspaceHome,
  narrow,
  projectHasSider,
  state,
  settingsActive,
  settingsVisible,
  systemInfo,
  visibleSecondaryItems,
  visibleSecondaryGrouped,
  visibleSecondarySelectedKey,
} = controller

const route = useRoute()
const { locale } = useI18n()
const menuAppStore = useMenuAppStore()

useShellMenuSlider(shellRootRef, {
  collapsed: toRef(state, 'collapsed'),
  deps: () => [
    route.fullPath,
    layoutSelectedKeys.value.join('|'),
    layoutOpenKeys.value?.join('|'),
    locale.value,
  ],
  snapDeps: () => [
    isProjectWorkspaceHome.value,
    projectHasSider.value,
    menuAppStore.activeApp?.code,
    layoutMode.value,
  ],
})
</script>

<style scoped lang="less" src="./BasicLayoutShell.less"></style>
