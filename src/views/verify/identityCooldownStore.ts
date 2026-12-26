export interface IdentityValidationSession {
  verifyKey: string
  requestId: string
  token: string
  context?: Record<string, unknown>
  target: string
  displayTarget: string
  sentAt: number
}

interface StoredIdentitySession {
  cooldownEndsAt: number
  hasSentOnce: boolean
  validation: IdentityValidationSession | null
}

export interface IdentitySessionSnapshot {
  remainingSeconds: number
  hasSentOnce: boolean
  validation: IdentityValidationSession | null
}

/** 未消费验证码凭证在当前标签页内保留 5 分钟，避免跨长时间重开弹窗误显示旧凭证。 */
export const VALIDATION_SESSION_TTL_MS = 5 * 60 * 1000

/** 仅保存在当前标签页内存，按 userId:identityId 隔离，关闭弹窗或切换方式不丢失防刷冷却与未消费凭证。 */
const identitySessions = new Map<string, StoredIdentitySession>()

export function buildIdentitySessionKey(identityId: string, userId?: string): string {
  return `${userId || 'current'}:${identityId}`
}

export function getRemainingCooldownSeconds(cooldownEndsAt: number, now = Date.now()): number {
  if (!Number.isFinite(cooldownEndsAt) || cooldownEndsAt <= now) {
    return 0
  }
  return Math.ceil((cooldownEndsAt - now) / 1000)
}

export function getIdentitySessionSnapshot(key: string, now = Date.now()): IdentitySessionSnapshot {
  const entry = identitySessions.get(key)
  if (!entry) {
    return {
      remainingSeconds: 0,
      hasSentOnce: false,
      validation: null,
    }
  }
  const remainingSeconds = getRemainingCooldownSeconds(entry.cooldownEndsAt, now)
  const isValidationAlive =
    entry.validation !== null && now - entry.validation.sentAt < VALIDATION_SESSION_TTL_MS

  if (!isValidationAlive && entry.validation !== null) {
    entry.validation = null
  }
  if (remainingSeconds === 0 && !isValidationAlive) {
    identitySessions.delete(key)
    return {
      remainingSeconds: 0,
      hasSentOnce: false,
      validation: null,
    }
  }

  return {
    remainingSeconds,
    hasSentOnce: entry.hasSentOnce,
    validation: isValidationAlive ? entry.validation : null,
  }
}

export function recordIdentityCodeSent(
  key: string,
  payload: {
    intervalSeconds?: number
    validation: IdentityValidationSession
    now?: number
  },
): IdentitySessionSnapshot {
  const now = payload.now ?? Date.now()
  const seconds =
    typeof payload.intervalSeconds === 'number' && Number.isFinite(payload.intervalSeconds)
      ? Math.max(0, Math.floor(payload.intervalSeconds))
      : 60
  const cooldownEndsAt = seconds > 0 ? now + seconds * 1000 : 0
  const next: StoredIdentitySession = {
    cooldownEndsAt,
    hasSentOnce: true,
    validation: payload.validation,
  }
  identitySessions.set(key, next)
  return getIdentitySessionSnapshot(key, now)
}

/** 确认成功后仅清空已消费的一次性凭证，保留剩余冷却时间避免紧接着重复发码触发限频。 */
export function consumeIdentityValidation(key: string): void {
  const entry = identitySessions.get(key)
  if (!entry) return
  entry.validation = null
}

/** 验证码失效/过期时清除当前凭证，提示用户重新获取。 */
export function clearIdentityValidation(key: string): void {
  const entry = identitySessions.get(key)
  if (!entry) return
  entry.validation = null
}

export function clearIdentityVerifySessions(): void {
  identitySessions.clear()
}
