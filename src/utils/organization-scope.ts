type ScopeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type ClearableStorage = Pick<Storage, 'length' | 'key' | 'removeItem'>
const STORAGE_PREFIX = 'jetlinks-web:organization-scope:'
const fallbackScopes = new Map<string, string>()

export const normalizeOrganizationId = (value?: string) => value?.trim().replace(/^(org:)+/, '').trim() || undefined

const storageKey = (pathname: string, applicationId?: string) =>
  `${STORAGE_PREFIX}${JSON.stringify([pathname, applicationId])}`

const defaultStorage = (): Storage | undefined => {
  try {
    return globalThis.window?.sessionStorage
  } catch {
    return undefined
  }
}

const defaultPathname = (): string => {
  try {
    return globalThis.window?.location?.pathname ?? ''
  } catch {
    return ''
  }
}

export function clearOrganizationScopes(storage?: ClearableStorage) {
  const useDefault = arguments.length === 0
  if (useDefault) fallbackScopes.clear()
  const target = useDefault ? defaultStorage() : storage
  if (!target) return
  try {
    for (let index = target.length - 1; index >= 0; index--) {
      const key = target.key(index)
      if (key?.startsWith(STORAGE_PREFIX)) target.removeItem(key)
    }
  } catch { /* 存储受限时按空会话降级，避免阻断登出与初始化。 */ }
}

export function getOrganizationScope(
  applicationId?: string,
  storage?: ScopeStorage,
  pathname?: string,
) {
  const useDefault = arguments.length < 2
  const key = storageKey(pathname ?? defaultPathname(), applicationId)
  const target = useDefault ? defaultStorage() : storage
  if (!target) return useDefault ? fallbackScopes.get(key) : undefined
  try {
    return normalizeOrganizationId(target.getItem(key) ?? undefined) ?? (useDefault ? fallbackScopes.get(key) : undefined)
  } catch {
    return useDefault ? fallbackScopes.get(key) : undefined
  }
}

export function setOrganizationScope(
  organizationId?: string,
  applicationId?: string,
  storage?: ScopeStorage,
  pathname?: string,
) {
  const useDefault = arguments.length < 3
  const key = storageKey(pathname ?? defaultPathname(), applicationId)
  const id = normalizeOrganizationId(organizationId)
  const target = useDefault ? defaultStorage() : storage
  if (!target) {
    if (!useDefault) return
    if (id) fallbackScopes.set(key, id)
    else fallbackScopes.delete(key)
    return
  }
  try {
    if (id) target.setItem(key, id)
    else target.removeItem(key)
    if (useDefault) fallbackScopes.delete(key)
  } catch {
    if (!useDefault) return
    if (id) fallbackScopes.set(key, id)
    else fallbackScopes.delete(key)
  }
}
