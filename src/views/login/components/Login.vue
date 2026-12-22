<template>
  <section class="login-workspace">
    <LoginPanelHeader
      :title="panelTitle"
      :description="panelDescription"
      :back-text="t('Login.backPasswordAction')"
      :show-back="activeMode === 'wechat'"
      :show-wechat-action="!!primaryWechatBinding && activeMode !== 'wechat'"
      :wechat-action-text="t('Login.wechatScanAction')"
      @back="resetToDefault"
      @toggle-wechat="openPrimaryWechat"
    />

    <!-- 原生高频认证方式（密码 / 验证码）使用顶部分段胶囊切换；未开启验证码通道时自动隐藏。 -->
    <div
      v-if="hasCodeLogin && activeMode !== 'wechat'"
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
        @click="switchMode('password')"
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
        @click="switchMode('code')"
      >
        {{ codeTabLabel }}
      </button>
    </div>

    <div class="login-panel-body">
      <PasswordLogin
        v-if="activeMode === 'password'"
        :loading="loading"
        :image="imageUrl"
        :can-switch-to-code="hasCodeLogin"
        @getCode="getCode"
        @submit="onPasswordSubmit"
        @switch-code="switchMode('code')"
      />

      <div v-else-if="activeMode === 'wechat'" class="wechat-panel">
        <WechatScanLogin :record="selectedWechatRecord || undefined" />
      </div>

      <template v-else-if="activeMode === 'code'">
        <CodeLogin
          :providers="codeProviders"
          :loading="loading"
          :countdown="countdown"
          @sendCode="onSendCode"
          @submit="onCodeSubmit"
        />
        <div class="agreement-row">
          <Checkbox v-model:checked="agreePrivacy">
            {{ t('Login.agreementPrefix') }}
            <a href="#/platform-service-agreement" @click.prevent="onOpen('/platform-service-agreement')">{{ t('Login.platformService') }}</a>
            {{ t('Login.agreementSeparator') }}
            <a href="#/privacy-agreement" @click.prevent="onOpen('/privacy-agreement')">{{ t('Login.privacyAgreement') }}</a>
          </Checkbox>
        </div>
      </template>
    </div>

    <MobileWechatLogin
      v-if="activeMode === 'wechat'"
      :record="selectedWechatRecord"
      :is-mobile="isMobile"
    />

    <LoginMethodActions
      :title="t('Login.otherMethods')"
      :more-label="t('Login.moreSsoMethods')"
      :methods="otherMethods"
      @change="selectMethod"
    />

    <Captcha
      v-model:open="captchaOpen"
      :config="captchaConfigData?.tianai"
      @success="onCaptchaSuccess"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Checkbox } from 'ant-design-vue'
import i18n from '@jetlinks-web-core/locales'
import Captcha from '@jetlinks-web-core/components/Captcha'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import { captchaConfig } from '@jetlinks-web-core/api/login'
import { useRequest } from '@jetlinks-web/hooks'
import { onlyMessage } from '@jetlinks-web/utils'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { resolveSsoIcon } from '@jetlinks-web-core/utils/sso-icon'
import { useLogin } from '../hooks/useLogin'
import { useSsoLogin, type SsoBinding } from '../hooks/useSsoLogin'
import type { CodeLoginProvider } from '../utils/identity'
import CodeLogin from './CodeLogin.vue'
import LoginMethodActions from './LoginMethodActions.vue'
import LoginPanelHeader from './LoginPanelHeader.vue'
import MobileWechatLogin from './MobileWechatLogin.vue'
import PasswordLogin from './PasswordLogin.vue'
import WechatScanLogin from './WechatScanLogin.vue'

type LoginMode = 'password' | 'code' | 'wechat'
type LoginMethodAction = {
  key: string
  label: string
  image: string
}

const router = useRouter()
const systemStore = useSystemStore()
const t = i18n.global.t
const defaultMode: LoginMode = 'password'
const privateDeployment = isPrivateDeployment()

const { data: captchaConfigData } = useRequest(captchaConfig)
const agreePrivacy = ref(true)
const activeMode = ref<LoginMode>(defaultMode)
const isMobile = ref(typeof window !== 'undefined' ? window.innerWidth < 768 : false)
const {
  bindings,
  ensureLoaded: ensureBindInfoLoaded,
  openSsoLogin,
} = useSsoLogin()
const {
  loading,
  formData,
  countdown,
  captchaOpen,
  providers,
  imageUrl,
  getCode,
  onCaptchaSuccess,
  handleSendCode,
  handleLogin,
} = useLogin(captchaConfigData)

const showPhone = computed(() => providers.value.some(item => item.id === 'mobile'))
const showEmail = computed(() => providers.value.some(item => item.id === 'email'))
const hasCodeLogin = computed(() => showPhone.value || showEmail.value)
const codeProviders = computed(() => ({ mobile: showPhone.value, email: showEmail.value }))

