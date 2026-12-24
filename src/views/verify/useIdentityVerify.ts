import { computed, onScopeDispose, reactive, ref } from 'vue'
import {
  confirmIdentityVerify,
  getSelfIdentitiesForVerify,
  requestIdentityVerify,
} from '@jetlinks-web-core/api/verify'
import i18n from '@jetlinks-web-core/locales'
import {
  buildIdentitySessionKey,
  clearIdentityValidation,
  consumeIdentityValidation,
  getIdentitySessionSnapshot,
  recordIdentityCodeSent,
  type IdentityValidationSession,
} from './identityCooldownStore'

export interface SelfVerifyIdentity {
  id: string
  userId?: string
  provider: string
  identity: string
  isPrimary?: boolean
}

export interface IdentityVerifyOption extends SelfVerifyIdentity {
  identityLabel: string
  isMobile: boolean
  isEmail: boolean
}

export interface IdentityVerifyFormState {
  identityId: string
  identityValue: string
  code: string
}

const MOBILE_PROVIDERS = new Set(['mobile', 'phone', 'sms', 'phoneNumber'])
const MOBILE_PATTERN = /^1[3-9]\d{9}$/

export function isMobileIdentityProvider(provider: string): boolean {
  return MOBILE_PROVIDERS.has(provider)
}

export function isEmailIdentityProvider(provider: string): boolean {
  return provider === 'email'
}

export function isValidMobileNumber(value: string): boolean {
  return MOBILE_PATTERN.test(value.trim())
}

function getIdentityPriority(item: SelfVerifyIdentity): number {
  if (isEmailIdentityProvider(item.provider)) {
    return item.isPrimary ? 0 : 1
  }
  if (isMobileIdentityProvider(item.provider)) {
    return item.isPrimary ? 2 : 3
  }
  return item.isPrimary ? 4 : 5
}

/** 有邮箱时优先展示并默认选中邮箱；仅绑定手机时默认选中手机。 */
export function sortIdentitiesEmailFirst(list: SelfVerifyIdentity[]): SelfVerifyIdentity[] {
  return list
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const diff = getIdentityPriority(a.item) - getIdentityPriority(b.item)
      return diff !== 0 ? diff : a.index - b.index
    })
    .map(({ item }) => item)
}

function maskSensitiveContact(text: string): string {
  return text
    .replace(/([^\s@<>]{1,2})[^\s@<>]*(@[^\s@<>]+\.[^\s@<>]+)/g, '$1***$2')
    .replace(/\b(1[3-9]\d)\d{4}(\d{4})\b/g, '$1****$2')
}

function extractErrorMessage(error: unknown, fallback: string): { message: string; isTimeout: boolean } {
  const source = error && typeof error === 'object' ? (error as Record<string, unknown>) : {}
  const response = source.response && typeof source.response === 'object'
    ? (source.response as Record<string, unknown>)
    : {}
  const body = (response.data && typeof response.data === 'object'
    ? response.data
    : source.data && typeof source.data === 'object'
      ? source.data
      : source) as Record<string, unknown>

  const rawCode = typeof body.code === 'string' ? body.code : typeof source.code === 'string' ? source.code : ''
  const rawMessage = typeof body.message === 'string' && body.message.trim().toLowerCase() !== 'success'
    ? body.message.trim()
    : ''

  const isTimeout =
    rawCode === 'error.identity.validation.timeout' ||
    /timeout|expired|过期/i.test(rawMessage)

  if (!rawMessage) {
    return { message: fallback, isTimeout }
  }
  const translated =
    typeof i18n.global?.te === 'function' && i18n.global.te(rawMessage)
      ? String(i18n.global.t(rawMessage))
      : rawMessage

  return {
    message: maskSensitiveContact(translated),
    isTimeout,
  }
}

export interface UseIdentityVerifyOptions {
  getVerifyKey: () => string
  onCodeSent?: () => void
  onBindClose?: () => void
}

