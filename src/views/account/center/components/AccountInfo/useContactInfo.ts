import { computed, reactive, ref, watch } from 'vue'
import { Form } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import { useUserStore } from '@jetlinks-web-core/store'
import { updateMeInfo_api } from '@jetlinks-web-core/api/account/center'
import { getToken } from '../../../../../utils/shared/storage'
import { isSameAccountReloginSuccessor } from '../../../../../router/login-transition'

type ContactField = 'telephone' | 'email'
type ContactValues = Record<ContactField, string>
export interface ContactSaveSession {
  expectedToken?: string
  userId?: string
  isSessionValid?: () => boolean
}

const contactFields = [
  { key: 'telephone', label: 'AccountInfo.basicPhone', placeholder: 'AccountInfo.pleaseEnterPhone', type: 'tel' },
  { key: 'email', label: 'AccountInfo.basicEmail', placeholder: 'AccountInfo.pleaseEnterEmail', type: 'email' },
] as const

/** 编辑个人资料联系方式；登录身份仍由原验证码绑定流程维护。 */
export const useContactInfo = (options: { prefill?: boolean } = {}) => {
  const user = useUserStore()
  const { t } = useI18n()
  const profile = computed(() => user.userInfo as Partial<ContactValues>)
  const contactForm = reactive<ContactValues>({
    telephone: options.prefill === false ? '' : profile.value.telephone || '',
    email: options.prefill === false ? '' : profile.value.email || '',
  })
  const savingContact = ref<ContactField>()
  const contactRules = computed(() => ({
    telephone: [{ pattern: /^1[3456789]\d{9}$/, message: t('EditInfo.index.557023-12') }],
    email: [{ type: 'email', message: t('EditInfo.index.557023-15') }],
  }))
  const { validate, validateInfos } = Form.useForm(contactForm, contactRules)

  // 新值弹窗不回填旧联系方式；原资料表单按字段同步，保留另一字段的草稿。
  contactFields.forEach(({ key }) => {
    watch(() => profile.value[key], value => {
      if (options.prefill !== false) contactForm[key] = value || ''
    }, { immediate: true })
  })

  const contactChanged = computed(() => ({
    telephone: contactForm.telephone.trim() !== (profile.value.telephone || '').trim(),
    email: contactForm.email.trim() !== (profile.value.email || '').trim(),
  }))

  /** 独立校验和保存当前字段，串行提交避免完整资料快照相互覆盖。 */
  const saveContact = async (field: ContactField, session?: ContactSaveSession): Promise<boolean> => {
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
    const expectedToken = session?.expectedToken !== undefined
      ? session.expectedToken
      : (hasRuntimeStorage ? (getToken() || '') : undefined)
    const startUserId = session?.userId ?? user.userInfo?.id
    const isSessionValid = () => {
      if (session?.isSessionValid && !session.isSessionValid()) return false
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
    if (savingContact.value || !contactChanged.value[field] || !isSessionValid()) return false
    const baseUserInfo = { ...user.userInfo }
    savingContact.value = field
    try {
      contactForm[field] = contactForm[field].trim()
      try {
        await validate([field])
      } catch {
        // 校验错误由对应表单项展示，不发起保存请求。
        return false
      }
      if (!isSessionValid()) return false
      const previous = profile.value[field]
      const response = await updateMeInfo_api(
        { ...baseUserInfo, [field]: contactForm[field] },
        expectedToken !== undefined ? { expectedToken } : undefined,
      )
      if (!isSessionValid()) return false
      if (response.success !== false && (response.status === 200 || response.success === true)) {
        await user.getUserInfo()
        if (!isSessionValid()) return false
        const messageKey = !contactForm[field] ? 'AccountInfo.saveSuccess' : field === 'telephone'
          ? previous ? 'PersonalCenter.prototype.phoneChanged' : 'PersonalCenter.prototype.phoneBound'
          : previous ? 'PersonalCenter.prototype.emailChanged' : 'PersonalCenter.prototype.emailBound'
        onlyMessage(t(messageKey), 'success')
        return true
      }
      return false
    } catch {
      return false
    } finally {
      savingContact.value = undefined
    }
  }

  return { contactFields, contactForm, contactChanged, savingContact, validateInfos, saveContact, profile }
}
