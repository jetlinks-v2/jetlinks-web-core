export type MenuIdentityCandidate = {
  id?: string | null
  code?: string | null
  url?: string | null
  appId?: string | null
  owner?: string | null
  children?: unknown[]
}

export const normalizeMenuId = (id?: unknown): string => (
  typeof id === 'string' ? id.trim() : ''
)

/** 归一化菜单路径用于身份比对：去首尾空白、去尾部多余斜杠（保留根 `/`）并统一小写。 */
export const normalizeMenuUrl = (url?: unknown): string => {
  if (typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  const stripped = trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed
  return (stripped || '/').toLowerCase()
}

export const resolveMenuComparableUrl = (
  item: Pick<MenuIdentityCandidate, 'url' | 'appId' | 'owner'>,
  includeExternalAppPrefix = false,
): string => {
  const rawUrl = typeof item.url === 'string' ? item.url.trim() : ''
  if (!rawUrl) return ''
  if (includeExternalAppPrefix && Boolean(item.appId) && item.owner !== 'app') {
    const prefix = String(item.appId).trim()
    return normalizeMenuUrl(`/${prefix}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`)
  }
  return normalizeMenuUrl(rawUrl)
}

/**
 * 在同归属、同 code 的候选数组中查找与入参匹配的已有节点：
 * 1. 先按非空 id 精确匹配，避免局部补丁（缺 url）误命中同 code 的首个叶子；
 * 2. 若双方均为叶子且均带有不同的非空 id：仅在归一化有效 URL 相同且非空时视为同一入口合并，
 *    否则保留为独立同码叶子（缺失 URL 的不同 id 叶子亦不覆盖已有不同 id 叶子）；
 * 3. 若至少一方为分组（含 children）或缺少 id，则按同 code 合并（多候选时优先匹配相同 URL）。
 */
export const findMatchingSiblingMenuIndex = <T>(
  entries: readonly T[],
  incoming: MenuIdentityCandidate,
  getItem: (entry: T) => MenuIdentityCandidate,
  matchesScope: (entry: T) => boolean,
  options?: { includeExternalAppPrefix?: boolean },
): number => {
  const code = typeof incoming.code === 'string' ? incoming.code : ''
  if (!code) return -1

  const useAppPrefix = options?.includeExternalAppPrefix === true
  const incomingId = normalizeMenuId(incoming.id)
  const incomingUrl = resolveMenuComparableUrl(incoming, useAppPrefix)
  const incomingIsLeaf = !incoming.children?.length

  const sameCodeIndices: number[] = []
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    if (!matchesScope(entry)) continue
    const candidate = getItem(entry)
    if (candidate.code !== code) continue
    sameCodeIndices.push(index)
    if (incomingId && normalizeMenuId(candidate.id) === incomingId) {
      return index
    }
  }

  if (!sameCodeIndices.length) return -1

  // 多个同 code 候选时优先匹配同形态且归一化 URL 相同的条目。
  if (incomingUrl) {
    for (const index of sameCodeIndices) {
      const candidate = getItem(entries[index])
      if (resolveMenuComparableUrl(candidate, useAppPrefix) === incomingUrl) {
        return index
      }
    }
  }

  for (const index of sameCodeIndices) {
    const candidate = getItem(entries[index])
    const candidateIsLeaf = !candidate.children?.length
    if (!incomingIsLeaf || !candidateIsLeaf) {
      return index
    }
    const candidateId = normalizeMenuId(candidate.id)
    // 双方均为叶子且均带不同的非空 id：前面未命中相同 URL，故为不同路由或补丁缺 URL，禁止跨 id 覆盖。
    if (incomingId && candidateId && incomingId !== candidateId) {
      continue
    }
    return index
  }

  return -1
}
