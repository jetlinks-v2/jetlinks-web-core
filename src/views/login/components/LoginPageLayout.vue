<template>
  <div
    class="login-container"
    :class="{
      'login-container--preview': preview,
      'login-container--custom-bg': hasCustomBackground,
    }"
  >
    <div
      class="login-backdrop"
      :class="{ 'login-backdrop--image': hasCustomBackground && !!backgroundImage }"
      aria-hidden="true"
    >
      <img
        v-if="hasCustomBackground && backgroundImage"
        class="login-backdrop__image"
        :referrerpolicy="backgroundReferrerpolicy"
        :src="backgroundImage"
        alt=""
        @error="emit('backgroundError')"
      />
    </div>
    <div class="login-scene" :aria-hidden="$slots.scene ? undefined : true">
      <slot name="scene" />
    </div>

    <header class="login-topbar">
      <div class="login-brand"><slot name="brand" /></div>
      <div class="login-page-actions"><slot name="actions" /></div>
    </header>

    <main class="login-stage">
      <section class="login-card">
        <slot />
      </section>
    </main>

    <footer class="login-footer">
      <slot name="record" />
    </footer>
  </div>
</template>
<script setup lang="ts">
// 登录页与外观预览共用单瓷居中浮岛壳层；preview 模式下不触发移动端断点以保持桌面缩放比例。
withDefaults(
  defineProps<{
    preview?: boolean
    hasCustomBackground?: boolean
    backgroundImage?: string
    backgroundReferrerpolicy?: 'no-referrer'
  }>(),
  {
    preview: false,
    hasCustomBackground: false,
    backgroundImage: '',
    backgroundReferrerpolicy: undefined,
  },
)

const emit = defineEmits<{ backgroundError: [] }>()
</script>
<style lang="less">
.login-container {
  --autofill-text: var(--shell-ink-1);

  * {
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
  }

  button,
  a,
  .ant-btn {
    touch-action: manipulation;
  }
}
</style>

<style scoped lang="less">
.login-container {
  /* 模块通过 --jet-login-bg-image 设置默认图，平台配置的自定义背景通过行内样式优先覆盖。 */
  --login-bg-image: var(--jet-login-bg-image, url('@jetlinks-web-core/assets/login/login-bg.png'));
  --login-ease-out: cubic-bezier(0.23, 1, 0.32, 1);

  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: var(--login-viewport-width, 100%);
  min-height: var(--login-viewport-height, 100dvh);
  padding:
    max(1.5rem, env(safe-area-inset-top))
    max(2rem, env(safe-area-inset-right))
    max(1.25rem, env(safe-area-inset-bottom))
    max(2rem, env(safe-area-inset-left));
  overflow-x: hidden;
  overflow-y: auto;
  background-color: var(--shell-canvas, #f5f6f7);
  background-position: center center;
  background-repeat: no-repeat;
  background-size: cover;
  color: var(--shell-ink-1, #1f2329);
}

/* 默认点阵画布放在独立伪元素层，避免 .login-container 继承平铺尺寸导致自定义背景图循环。 */
.login-container::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-image: radial-gradient(rgb(40 35 66 / 0.08) 1px, transparent 1px);
  background-size: 22px 22px;
  transition: opacity 220ms var(--login-ease-out);
}

.login-container--custom-bg::before {
  opacity: 0;
}

/* 自定义背景图直接铺底展示原图，不再叠加灰色渐变遮罩。 */
.login-backdrop {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  opacity: 0;
  background-image: var(--login-bg-image);
  background-position: center center;
  background-repeat: no-repeat;
  background-size: cover;
  transition: opacity 220ms var(--login-ease-out);
}

.login-backdrop--image {
  background-image: none;
}

.login-backdrop__image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center center;
}

.login-container--custom-bg .login-backdrop {
  opacity: 1;
}

.login-scene {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.login-scene:deep(> *) {
  pointer-events: auto;
}

.login-topbar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4, 1rem);
  width: 100%;
  flex: none;
}

.login-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  min-width: 0;

  :deep(.login-brand__logo) {
    width: 1.875rem;
    height: 1.875rem;
    flex: none;
    object-fit: contain;
  }

  :deep(.login-brand__title) {
    min-width: 0;
    overflow: hidden;
    color: var(--shell-ink-brand, #282342);
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.login-page-actions {
  flex: none;
}

.login-stage {
  position: relative;
  z-index: 2;
  display: flex;
  flex: 1 0 auto;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 1.5rem 0;
  pointer-events: none;
}

.login-card {
  width: min(100%, 26.25rem);
  padding: 2rem 2.25rem 1.75rem;
  border-radius: var(--shell-radius-content, 1.5rem);
  background: var(--shell-surface-solid, #ffffff);
  box-shadow: 0 12px 36px rgb(40 35 66 / 0.07);
  pointer-events: auto;
}

.login-footer {
  position: relative;
  z-index: 2;
  display: flex;
  justify-content: center;
  flex: none;
  min-height: 1.25rem;
}

:slotted(.login-record) {
  color: var(--shell-ink-muted, #8f959e);
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: center;
  text-decoration: none;
  transition: color 150ms var(--login-ease-out);

  &:hover {
    color: var(--jet-theme-primary, #1677ff);
  }

  &:focus-visible {
    outline: 2px solid var(--jet-theme-primary, #1677ff);
    outline-offset: 2px;
    border-radius: 4px;
  }
}

@media (max-width: 48rem) {
  .login-container:not(.login-container--preview) {
    padding:
      max(1rem, env(safe-area-inset-top))
      max(1rem, env(safe-area-inset-right))
      max(1rem, env(safe-area-inset-bottom))
      max(1rem, env(safe-area-inset-left));
  }

  .login-container:not(.login-container--preview) .login-stage {
    padding: 1.25rem 0;
  }

  .login-container:not(.login-container--preview) .login-card {
    padding: 1.5rem 1.25rem 1.375rem;
    border-radius: 1.25rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-container::before,
  .login-backdrop,
  :slotted(.login-record) {
    transition-duration: 0.01ms !important;
  }
}
</style>
