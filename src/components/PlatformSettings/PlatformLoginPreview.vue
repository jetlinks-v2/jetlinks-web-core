<template>
  <div ref="viewport" class="preview-login" :style="{ height: `${width * previewSize.height / previewSize.width}px` }">
    <ConfigProvider :theme="loginPreviewTheme">
      <LoginPageLayout
        preview
        :has-custom-background="resolvedBackground.custom"
        class="preview-login__canvas"
        :style="canvasStyle"
      >
        <template #brand>
          <a-button type="text" class="preview-logo" :class="mark('logo')" :aria-label="t('PlatformSettings.logo')" @click="emit('locate', 'logo')">
            <img :src="assets.logo" alt="" class="login-brand__logo" />
          </a-button>
          <a-button type="text" class="login-brand__title preview-title" :class="mark('title')" @click="emit('locate', 'title')" data-no-translate>{{ model.title || t('PlatformSettings.defaultName') }}</a-button>
        </template>
        <template #actions><div inert><LoginHeaderActions /></div></template>
        <section class="login-workspace" inert>
          <LoginPanelHeader :title="t('Login.passwordTitle')" :description="hidden.includes('background') ? t('Login.passwordDescription', { systemName: model.title || t('PlatformSettings.defaultName') }) : ''" :back-text="t('Login.backPasswordAction')" />
          <div class="login-panel-body"><PasswordLogin /></div>
        </section>
        <template v-if="!hidden.includes('showRecordNumber') && model.showRecordNumber && model.recordNumber" #record>
          <a-button type="text" class="login-record preview-record" :class="mark('recordNumber')" @click="emit('locate', 'recordNumber')">{{ t('login.index.102238-0') }}{{ model.recordNumber }}</a-button>
        </template>
        <template v-if="!hidden.includes('background')" #scene>
          <a-button class="preview-background" :class="mark('background')" type="text" :aria-label="t('PlatformSettings.background')" @click="emit('locate', 'background')" />
        </template>
      </LoginPageLayout>
    </ConfigProvider>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { ConfigProvider, theme as antdTheme } from 'ant-design-vue'
import { useElementSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import LoginPageLayout from '../../views/login/components/LoginPageLayout.vue'
import LoginPanelHeader from '../../views/login/components/LoginPanelHeader.vue'
import LoginHeaderActions from '../../views/login/components/LoginHeaderActions.vue'
import PasswordLogin from '../../views/login/components/PasswordLogin.vue'
import { resolveLoginBackground } from '@jetlinks-web-core/utils/login-background'
import { buildFixedLoginAntdTheme, getFixedLoginPreviewCssVars } from '@jetlinks-web-core/utils/login-theme'
import type { PlatformSettingKey, PlatformSettingsAssets, PlatformSettingsModel } from './types'

const props = defineProps<{ model: PlatformSettingsModel; assets: PlatformSettingsAssets; hidden: readonly string[]; active?: string }>()
const emit = defineEmits<{ locate: [key: PlatformSettingKey] }>()
const { t } = useI18n()
const loginPreviewTheme = buildFixedLoginAntdTheme(antdTheme.defaultAlgorithm)
const loginPreviewCssVars = getFixedLoginPreviewCssVars()
const previewSize = computed(() => ({ width: 1440, height: props.hidden.includes('background') ? 760 : 900 }))
const viewport = ref<HTMLElement>()
const { width } = useElementSize(viewport)
const mark = (key: string) => ({ 'preview-active': props.active === key })
const resolvedBackground = computed(() => resolveLoginBackground(props.hidden.includes('background') ? '' : props.model.background))
const canvasStyle = computed(() => ({
  ...loginPreviewCssVars,
  // Keep the login page's proportions when the settings card becomes narrower.
  '--login-viewport-width': `${previewSize.value.width}px`,
  '--login-viewport-height': `${previewSize.value.height}px`,
  ...resolvedBackground.value.style,
  transform: `scale(${width.value / previewSize.value.width})`,
}))
</script>
<style scoped lang="less" src="../../views/login/components/Login.less"></style>
<style scoped lang="less">
.preview-login {
  position: relative;
  width: 100%;
  overflow: hidden;
}

.preview-login__canvas {
  position: absolute;
  inset: 0 auto auto 0;
  transform-origin: top left;
}

.preview-logo.ant-btn, .preview-title.ant-btn {
  display: inline-flex;
  align-items: center;
  height: auto;
  padding: 0;
  border: 0;
  border-radius: 0;
}

.preview-logo {
  flex: none;
}

.preview-title.ant-btn {
  display: block;
  text-align: left;
}

.preview-record.ant-btn {
  height: auto;
  padding: 0;
  border: 0;
  border-radius: 0;
  line-height: inherit;
}

.preview-background.ant-btn {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: 0;
}

.preview-background.ant-btn:hover {
  background: transparent;
}

.preview-active {
  outline: 0.375rem solid var(--primary-color);
  outline-offset: -0.375rem;
}
</style>
