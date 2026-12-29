<template>
  <div
    :class="[
      'basic-layout-page',
      'basic-layout-page--application',
      routeLayoutClassName,
      { 'basic-layout-page--header-scrolled': headerScrolled },
    ]"
  >
    <j-pro-layout
      v-bind="applicationConfig"
      :openKeys="layoutOpenKeys"
      v-model:collapsed="state.collapsed"
      :selectedKeys="applicationPrimarySelectedKeys"
      :breadcrumb="{ routes: [] }"
      :pure="state.pure"
      :layoutType="layoutType"
      :collapsedButtonRender="false"
      :menuExtraRender="showMenuSearch ? undefined : false"
      :menuItemRender="renderMenuItem"
      @update:openKeys="handleOpenKeysChange"
      @backClick="goBack"
    >
      <template #menuHeaderRender>
        <div ref="headerBrand" class="project-layout__brand" :style="logoWidth">
          <div class="project-layout__brand-main">
            <img v-if="applicationConfig.logo" class="project-layout__brand-logo" :src="applicationConfig.logo" alt="" width="28" height="28" />
            <span class="project-layout__brand-title" translate="no" data-no-translate>{{ layout.title }}</span>
          </div>
          <a-button
            v-if="narrow"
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
            <AppProjectSwitcher key="project-switcher" />
            <template v-if="!hideHeaderRight">
              <Resource v-if="systemInfo?.front?.resources" key="resource" />
              <Org key="org" />
              <Language key="Language" />
              <Notice key="notice" />
            </template>
            <LayoutSidebarUser key="user" :collapsed="state.collapsed" />
          </RegistryComponent>
        </div>
      </template>
      <div id="layout-main-content" tabindex="-1" class="project-layout__content">
        <header v-if="secondaryMenuItems.length" class="application-layout__secondary-header">
          <HeaderContextTabs
            :context="secondaryHeaderContext"
            @select="handleSecondaryTabSelect"
          />
        </header>
        <ContentPanel fill :padding="0">
          <div class="project-layout__route-content">
            <PageRouteView :key="organizationScope.revision" transition />
          </div>
        </ContentPanel>
      </div>
    </j-pro-layout>
    <AiChat />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useElementSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter, type RouteRecordRaw } from 'vue-router'
import { useMenuStore, useOrganizationScopeStore } from '@jetlinks-web-core/store'
import {
  AiChat,
  AppProjectSwitcher,
  Language,
  LayoutSidebarUser,
  Notice,
  Org,
  Resource,
} from '../components'
import HeaderContextTabs from '../components/project-shell/HeaderContextTabs.vue'
import { useBasicLayoutControllerContext } from '../hooks/basicLayoutContext'
import type { ProjectTopbarTab } from '../hooks/useProjectShellNavigation'
import { buildHeaderContextFromNavigationItems } from '../utils/headerContextTabs'
import { createLayoutMenuItemRenderer } from '../utils/projectMenuRender'
import {
  containsNavigationKey,
  findFirstLeafKey,
  getBreadcrumbPaths,
  normalizeMenuKey,
  toNavigationItem,
  type ProjectNavigationItem,
  type ProjectNavigationRoute,
} from '../hooks/useProjectNavigation'

defineOptions({ name: 'ApplicationLayoutPage' })

const props = defineProps<{ appLogo?: string }>()
const headerBrand = ref<HTMLElement>()
const { width: headerBrandWidth } = useElementSize(headerBrand, { width: 0, height: 0 }, { box: 'border-box' })

type LayoutMenuRouteRecord = RouteRecordRaw & {
  key?: string
}

// 应用端壳层通过 props 语义声明导航模式为 side，优先级高于 system.layout.layout。
const controller = useBasicLayoutControllerContext('side')

const { t: $t } = useI18n()
const route = useRoute()
const router = useRouter()
const menuStore = useMenuStore()
const organizationScope = useOrganizationScopeStore()

watchEffect(() => {
  controller.expandSecondaryMenu.value = false
})

const getLayoutMenuKey = (menu: LayoutMenuRouteRecord | ProjectNavigationRoute) => (
  normalizeMenuKey(menu.path || ('key' in menu && menu.key ? String(menu.key) : ''))
)
const renderMenuItem = createLayoutMenuItemRenderer(path => controller.handlePrimaryMenuClick({ key: path }))

const containsRouteContext = (menu: ProjectNavigationRoute, routeKeys: string[], currentPath: string): boolean => {
  const menuKey = getLayoutMenuKey(menu)
  const matched = !!menuKey && (
    routeKeys.includes(menuKey)
    || currentPath === menuKey
    || (menuKey !== '/' && currentPath.startsWith(`${menuKey}/`))
  )
  return matched || (menu.children || []).some(child => containsRouteContext(child, routeKeys, currentPath))
}

