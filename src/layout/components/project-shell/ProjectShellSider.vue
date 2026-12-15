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
          width="32"
          height="32"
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

    <nav class="project-shell-sider__scroll" :aria-label="$t('projectShell.navAriaLabel')">
      <div
        v-if="navigation.loading && !navigation.groups.length"
        class="project-shell-sider__skeleton"
        aria-busy="true"
      >
        <span v-for="row in 7" :key="row" class="project-shell-sider__skeleton-row" />
      </div>

      <template v-else>
        <div v-if="navigation.showWorkbench" class="project-shell-sider__pinned">
          <a-tooltip :title="isRailMode ? $t('projectHeader.nav.workbench') : ''" placement="right">
            <button
              type="button"
              class="project-sider-row project-sider-row--top"
              :class="{ 'is-active': navigation.workbenchActive }"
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
        </div>

        <div
          v-if="navigation.showWorkbench && navigation.groups.length"
          class="project-shell-sider__divider"
          role="separator"
        />

        <div v-if="navigation.groups.length" class="project-shell-sider__groups">
          <ProjectSiderMenuItem
            v-for="group in navigation.groups"
            :key="group.key"
            :group="group"
            :state="itemState"
            @select-group="handleGroupSelect"
            @select-area="handleAreaSelect"
          />
        </div>

        <div v-else-if="!isRailMode" class="project-shell-sider__empty">
          {{ $t('projectShell.emptyMenus') }}
        </div>
      </template>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import MenuSearch from '../MenuSearch.vue'
import ProjectSiderMenuItem, { type ProjectSiderItemState } from './ProjectSiderMenuItem.vue'
import type { ProjectSiderArea, ProjectSiderGroup } from '../../hooks/useProjectShellNavigation'

export interface ProjectShellBrand {
  logo: string
  title: string
}

export interface ProjectShellSiderNavigation {
  groups: ProjectSiderGroup[]
  activeGroupKey: string
  activeAreaKey: string
  openGroupKey: string
  showWorkbench: boolean
  workbenchActive: boolean
  loading: boolean
}

export interface ProjectShellSiderLayout {
  collapsed: boolean
  narrow: boolean
}

defineOptions({ name: 'ProjectShellSider' })

const props = defineProps<{
  brand: ProjectShellBrand
  navigation: ProjectShellSiderNavigation
  layout: ProjectShellSiderLayout
}>()

const emit = defineEmits<{
  (event: 'toggle-collapse'): void
  (event: 'expand'): void
  (event: 'navigate-workbench'): void
  (event: 'select-group', group: ProjectSiderGroup): void
  (event: 'select-area', area: ProjectSiderArea): void
  (event: 'close-mobile'): void
}>()

const { t: $t } = useI18n()
const menuSearchRef = ref<InstanceType<typeof MenuSearch>>()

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
</script>
