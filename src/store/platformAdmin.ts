import type { AuthorizationDimension } from '@jetlinks-web-core/api/auth'

export type RegistrationSource = string | { value?: string; id?: string; text?: string }

export const isSelfRegistered = (register?: RegistrationSource): boolean => {
  const source = typeof register === 'string' ? register : register?.value ?? register?.id
  return typeof source === 'string' && source.trim().toLowerCase() === 'myself'
}

export const platformAdminFromDimensions = (dimensions?: AuthorizationDimension[]): boolean | undefined => {
  if (!Array.isArray(dimensions)) return undefined
  let malformed = false
  for (const dimension of dimensions) {
    const type = typeof dimension?.type === 'string' ? dimension.type : dimension?.type?.id
    if (typeof type !== 'string' || !type.trim()) malformed = true
    if (type === 'tenant' && dimension.options?.ignore !== true) return false
  }
  return malformed ? undefined : true
}
