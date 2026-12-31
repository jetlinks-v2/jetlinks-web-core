<template>
  <div class="login-header-actions">
    <a-popover
      v-model:open="languageOpen"
      placement="bottomRight"
      trigger="click"
      overlay-class-name="login-language-popover-overlay"
    >
      <a-button
        class="login-header-actions__language"
        type="text"
        :aria-label="t('Login.language')"
      >
        <template #icon>
          <AIcon type="GlobalOutlined" />
        </template>
        <span>{{ currentLanguageLabel }}</span>
      </a-button>

      <template #content>
        <div class="login-language-menu" role="menu">
          <button
            v-for="item in languageOptions"
            :key="item.value"
            type="button"
            role="menuitemradio"
            :aria-checked="currentLanguage === item.value"
            class="login-language-menu__item"
            :class="{ 'login-language-menu__item--active': currentLanguage === item.value }"
            @click="changeLanguage(item.value)"
          >
            <span>{{ item.label }}</span>
            <AIcon
              v-if="currentLanguage === item.value"
              type="CheckOutlined"
              class="login-language-menu__check"
            />
          </button>
        </div>
      </template>
    </a-popover>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import i18n from '@jetlinks-web-core/locales'
import { frontLanguageLabels, frontLanguageOptions } from '@jetlinks-web-core/locales/languageOptions'
import { useSystemStore } from '@jetlinks-web-core/store/system'

const props = defineProps<{ saas?: boolean }>()
const systemStore = useSystemStore()
const t = i18n.global.t
const languageOpen = ref(false)
// SaaS 项目等不受运营端配置约束，沿用原登录页仅中英的行为。
const legacySaas = computed(() => props.saas && !systemStore.supportsFrontLanguagePolicy())
const currentLanguage = computed(() => legacySaas.value && systemStore.language !== 'en' ? 'zh' : systemStore.language)
const languageOptions = computed(() => legacySaas.value ? [
  { value: 'zh', label: t('Login.languageZh') },
  { value: 'en', label: t('Login.languageEn') },
] : systemStore.languageOptions?.length ? systemStore.languageOptions : frontLanguageOptions)
const currentLanguageLabel = computed(() => legacySaas.value
  ? t(currentLanguage.value === 'en' ? 'Login.languageEn' : 'Login.languageZh')
  : systemStore.languageLabel || frontLanguageLabels[currentLanguage.value] || frontLanguageLabels.zh)

const changeLanguage = (language: string) => {
  languageOpen.value = false
  if (!legacySaas.value || language !== currentLanguage.value) systemStore.selectLanguage(language)
}
</script>

<style scoped lang="less">
.login-header-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2, 0.5rem);
  flex: none;

  &__language {
    min-width: 4.5rem;
    height: 2.125rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    padding: 0 0.75rem;
    color: var(--shell-ink-2, #4e5969);
    border-radius: 999px;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1;
    transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), color 150ms cubic-bezier(0.23, 1, 0.32, 1);

    &:hover {
      background: var(--shell-control-bg, #f2f3f5);
      color: var(--shell-ink-1, #1f2329);
    }

    &:focus-visible {
      outline: 2px solid var(--jet-theme-primary, #1677ff);
      outline-offset: 2px;
    }
  }
}

.login-language-menu {
  width: 8.5rem;
  padding: 0.25rem;

  &__item {
    width: 100%;
    min-height: 2.125rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0.625rem;
    border: 0;
    border-radius: 0.625rem;
    background: transparent;
    color: var(--shell-ink-1, #1f2329);
    font: inherit;
    font-size: 0.8125rem;
    text-align: left;
    cursor: pointer;
    transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1);

    &:hover {
      background: var(--shell-canvas, #f5f6f7);
    }

    &--active {
      background: var(--shell-control-bg, #f2f3f5);
      font-weight: 600;
    }

    &:focus-visible {
      outline: 2px solid var(--jet-theme-primary, #1677ff);
      outline-offset: -2px;
    }

    span {
      min-width: 0;
      flex: 1;
      line-height: 1.25rem;
    }
  }

  &__check {
    color: var(--shell-btn-primary-bg, #282342);
    font-size: 0.75rem;
  }
}
</style>

<style lang="less">
.login-language-popover-overlay {
  .ant-popover-inner {
    padding: 0.25rem;
    border-radius: 1rem;
    box-shadow: var(--shadow-shell-menu, 0 10px 30px rgb(40 35 66 / 0.14));
  }
}
</style>
