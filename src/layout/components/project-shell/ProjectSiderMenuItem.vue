<template>
  <div
    class="project-sider-group"
    :class="{
      'is-current': isCurrentGroup,
      'is-open': isOpen,
      'is-collapsed-active': isCurrentGroup && !isOpen && group.kind === 'group',
    }"
  >
    <!-- 单行直达项（无可见子项的页面、单功能区工作台或新开标签页业务入口） -->
    <a-tooltip
      v-if="group.kind === 'single'"
      :title="state.collapsed ? collapsedHeading : ''"
      placement="right"
    >
      <button
        type="button"
        class="project-sider-row project-sider-row--top"
        :class="{
          'is-active': isCurrentGroup,
          'is-disabled': group.disabled,
        }"
        :disabled="group.disabled"
        :aria-current="isCurrentGroup ? 'page' : undefined"
        :title="state.collapsed ? undefined : group.label"
        @click="emit('select-group', group)"
      >
        <span class="project-sider-row__icon-box" aria-hidden="true">
          <AIcon :type="group.icon || 'AppstoreOutlined'" />
        </span>
        <span v-if="!state.collapsed" class="project-sider-row__label">{{ group.label }}</span>
        <span v-if="!state.collapsed && group.badgeText" class="project-sider-row__badge">
          {{ group.badgeText }}
        </span>
        <span v-else-if="!state.collapsed && group.external" class="project-sider-row__ext" aria-hidden="true">↗</span>
      </button>
    </a-tooltip>

    <!-- 侧栏收起时，分组通过右侧浮层展示子项，自动避让视口底边并兼容触控和键盘 -->
    <a-popover
      v-else-if="state.collapsed"
      v-model:open="flyoutOpen"
      placement="rightTop"
      :trigger="['hover', 'click']"
      :arrow="false"
      :mouse-enter-delay="0.06"
      :mouse-leave-delay="0.14"
      overlay-class-name="project-sider-flyout-overlay"
      destroy-tooltip-on-hide
    >
      <button
        type="button"
        class="project-sider-row project-sider-row--top project-sider-row--group"
        :class="{ 'is-current-group': isCurrentGroup }"
        :aria-label="group.label"
        :aria-expanded="flyoutOpen"
        aria-haspopup="menu"
      >
        <span class="project-sider-row__icon-box" aria-hidden="true">
          <AIcon :type="group.icon || 'AppstoreOutlined'" />
        </span>
      </button>

      <template #content>
        <div class="project-sider-flyout" role="menu" :aria-label="collapsedHeading">
          <div class="project-sider-flyout__heading">{{ collapsedHeading }}</div>
          <button
            v-for="area in group.areas"
            :key="area.key"
            type="button"
            role="menuitem"
            class="project-sider-flyout__item"
            :class="{
              'is-active': area.key === state.activeAreaKey,
              'is-disabled': area.disabled,
            }"
            :disabled="area.disabled"
            @click="handleFlyoutSelect(area)"
          >
            <span class="project-sider-flyout__label">{{ area.label }}</span>
            <span v-if="area.badgeText" class="project-sider-row__badge">{{ area.badgeText }}</span>
          </button>
        </div>
      </template>
    </a-popover>

    <!-- 展开态手风琴分组（单组互斥 + CSS Grid 平滑过渡） -->
    <template v-else>
      <button
        type="button"
        class="project-sider-row project-sider-row--top project-sider-row--group"
        :class="{ 'is-current-group': isCurrentGroup }"
        :aria-expanded="isOpen"
        :title="group.label"
        @click="emit('select-group', group)"
      >
        <span class="project-sider-row__icon-box" aria-hidden="true">
          <AIcon :type="group.icon || 'AppstoreOutlined'" />
        </span>
        <span class="project-sider-row__label">{{ group.label }}</span>
        <span v-if="group.badgeText" class="project-sider-row__badge">{{ group.badgeText }}</span>
        <AIcon
          type="RightOutlined"
          class="project-sider-row__caret"
          :class="{ 'is-open': isOpen }"
          aria-hidden="true"
        />
      </button>

      <div
        class="project-sider-accordion"
        :class="{ 'is-open': isOpen }"
        :aria-hidden="!isOpen"
      >
        <div class="project-sider-accordion__inner" role="group" :aria-label="group.label">
          <button
            v-for="area in group.areas"
            :key="area.key"
            type="button"
            class="project-sider-row project-sider-row--area"
            :class="{
              'is-active': area.key === state.activeAreaKey,
              'is-disabled': area.disabled,
            }"
            :disabled="area.disabled"
            :tabindex="isOpen ? 0 : -1"
            :aria-current="area.key === state.activeAreaKey ? 'page' : undefined"
            :title="area.label"
            @click="emit('select-area', area)"
          >
            <span class="project-sider-row__label">{{ area.label }}</span>
            <span v-if="area.badgeText" class="project-sider-row__badge">{{ area.badgeText }}</span>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { AIcon } from '@jetlinks-web/components'
import type { ProjectSiderArea, ProjectSiderGroup } from '../../hooks/useProjectShellNavigation'

export interface ProjectSiderItemState {
  activeGroupKey: string
  activeAreaKey: string
  openGroupKey: string
  collapsed: boolean
}

defineOptions({ name: 'ProjectSiderMenuItem' })

const props = defineProps<{
  group: ProjectSiderGroup
  state: ProjectSiderItemState
  groupPrefix?: string
}>()

const emit = defineEmits<{
  (event: 'select-group', group: ProjectSiderGroup): void
  (event: 'select-area', area: ProjectSiderArea): void
}>()

const flyoutOpen = ref(false)
const isCurrentGroup = computed(() => props.group.key === props.state.activeGroupKey)
const isOpen = computed(() => props.group.key === props.state.openGroupKey)
const collapsedHeading = computed(() => (
  props.groupPrefix && props.groupPrefix !== props.group.label
    ? `${props.groupPrefix} · ${props.group.label}`
    : props.group.label
))

const handleFlyoutSelect = (area: ProjectSiderArea) => {
  if (area.disabled) return
  flyoutOpen.value = false
  emit('select-area', area)
}
</script>