export function useIdentityVerify(options: UseIdentityVerifyOptions) {
  const { t } = i18n.global

  const loadingIdentities = ref(false)
  const loadError = ref(false)
  const identities = ref<SelfVerifyIdentity[]>([])
  const sendingCode = ref(false)
  const submitting = ref(false)
  const countdown = ref(0)
  const hasSentOnce = ref(false)
  const activeValidation = ref<IdentityValidationSession | null>(null)
  const feedbackError = ref('')

  const formState = reactive<IdentityVerifyFormState>({
    identityId: '',
    identityValue: '',
    code: '',
  })

  let loadVersion = 0
  let sendVersion = 0
  let tickTimer: ReturnType<typeof setInterval> | null = null

  const identityOptions = computed<IdentityVerifyOption[]>(() =>
    identities.value.map((item) => {
      const providerKey = `verify.provider.${item.provider}`
      const providerLabel =
        typeof i18n.global?.te === 'function' && i18n.global.te(providerKey)
          ? String(t(providerKey))
          : item.provider
      return {
        ...item,
        identityLabel: String(t('verify.identityOption', { provider: providerLabel, identity: item.identity })),
        isMobile: isMobileIdentityProvider(item.provider),
        isEmail: isEmailIdentityProvider(item.provider),
      }
    }),
  )

  const selectedIdentity = computed<IdentityVerifyOption | null>(() =>
    identityOptions.value.find((item) => item.id === formState.identityId) ?? null,
  )

  const hasMultipleIdentities = computed(() => identityOptions.value.length > 1)
  const isMobileProvider = computed(() => selectedIdentity.value?.isMobile ?? false)
  const isEmpty = computed(() => !loadingIdentities.value && !loadError.value && identities.value.length === 0)
  const isReady = computed(() => !loadingIdentities.value && !loadError.value && identities.value.length > 0)

  const currentSessionKey = computed(() => {
    const selected = selectedIdentity.value
    return selected ? buildIdentitySessionKey(selected.id, selected.userId) : ''
  })

  const isTargetMatched = computed(() => {
    const validation = activeValidation.value
    if (!validation) return false
    if (!isMobileProvider.value) return true
    return formState.identityValue.trim() === validation.target
  })

  const hasActiveValidation = computed(() => Boolean(activeValidation.value && isTargetMatched.value))
  const phoneChangedAfterSend = computed(() =>
    Boolean(isMobileProvider.value && activeValidation.value && !isTargetMatched.value),
  )

  const sentTargetDisplay = computed(() =>
    hasActiveValidation.value ? activeValidation.value?.displayTarget ?? '' : '',
  )

  const codeInputDisabled = computed(() => !hasActiveValidation.value || submitting.value)

  const canSendCode = computed(() => {
    if (!isReady.value || !selectedIdentity.value) return false
    if (sendingCode.value || submitting.value || countdown.value > 0) return false
    if (isMobileProvider.value && !isValidMobileNumber(formState.identityValue)) return false
    return true
  })

  const canConfirm = computed(() => {
    if (!isReady.value || !hasActiveValidation.value || submitting.value) return false
    return formState.code.trim().length > 0
  })

  const sendButtonText = computed(() => {
    if (countdown.value > 0) {
      return String(t('verify.resendIn', { seconds: countdown.value }))
    }
    if (hasSentOnce.value) {
      return String(t('verify.resendCode'))
    }
    return String(t('verify.getCode'))
  })

  const busy = computed(() => sendingCode.value || submitting.value)

  function stopTicker() {
    if (tickTimer) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }

  function syncCurrentSession() {
    const key = currentSessionKey.value
    if (!key) {
      countdown.value = 0
      hasSentOnce.value = false
      activeValidation.value = null
      stopTicker()
      return
    }
    const snapshot = getIdentitySessionSnapshot(key)
    countdown.value = snapshot.remainingSeconds
    hasSentOnce.value = snapshot.hasSentOnce
    // 同一绑定共用发码冷却，验证码仅可用于原验证键。
    activeValidation.value = snapshot.validation?.verifyKey === options.getVerifyKey() ? snapshot.validation : null
    if (snapshot.remainingSeconds > 0) {
      ensureTicker()
    } else {
      stopTicker()
    }
  }

  function ensureTicker() {
    if (tickTimer) return
    tickTimer = setInterval(() => {
      const key = currentSessionKey.value
      if (!key) {
        stopTicker()
        countdown.value = 0
        return
      }
      const remaining = getIdentitySessionSnapshot(key).remainingSeconds
      countdown.value = remaining
      if (remaining <= 0) {
        stopTicker()
      }
    }, 500)
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      syncCurrentSession()
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  function restoreSelectedIdentityState(restoreMobileTarget: boolean) {
    feedbackError.value = ''
    formState.code = ''
    syncCurrentSession()
    if (isMobileProvider.value) {
      formState.identityValue =
        restoreMobileTarget && activeValidation.value?.target ? activeValidation.value.target : ''
    } else {
      formState.identityValue = ''
    }
  }

  async function loadIdentities() {
    const current = ++loadVersion
    loadingIdentities.value = true
    loadError.value = false
    feedbackError.value = ''
    try {
      const res = await getSelfIdentitiesForVerify()
      if (current !== loadVersion) return
      const resRecord = res as unknown as { success?: boolean; result?: unknown }
      if (resRecord?.success === false) {
        throw res
      }
      const raw = resRecord?.result ?? res
      if (!Array.isArray(raw)) {
        throw new Error('Invalid identity response')
      }
      const normalized: SelfVerifyIdentity[] = raw
        .filter((item): item is SelfVerifyIdentity => Boolean(item && typeof item.id === 'string'))
        .map((item) => ({
          id: item.id,
          userId: item.userId,
          provider: item.provider,
          identity: item.identity,
          isPrimary: item.isPrimary,
        }))

      identities.value = sortIdentitiesEmailFirst(normalized)
      if (identities.value.length > 0) {
        formState.identityId = identities.value[0].id
        restoreSelectedIdentityState(true)
      } else {
        formState.identityId = ''
        formState.identityValue = ''
        formState.code = ''
        activeValidation.value = null
        countdown.value = 0
        hasSentOnce.value = false
        stopTicker()
      }
    } catch {
      if (current !== loadVersion) return
      identities.value = []
      loadError.value = true
      stopTicker()
    } finally {
      if (current === loadVersion) {
        loadingIdentities.value = false
      }
    }
  }

  function handleIdentityChange(nextId: string) {
    formState.identityId = nextId
    sendVersion++
    sendingCode.value = false
    restoreSelectedIdentityState(true)
  }

  function handleCodeInputChange() {
    if (feedbackError.value) {
      feedbackError.value = ''
    }
  }

  function handlePhoneInputChange() {
    if (feedbackError.value) {
      feedbackError.value = ''
    }
  }

  async function sendCode(): Promise<boolean> {
    const selected = selectedIdentity.value
    const sessionKey = currentSessionKey.value
    if (!selected || !sessionKey || !canSendCode.value) return false

    const target = isMobileProvider.value ? formState.identityValue.trim() : selected.identity
    const displayTarget = selected.identity
    const currentSend = ++sendVersion
    sendingCode.value = true
    feedbackError.value = ''

    try {
      const verifyKey = options.getVerifyKey()
      const res = await requestIdentityVerify(selected.id, {
        key: verifyKey,
        provider: selected.provider,
        identity: target,
      })
      if (currentSend !== sendVersion || formState.identityId !== selected.id || verifyKey !== options.getVerifyKey()) {
        return false
      }
      const resRecord = res as unknown as { success?: boolean; result?: unknown }
      if (resRecord?.success === false) {
        throw res
      }
      const data = (resRecord?.result ?? res) as {
        requestId?: string
        token?: string
        context?: Record<string, unknown>
        intervalSeconds?: number
      } | null
      if (!data?.requestId || !data?.token) {
        throw new Error('Missing verification challenge')
      }

      const validation: IdentityValidationSession = {
        verifyKey,
        requestId: data.requestId,
        token: data.token,
        context: data.context,
        target,
        displayTarget,
        sentAt: Date.now(),
      }
      const snapshot = recordIdentityCodeSent(sessionKey, {
        intervalSeconds: data.intervalSeconds,
        validation,
      })
      countdown.value = snapshot.remainingSeconds
      hasSentOnce.value = snapshot.hasSentOnce
      activeValidation.value = snapshot.validation
      formState.code = ''
      if (snapshot.remainingSeconds > 0) {
        ensureTicker()
      }
      options.onCodeSent?.()
      return true
    } catch (error) {
      if (currentSend === sendVersion) {
        feedbackError.value = extractErrorMessage(error, String(t('verify.sendCodeFailed'))).message
      }
      return false
    } finally {
      if (currentSend === sendVersion) {
        sendingCode.value = false
      }
    }
  }

  async function confirm(): Promise<string | null> {
    const selected = selectedIdentity.value
    const sessionKey = currentSessionKey.value
    const validation = activeValidation.value
    if (!selected || !sessionKey || !validation || !canConfirm.value) {
      return null
    }

    submitting.value = true
    feedbackError.value = ''
    try {
      const res = await confirmIdentityVerify({
        key: options.getVerifyKey(),
        provider: selected.provider,
        requestId: validation.requestId,
        token: validation.token,
        context: validation.context,
        params: { code: formState.code.trim() },
      })
      const resRecord = res as unknown as { success?: boolean; result?: { token?: string }; token?: string }
      if (resRecord?.success === false) {
        throw res
      }
      const token = resRecord?.result?.token ?? resRecord?.token
      if (!token) {
        throw new Error('Missing verify token')
      }
      consumeIdentityValidation(sessionKey)
      activeValidation.value = null
      return token
    } catch (error) {
      const parsed = extractErrorMessage(error, String(t('verify.confirmFailed')))
      feedbackError.value = parsed.message
      if (parsed.isTimeout) {
        clearIdentityValidation(sessionKey)
        activeValidation.value = null
        formState.code = ''
      }
      return null
    } finally {
      submitting.value = false
    }
  }

  function goToBindIdentity() {
    options.onBindClose?.()
    if (typeof window === 'undefined') return
    const currentOrigin = window.location.origin
    const targetUrl = `${currentOrigin}/#/account/center?tabKey=BindThirdAccount&anchor=email-section`
    const newWindow = window.open(targetUrl, '_blank')

    if (newWindow) {
      const handleMessage = (e: MessageEvent) => {
        if (e.origin !== window.location.origin) return
        if (e.data?.type === 'identity_bind_completed') {
          window.removeEventListener('message', handleMessage)
          window.location.reload()
        }
      }
      window.addEventListener('message', handleMessage)

      const checkWindowClosed = setInterval(() => {
        if (newWindow.closed) {
          clearInterval(checkWindowClosed)
          window.removeEventListener('message', handleMessage)
          window.location.reload()
        }
      }, 1000)
    }
  }

  function dispose() {
    loadVersion++
    sendVersion++
    stopTicker()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }

  onScopeDispose(dispose)

  return {
    loadingIdentities,
    loadError,
    isEmpty,
    isReady,
    identities,
    identityOptions,
    selectedIdentity,
    hasMultipleIdentities,
    isMobileProvider,
    formState,
    sendingCode,
    submitting,
    busy,
    countdown,
    hasSentOnce,
    hasActiveValidation,
    phoneChangedAfterSend,
    sentTargetDisplay,
    codeInputDisabled,
    canSendCode,
    canConfirm,
    sendButtonText,
    feedbackError,
    loadIdentities,
    handleIdentityChange,
    handleCodeInputChange,
    handlePhoneInputChange,
    sendCode,
    confirm,
    goToBindIdentity,
    dispose,
  }
}
