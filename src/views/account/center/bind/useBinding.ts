import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { isAxiosError } from 'axios'
import { encrypt } from '@jetlinks-web/utils'
import { authLogin, captchaConfig, codeUrl, encryptionConfig, userDetail } from '@jetlinks-web-core/api/login'
import { applicationInfo, bindAccount, type BindingContext, type BindingInfo } from '@jetlinks-web-core/api/system/bind'
import { finishBinding, readEntry, sessionToken } from '@jetlinks-web-core/views/sso/authorize/entry'

interface Credentials {
  username: string
  password: string
  verifyCode: string
}

async function loginAndBind(context: BindingContext, bindCode: string, form: Credentials, verifyKey?: string) {
  const { result } = await encryptionConfig(context)
  const rsa = result?.encrypt
  const password = rsa?.enabled ? rsa.publicKey && encrypt(form.password, rsa.publicKey) : form.password
  if (!password || (rsa?.enabled && !rsa.id)) throw new Error()
  const response = await authLogin({
    username: form.username, password, bindCode, expires: 3600000,
    ...(rsa?.enabled && { encryptId: rsa.id }),
    ...(verifyKey && { verifyKey, verifyCode: form.verifyCode }),
  }, context)
  const token = response.result?.token
  if (typeof token !== 'string' || !token.trim()) throw new Error()
  return token
}

export function useBinding() {
  const route = useRoute()
  const { t } = useI18n()
  const entry = ref(readEntry(route.query, route.params))
  const info = ref<BindingInfo>()
  const user = ref<{ username: string; name?: string; avatar?: string }>()
  const form = reactive<Credentials>({ username: '', password: '', verifyCode: '' })
  const captcha = ref<{ base64: string; key: string }>()
  const usePassword = ref(false)
  const loading = ref(false)
  const submitting = ref(false)
  const refreshing = ref(false)
  const ready = ref(false)
  const error = ref('')
  let context: BindingContext

  async function refreshCaptcha() {
    if (refreshing.value) return
    const request = context
    refreshing.value = true
    ready.value = false
    form.verifyCode = ''
    captcha.value = undefined
    try {
      const { result } = await captchaConfig(request)
      if (result?.enabled) {
        const image = await codeUrl(request)
        if (!image.result?.key || !image.result.base64) throw new Error()
        if (!request.signal.aborted) captcha.value = image.result
      }
      if (!request.signal.aborted) ready.value = true
    } catch {
      if (!request.signal.aborted) error.value = t('Sso.captchaFailed')
    } finally {
      if (!request.signal.aborted) refreshing.value = false
    }
  }

  async function switchAccount() {
    usePassword.value = !usePassword.value
    error.value = ''
    form.password = ''
    if (usePassword.value) await refreshCaptcha()
  }

  async function load() {
    const request = context
    const { bindCode } = entry.value
    error.value = ''
    if (!bindCode) {
      error.value = t('Sso.missingCode')
      return
    }
    loading.value = true
    try {
      const [application, detail] = await Promise.all([
        applicationInfo(bindCode, request),
        request.token ? userDetail(request).catch(() => undefined) : undefined,
      ])
      if (request.signal.aborted) return
      if (!application.result) throw new Error()
      info.value = application.result
      user.value = detail?.result
      if (!user.value) await switchAccount()
    } catch {
      if (!request.signal.aborted) error.value = t('Sso.infoFailed')
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }

  watch(() => route.fullPath, (_, __, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    entry.value = readEntry(route.query, route.params)
    const tenantDomain = entry.value.projectCode
    context = { tenantDomain, token: sessionToken(tenantDomain), signal: controller.signal }
    info.value = user.value = undefined
    usePassword.value = submitting.value = refreshing.value = loading.value = false
    form.username = form.password = ''
    void load()
  }, { immediate: true })

  async function submit() {
    if (submitting.value || !info.value || (usePassword.value ? !ready.value : !user.value)) return
    const request = context
    const current = entry.value
    submitting.value = true
    error.value = ''
    try {
      let token = request.token
      if (usePassword.value) {
        token = await loginAndBind(request, current.bindCode, { ...form }, captcha.value?.key)
      } else {
        const response = await bindAccount(current.bindCode, request)
        if (response.result === false) throw new Error()
      }
      if (!request.signal.aborted) window.location.replace(finishBinding(current, token, usePassword.value))
    } catch (reason) {
      if (request.signal.aborted) return
      const message = isAxiosError(reason) ? reason.response?.data?.message : reason instanceof Error && reason.message
      error.value = typeof message === 'string' && message || t('Sso.bindFailed')
      if (usePassword.value) await refreshCaptcha()
    } finally {
      if (!request.signal.aborted) submitting.value = false
    }
  }

  return { entry, info, user, form, captcha, usePassword, loading, submitting, refreshing, ready, error, load, refreshCaptcha, switchAccount, submit }
}
