/** 让平台发起的应用 SSO 走无 Cookie 承接页。 */
export function getApplicationSsoLoginUrl(baseApi: string, appId: string, parameters: Record<string, string> = {}) {
  const query = new URLSearchParams(parameters)
  query.set('browserHandoff', 'true')
  return `${baseApi.replace(/\/$/, '')}/application/sso/${encodeURIComponent(appId)}/login?${query}`
}
