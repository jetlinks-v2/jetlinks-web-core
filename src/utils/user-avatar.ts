export const USER_AVATAR_TONES = ['ink', 'steel', 'indigo', 'teal'] as const

export type UserAvatarTone = (typeof USER_AVATAR_TONES)[number]

/** 基于稳定标识（优先 userId，其次 username / 姓名）确定性映射冷调克制深底色相。 */
export function resolveUserAvatarTone(seed?: string | null): UserAvatarTone {
  const normalized = String(seed ?? '').trim()
  if (!normalized) return 'ink'
  let hash = 2166136261
  for (let index = 0; index < normalized.length; index += 1) {
    hash ^= normalized.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return USER_AVATAR_TONES[(hash >>> 0) % USER_AVATAR_TONES.length]
}

export function getUserAvatarToneClass(seed?: string | null): `jl-user-avatar--${UserAvatarTone}` {
  return `jl-user-avatar--${resolveUserAvatarTone(seed)}`
}

/** 统一首字提取：兼容 Unicode 代理对，拉丁首字母大写，空值回退默认字。 */
export function resolveUserAvatarInitial(name?: string | null, fallback = '用'): string {
  const first = [...String(name ?? '').trim()][0]
  if (!first) return fallback
  return /[a-z]/.test(first) ? first.toUpperCase() : first
}