const isWechatScanBinding = (item: SsoBinding) =>
  Boolean(item.id && item.provider === 'wechat-official-account' && item.config?.appId)

const wechatBindings = computed(() => bindings.value.filter(isWechatScanBinding))
const primaryWechatBinding = computed(() => wechatBindings.value[0] || null)
const selectedWechatRecord = ref<SsoBinding | null>(null)

const codeTabLabel = computed(() => {
  if (showPhone.value && showEmail.value) return t('Login.codeTab')
  if (showPhone.value) return t('Login.mobileTitle')
  return t('Login.emailTitle')
})

const codeTabAriaLabel = computed(() => {
  if (showPhone.value && !showEmail.value) return t('Login.mobileMethod')
  if (showEmail.value && !showPhone.value) return t('Login.emailMethod')
  return t('Login.codeTab')
})

const panelMeta = computed<Record<LoginMode, { title: string; description: string }>>(() => {
  const systemName = (systemStore.layout.title || '').trim() || 'JetLinks Cloud'
  const codeDescription = showPhone.value && showEmail.value
    ? t('Login.codeDescription')
    : showPhone.value
      ? t('Login.mobileDescription')
      : t('Login.emailDescription')
  return {
    password: {
      title: t('Login.passwordTitle'),
      description: t('Login.passwordDescription', { systemName }),
    },
    code: {
      title: t('Login.passwordTitle'),
      description: codeDescription,
    },
    wechat: {
      title: t('Login.wechatTitle'),
      description: t('Login.wechatDescription'),
    },
  }
})

const panelTitle = computed(() => panelMeta.value[activeMode.value].title)
const panelDescription = computed(() =>
  activeMode.value === 'password' && privateDeployment ? '' : panelMeta.value[activeMode.value].description,
)

/**
 * 底部「其它登录方式」只承载外部 SSO 以及第二个及以上的公众号扫码入口；
 * 账号密码与验证码已收归顶部分段器，首个公众号扫码收归标题右侧快捷入口。
 */
const otherMethods = computed<LoginMethodAction[]>(() => {
  const methods: LoginMethodAction[] = []
  const primaryWechatId = primaryWechatBinding.value?.id

  for (const item of wechatBindings.value) {
    if (item.id === primaryWechatId) continue
    if (activeMode.value === 'wechat' && item.id === selectedWechatRecord.value?.id) continue
    methods.push({
      key: `wechat:${item.id}`,
      label: item.name || t('Login.wechatMethod'),
      image: resolveSsoIcon(item),
    })
  }

  for (const item of bindings.value) {
    if (item.id && !isWechatScanBinding(item)) {
      methods.push({
        key: `sso:${item.id}`,
        label: item.name || t('Login.ssoMethods'),
        image: resolveSsoIcon(item),
      })
    }
  }

  return methods
})

const updateIsMobile = () => {
  if (typeof window !== 'undefined') {
    isMobile.value = window.innerWidth < 768
  }
}

const switchMode = (nextMode: LoginMode) => {
  if (nextMode === 'wechat' && !selectedWechatRecord.value) {
    return
  }
  if (nextMode === 'code' && !hasCodeLogin.value) {
    return
  }
  if (nextMode === defaultMode && !imageUrl.value) {
    getCode()
  }
  activeMode.value = nextMode
}

const openPrimaryWechat = () => {
  if (!primaryWechatBinding.value) return
  selectedWechatRecord.value = primaryWechatBinding.value
  switchMode('wechat')
}

const selectMethod = (key: string) => {
  if (key.startsWith('wechat:')) {
    const record = bindings.value.find(item => item.id === key.slice(7))
    if (record) {
      selectedWechatRecord.value = record
      switchMode('wechat')
    }
  } else if (key.startsWith('sso:')) {
    const record = bindings.value.find(item => item.id === key.slice(4))
    if (record) openSsoLogin(record)
  }
}

const resetToDefault = () => {
  switchMode(defaultMode)
}

const onOpen = (url: string) => {
  window.open(`#${url}`)
}

const onSendCode = (identity: string, provider: CodeLoginProvider) => {
  formData.identity = identity
  formData.type = provider
  handleSendCode(provider)
}

const onCodeSubmit = (values: { identity: string; code: string; provider: CodeLoginProvider }) => {
  formData.identity = values.identity
  formData.code = values.code
  formData.type = values.provider
  if (agreePrivacy.value) {
    handleLogin('code')
  } else {
    onlyMessage(t('Login.agreementRequired'), 'error')
  }
}

const onPasswordSubmit = (values: any) => {
  formData.username = values.username
  formData.password = values.password
  formData.remember = values.remember
  formData.verifyCode = values.verifyCode
  handleLogin('password')
}

onMounted(() => {
  updateIsMobile()
  window.addEventListener('resize', updateIsMobile)
  ensureBindInfoLoaded()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateIsMobile)
})

watch(() => router.currentRoute.value.fullPath, () => {
  ensureBindInfoLoaded()
})
</script>
<style scoped lang="less" src="./Login.less"></style>
