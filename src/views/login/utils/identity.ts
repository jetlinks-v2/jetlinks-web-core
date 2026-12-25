/**
 * 验证码登录身份识别与校验工具（无副作用纯函数）。
 * 11 位中国大陆手机号与含 @ 的邮箱地址在格式上互斥，同时开启两类通道时可无歧义自动判定 provider。
 */

export type CodeLoginProvider = 'mobile' | 'email'

export interface PasswordLoginValues {
  username: string
  password: string
  remember: boolean
  verifyCode?: string
}

export interface CodeLoginValues {
  identity: string
  code: string
  provider: CodeLoginProvider
}

export interface CodeProviderAvailability {
  mobile: boolean
  email: boolean
}

export interface CodeIdentityValidation {
  valid: boolean
  provider: CodeLoginProvider | null
  reason: 'empty' | 'invalid' | null
}

const CHINA_MOBILE_RE = /^1[3-9]\d{9}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 根据后端已开启的通道配置与用户输入，推断本次发码/登录应提交的 provider。 */
export function resolveCodeLoginProvider(
  rawIdentity: string | undefined | null,
  available: CodeProviderAvailability,
): CodeLoginProvider | null {
  const value = (rawIdentity || '').trim()
  if (!value) {
    return null
  }
  if (available.mobile && CHINA_MOBILE_RE.test(value)) {
    return 'mobile'
  }
  if (available.email && EMAIL_RE.test(value)) {
    return 'email'
  }
  return null
}

/** 校验验证码登录身份输入，并返回解析出的有效 provider 或失败原因。 */
export function validateCodeIdentity(
  rawIdentity: string | undefined | null,
  available: CodeProviderAvailability,
): CodeIdentityValidation {
  const value = (rawIdentity || '').trim()
  if (!value) {
    return { valid: false, provider: null, reason: 'empty' }
  }
  const provider = resolveCodeLoginProvider(value, available)
  if (!provider) {
    return { valid: false, provider: null, reason: 'invalid' }
  }
  return { valid: true, provider, reason: null }
}
