<template>
  <nav
    ref="navRef"
    class="header-workspace-nav"
    :class="{ 'has-thumb': thumbVisible }"
    :aria-label="$t('projectHeader.nav.ariaLabel')"
  >
    <span
      class="header-workspace-nav__thumb"
      :class="{ 'is-animated': thumbAnimated }"
      :style="thumbStyle"
      aria-hidden="true"
    />
    <button
      v-for="item in navItems"
      :key="item.path"
      type="button"
      class="header-workspace-nav__item"
      :class="{ 'is-active': item.active }"
      :aria-current="item.active ? 'page' : undefined"
      @click="navigate(item.path)"
    >
      {{ item.label }}
    </button>
  </nav>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { normalizeMenuAppPath } from '@jetlinks-web-core/utils/menuApp'
import { useSlidingPillIndicator } from '../hooks/useSlidingPillIndicator'

defineOptions({ name: 'HeaderWorkspaceNav' })

const route = useRoute()
const router = useRouter()
const { t: $t, locale } = useI18n()
const navRef = ref<HTMLElement>()

const currentPath = computed(() => normalizeMenuAppPath(route.path))

const navItems = computed(() => [
  {
    path: '/workbench',
    label: $t('projectHeader.nav.workbench'),
    active: currentPath.value === '/workbench' || currentPath.value.startsWith('/workbench/'),
  },
  {
    path: '/overview',
    label: $t('projectHeader.nav.overview'),
    active: currentPath.value === '/overview' || currentPath.value.startsWith('/overview/'),
  },
])

const {
  visible: thumbVisible,
  animated: thumbAnimated,
  thumbStyle,
} = useSlidingPillIndicator(navRef, {
  deps: () => [currentPath.value, locale.value],
})

const navigate = (path: string) => {
  if (currentPath.value !== path) {
    void router.push(path).catch(() => undefined)
  }
}
</script>

<style scoped lang="less">
.header-workspace-nav {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: var(--shell-nav-height, 40px);
  padding: var(--space-1, 4px);
  gap: 2px;
  border-radius: var(--shell-radius-nav, 999px);
  background: var(--shell-surface, rgba(255, 255, 255, 0.84));
  box-shadow: var(--shadow-shell-island, 0 4px 16px rgba(31, 35, 41, 0.08));
  animation: header-workspace-nav-enter 180ms cubic-bezier(0.23, 1, 0.32, 1) backwards;
}

.header-workspace-nav__thumb {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: var(--shell-radius-nav-item, 999px);
  background: var(--shell-active-bg, #161c24);
  box-shadow: var(--shadow-shell-active, 0 2px 8px rgb(22 28 36 / 0.24));
  will-change: transform, width;

  &.is-animated {
    transition:
      transform 240ms cubic-bezier(0.23, 1, 0.32, 1),
      width 240ms cubic-bezier(0.23, 1, 0.32, 1),
      opacity 150ms ease;
  }
}

.header-workspace-nav__item {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: var(--shell-nav-item-height, 32px);
  padding: 0 18px;
  border: 0;
  border-radius: var(--shell-radius-nav-item, 999px);
  background: transparent;
  color: var(--shell-ink-2, #4e5969);
  font-size: var(--fs-13, 13.5px);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  transition:
    background-color var(--duration-fast, 150ms) var(--ease-out, ease),
    color var(--duration-fast, 150ms) var(--ease-out, ease),
    transform var(--duration-press, 120ms) var(--ease-out, ease);

  &:hover {
    color: var(--shell-ink-1, #1f2329);
    background: var(--shell-surface-hover, rgba(31, 35, 41, 0.05));
  }

  &:active {
    transform: scale(0.97);
  }

  &.is-active {
    background: var(--shell-active-bg, #161c24);
    color: var(--shell-active-ink, #ffffff);
    font-weight: 600;
    box-shadow: var(--shadow-shell-active, 0 2px 8px rgb(22 28 36 / 0.24));
  }

  .header-workspace-nav.has-thumb &.is-active {
    background: transparent;
    box-shadow: none;
  }

  &:focus-visible {
    outline: 2px solid var(--shell-input-focus-border, #0284c7);
    outline-offset: 1px;
  }
}

@keyframes header-workspace-nav-enter {
  from {
    opacity: 0;
    transform: translateY(3px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .header-workspace-nav {
    animation: none;
  }

  .header-workspace-nav__thumb.is-animated {
    transition: opacity 120ms ease;
  }
}
</style>
