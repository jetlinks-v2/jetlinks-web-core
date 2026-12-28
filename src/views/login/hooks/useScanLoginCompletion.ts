import { ref } from 'vue'
import { TOKEN_KEY } from '@jetlinks-web/constants'
import { hasActiveSsoPopupAttempt, isNonScanRootToken } from '@jetlinks-web-core/utils/application-sso'

interface UseScanLoginCompletionOptions {
  beforeComplete: () => void
  complete: (token: string) => Promise<unknown>
  disabled?: () => boolean
  /** 仅当扫码 iframe 实际处于展示/等待状态时允许接收存储事件，防止无 iframe 或其他标签页登录触发扫码承接。 */
  iframeActive?: () => boolean
  onError: () => void
}

const isFrontendLoginEventUrl = (url?: string) => {
  if (!url) return false
  try {
    const parsed = new URL(url)
    const hashPath = parsed.hash.slice(1).split('?')[0]
    return /^\/(?:login|sso\/authorize|account\/center\/bind)(?:\/|$)/.test(hashPath)
  } catch {
    return false
  }
}

/**
 * 合并扫码流和 iframe storage 两个完成信号，确保同一次登录只初始化一次会话。
 * 初始化失败时释放互斥锁并交给调用方提示，允许用户刷新二维码后重试。
 */
export const useScanLoginCompletion = (options: UseScanLoginCompletionOptions) => {
  const loginInProgress = ref(false)

  const completeLogin = async (token: string) => {
    if (!token || loginInProgress.value || options.disabled?.()) {
      return
    }

    loginInProgress.value = true
    try {
      options.beforeComplete()
      const result = await options.complete(token)
      if (result === false) {
        loginInProgress.value = false
      }
    } catch {
      loginInProgress.value = false
      options.onError()
    }
  }

  const onCredentialStorage = (event: StorageEvent) => {
    if (
      options.disabled?.() ||
      (options.iframeActive && !options.iframeActive()) ||
      event.key !== TOKEN_KEY ||
      !event.newValue
    ) {
      return
    }
    // 排除来自其他标签页普通登录、弹窗 SSO 或登录页路由产生的根凭证写入，避免跨标签页登录误触发扫码承接。
    if (hasActiveSsoPopupAttempt() || isNonScanRootToken(event.newValue) || isFrontendLoginEventUrl(event.url)) {
      return
    }

    void completeLogin(event.newValue)
  }

  return {
    completeLogin,
    onCredentialStorage,
  }
}
