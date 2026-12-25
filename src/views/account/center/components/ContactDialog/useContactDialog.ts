import { computed, ref, toRef, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import { useUserStore } from '@jetlinks-web-core/store'
import { getToken } from '../../../../../utils/shared/storage'
import { isSameAccountReloginSuccessor } from '../../../../../router/login-transition'
import { useContactInfo } from '../AccountInfo/useContactInfo'
import { useIdentityBinding, type IdentityProvider } from './useIdentityBinding'
import { maskContactValue } from '../../contactPresentation'
import type { ContactVerificationState } from '../../types'

/** 联系方式与验证码共用一个值，统一提交并保留验证成功后的资料重试状态。 */
export function useContactDialog(provider: IdentityProvider, verificationState: Ref<ContactVerificationState>, pendingConfirmation?: Ref<string>) {
  const { t } = useI18n()
  const user = useUserStore()
  const contact = useContactInfo({ prefill: false })
  const field: 'telephone' | 'email' = provider === 'mobile' ? 'telephone' : 'email'
  const value = toRef(contact.contactForm, field)
  const verificationReady = computed(() => verificationState.value === 'ready')
  const binding = useIdentityBinding(provider, verificationReady, value)
  const hasCurrentValue = computed(() => !!contact.profile.value[field]?.trim())
  const currentValue = computed(() => maskContactValue(contact.profile.value[field], provider))
  const verificationMessage = computed(() => {
    if (verificationState.value === 'loading') return t('PersonalCenter.contactVerificationLoading')
    if (verificationState.value === 'failed') return t('PersonalCenter.contactVerificationFailed')
    if (verificationState.value === 'unavailable') return t('PersonalCenter.contactVerificationUnavailable', {
      contact: t(provider === 'mobile' ? 'AccountInfo.basicPhone' : 'AccountInfo.basicEmail'),
    })
    return ''
  })
  const confirmedIdentity = pendingConfirmation ?? ref('')
  const submitting = ref(false)
  const saveFailed = ref(false)
  const verified = computed(() => {
    const target = value.value.trim()
    return !!target && (confirmedIdentity.value === target
      || binding.identities.value.some(item => item.identity === target))
  })
  const needsVerification = computed(() => !verified.value)
  const busy = computed(() => submitting.value || binding.busy.value || !!contact.savingContact.value)
  const sendingCode = computed(() => binding.busy.value && !submitting.value)
  const canSendCode = computed(() => verificationReady.value && needsVerification.value && !busy.value && !binding.loading.value && !binding.loadFailed.value
    && !binding.countdown.value && binding.validIdentity.value)
  const canConfirm = computed(() => {
    if (!verificationReady.value || busy.value || !binding.validIdentity.value || binding.loading.value || binding.loadFailed.value) return false
    if (!contact.contactChanged.value[field] && !needsVerification.value) return false
    return !needsVerification.value || (binding.validIdentity.value
      && binding.validation.value?.identity === value.value.trim() && /^\d{6}$/.test(binding.code.value.trim()))
  })

  const createSessionGuard = () => {
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
    const expectedToken = hasRuntimeStorage ? (getToken() || '') : undefined
    const startUserId = user.userInfo?.id
    const isSessionValid = () => {
      if (typeof user.isCurrentSession === 'function' && !user.isCurrentSession()) return false
      if (expectedToken !== undefined && hasRuntimeStorage) {
        const currentToken = getToken() || ''
        if (currentToken !== expectedToken && !isSameAccountReloginSuccessor(expectedToken, currentToken)) {
          return false
        }
      }
      if (startUserId !== undefined && user.userInfo?.id !== startUserId) return false
      return true
    }
    return { expectedToken, startUserId, isSessionValid }
  }

  async function confirm() {
    const { expectedToken, startUserId, isSessionValid } = createSessionGuard()
    if (!canConfirm.value || !isSessionValid()) return false
    submitting.value = true
    saveFailed.value = false
    const target = value.value.trim()
    try {
      if (needsVerification.value) {
        if (!await binding.confirm({ expectedToken, isSessionValid })) return false
        if (!isSessionValid()) return false
        confirmedIdentity.value = target
      }
      if (!verificationReady.value || value.value.trim() !== target || !isSessionValid()) return false
      // 身份确认与资料保存是两个接口；保存失败时保留已确认的地址，不重复消费验证码。
      if (contact.contactChanged.value[field]) {
        const saved = await contact.saveContact(field, { expectedToken, userId: startUserId, isSessionValid })
        if (!isSessionValid()) return false
        saveFailed.value = !saved && contact.validateInfos[field]?.validateStatus !== 'error'
        if (saved) confirmedIdentity.value = ''
        return saved
      }
      if (!isSessionValid()) return false
      onlyMessage(t(provider === 'mobile' ? 'PersonalCenter.prototype.phoneBound' : 'PersonalCenter.prototype.emailBound'), 'success')
      confirmedIdentity.value = ''
      return true
    } finally {
      submitting.value = false
    }
  }

  function sendCode() {
    const { expectedToken, isSessionValid } = createSessionGuard()
    if (canSendCode.value && isSessionValid()) return binding.sendCode({ expectedToken, isSessionValid })
  }

  watch(value, () => { saveFailed.value = false })
  return {
    field, contactForm: contact.contactForm, validateInfos: contact.validateInfos, hasCurrentValue, currentValue,
    code: binding.code, validation: binding.validation, countdown: binding.countdown,
    identityError: binding.errorMessage, identityErrorReason: binding.errorReason, identityLoadFailed: binding.loadFailed, loadIdentities: binding.load,
    verificationMessage,
    needsVerification, busy, sendingCode, submitting, saveFailed, canSendCode, canConfirm, sendCode, confirm,
  }
}
