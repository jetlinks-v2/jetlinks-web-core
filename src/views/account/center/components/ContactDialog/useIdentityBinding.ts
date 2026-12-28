import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { maskContactValue } from '../../contactPresentation'
import {
  getSelfIdentities_api, requestIdentityValidation_api,
  confirmIdentityValidation_api, unbindIdentity_api,
} from '@jetlinks-web-core/api/account/center'
import { getToken } from '../../../../../utils/shared/storage'
import { isSameAccountReloginSuccessor } from '../../../../../router/login-transition'

export type IdentityProvider = 'mobile' | 'email'
export interface IdentityBindingSession {
  expectedToken?: string
  isSessionValid?: () => boolean
}
interface Identity { id: string; provider: string; identity: string; isPrimary?: boolean }
interface Validation { requestId: string; token: string; context?: Record<string, unknown>; identity: string }

/** 共享输入时由调用方保存资料，不清空地址；验证码始终对应原始验证目标。 */
export function useIdentityBinding(provider: IdentityProvider, enabled: boolean | Ref<boolean>, sharedIdentity?: Ref<string>) {
  const { t } = useI18n()
  const isEnabled = computed(() => typeof enabled === 'boolean' ? enabled : enabled.value)
  const identities = ref<Identity[]>([])
  const identity = sharedIdentity ?? ref('')
  const code = ref('')
  const validation = ref<Validation>()
  const countdown = ref(0)
  const busy = ref(false)
  const loading = ref(false)
  const failed = ref(false)
  const loadFailed = ref(false)
  const errorKey = ref('')
  const errorReason = ref('')
  const errorMessage = computed(() => errorKey.value ? t(errorKey.value) : '')
  let version = 0
  let timer: ReturnType<typeof setInterval> | undefined
  const validIdentity = computed(() => provider === 'mobile'
    ? /^1[3-9]\d{9}$/.test(identity.value.trim())
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.value.trim()))
  function stopTimer() { if (timer) clearInterval(timer); timer = undefined }

  function clearError() {
    failed.value = false
    errorKey.value = ''
    errorReason.value = ''
  }

  /** 仅显示服务端对外错误消息，并将其中的手机号和邮箱脱敏。 */
  function reportFailure(key: string, error: unknown) {
    const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
    const source = record(error)
    const body = record(record(source.response).data ?? source.data ?? (error instanceof Error ? undefined : source))
    const message = typeof body.message === 'string' && body.message.trim().toLowerCase() !== 'success' ? body.message.trim() : ''
    errorReason.value = message
      .replace(/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g, value => maskContactValue(value, 'email'))
      .replace(/\b1[3-9]\d{9}\b/g, value => maskContactValue(value, 'mobile'))
    failed.value = true
    errorKey.value = key
  }

  async function load(session?: IdentityBindingSession) {
    if (!isEnabled.value) return
    if (session?.isSessionValid && !session.isSessionValid()) return
    const current = version
    loading.value = true
    try {
      const response = session?.expectedToken !== undefined
        ? await getSelfIdentities_api({ expectedToken: session.expectedToken })
        : await getSelfIdentities_api()
      if (response?.success === false || !Array.isArray(response?.result)) throw response
      if (current === version && (!session?.isSessionValid || session.isSessionValid())) {
        identities.value = (response.result || []).filter(item => item.provider === provider)
        loadFailed.value = false
        clearError()
      }
    } catch (error) {
      if (current === version && (!session?.isSessionValid || session.isSessionValid())) {
        loadFailed.value = true
        reportFailure('PersonalCenter.identityLoadFailed', error)
      }
    }
    finally { if (current === version) loading.value = false }
  }
  async function sendCode(session?: IdentityBindingSession) {
    if (!isEnabled.value || loading.value || loadFailed.value || busy.value || countdown.value || !validIdentity.value) return
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
    const expectedToken = session?.expectedToken !== undefined
      ? session.expectedToken
      : (hasRuntimeStorage ? (getToken() || '') : undefined)
    const isSessionValid = () => {
      if (session?.isSessionValid && !session.isSessionValid()) return false
      if (expectedToken !== undefined && hasRuntimeStorage) {
        const currentToken = getToken() || ''
        if (currentToken !== expectedToken && !isSameAccountReloginSuccessor(expectedToken, currentToken)) {
          return false
        }
      }
      return true
    }
    if (!isSessionValid()) return
    const current = ++version
    const target = identity.value.trim()
    busy.value = true
    clearError()
    try {
      const payload = { provider, identity: target }
      const response = expectedToken !== undefined
        ? await requestIdentityValidation_api(payload, { expectedToken })
        : await requestIdentityValidation_api(payload)
      if (current !== version || target !== identity.value.trim() || !isSessionValid()) return
      if (response?.success === false || (response?.success !== true && response?.status !== 200)) throw response
      if (!response.result?.requestId || !response.result?.token) throw response
      validation.value = { ...response.result, identity: target }
      code.value = ''
      countdown.value = Math.max(0, response.result.intervalSeconds ?? 60)
      stopTimer()
      if (countdown.value) timer = setInterval(() => {
        countdown.value = Math.max(0, countdown.value - 1)
        if (!countdown.value) stopTimer()
      }, 1000)
    } catch (error) { if (current === version && isSessionValid()) reportFailure('PersonalCenter.identitySendFailed', error) }
    finally { if (current === version) busy.value = false }
  }
  async function confirm(session?: IdentityBindingSession): Promise<boolean> {
    const state = validation.value
    if (!isEnabled.value || busy.value || !code.value.trim() || !state || state.identity !== identity.value.trim()) return false
    if (session?.isSessionValid && !session.isSessionValid()) return false
    const current = version
    busy.value = true
    clearError()
    try {
      const payload = {
        requestId: state.requestId, token: state.token, context: state.context, params: { code: code.value.trim() },
      }
      const response = session?.expectedToken !== undefined
        ? await confirmIdentityValidation_api(provider, payload, { expectedToken: session.expectedToken })
        : await confirmIdentityValidation_api(provider, payload)
      if (current !== version || (session?.isSessionValid && !session.isSessionValid())) return false
      if (response?.success === false || (response?.success !== true && response?.status !== 200)) throw response
      validation.value = undefined
      if (!sharedIdentity) identity.value = ''
      code.value = ''
      stopTimer()
      countdown.value = 0
      await load(session)
      return current === version && (!session?.isSessionValid || session.isSessionValid())
    } catch (error) {
      if (current === version && (!session?.isSessionValid || session.isSessionValid())) {
        reportFailure('PersonalCenter.identityConfirmFailed', error)
      }
      return false
    } finally { if (current === version) busy.value = false }
  }
  async function unbind(id: string, session?: IdentityBindingSession) {
    if (busy.value) return
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
    const expectedToken = session?.expectedToken !== undefined
      ? session.expectedToken
      : (hasRuntimeStorage ? (getToken() || '') : undefined)
    const isSessionValid = () => {
      if (session?.isSessionValid && !session.isSessionValid()) return false
      if (expectedToken !== undefined && hasRuntimeStorage) {
        const currentToken = getToken() || ''
        if (currentToken !== expectedToken && !isSameAccountReloginSuccessor(expectedToken, currentToken)) {
          return false
        }
      }
      return true
    }
    if (!isSessionValid()) return
    const current = version
    busy.value = true
    clearError()
    try {
      const response = expectedToken !== undefined
        ? await unbindIdentity_api(provider, [id], { expectedToken })
        : await unbindIdentity_api(provider, [id])
      if (current !== version || !isSessionValid()) return
      if (response?.success === false || (response?.success !== true && response?.status !== 200)) throw response
      await load({ expectedToken, isSessionValid })
    } catch (error) { if (current === version && isSessionValid()) reportFailure('PersonalCenter.identityFailed', error) }
    finally { if (current === version) busy.value = false }
  }
  watch(identity, () => {
    if (validation.value && validation.value.identity !== identity.value.trim()) {
      validation.value = undefined
      code.value = ''
    }
    if (!loadFailed.value) clearError()
  })
  // 身份提供商可能晚于锚点弹窗加载；能力就绪后再读取，不能固定使用初次打开时的值。
  watch(isEnabled, enabled => {
    if (enabled) { void load(); return }
    version++
    stopTimer()
    identities.value = []
    validation.value = undefined
    code.value = ''
    countdown.value = 0
    busy.value = false
    loading.value = false
    loadFailed.value = false
    clearError()
  })
  onMounted(load)
  onUnmounted(() => { version++; stopTimer() })
  return { identities, identity, code, validation, countdown, busy, loading, failed, loadFailed, errorMessage, errorReason, validIdentity, load, sendCode, confirm, unbind }
}
