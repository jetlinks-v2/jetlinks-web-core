import { bindMyBusinessApplication, getBusinessApplicationEntry, getMyBusinessApplications } from '../api/application'
import { prepareApplicationAccess } from '@jetlinks-web-core/utils/application-access'
import { getApplicationAccessContext } from '@jetlinks-web-core/utils/request-context'

/** 在项目站点执行成员准入，避免控制台跨源请求内网运行时。 */
export const resolveApplicationEntry = async (target: unknown, isCurrent = () => true): Promise<string | undefined> => {
  if (typeof target !== 'string' || !target.trim()) throw new Error('applicationEntry.invalidTarget')
  const applicationId = target.trim()
  if (!isCurrent()) return
  const membership = await getMyBusinessApplications()
  if (!isCurrent()) return
  if (!membership.success || !Array.isArray(membership.result)) throw new Error('applicationEntry.failed')
  if (!membership.result.some(application => application.id === applicationId)) {
    const binding = await bindMyBusinessApplication(applicationId)
    if (!isCurrent()) return
    if (!binding.success) throw new Error('applicationEntry.failed')
  }
  const response = await getBusinessApplicationEntry(applicationId)
  if (!isCurrent()) return
  if (!response.success || !response.result) throw new Error('applicationEntry.failed')
  const destination = response.result
  if (destination.provider === 'official') {
    const prepared = prepareApplicationAccess({
      applicationId,
      applicationName: destination.name,
      domain: destination.customDomain,
      accessContext: getApplicationAccessContext(),
    })
    if (!prepared.success) throw new Error('applicationEntry.invalidTarget')
    return prepared.url
  }
  if (destination.provider !== 'third-party') throw new Error('applicationEntry.unavailable')
  let url: URL
  try {
    url = new URL(destination.location)
  } catch {
    throw new Error('applicationEntry.invalidTarget')
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('applicationEntry.invalidTarget')
  // 第三方目标仅接收后端生成的授权码地址，不拼接项目 Token 或 bootstrap。
  return url.href
}
