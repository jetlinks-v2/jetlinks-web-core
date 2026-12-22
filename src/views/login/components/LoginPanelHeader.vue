<template>
  <div class="login-panel-header">
    <div class="login-panel-header__row">
      <h2>{{ title }}</h2>

      <button
        v-if="showBack"
        type="button"
        class="back-button"
        :aria-label="backText"
        @click="$emit('back')"
      >
        <svg class="back-button__icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
        <span>{{ backText }}</span>
      </button>

      <button
        v-else-if="showWechatAction"
        type="button"
        class="wechat-entry-button"
        :title="wechatActionText"
        :aria-label="wechatActionText"
        @click="$emit('toggleWechat')"
      >
        <svg class="wechat-entry-button__icon" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M9.5 4C5.4 4 2 6.8 2 10.2c0 2 1.1 3.8 2.9 4.9l-.7 2.4 2.7-1.4c.8.2 1.7.3 2.6.3.3 0 .6 0 .9-.1-.2-.6-.3-1.2-.3-1.9 0-3.2 3-5.8 6.8-5.8.2 0 .5 0 .7.1C16.9 6 13.5 4 9.5 4Zm-2.4 4.3a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Zm4.8 0a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Zm5 1.7c-3.1 0-5.6 2.1-5.6 4.7s2.5 4.7 5.6 4.7c.7 0 1.4-.1 2-.3l2.1 1.1-.6-1.9c1.3-.9 2.1-2.2 2.1-3.6 0-2.6-2.5-4.7-5.6-4.7Zm-1.9 3.4a.95.95 0 1 1 0 1.9.95.95 0 0 1 0-1.9Zm3.8 0a.95.95 0 1 1 0 1.9.95.95 0 0 1 0-1.9Z" />
        </svg>
        <span>{{ wechatActionText }}</span>
      </button>
    </div>

    <p v-if="description" class="login-panel-header__desc">{{ description }}</p>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    description?: string
    backText: string
    showBack?: boolean
    showWechatAction?: boolean
    wechatActionText?: string
  }>(),
  {
    description: '',
    showBack: false,
    showWechatAction: false,
    wechatActionText: '',
  },
)

defineEmits<{
  (e: 'back'): void
  (e: 'toggleWechat'): void
}>()
</script>

<style scoped lang="less">
.login-panel-header {
  margin-bottom: 1.25rem;
}

.login-panel-header__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

h2 {
  margin: 0;
  min-width: 0;
  color: var(--shell-ink-1, #1f2329);
  font-size: 1.375rem;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.02em;
  text-wrap: balance;
}

/* 副文案独立占满卡片通栏，避免被右侧「微信扫码」按钮挤压产生孤词换行。 */
.login-panel-header__desc {
  margin: 0.375rem 0 0;
  color: var(--shell-ink-tertiary, #646a73);
  font-size: 0.8125rem;
  line-height: 1.5;
  text-wrap: pretty;
  overflow-wrap: break-word;
}

.wechat-entry-button,
.back-button {
  flex: none;
  height: 2rem;
  padding: 0 0.75rem 0 0.625rem;
  border: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1);

  &:active {
    transform: scale(0.96);
  }

  &:focus-visible {
    outline: 2px solid var(--jet-theme-primary, #1677ff);
    outline-offset: 2px;
  }
}

.wechat-entry-button {
  background: var(--shell-control-bg, #f2f3f5);
  color: var(--shell-ink-1, #1f2329);

  &:hover {
    background: var(--shell-control-hover, #e5e6eb);
  }
}

.wechat-entry-button__icon {
  color: #07c160;
  flex: none;
}

.back-button {
  background: var(--shell-btn-primary-bg, #282342);
  color: var(--shell-btn-primary-ink, #ffffff);

  &:hover {
    background: var(--shell-btn-primary-hover, #383259);
  }
}

.back-button__icon {
  flex: none;
}

@media (max-width: 48rem) {
  .login-panel-header {
    margin-bottom: 1rem;
  }

  h2 {
    font-size: 1.25rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wechat-entry-button,
  .back-button {
    transition-duration: 0.01ms !important;
  }
}
</style>
