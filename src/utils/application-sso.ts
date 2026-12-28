/** 让平台发起的应用 SSO 走无 Cookie 承接页。 */
export function getApplicationSsoLoginUrl(baseApi: string, appId: string, parameters: Record<string, string> = {}) {
  const query = new URLSearchParams(parameters)
  query.set('browserHandoff', 'true')
  return `${baseApi.replace(/\/$/, '')}/application/sso/${encodeURIComponent(appId)}/login?${query}`
}

export const SSO_POPUP_WINDOW_NAME = 'jetlinks-sso-login'
const DEFAULT_GATEWAY_TOKEN_KEY = 'X-Access-Token'
export const SSO_POPUP_HANDOFF_MESSAGE = 'jetlinks:sso-login-complete'
const SSO_POPUP_HANDOFF_STORAGE_PREFIX = 'jetlinks-web:sso-handoff:'
export const SSO_ACTIVE_ATTEMPT_STORAGE_KEY = 'jetlinks-web:sso-active-attempt'
export const NON_SCAN_ROOT_TOKEN_STORAGE_KEY = 'jetlinks-web:non-scan-root-token'
const NON_SCAN_ROOT_TOKEN_TTL_MS = 10_000
const SSO_ACTIVE_ATTEMPT_TTL_MS = 10 * 60 * 1000

export interface SsoPopupTokenPayload {
  token: string
  entryToken?: string
  gatewayToken?: string
  /** 为 true 表示凭证由受控绑定提交直接产生，未经过共享根凭证中转。 */
  verified?: boolean
}

export interface SsoActiveAttemptRecord {
  attemptId: string
  startedAt: number
  initialGatewayFingerprint?: string
  contaminatedFingerprints?: string[]
}

export const getSsoPopupHandoffStorageKey = (attemptId: string) =>
  `${SSO_POPUP_HANDOFF_STORAGE_PREFIX}${attemptId}`

export const createSsoAttemptId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

const normalizeTokenString = (value: unknown) => (
  typeof value === 'string' && value.trim() ? value.trim() : ''
)

