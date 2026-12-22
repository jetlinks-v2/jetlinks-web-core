<template>
  <LoginPageLayout
    :style="loginBackground.style"
    :has-custom-background="loginBackground.custom"
  >
    <template #brand>
      <img :src="systemStore.layout.logo || '/logo.png'" alt="" class="login-brand__logo" />
      <span class="login-brand__title" translate="no">{{ systemStore.layout.title || 'JetLinks Cloud' }}</span>
    </template>
    <template #actions><LoginHeaderActions v-if="frontReady" /></template>
    <Login />
    <template v-if="frontConfig.showRecordNumber" #record>
      <a href="https://beian.miit.gov.cn/#/Integrated/index" target="_blank" rel="noopener noreferrer" class="login-record">
        {{ t('login.index.102238-0') }}{{ frontConfig.recordNumber }}
      </a>
    </template>
  </LoginPageLayout>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import i18n from '@jetlinks-web-core/locales'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { resolveLoginBackground } from '@jetlinks-web-core/utils/login-background'
import Login from './components/Login.vue'
import LoginPageLayout from './components/LoginPageLayout.vue'
import LoginHeaderActions from './components/LoginHeaderActions.vue'

const t = i18n.global.t
const systemStore = useSystemStore()

/** 基础配置里的 front 信息，备案号由 showRecordNumber/recordNumber 控制展示。 */
const frontConfig = computed<Record<string, any>>(() => systemStore.systemInfo?.front || {})

/** 保留 --login-bg-image 契约；仅在租户/私有化主动上传自定义背景时展示底图氛围层。 */
const loginBackground = computed(() => {
  const resolved = resolveLoginBackground(frontConfig.value.background)
  return {
    ...resolved,
    custom: !resolved.style['--login-bg-image'].includes('var(--jet-login-bg-image'),
  }
})

const frontReady = ref(false)
void systemStore.querySingleInfo('front')
  .catch(() => { /* 配置读取失败时保留默认语言与登录入口。 */ })
  .finally(() => { frontReady.value = true })
</script>
