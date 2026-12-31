<template>
  <Transition name="project-sider-mask">
    <div
      v-if="layout.narrow && !layout.collapsed"
      class="project-shell-sider__backdrop"
      aria-hidden="true"
      @click="emit('close-mobile')"
    />
  </Transition>

  <aside
    class="project-shell-sider"
    :class="{
      'is-collapsed': isRailMode,
      'is-narrow': layout.narrow,
      'is-mobile-open': layout.narrow && !layout.collapsed,
    }"
    :aria-label="$t('projectShell.navAriaLabel')"
  >
    <div class="project-shell-sider__header">
      <button
        type="button"
        class="project-shell-sider__brand"
        :title="brand.title"
        @click="handleWorkbenchClick"
      >
        <img
          v-if="brand.logo"
          :src="brand.logo"
          alt=""
          width="26"
          height="26"
          class="project-shell-sider__logo"
        />
        <span v-else class="project-shell-sider__logo-fallback" aria-hidden="true">
          {{ brandInitial }}
        </span>
        <span
          v-if="!isRailMode"
          class="project-shell-sider__title"
          translate="no"
          data-no-translate
        >
          {{ brand.title }}
        </span>
      </button>

      <a-tooltip
        :title="$t(isRailMode ? 'projectShell.expandSider' : 'projectShell.collapseSider')"
        :placement="isRailMode ? 'right' : 'bottom'"
      >
        <button
          type="button"
          class="project-shell-sider__collapse"
          :aria-label="$t(isRailMode ? 'projectShell.expandSider' : 'projectShell.collapseSider')"
          :aria-expanded="!layout.collapsed"
          @click="emit('toggle-collapse')"
        >
          <svg
            class="project-shell-sider__collapse-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <path d="M9 3v18" />
          </svg>
        </button>
      </a-tooltip>
    </div>

    <div class="project-shell-sider__search">
      <MenuSearch
        ref="menuSearchRef"
        variant="sider"
        :collapsed="isRailMode"
        @expand-and-focus="handleExpandAndFocus"
        @select="handleSearchSelect"
      />
    </div>

    <component
      v-for="section in sections"
      :key="section.position"
      :is="section.position === 'scroll' ? 'nav' : 'div'"
      :class="`project-shell-sider__${section.position}`"
      :aria-label="section.position === 'scroll' ? $t('projectShell.navAriaLabel') : undefined"
    >
      <div v-if="section.position === 'bottom'" class="project-shell-sider__divider" role="separator" />
      <a-tooltip v-if="section.showWorkbench" :title="isRailMode ? $t('projectHeader.nav.workbench') : ''" placement="right">
        <button
          type="button"
          class="project-sider-row project-sider-row--top"
          :class="{ 'is-active': navigation.workbenchActive }"
          :aria-label="$t('projectHeader.nav.workbench')"
          :aria-current="navigation.workbenchActive ? 'page' : undefined"
          @click="handleWorkbenchClick"
        >
          <span class="project-sider-row__icon-box" aria-hidden="true">
            <AIcon type="AppstoreOutlined" />
          </span>
          <span v-if="!isRailMode" class="project-sider-row__label">
            {{ $t('projectHeader.nav.workbench') }}
          </span>
        </button>
      </a-tooltip>

      <div v-if="section.loading" class="project-shell-sider__skeleton" aria-busy="true">
        <span v-for="row in 7" :key="row" class="project-shell-sider__skeleton-row" />
      </div>
      <div v-else-if="section.error" class="project-shell-sider__empty" role="alert">
        {{ $t('InitMenu.loadFailed') }}
      </div>
      <div v-else-if="section.empty" class="project-shell-sider__empty" role="status">
        {{ $t('projectShell.emptyMenus') }}
      </div>
      <template v-else-if="section.contentSections?.length">
        <div
          v-for="block in section.contentSections"
          :key="block.key"
          class="project-shell-sider__group-block"
          :data-sider-section="block.key"
        >
          <div v-if="block.dividerBefore" class="project-shell-sider__group-divider" role="separator" />
          <div
            v-if="block.showHeading && block.label && !isRailMode"
            class="project-shell-sider__group-heading"
          >
            {{ block.label }}
          </div>
          <ProjectSiderMenuItem
            v-for="group in block.groups"
            :key="group.key"
            :group="group"
            :state="itemState"
            :group-prefix="block.showHeading ? block.label : undefined"
            @select-group="handleGroupSelect"
            @select-area="handleAreaSelect"
          />
        </div>
      </template>
      <ProjectSiderMenuItem
        v-else
        v-for="group in section.groups"
        :key="group.key"
        :group="group"
        :state="itemState"
        @select-group="handleGroupSelect"
        @select-area="handleAreaSelect"
      />
      <div v-if="section.divider" class="project-shell-sider__divider" role="separator" />
    </component>

    <div class="project-shell-sider__footer">
      <LayoutSidebarUser variant="sider" :collapsed="isRailMode" />
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import LayoutSidebarUser from '../LayoutSidebarUser.vue'
import MenuSearch from '../MenuSearch.vue'
import ProjectSiderMenuItem from './ProjectSiderMenuItem.vue'
import { useProjectShellSider } from '../../hooks/useProjectShellSider'
import type {
  ProjectSiderArea,
  ProjectSiderContentSection,
  ProjectSiderGroup,
} from '../../hooks/useProjectShellNavigation'

export interface ProjectShellBrand {
  logo: string
  title: string
}

export interface ProjectShellSiderNavigation {
  pinnedTopGroups: ProjectSiderGroup[]
  mainSiderGroups: ProjectSiderGroup[]
  mainSiderSections?: ProjectSiderContentSection[]
  pinnedBottomGroups: ProjectSiderGroup[]
  activeGroupKey: string
  activeAreaKey: string
  openGroupKey: string
  showWorkbench: boolean
  workbenchActive: boolean
  loading: boolean
  error: boolean
}

export interface ProjectShellSiderLayout {
  collapsed: boolean
  narrow: boolean
}

export interface ProjectSiderProps {
  brand: ProjectShellBrand
  navigation: ProjectShellSiderNavigation
  layout: ProjectShellSiderLayout
}

export interface ProjectSiderEmit {
  (event: 'toggle-collapse'): void
  (event: 'expand'): void
  (event: 'navigate-workbench'): void
  (event: 'select-group', group: ProjectSiderGroup): void
  (event: 'select-area', area: ProjectSiderArea): void
  (event: 'close-mobile'): void
}

defineOptions({ name: 'ProjectShellSider' })

const props = defineProps<ProjectSiderProps>()
const emit = defineEmits<ProjectSiderEmit>()
const { t: $t } = useI18n()
const {
  menuSearchRef, isRailMode, brandInitial, itemState, sections, handleExpandAndFocus,
  handleSearchSelect, handleWorkbenchClick, handleGroupSelect, handleAreaSelect,
} = useProjectShellSider(props, emit)
</script>
