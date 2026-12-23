import globalI18n from '@jetlinks-web-core/locales'
import { onBeforeUnmount, reactive, ref, watch, type Ref } from 'vue'
import { message } from 'ant-design-vue'
import { encrypt } from '@jetlinks-web/utils'
import type { CodeLoginProvider } from '../utils/identity'
import { useLoginConfig } from './useLoginConfig'
import { useCaptchaVerify } from '@jetlinks-web-core/hooks/useCaptchaVerify'
import type { CaptchaValidationSuccess } from '@jetlinks-web-core/components/Captcha/captcha'
import { useLoginSuccess } from './useLoginSuccess'
import {
  encryptionConfig,
  identityRequest,
  type IdentityResponseResult,
  identityConfirm,
  codeUrlWithoutProjectContext,
  loginWithoutProjectContext,
} from '@jetlinks-web-core/api/login'
import { useRequest } from '@jetlinks-web/hooks'

/** `/authorize/login/configs` 返回的登录加密配置。 */
interface LoginEncryptionConfig {
  encrypt?: {
    enabled?: boolean
    publicKey?: string
    id?: string
  }
}

/** 后端开启登录加密时，公钥有效期有限，按旧登录页逻辑定期刷新。 */
const ENCRYPTION_REFRESH_INTERVAL = 3 * 60 * 1000

export function useLogin(config: Ref<any>) {
  const { providers, loading: configLoading } = useLoginConfig()
  const { captchaOpen, openCaptcha, onCaptchaSuccess } = useCaptchaVerify<CaptchaValidationSuccess>()
  const { handleLoginSuccess } = useLoginSuccess()

  const loading = ref(false)
  const countdown = ref(0)
  let timer: any = null
  let encryptionTimer: ReturnType<typeof setTimeout> | null = null

  const clearEncryptionTimer = () => {
    if (encryptionTimer) {
      clearTimeout(encryptionTimer)
      encryptionTimer = null
    }
  }

  const { data: encryption, run: reloadEncryption } = useRequest<
    LoginEncryptionConfig,
    LoginEncryptionConfig
  >(encryptionConfig, {
    onSuccess() {
      clearEncryptionTimer()
      encryptionTimer = setTimeout(() => reloadEncryption(), ENCRYPTION_REFRESH_INTERVAL)
    },
  })

  const clearCountdownTimer = () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  onBeforeUnmount(() => {
    clearEncryptionTimer()
    clearCountdownTimer()
  })

  /** 后端开启加密时，密码必须用当前公钥加密并带上 encryptId，否则登录会失败。 */
  const applyPasswordEncryption = (params: Record<string, any>) => {
    const _encrypt = encryption.value?.encrypt
    if (!_encrypt?.enabled || !_encrypt.publicKey) {
      return params
    }

    return {
      ...params,
      password: encrypt(String(params.password), _encrypt.publicKey),
      encryptId: _encrypt.id,
    }
  }

  const formData = reactive<{
    username?: string
    password?: string
    identity?: string
    code?: string
    provider?: string
    remember: boolean
    verifyCode?: string
    verifyKey?: string
    type?: CodeLoginProvider
  }>({ remember: false })

  // Helper: Start 60s countdown
  const startCountdown = (time: number) => {
    countdown.value = time
    if (timer) clearInterval(timer)
    timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) {
        clearInterval(timer)
        timer = null
      }
    }, 1000)
  }

  // Action: Send Verification Code
  const handleSendCode = async (provider: string) => {
    if (!formData.identity) {
      message.error(globalI18n.global.t('SaasManager.generated.c95fc02fafe7'))
      return
    }

    loading.value = true
    try {
      await identityRequest({
        provider,
        identity: formData.identity
      }).then(res => {
        message.success(globalI18n.global.t('AccountInfo.validationSmsSent'))
        startCountdown(res.result.intervalSeconds)

        sessionStorage.setItem('identity', JSON.stringify(res.result))
      })

    } catch (e: any) {
      console.error(e)
      // If error indicates captcha needed, handle it here
    } finally {
      loading.value = false
    }
  }

  const { data: imageUrl, run: getCode } = useRequest(codeUrlWithoutProjectContext, {
    immediate: false,
    onSuccess(resp) {
      if (config.value && resp.result?.key) {
        formData.verifyKey = resp.result?.key;
      }
      return resp.result?.base64
    },
  });

  const resolveRedirectPath = () => {
    const hash = window.location.hash
    const queryIndex = hash.indexOf('?')
    if (queryIndex < 0) return '/'

    const searchParams = new URLSearchParams(hash.slice(queryIndex + 1))
    return searchParams.get('redirect') || '/'
  }

  const submitCode = () => {
    const challenge: Partial<IdentityResponseResult> = JSON.parse(sessionStorage.getItem('identity') || '{}')
    if (!challenge?.requestId || !challenge.token) {
      message.warn(globalI18n.global.t('AccountInfo.validationTimeout'))
      return
    }
    const params = {
      requestId: challenge.requestId,
      token: challenge.token,
      context: challenge.context ?? {},
      params: { code: formData.code },
      provider: formData.type,
    }
    return identityConfirm(params)
  }

  // Action: Confirm Login (Password or Code)
  const handleLogin = async (loginType: 'password' | 'code') => {
    const { username, password, identity, code } = formData
    if (loginType === 'password' && (!username || !password)) {
      message.warn(globalI18n.global.t('SaasManager.generated.bd48a5228847'))
      return
    }
    if (loginType === 'code' && (!identity || !code)) {
      message.warn(globalI18n.global.t('SaasManager.generated.26df1bdbecc1'))
      return
    }

    loading.value = true
    try {
      const response = loginType === 'password'
        ? await loginWithoutProjectContext(applyPasswordEncryption({
          username, password, verifyCode: formData.verifyCode, verifyKey: formData.verifyKey,
          expires: formData.remember ? 7 * 24 * 60 * 60 * 1000 : 3600000,
        }))
        : await submitCode()
      if (!response) return
      message.success(globalI18n.global.t('Login.loginSuccess'))
      await handleLoginSuccess(response.result.token, { username: loginType === 'password' ? username : undefined })
    } catch {
      if (loginType === 'password') {
        getVerifyCode()
        // 登录失败可能因为验证码或公钥过期，重取验证码的同时刷新加密配置。
        if (encryption.value?.encrypt?.enabled) {
          reloadEncryption()
        }
      }
    } finally {
        loading.value = false
    }
  }

  const getVerifyCode = () => {
    const _config = config.value
    if (config && _config.enabled && _config.type === 'image' && _config.loginWithVerify === false) {
      getCode()
    }
  }

  watch(() => config.value?.enabled && config.value?.type === 'image', (enabled) => {
    if (enabled) {
      getVerifyCode()
    }
  })

  return {
    loading,
    formData,
    countdown,
    captchaOpen,
    providers,
    imageUrl,
    getCode:getVerifyCode,
    openCaptcha,
    onCaptchaSuccess,
    handleSendCode,
    handleLogin
  }
}
