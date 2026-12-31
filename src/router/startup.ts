import type { Router } from 'vue-router'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'
import { getAllNotice } from '@jetlinks-web-core/api/account/center'
import { getNoticeDataSource } from '@jetlinks-web-core/layout/components/noticeListHandler'
import {
  getNoticeList_api,
  save_api,
  SYSTEM_BULLETIN_PROVIDER,
  type SubscriptionState,
} from '@jetlinks-web-core/api/account/notificationSubscription'
import {
  useAIStore,
  useApplication,
  useAuthStore,
  useBusinessApplicationStore,
  useMenuStore,
  useSystemStore,
  useUserStore,
} from '@jetlinks-web-core/store'
import { isBusinessApplicationRuntime } from '@jetlinks-web-core/utils/business-application-runtime'
import {
  clearLoginTargetBaseline,
  resolveSessionTargetBaseline,
} from '@jetlinks-web-core/utils/application-access'
import { getApplicationRuntimeEntry, isModuleApplicationRuntime } from '@jetlinks-web-core/utils/project-runtime'
import { ApplicationEntryUnavailableError } from '@jetlinks-web-core/utils/application-scope'
import { isSubApp, OpenMicroApp } from '@jetlinks-web-core/utils/consts'
import { clearSameAccountReloginTokens } from './login-transition'
import { enterDefaultApplication, initializeBusinessApplicationEntry } from './default-entry'

type StateField = SubscriptionState | { value?: SubscriptionState }
interface BulletinTopic {
  id: string
  name: string
  provider: string
  state?: StateField
  channels?: Array<{ id: string; channelProvider: string; state?: StateField }>
}
interface BulletinSubscription {
  id: string
  topicProvider: string
  providerId?: string
  subscribeName?: string
  state?: StateField
  locale?: string
  notifyChannels?: string[]
}

const insideMail = 'inside-mail'
const stateOf = (state?: StateField) => typeof state === 'string' ? state : state?.value

let menuRouteTask: {
  scopeKey: string
  token: string | undefined
  promise: Promise<boolean>
} | undefined
let bulletinSubscriptionCheck: { token: string; userId: string; controller: AbortController } | undefined

/** 合并同一会话的路由检查，会话变化或请求失败后允许重新确认。 */
export const ensureSystemBulletinSubscription = (token: string) => {
  const user = useUserStore()
  const userId = user.userInfo.id
  if (!token || getToken() !== token || !userId) return
  if (bulletinSubscriptionCheck?.token === token && bulletinSubscriptionCheck.userId === userId) return

  const bulletin = getNoticeDataSource([SYSTEM_BULLETIN_PROVIDER])
  if (!bulletin) return
  bulletinSubscriptionCheck?.controller.abort()
  const check = { token, userId, controller: new AbortController() }
  bulletinSubscriptionCheck = check
  const isCurrent = () => bulletinSubscriptionCheck === check && getToken() === token && user.userInfo.id === userId
  const options = { hiddenError: true, signal: check.controller.signal }
  const locale = useSystemStore().language

  return (async () => {
    // 与公告收件箱共用部署能力判断，未启用公告时不读取通知渠道。
    if (bulletin.isSupported && !await bulletin.isSupported()) {
      if (isCurrent()) bulletinSubscriptionCheck = undefined
      return
    }
    if (!isCurrent()) return
    const catalogue = await getAllNotice(options)
    if (!isCurrent()) return
    if (!catalogue.success || !Array.isArray(catalogue.result)) throw new Error('Notification catalogue unavailable')
    const topics: BulletinTopic[] = catalogue.result
    const topic = topics.find(item =>
      item.provider === SYSTEM_BULLETIN_PROVIDER && item.id && stateOf(item.state) !== 'disabled')
    const channel = topic?.channels?.find(item =>
      item.channelProvider === insideMail && item.id && stateOf(item.state) !== 'disabled')
    if (!topic || !channel) return

    const response = await getNoticeList_api({
      paging: false,
      terms: [{ column: 'topicProvider', termType: 'eq', value: SYSTEM_BULLETIN_PROVIDER }],
    }, options)
    if (!isCurrent()) return
    const records = Array.isArray(response.result) ? response.result : response.result?.data
    if (!response.success || !Array.isArray(records)) throw new Error('Bulletin subscription unavailable')
    const subscriptions: BulletinSubscription[] = records
    const previous = subscriptions.find(item => item.topicProvider === SYSTEM_BULLETIN_PROVIDER)
    const channels = previous?.notifyChannels ?? []
    if (!Array.isArray(channels)) throw new Error('Invalid bulletin subscription channels')
    if (channels.includes(channel.id) || channels.includes(insideMail)) return

    // 只补站内信，保留原订阅的其他渠道和启停状态。
    const saved = await save_api({
      ...previous,
      topicProvider: SYSTEM_BULLETIN_PROVIDER,
      providerId: previous?.providerId || topic.id,
      subscribeName: previous?.subscribeName || topic.name,
      state: stateOf(previous?.state) ?? 'enabled',
      locale: previous?.locale || locale,
      notifyChannels: [...channels, channel.id],
    }, options)
    if (!saved.success) throw new Error('Bulletin subscription update failed')
  })().catch(() => {
    if (!isCurrent()) return
    bulletinSubscriptionCheck = undefined
    console.warn('[Router] 系统公告站内信默认绑定失败')
  })
}

