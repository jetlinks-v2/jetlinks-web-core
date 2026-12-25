<template>
  <LoginPageLayout
    :style="loginBackground.style"
    :has-custom-background="loginBackground.custom"
  >
    <template #brand>
      <img :src="systemStore.layout.logo || '/logo.png'" alt="" class="login-brand__logo" />
      <span class="login-brand__title" translate="no">{{ systemStore.layout.title || 'JetLinks Cloud' }}</span>
    </template>
    <template #actions><LoginHeaderActions v-if="frontReady" :saas="saas" /></template>
    <slot :system-name="systemStore.layout.title"><Login /></slot>
    <template v-if="frontConfig.showRecordNumber && frontConfig.recordNumber" #record>
      <a href="https://beian.miit.gov.cn/#/Integrated/index" target="_blank" rel="noopener noreferrer" class="login-record">
        {{ t('login.index.102238-0') }}{{ frontConfig.recordNumber }}
      </a>
    </template>
  </LoginPageLayout>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import i18n from '@jetlinks-web-core/locales'
import type { PlatformSettingsPatch } from '@jetlinks-web-core/components/PlatformSettings/types'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { resolveLoginBackground } from '@jetlinks-web-core/utils/login-background'
import Login from './components/Login.vue'
import LoginPageLayout from './components/LoginPageLayout.vue'
import LoginHeaderActions from './components/LoginHeaderActions.vue'

// 覆盖登录路由的模块可替换认证表单，品牌、语言、背景和备案仍由主登录页统一加载。
defineProps<{ saas?: boolean }>()
const emit = defineEmits<{ frontReady: [] }>()
const t = i18n.global.t
const systemStore = useSystemStore()

const frontConfig = computed<PlatformSettingsPatch>(() => systemStore.systemInfo?.front || {})
const loginBackground = computed(() => resolveLoginBackground(frontConfig.value.background))

const frontReady = ref(false)
// 登录页保持默认主题色，只读取品牌、背景、备案与语言配置，不应用或覆盖应用内主题偏好。
void systemStore.querySingleInfo('front', { applyTheme: false })
  .catch(() => { /* 配置读取失败时保留默认语言与登录入口。 */ })
  .finally(() => {
    frontReady.value = true
    emit('frontReady')
  })
</script>
