import type { RouteLocationNormalized } from 'vue-router'

export const platformEntryRedirect = (
  to: Pick<RouteLocationNormalized, 'path' | 'matched'>,
  isPlatformAdmin: boolean,
) => {
  if (!isPlatformAdmin) return /^\/admin(?:\/|$)/i.test(to.path) ? '/404' : undefined
  if (to.path === '/' || /^\/console(?:\/|$)/i.test(to.path)
    || to.matched.some(record => record.name === 'saas-console')) return '/admin'
}