/** 使用不可逆双哈希指纹标识凭证，避免在 localStorage 持久化额外明文 token 副本。 */
export const fingerprintToken = (value?: string) => {
  const normalized = normalizeTokenString(value)
  if (!normalized) return ''
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i)
    h1 ^= ch
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= ch + ((h2 << 6) + (h2 >>> 2))
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}:${normalized.length}`
}

export const readActiveSsoAttempt = (): SsoActiveAttemptRecord | null => {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(SSO_ACTIVE_ATTEMPT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SsoActiveAttemptRecord> | null
    if (!parsed || typeof parsed.attemptId !== 'string' || !parsed.attemptId.trim()) return null
    const startedAt = typeof parsed.startedAt === 'number' ? parsed.startedAt : 0
    if (startedAt && Date.now() - startedAt > SSO_ACTIVE_ATTEMPT_TTL_MS) {
      localStorage.removeItem(SSO_ACTIVE_ATTEMPT_STORAGE_KEY)
      return null
    }
    return {
      attemptId: parsed.attemptId.trim(),
      startedAt,
      initialGatewayFingerprint: normalizeTokenString(parsed.initialGatewayFingerprint) || undefined,
      contaminatedFingerprints: Array.isArray(parsed.contaminatedFingerprints)
        ? parsed.contaminatedFingerprints.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
        : [],
    }
  } catch {
    return null
  }
}

export const isActiveSsoPopupAttempt = (attemptId?: string) => {
  const id = typeof attemptId === 'string' ? attemptId.trim() : ''
  if (!id) return false
  return readActiveSsoAttempt()?.attemptId === id
}

export const hasActiveSsoPopupAttempt = () => Boolean(readActiveSsoAttempt())

export const isContaminatedSsoToken = (record: SsoActiveAttemptRecord | null, token?: string) => {
  if (!record?.contaminatedFingerprints?.length) return false
  const digest = fingerprintToken(token)
  return Boolean(digest) && record.contaminatedFingerprints.includes(digest)
}

const writeActiveSsoAttempt = (record: SsoActiveAttemptRecord) => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SSO_ACTIVE_ATTEMPT_STORAGE_KEY, JSON.stringify(record))
    }
  } catch {
    // ignore storage errors
  }
}

export const clearActiveSsoAttempt = (attemptId?: string) => {
  try {
    if (typeof localStorage === 'undefined') return
    if (attemptId) {
      const current = readActiveSsoAttempt()
      if (current && current.attemptId !== attemptId) return
    }
    localStorage.removeItem(SSO_ACTIVE_ATTEMPT_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

/** 过期或被覆盖的旧弹窗发现自己已失效时，登记当前共享网关凭证指纹为污染值，避免新尝试误承接旧账号。 */
export const recordContaminatedSsoToken = (token?: string) => {
  const digest = fingerprintToken(token)
  if (!digest) return
  const current = readActiveSsoAttempt()
  if (!current) return
  const contaminated = new Set(current.contaminatedFingerprints || [])
  contaminated.add(digest)
  writeActiveSsoAttempt({ ...current, contaminatedFingerprints: [...contaminated] })
}

/** 仅保存不可逆指纹，标记由普通登录/SSO/续登主动写入根 TOKEN_KEY 的凭证，防止其他标签页误承接。 */
export const markNonScanRootToken = (token?: string) => {
  const digest = fingerprintToken(token)
  if (!digest) return
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(NON_SCAN_ROOT_TOKEN_STORAGE_KEY, JSON.stringify({ fingerprint: digest, at: Date.now() }))
    }
  } catch {
    // ignore storage errors
  }
}

export const clearNonScanRootToken = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(NON_SCAN_ROOT_TOKEN_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

export const isNonScanRootToken = (token?: string) => {
  const digest = fingerprintToken(token)
  if (!digest) return false
  try {
    if (typeof localStorage === 'undefined') return false
    const raw = localStorage.getItem(NON_SCAN_ROOT_TOKEN_STORAGE_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw) as { fingerprint?: unknown; at?: unknown } | null
    const at = typeof parsed?.at === 'number' ? parsed.at : 0
    if (at && Date.now() - at > NON_SCAN_ROOT_TOKEN_TTL_MS) {
      localStorage.removeItem(NON_SCAN_ROOT_TOKEN_STORAGE_KEY)
      return false
    }
    return parsed?.fingerprint === digest
  } catch {
    return false
  }
}

const parsePopupTokenPayload = (
  data: { token?: unknown; entryToken?: unknown; gatewayToken?: unknown; verified?: unknown } | null,
): SsoPopupTokenPayload | null => {
  if (!data) return null
  const entryToken = normalizeTokenString(data.entryToken)
  const gatewayToken = normalizeTokenString(data.gatewayToken)
  const token = normalizeTokenString(data.token) || gatewayToken || entryToken
  if (!token) return null
  return {
    token,
    ...(entryToken ? { entryToken } : {}),
    ...(gatewayToken ? { gatewayToken } : {}),
    ...(data.verified === true ? { verified: true } : {}),
  }
}

/**
 * 仅接受本次授权的网关凭证或受控绑定直出凭证。
 * 绝不优先采纳其他标签页在授权期间写入当前应用存储的 `entryToken`。
 */
export const resolveSsoPopupToken = (
  payload: SsoPopupTokenPayload,
  initial: { initialEntryToken?: string; initialGatewayToken?: string } = {},
) => {
  if (payload.verified) {
    return normalizeTokenString(payload.token)
  }
  const gatewayToken = normalizeTokenString(payload.gatewayToken)
  const initialGateway = normalizeTokenString(initial.initialGatewayToken)
  if (gatewayToken && gatewayToken !== initialGateway) return gatewayToken
  return gatewayToken || normalizeTokenString(payload.token)
}

/** 授权回调页向发起窗口回传本次 SSO 尝试的凭证；同时写入瞬时存储键兜底 COOP 切断 opener 的场景。 */
export const publishSsoPopupResult = (attemptId: string, result: string | SsoPopupTokenPayload) => {
  if (!attemptId) return
  const normalized = typeof result === 'string'
    ? parsePopupTokenPayload({ token: result })
    : parsePopupTokenPayload(result)
  if (!normalized) return

  const payload = { type: SSO_POPUP_HANDOFF_MESSAGE, attemptId, ...normalized }
  try {
    if (typeof window !== 'undefined' && window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, window.location.origin)
    }
  } catch {
    // ignore cross-origin/closed opener errors
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const storageKey = getSsoPopupHandoffStorageKey(attemptId)
      localStorage.setItem(storageKey, JSON.stringify({ attemptId, ...normalized }))
      localStorage.removeItem(storageKey)
    }
  } catch {
    // ignore storage errors
  }
}

export type SsoPopupCancelReason = 'blocked' | 'timeout' | 'superseded' | 'ambiguous' | 'session-changed'

export interface SsoPopupLoginOptions {
  url: string
  attemptId: string
  /** 网关写入的共享根凭证键名，默认为 X-Access-Token。 */
  gatewayTokenKey?: string
  /** SaaS 项目/应用入口对应的存储键，用于在授权期间监测其他标签页是否已建立当前入口会话。 */
  entryStorageKey?: string
  onSuccess: (payload: SsoPopupTokenPayload) => void
  onCancel?: (reason: SsoPopupCancelReason) => void
  timeoutMs?: number
}

export interface SsoPopupLoginHandle {
  active: boolean
  stop: () => void
}

/**
 * 发起带 attemptId 关联与并发歧义检测的 SSO 弹窗登录。
 *
 * 1. 复用固定弹窗名并在取代旧尝试时尝试关闭旧窗口，降低并发授权交错概率；
 * 2. 弹窗被拦截时立即中止，不挂任何监听；
 * 3. 在同源共享根凭证的网关契约下，若授权期间监测到多次不同根凭证写入、其他前端登录标记、
 *    候选凭证与已观察/实时网关凭证矛盾、旧弹窗污染或另一标签页已写入当前入口会话，立即中止承接；
 * 4. 不因 COOP 导致 popup.closed=true 而过早取消有效授权，由有效期、覆盖及组件卸载统一回收。
 */
export const startSsoPopupLogin = (options: SsoPopupLoginOptions): SsoPopupLoginHandle => {
  const {
    url,
    attemptId,
    gatewayTokenKey = DEFAULT_GATEWAY_TOKEN_KEY,
    entryStorageKey,
    onSuccess,
    onCancel,
    timeoutMs = SSO_ACTIVE_ATTEMPT_TTL_MS,
  } = options

  const popup = typeof window !== 'undefined' ? window.open(url, SSO_POPUP_WINDOW_NAME) : null
  if (!popup) {
    onCancel?.('blocked')
    return { active: false, stop() {} }
  }

  let finished = false
  let expireTimer: ReturnType<typeof setTimeout> | null = null
  const storageKey = getSsoPopupHandoffStorageKey(attemptId)
  const initialGatewayToken = typeof localStorage !== 'undefined'
    ? normalizeTokenString(localStorage.getItem(gatewayTokenKey))
    : ''
  const observedGatewayTokens = new Set<string>()
  let gatewayAmbiguous = false

  writeActiveSsoAttempt({
    attemptId,
    startedAt: Date.now(),
    initialGatewayFingerprint: fingerprintToken(initialGatewayToken) || undefined,
    contaminatedFingerprints: [],
  })

  const cleanup = () => {
    window.removeEventListener('message', handleMessage)
    window.removeEventListener('storage', handleStorage)
    if (expireTimer !== null) {
      clearTimeout(expireTimer)
      expireTimer = null
    }
  }

  const cancel = (reason: SsoPopupCancelReason, closePopup = false) => {
    if (finished) return
    finished = true
    cleanup()
    clearActiveSsoAttempt(attemptId)
    if (closePopup) {
      try {
        if (!popup.closed && typeof popup.close === 'function') popup.close()
      } catch {
        // ignore COOP/closed popup errors
      }
    }
    onCancel?.(reason)
  }

  const accept = (payload: SsoPopupTokenPayload) => {
    if (finished) return
    const activeClaim = readActiveSsoAttempt()
    if (!activeClaim || activeClaim.attemptId !== attemptId) {
      cancel('superseded')
      return
    }
    const candidateToken = payload.verified ? payload.token : (payload.gatewayToken || payload.token)
    if (!payload.verified) {
      if (isNonScanRootToken(candidateToken)) {
        cancel('ambiguous')
        return
      }
      if (isContaminatedSsoToken(activeClaim, candidateToken)) {
        cancel('ambiguous')
        return
      }
      if (gatewayAmbiguous) {
        cancel('ambiguous')
        return
      }
      if (observedGatewayTokens.size > 0 && !observedGatewayTokens.has(candidateToken)) {
        cancel('ambiguous')
        return
      }
      const liveGatewayToken = typeof localStorage !== 'undefined'
        ? normalizeTokenString(localStorage.getItem(gatewayTokenKey))
        : ''
      if (liveGatewayToken && liveGatewayToken !== initialGatewayToken && liveGatewayToken !== candidateToken) {
        cancel('ambiguous')
        return
      }
    }

    finished = true
    cleanup()
    clearActiveSsoAttempt(attemptId)
    onSuccess(payload)
  }

  const handleMessage = (event: MessageEvent) => {
    if (finished || event.origin !== window.location.origin) return
    const data = event.data as { type?: unknown; attemptId?: unknown; token?: unknown; entryToken?: unknown; gatewayToken?: unknown; verified?: unknown } | null
    if (data?.type !== SSO_POPUP_HANDOFF_MESSAGE || data.attemptId !== attemptId) return
    const payload = parsePopupTokenPayload(data)
    if (payload) accept(payload)
  }

  const handleStorage = (event: StorageEvent) => {
    if (finished) return
    if (event.key === SSO_ACTIVE_ATTEMPT_STORAGE_KEY) {
      const current = readActiveSsoAttempt()
      if (!current || current.attemptId !== attemptId) {
        cancel('superseded')
      }
      return
    }
    if (entryStorageKey && event.key === entryStorageKey && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as { token?: unknown } | null
        if (normalizeTokenString(parsed?.token)) {
          cancel('session-changed')
        }
      } catch {
        // ignore malformed project storage
      }
      return
    }
    if (event.key === gatewayTokenKey && event.newValue) {
      const nextGatewayToken = normalizeTokenString(event.newValue)
      if (nextGatewayToken && nextGatewayToken !== initialGatewayToken) {
        observedGatewayTokens.add(nextGatewayToken)
        if (observedGatewayTokens.size > 1) {
          gatewayAmbiguous = true
        }
      }
      return
    }
    if (event.key !== storageKey || !event.newValue) return
    try {
      const data = JSON.parse(event.newValue) as { attemptId?: unknown; token?: unknown; entryToken?: unknown; gatewayToken?: unknown; verified?: unknown } | null
      if (data?.attemptId !== attemptId) return
      const payload = parsePopupTokenPayload(data)
      if (payload) accept(payload)
    } catch {
      // ignore malformed payload
    }
  }

  window.addEventListener('message', handleMessage)
  window.addEventListener('storage', handleStorage)

  if (timeoutMs > 0) {
    expireTimer = setTimeout(() => cancel('timeout'), timeoutMs)
  }

  return {
    active: true,
    stop() {
      if (finished) return
      finished = true
      cleanup()
      clearActiveSsoAttempt(attemptId)
      try {
        if (!popup.closed && typeof popup.close === 'function') popup.close()
      } catch {
        // ignore COOP/closed popup errors
      }
    },
  }
}
