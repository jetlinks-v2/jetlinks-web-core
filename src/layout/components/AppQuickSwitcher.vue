<template>
  <a-popover
    v-model:open="open"
    placement="bottomLeft"
    trigger="click"
    :arrow="false"
    overlay-class-name="app-quick-switcher-overlay"
    destroy-tooltip-on-hide
  >
    <button
      type="button"
      class="app-quick-switcher"
      :aria-expanded="open"
      aria-haspopup="dialog"
      :title="triggerTitle"
      :aria-label="triggerTitle"
    >
      <Transition name="app-brand-swap" mode="out-in">
        <span :key="brandKey" class="app-quick-switcher__content">
          <template v-if="displayActiveApp">
            <AppIconBadge
              :app="displayActiveApp"
              :size="isActiveAppFullLogo ? 32 : 36"
              shape="circle"
              :class="{ 'app-quick-switcher__app-img': isActiveAppFullLogo }"
            />
            <span class="app-quick-switcher__name">{{ displayActiveApp.name }}</span>
          </template>
          <template v-else>
            <img
              v-if="projectLogo"
              class="app-quick-switcher__logo"
              :src="projectLogo"
              alt=""
              width="32"
              height="32"
            />
            <span v-else class="app-quick-switcher__logo-fallback" aria-hidden="true">
              <AIcon type="AppstoreOutlined" />
            </span>
            <span class="app-quick-switcher__name" translate="no" data-no-translate>
              {{ projectTitle }}
            </span>
          </template>
        </span>
      </Transition>
      <AIcon type="DownOutlined" class="app-quick-switcher__caret" aria-hidden="true" />
    </button>

    <template #content>
      <AppLaunchpadPopover @close="open = false" />
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import { resolveAppIconPreset } from '@jetlinks-web-core/assets/app-icons'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import AppIconBadge from './AppIconBadge.vue'
import AppLaunchpadPopover from './AppLaunchpadPopover.vue'

defineOptions({ name: 'AppQuickSwitcher' })

const { t: $t } = useI18n()
const systemStore = useSystemStore()
const menuAppStore = useMenuAppStore()
const { layout } = storeToRefs(systemStore)
const { displayActiveApp } = storeToRefs(menuAppStore)

const open = ref(false)

const isActiveAppFullLogo = computed(() => {
  const app = displayActiveApp.value
  if (!app) return false
  const hasSvg = !!(app.svgUrl || resolveAppIconPreset(app)?.svgUrl)
  return !hasSvg && !!app.logoUrl
})

const projectLogo = computed(() => layout.value.logo || '')

const projectTitle = computed(() => {
  const code = getProjectCodeFromLocation()
  const storage = code ? getProjectStorage(code) : undefined
  return storage?.projectName?.trim()
    || storage?.name?.trim()
    || layout.value.title
    || $t('projectHeader.nav.workbench')
})

const brandKey = computed(() => displayActiveApp.value?.code || '__project__')

const triggerTitle = computed(() => (
  displayActiveApp.value
    ? `${displayActiveApp.value.name} · ${$t('projectHeader.appLauncher.switchApp')}`
    : `${projectTitle.value} · ${$t('projectHeader.appLauncher.switchApp')}`
))
</script>

<style scoped lang="less">
.app-quick-switcher {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: 248px;
  height: var(--shell-nav-height, 48px);
  padding: 6px 14px 6px 6px;
  border: 0;
  border-radius: 999px;
  background: var(--shell-surface, rgba(255, 255, 255, 0.92));
  color: var(--shell-ink-1, #1f2329);
  box-shadow: var(--shadow-shell-island, 0 10px 24px rgba(80, 86, 122, 0.08));
  cursor: pointer;
  touch-action: manipulation;
  transition:
    background-color var(--duration-fast, 150ms) var(--ease-out, ease),
    box-shadow var(--duration-fast, 150ms) var(--ease-out, ease),
    transform var(--duration-press, 120ms) var(--ease-out, ease);

  &:hover,
  &[aria-expanded='true'] {
    background: var(--shell-surface-solid, #ffffff);
    box-shadow: 0 10px 26px rgba(80, 86, 122, 0.12);
  }

  &:active {
    transform: scale(0.985);
  }

  &:focus-visible {
    outline: 0;
    box-shadow: var(--shadow-shell-island, 0 10px 24px rgba(80, 86, 122, 0.08)), var(--shell-focus-ring, 0 0 0 3px rgba(133, 145, 190, 0.36));
  }
}

.app-quick-switcher__content {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.app-brand-swap-enter-active {
  transition:
    opacity 160ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
}

.app-brand-swap-leave-active {
  transition: opacity 90ms cubic-bezier(0.23, 1, 0.32, 1);
}

.app-brand-swap-enter-from {
  opacity: 0;
  transform: translateY(3px);
}

.app-brand-swap-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .app-brand-swap-enter-active,
  .app-brand-swap-leave-active {
    transition: opacity 100ms ease;
  }

  .app-brand-swap-enter-from {
    transform: none;
  }
}

.app-quick-switcher__logo,
.app-quick-switcher__app-img {
  display: block;
  width: 32px;
  height: 32px;
  margin-left: 4px;
  flex: none;
  background: transparent;
  object-fit: contain;
}

.app-quick-switcher__logo-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: 50%;
  background: var(--shell-active-bg, #282342);
  color: var(--shell-active-ink, #ffffff);
  font-size: 18px;
}

.app-quick-switcher__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--fs-15, 15px);
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.01em;
  color: var(--shell-ink-1, #1f2329);
}

.app-quick-switcher__caret {
  flex: none;
  margin-left: 2px;
  font-size: 11px;
  color: var(--shell-ink-muted, #8f959e);
  transition: transform 0.15s ease;

  .app-quick-switcher[aria-expanded='true'] & {
    transform: rotate(180deg);
  }
}
</style>

<style lang="less">
.app-quick-switcher-overlay .ant-popover-inner {
  padding: 0;
  border-radius: 24px;
  background: transparent;
  box-shadow: none;
}

.app-quick-switcher-overlay .ant-popover-inner-content {
  padding: 0;
}
</style>