export const bootstrapSession = async (resolveDefaultEntry = true, resolvePlatformIdentity = false) => {
  const initialToken = getToken() || undefined
  const initialTargetTokens = typeof resolveSessionTargetBaseline === 'function'
    ? resolveSessionTargetBaseline(initialToken)
    : undefined
  const isSessionCurrent = () => (getToken() || undefined) === initialToken
  const userStore = useUserStore()
  const systemStore = useSystemStore()
  const applicationStore = useApplication()

  if (isBusinessApplicationRuntime() && !isModuleApplicationRuntime()) initializeBusinessApplicationEntry()

  if (!Object.keys(userStore.userInfo).length || (resolvePlatformIdentity && !userStore.isCurrentSession())) {
    await userStore.getUserInfo()
    if (!isSessionCurrent()) return false
  }
  if (resolvePlatformIdentity) {
    await userStore.resolvePlatformAdmin()
    if (!isSessionCurrent()) return false
  }

  if (resolveDefaultEntry && await enterDefaultApplication({ isCurrent: isSessionCurrent, initialTargetTokens })) return true
  if (!isSessionCurrent()) return false

  const userKey = userStore.userInfo.id || userStore.userInfo.username

  if (!systemStore.isSessionInitializedFor(userKey)) {
    try {
      await systemStore.queryVersion()
      if (!isSessionCurrent()) return false
      await systemStore.getShowThreshold()
      if (!isSessionCurrent()) return false
      await systemStore.queryInfo()
      if (!isSessionCurrent()) return false
      await systemStore.setMircoData()
      if (!isSessionCurrent()) return false
      systemStore.markSessionInitialized(userKey)
    } catch (error) {
      // 辅助系统配置失败不应阻断应用菜单加载；401 仍由外层会话失效逻辑处理。
      console.error('[Router] 初始化系统配置失败:', error)
    }
  }

  if (!isSubApp && !applicationStore.appList.length && OpenMicroApp) {
    if (!isSessionCurrent()) return false
    // 非关键 UI 模块发现失败由 store 记录，仍继续初始化业务应用上下文。
    await applicationStore.queryApplication().catch(() => undefined)
  }

  return false
}

export const addFallbackRoute = (router: Router) => {
  if (router.hasRoute('error')) {
    return
  }

  router.addRoute({
    path: '/:pathMatch(.*)*',
    name: 'error',
    component: () => import('@jetlinks-web-core/views/Error/404.vue'),
    meta: {
      title: '404',
    },
  })
}

export const ensureMenuRoutes = async (
  router: Router,
  shouldSkipMenuFetch: boolean,
): Promise<boolean> => {
  const menuStore = useMenuStore()

  if (shouldSkipMenuFetch || menuStore.initialized) {
    return false
  }

  const entry = getApplicationRuntimeEntry()
  const scopeKey = entry.type === 'application' ? `${entry.kind}:${entry.applicationId}` : 'project'
  const activeToken = getToken() || undefined

  if (menuRouteTask && menuRouteTask.scopeKey === scopeKey && menuRouteTask.token === activeToken) {
    return menuRouteTask.promise
  }

  let task!: NonNullable<typeof menuRouteTask>
  const isTaskCurrent = () => {
    if (menuRouteTask !== task) return false
    const latestEntry = getApplicationRuntimeEntry()
    const latestScopeKey = latestEntry.type === 'application' ? `${latestEntry.kind}:${latestEntry.applicationId}` : 'project'
    return latestScopeKey === task.scopeKey && (getToken() || undefined) === task.token
  }
  task = {
    scopeKey,
    token: activeToken,
    promise: (async () => {
      const businessApplicationStore = useBusinessApplicationStore()
      if (
        entry.type === 'application'
        && entry.kind !== 'module'
        && businessApplicationStore.menuApplicationId !== entry.applicationId
      ) {
        throw new ApplicationEntryUnavailableError()
      }

      // 权限由当前入口的服务端菜单决定；模块应用通过 appId 过滤菜单，不附带旧 business_application 头。
      await menuStore.queryMenus(
        entry.type === 'application'
          ? (entry.kind === 'module' ? { moduleAppId: entry.applicationId } : entry.applicationId)
          : false,
      )
      // 同文档切换到新应用或会话变化时，旧菜单任务不能继续注册回退路由或干扰新任务。
      if (!isTaskCurrent()) {
        return false
      }

      if (menuStore.initialized) {
        addFallbackRoute(router)
      }

      // 即使没有业务菜单也已注册根入口，需重新匹配到本次选择的首页。
      return menuStore.initialized
    })(),
  }
  menuRouteTask = task

  try {
    return await task.promise
  } catch (error) {
    // 同文档切换应用或会话变更后，已被取代的旧入口菜单失败不得再向上传播并把新应用导向 403。
    if (!isTaskCurrent()) {
      return false
    }
    throw error
  } finally {
    if (menuRouteTask === task) menuRouteTask = undefined
  }
}

export const resetRouteStartupState = () => {
  menuRouteTask = undefined
  bulletinSubscriptionCheck?.controller.abort()
  bulletinSubscriptionCheck = undefined
}

export const resetSessionStores = () => {
  // 退出或换账号后必须清空会话级缓存，否则 bootstrapSession 会误判用户态已加载。
  resetRouteStartupState()
  clearSameAccountReloginTokens()
  clearLoginTargetBaseline()
  useSystemStore().resetSessionInitialization()
  useUserStore().init()
  useMenuStore().init()
  useAuthStore().init()
  useAIStore().init()
  useApplication().init()
  useBusinessApplicationStore().init()
}
