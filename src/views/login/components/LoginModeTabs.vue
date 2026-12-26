<template>
  <div
    class="login-mode-segmented"
    :data-active-index="activeMode === 'code' ? '1' : '0'"
    role="tablist"
    :aria-label="t('Login.passwordTitle')"
  >
    <span class="login-mode-segmented__thumb" aria-hidden="true" />
    <button
      type="button"
      role="tab"
      class="login-mode-segmented__tab"
      :class="{ 'is-active': activeMode === 'password' }"
      :aria-selected="activeMode === 'password'"
      @click="emit('change', 'password')"
    >
      {{ t('Login.passwordTab') }}
    </button>
    <button
      type="button"
      role="tab"
      class="login-mode-segmented__tab"
      :class="{ 'is-active': activeMode === 'code' }"
      :aria-selected="activeMode === 'code'"
      :aria-label="codeTabAriaLabel"
      @click="emit('change', 'code')"
    >
      {{ codeTabLabel }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import i18n from '@jetlinks-web-core/locales'
import type { CodeProviderAvailability } from '../utils/identity'

type Mode = 'password' | 'code'
const props = defineProps<{ activeMode: Mode; providers: CodeProviderAvailability }>()
const emit = defineEmits<{ change: [mode: Mode] }>()
const t = i18n.global.t

const codeTabLabel = computed(() => {
  if (props.providers.mobile && props.providers.email) return t('Login.codeTab')
  if (props.providers.mobile) return t('Login.mobileTitle')
  return t('Login.emailTitle')
})

const codeTabAriaLabel = computed(() => {
  if (props.providers.mobile && !props.providers.email) return t('Login.mobileMethod')
  if (props.providers.email && !props.providers.mobile) return t('Login.emailMethod')
  return t('Login.codeTab')
})
</script>

<style scoped lang="less">
.login-mode-segmented {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  --tab-inset: calc(var(--space-3) / 4);
  padding: var(--tab-inset);
  height: 2.375rem;
  border-radius: var(--r-pill);
  background: var(--shell-control-bg);
  margin-bottom: var(--space-5);
}

.login-mode-segmented__thumb {
  position: absolute;
  top: var(--tab-inset);
  left: var(--tab-inset);
  width: calc(50% - var(--tab-inset));
  height: calc(100% - 2 * var(--tab-inset));
  border-radius: var(--r-pill);
  background: var(--shell-surface-solid);
  box-shadow:var(--shadow-shell-tab-active);
  transition: transform 200ms cubic-bezier(0.23, 1, 0.32, 1);
  pointer-events: none;
}

.login-mode-segmented[data-active-index="1"] .login-mode-segmented__thumb {
  transform: translateX(100%);
}

.login-mode-segmented__tab {
  position: relative;
  z-index: 1;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--shell-ink-2);
  font-size: var(--fs-13);
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 var(--space-2);
  transition: color 150ms cubic-bezier(0.23, 1, 0.32, 1);

  &:hover:not(.is-active) {
    color: var(--shell-ink-1);
  }

  &.is-active {
    color: var(--shell-ink-1);
    font-weight: 600;
  }

  &:focus-visible {
    outline: 2px solid var(--jet-theme-primary);
    outline-offset: -1px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-mode-segmented__thumb,
  .login-mode-segmented__tab {
    transition: none;
  }
}
</style>
