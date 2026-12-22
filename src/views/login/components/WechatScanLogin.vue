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
import { useLoginSuccess } from '../hooks/useLoginSuccess'
import { useResponsiveQRCodeSize } from '../hooks/useResponsiveQRCodeSize'
import { useScanLoginCompletion } from '../hooks/useScanLoginCompletion'
import DingPng from '@jetlinks-web-core/assets/login/dingding.png'
import WeChat from '@jetlinks-web-core/assets/login/weChat.png'

const { handleLoginSuccess } = useLoginSuccess()
const t = i18n.global.t

const props = withDefaults(
  defineProps<{
    record?: Record<string, any>
    qrCodeKey?: string[]
    forBind?: boolean
  }>(),
  {
    record: () => ({}),
    qrCodeKey: () => [],
    forBind: false,
  },
)
const emit = defineEmits<{
  (e: 'bind-success', result: AsyncLoginSuccessResult): void
}>()

interface AsyncLoginEvent {
  type?: string
  message?: string
  result?: Record<string, unknown> | string
}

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
  if (['wechat-webapp', 'wechat-official-account'].includes(props.record.provider)) {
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
  disabled: () => props.forBind,
  onError: () => message.error(t('Login.loginFailed')),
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
  qrStatus.value = 'loading'
  stopAsyncLogin()
  iframeUrl.value = ''
  qrCodeValue.value = ''
  if (!props.record?.id) {
    return
  }

  iframeKey.value += 1

  streamSub.value = scanLoginAsync(props.record.id, props.forBind).subscribe({
    next: (payload: AsyncLoginEvent) => {
      if (!payload?.type) {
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
      message.error(t('Login.loginFailed'))
    },
    complete: () => {
      streamSub.value = null
      qrStatus.value = 'expired'
    },
  })
}

const refreshIframe = () => startAsyncLogin()

onMounted(() => {
  window.addEventListener('storage', onCredentialStorage)
})

onUnmounted(() => {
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

<style scoped lang="less">
.wechat-scan-login {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  padding: 0.5rem 0 0.25rem;

  .qrcode-wrapper {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .qrcode-frame {
    padding: 0.75rem;
    border-radius: 1.125rem;
    background: var(--shell-surface-subtle, #f7f8fa);

    :deep(.ant-qrcode) {
      border: 0;
      border-radius: 0.75rem;
      background: #ffffff;
    }
  }

  .iframe-wrapper {
    width: 100%;
    border-radius: 1rem;
    overflow: hidden;
    border: 1px solid var(--shell-divider, #eff0f1);
    background: var(--shell-surface-solid, #ffffff);
  }

  .scan-iframe {
    width: 100%;
    height: 24rem;
    display: block;
  }

  .scan-empty {
    width: 12.5rem;
    height: 12.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    text-align: center;
    color: var(--shell-ink-muted, #8f959e);
    font-size: 0.8125rem;
    border: 1px dashed var(--shell-control-border, #e5e6eb);
    border-radius: 1rem;
    background: var(--shell-surface-subtle, #f7f8fa);
  }

  .scan-desc-pill {
    margin-top: 0.875rem;
    min-height: 1.75rem;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: var(--shell-control-bg, #f2f3f5);
    color: var(--shell-ink-2, #4e5969);
    font-size: 0.75rem;
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;

    &.is-expired {
      background: var(--shell-status-error-bg, #ffece8);
      color: var(--shell-status-error-ink, #cb2634);
    }
  }

  .scan-desc-pill__wechat {
    color: #07c160;
    flex: none;
  }
}
</style>
