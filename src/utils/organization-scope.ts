type ScopeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const STORAGE_PREFIX = 'jetlinks-web:organization-scope:'

export const normalizeOrganizationId = (value?: string) => value?.trim().replace(/^(org:)+/, '').trim() || undefined

const storageKey = (pathname: string, applicationId?: string) =>
  `${STORAGE_PREFIX}${JSON.stringify([pathname, applicationId])}`

export const clearOrganizationScopes = (
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'> = window.sessionStorage,
) => {
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index)
    if (key?.startsWith(STORAGE_PREFIX)) storage.removeItem(key)
  }
}

export const getOrganizationScope = (
  applicationId?: string,
  storage: ScopeStorage = globalThis.window?.sessionStorage,
  pathname = globalThis.window?.location.pathname,
) => normalizeOrganizationId(storage?.getItem(storageKey(pathname, applicationId)) ?? undefined)

export const setOrganizationScope = (
  organizationId?: string,
  applicationId?: string,
  storage: ScopeStorage = window.sessionStorage,
  pathname = window.location.pathname,
) => {
  const key = storageKey(pathname, applicationId)
  const id = normalizeOrganizationId(organizationId)
  if (id) storage.setItem(key, id)
  else storage.removeItem(key)
}
