<template>
  <div class="wechat-scan-login">
    <div v-if="qrCodeValue" ref="qrcodeWrapperRef" class="qrcode-wrapper">
      <div class="qrcode-frame">
        <QRCode
          :value="qrCodeValue"
          :status="qrStatus"
          :size="qrcodeSize"
          :icon="showIcon"
          @refresh="refreshIframe"
        >
          <template #icon>
            <img
              :src="showIcon"
              alt=""
              :style="qrcodeIconStyle"
            />
          </template>
        </QRCode>
      </div>
    </div>

    <div v-else-if="iframeUrl" class="iframe-wrapper">
      <iframe
        :key="iframeKey"
        class="scan-iframe"
        :src="iframeUrl"
        frameborder="0"
        scrolling="no"
      />
    </div>

    <div v-else class="scan-empty">
      {{ t('Login.wechatScanUnavailable') }}
    </div>

    <div class="scan-desc-pill" :class="{ 'is-expired': qrStatus === 'expired' }">
      <svg
        v-if="isOfficialAccountProvider"
        class="scan-desc-pill__wechat"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M9.5 4C5.4 4 2 6.8 2 10.2c0 2 1.1 3.8 2.9 4.9l-.7 2.4 2.7-1.4c.8.2 1.7.3 2.6.3.3 0 .6 0 .9-.1-.2-.6-.3-1.2-.3-1.9 0-3.2 3-5.8 6.8-5.8.2 0 .5 0 .7.1C16.9 6 13.5 4 9.5 4Zm7.4 6c-3.1 0-5.6 2.1-5.6 4.7s2.5 4.7 5.6 4.7c.7 0 1.4-.1 2-.3l2.1 1.1-.6-1.9c1.3-.9 2.1-2.2 2.1-3.6 0-2.6-2.5-4.7-5.6-4.7Z" />
      </svg>
      <span>{{ scanDesc }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { message, QRCode } from 'ant-design-vue'
import i18n from '@jetlinks-web-core/locales'
import { scanLoginAsync } from '@jetlinks-web-core/api/login'
import { captureProjectStorageTokens } from '@jetlinks-web-core/utils/application-access'
import { useLoginSuccess } from '../hooks/useLoginSuccess'
import {
  captureLoginWriteTargetSnapshot,
  hasLoginWriteTargetChanged,
  resolveLoginWriteTargets,
  type LoginWriteTargetSnapshot,
  type LoginWriteTargets,
} from '../utils/redirect'
import { useResponsiveQRCodeSize } from '../hooks/useResponsiveQRCodeSize'
import { useScanLoginCompletion } from '../hooks/useScanLoginCompletion'
import DingPng from '@jetlinks-web-core/assets/login/dingding.png'
import WeChat from '@jetlinks-web-core/assets/login/weChat.png'

const t = i18n.global.t

const props = withDefaults(
  defineProps<{
    record?: { id?: string; provider?: string }
    requestScan?: typeof scanLoginAsync
    onAuthenticated?: (token: string) => Promise<unknown>
    qrCodeKey?: string[]
    forBind?: boolean
  }>(),
  {
    record: () => ({}),
    qrCodeKey: () => [],
    forBind: false,
  },
)
// 扫码展示和去重共用，认证请求和登录后的跳转由对应入口负责。
const requestScan = props.requestScan ?? scanLoginAsync
const loginSuccess = useLoginSuccess()
let unmounted = false
let scanAttempt = 0
let activeWriteTargets: LoginWriteTargets | undefined
let activeWriteSnapshot: LoginWriteTargetSnapshot | undefined
let activeTargetTokens: Map<string, string | undefined> | undefined
const hasConflictingSession = (
  targets: LoginWriteTargets | undefined,
  snapshot: LoginWriteTargetSnapshot | undefined,
  incomingToken?: string,
) => {
  if (!targets || !snapshot) return false
  return hasLoginWriteTargetChanged(targets, snapshot, incomingToken)
}
const handleLoginSuccess = props.onAuthenticated
  ?? ((token: string) => {
    const attempt = scanAttempt
    const targets = activeWriteTargets
    const snapshot = activeWriteSnapshot
    const initialTargetTokens = activeTargetTokens
    if (unmounted || hasConflictingSession(targets, snapshot, token)) {
      return Promise.resolve(false)
    }
    return loginSuccess.handleLoginSuccess(token, {
      shouldContinue: () => !unmounted && attempt === scanAttempt,
      writeTargets: targets,
      writeTargetSnapshot: snapshot,
      allowMatchingIncomingToken: true,
      initialTargetTokens,
    })
  })
const emit = defineEmits<{
  (e: 'bind-success', result: AsyncLoginSuccessResult): void
}>()

interface AsyncLoginEvent {
  type: string
  message?: string
  result?: Record<string, unknown> | string
}

const isLoginEvent = (value: unknown): value is AsyncLoginEvent =>
  !!value && typeof value === 'object' && 'type' in value && typeof value.type === 'string'

interface AsyncLoginSuccessResult {
  token?: string
  bound?: boolean
  bindCode?: string
}

interface SubscriptionLike {
  unsubscribe?: () => void
}

const iframeKey = ref(0)
const iframeUrl = ref('')
const qrCodeValue = ref('')
const qrcodeWrapperRef = ref<HTMLElement | null>(null)

const streamSub = ref<SubscriptionLike | null>(null)
const { qrcodeSize, qrcodeIconStyle, updateQRCodeSize } = useResponsiveQRCodeSize(qrcodeWrapperRef)

const isOfficialAccountProvider = computed(() => {
  return props.record.provider === 'wechat-official-account'
})

const qrStatus = ref<'active' | 'expired' | 'loading' | 'scanned'>('loading')

const scanDesc = computed(() => {
  if (props.forBind) return t('Login.scanBindDescription')
  return isOfficialAccountProvider.value ? t('Login.wechatScanGuide') : t('Login.scanLoginDescription')
})

const showIcon = computed(() => {
  if (['wechat-webapp', 'wechat-official-account'].includes(props.record.provider || '')) {
    return WeChat
  }

  if (props.record.provider === 'dingtalk-ent-app') {
    return DingPng
  }
})

const stopAsyncLogin = () => {
  streamSub.value?.unsubscribe?.()
  streamSub.value = null
}

const { completeLogin, onCredentialStorage } = useScanLoginCompletion({
  beforeComplete: stopAsyncLogin,
  complete: handleLoginSuccess,
  disabled: () => props.forBind || unmounted,
  iframeActive: () => Boolean(iframeUrl.value) && qrStatus.value !== 'expired',
  onError: () => {
    if (!unmounted) message.error(t('Login.loginFailed'))
  },
})

const resolveIframeUrl = (result?: Record<string, unknown> | string) => {
  if (!result) {
    return ''
  }

  if (typeof result === 'string') {
    return result
  }

  const keys = ['url', 'redirectUrl', 'redirect', 'qrCodeUrl', 'qrcodeUrl']
  for (const key of keys) {
    const value = result[key]
    if (typeof value === 'string' && value) {
      return value
    }
  }

  return ''
}

const startAsyncLogin = () => {
  const attempt = ++scanAttempt
  activeWriteTargets = resolveLoginWriteTargets()
  activeWriteSnapshot = captureLoginWriteTargetSnapshot(activeWriteTargets)
  activeTargetTokens = typeof captureProjectStorageTokens === 'function'
    ? captureProjectStorageTokens()
    : undefined
  qrStatus.value = 'loading'
  stopAsyncLogin()
  iframeUrl.value = ''
  qrCodeValue.value = ''
  if (!props.record?.id) {
    return
  }

  iframeKey.value += 1

  streamSub.value = requestScan(props.record.id, props.forBind).subscribe({
    next: (payload) => {
      if (unmounted || attempt !== scanAttempt || !isLoginEvent(payload)) {
        return
      }

      if (payload.type === 'init') {
        const url = resolveIframeUrl(payload.result)
        if (url) {
          if (isOfficialAccountProvider.value) {
            qrCodeValue.value = url
            qrStatus.value = 'active'
            iframeUrl.value = ''
            updateQRCodeSize()
          } else {
            iframeUrl.value = url
            qrStatus.value = 'active'
            iframeKey.value += 1
          }
        }
        return
      }

      if (payload.type === 'processing') {
        qrStatus.value = 'scanned'
        return
      }

      if (payload.type === 'success') {
        const result = (payload.result || {}) as AsyncLoginSuccessResult
        if (props.forBind) {
          if (result.bound === false) {
            message.warning(i18n.global.t('SaasManager.generated.7c770d768e67'))
            return
          }
          stopAsyncLogin()
          emit('bind-success', result)
          return
        }

        if (result.token) {
          // 扫码流等待期间若另一标签页已为当前入口登录新会话，放弃迟到的扫码结果。
          if (hasConflictingSession(activeWriteTargets, activeWriteSnapshot, result.token)) {
            stopAsyncLogin()
            return
          }
          void completeLogin(result.token)
          return
        }
        if (result.bound === false) {
          message.warning(t('SaasManager.generated.7c770d768e67'))
        }
        return
      }

      if (payload.type === 'failed') {
        message.error(payload.message || t('Login.loginFailed'))
      }
    },
    error: () => {
      if (unmounted || attempt !== scanAttempt) return
      streamSub.value = null
      qrStatus.value = 'expired'
      iframeUrl.value = ''
      message.error(t('Login.loginFailed'))
    },
    complete: () => {
      if (attempt !== scanAttempt) return
      streamSub.value = null
      qrStatus.value = 'expired'
      iframeUrl.value = ''
    },
  })
}

const refreshIframe = () => startAsyncLogin()

onMounted(() => {
  window.addEventListener('storage', onCredentialStorage)
})

onUnmounted(() => {
  unmounted = true
  scanAttempt += 1
  window.removeEventListener('storage', onCredentialStorage)
  stopAsyncLogin()
})

watch(
  () => props.record,
  () => {
    if (!props.record) {
      iframeUrl.value = ''
      qrCodeValue.value = ''
      stopAsyncLogin()
      return
    }
    startAsyncLogin()
  },
  { immediate: true },
)
</script>

<style scoped lang="less" src="./WechatScanLogin.less"></style>