const findMenuByKey = (menus: RouteRecordRaw[], targetKey: string): RouteRecordRaw | undefined => {
  for (const menu of menus) {
    if (getLayoutMenuKey(menu as ProjectNavigationRoute) === targetKey) return menu
    const child = findMenuByKey((menu.children || []) as RouteRecordRaw[], targetKey)
    if (child) return child
  }
  return undefined
}

const isNavigationItemActive = (item: ProjectNavigationItem, routeKeys: string[], currentPath: string) => (
  routeKeys.some(key => item.key === key || containsNavigationKey(item.children || [], key))
  || (item.key !== '/' && currentPath.startsWith(`${item.key}/`))
)

const {
  applicationSidebarActive, applicationSidebarMenus, applicationSidebarSelectedKeys,
  config, goBack, handleOpenKeysChange, headerScrolled, hideHeaderRight, layout,
  layoutOpenKeys, layoutType, logoWidth, narrow, onClick, routeLayoutClassName,
  selectVisibleSecondaryItem, showMenuSearch, state, systemInfo,
  visibleSecondaryItems, visibleSecondarySelectedKey,
} = controller

// 应用端默认由内容区承载二级导航。显式声明的菜单组在左侧显示完整层级。
const applicationPrimarySourceMenus = computed(() => (
  config.value.menuData as LayoutMenuRouteRecord[]
))
const applicationConfig = computed(() => ({
  ...config.value,
  logo: props.appLogo || layout.value.logo,
  menuData: applicationSidebarMenus.value,
}))
const routeContextKeys = computed(() => getBreadcrumbPaths(route))
const currentRoutePath = computed(() => normalizeMenuKey(route.path))
const activePrimaryMenu = computed(() => (
  menuStore.siderMenus.find(menu => containsRouteContext(
    menu as ProjectNavigationRoute,
    routeContextKeys.value,
    currentRoutePath.value,
  ))
))
const activePrimaryKey = computed(() => (
  activePrimaryMenu.value ? getLayoutMenuKey(activePrimaryMenu.value as ProjectNavigationRoute) : ''
))
const visibleActivePrimaryMenu = computed(() => (
  applicationPrimarySourceMenus.value.find(menu => getLayoutMenuKey(menu) === activePrimaryKey.value)
))
const applicationPrimarySelectedKeys = computed(() => {
  if (applicationSidebarActive.value) return applicationSidebarSelectedKeys.value

  const selectedKey = activePrimaryKey.value
  const isVisible = applicationSidebarMenus.value.some(menu => getLayoutMenuKey(menu) === selectedKey)

  return selectedKey && isVisible ? [selectedKey] : []
})
const applicationSecondaryItems = computed<ProjectNavigationItem[]>(() => {
  const sourceMenu = visibleActivePrimaryMenu.value || activePrimaryMenu.value

  return ((sourceMenu?.children || []) as ProjectNavigationRoute[])
    .map(toNavigationItem)
    .filter((item): item is ProjectNavigationItem => !!item)
})
const applicationSecondarySelectedKey = computed(() => (
  applicationSecondaryItems.value.find(item => isNavigationItemActive(
    item,
    routeContextKeys.value,
    currentRoutePath.value,
  ))?.key || ''
))
const secondaryMenuItems = computed(() => {
  if (applicationSidebarActive.value) return []
  return applicationSecondaryItems.value.length ? applicationSecondaryItems.value : visibleSecondaryItems.value
})
const secondaryMenuSelectedKey = computed(() => (
  applicationSecondaryItems.value.length ? applicationSecondarySelectedKey.value : visibleSecondarySelectedKey.value
))
const activePrimaryLabel = computed(() => String(
  activePrimaryMenu.value?.meta?.title || activePrimaryMenu.value?.name || '',
))
const secondaryHeaderContext = computed(() => buildHeaderContextFromNavigationItems(
  secondaryMenuItems.value,
  secondaryMenuSelectedKey.value,
  $t,
  activePrimaryLabel.value,
))

const handleSecondaryTabSelect = (tab: ProjectTopbarTab) => {
  if (tab.disabled) return
  if (applicationSecondaryItems.value.length) {
    const targetMenu = findMenuByKey(menuStore.siderMenus, tab.key)
    const targetPath = targetMenu ? findFirstLeafKey(targetMenu as ProjectNavigationRoute) : tab.key
    if (targetPath && targetPath !== currentRoutePath.value) {
      void router.push(targetPath).catch(() => undefined)
    }
    return
  }
  selectVisibleSecondaryItem(tab.key)
}
</script>

<style scoped lang="less" src="./BasicLayoutShell.less"></style>
