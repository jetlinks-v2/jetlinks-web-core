import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { useRoute, useRouter } from 'vue-router'
import { useRouterParams } from '@jetlinks-web/hooks'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore, type UserInfo } from '@jetlinks-web-core/store/user'
import { queryModal } from '@jetlinks-web-core/api/login'
import { getMe_api, type CurrentAuthorization } from '@jetlinks-web-core/api/auth'
import { getIdentityProviders_api, getSelfIdentities_api, getSsoBinds_api } from '@jetlinks-web-core/api/account/center'
import i18n from '@jetlinks-web-core/locales'
import { dimensionNames } from '@jetlinks-web-core/utils/user-dimensions'
import { isNoCommunity } from '@jetlinks-web-core/utils'
import { tabList } from './data'
import { maskContactValue } from './contactPresentation'
import { useOptionalProjectSecondaryMenu } from '@jetlinks-web-core/layout/hooks/useProjectSecondaryMenu'
import type { AccountCardProfile, AccountEditTarget, CenterContentKey, ContactVerificationState } from './types'

interface IdentityItem {
  provider: string
  identity: string
  isPrimary?: boolean
}

interface ThirdAccount {
  id: string
  name: string
  bound: boolean
  features?: string[]
  provider?: string
}

type CenterUserInfo = Partial<UserInfo> & {
  avatar?: string
  telephone?: string
  email?: string
}

export interface AccountCenterTab {
  key: string
  label: string
}

/** 内置入口使用稳定 key，安全设置与第三方登录的旧链接统一回到基本信息。 */
const isBuiltInContentKey = (key: unknown): key is CenterContentKey =>
  key === 'BasicInfo' || key === 'StationMessage' || key === 'Subscribe' || key === 'PersonalToken'

/** 展示值统一脱敏；缺失联系方式沿用未绑定占位。 */
const maskIdentity = (value: string | undefined, provider: 'mobile' | 'email'): string => {
  return maskContactValue(value, provider) || i18n.global.t('AccountInfo.unbound')
}

/** Core 个人中心的数据加载、弹窗及通知/历史页签联动；不依赖项目覆盖模块。 */
export const useCenter = (extensionTab: () => AccountCenterTab | undefined = () => undefined) => {
  const user = useUserStore()
  const menu = useMenuStore()
  const routerParams = useRouterParams()
  const route = useRoute()
  const router = useRouter()
  const centerRoute = route.name
  const initialTab = route.query.tab || routerParams.params.value?.tabKey || user.tabKey
  // 旧链接、缓存页签和框架导航共用同一入口规则，避免隐藏令牌页签后仍挂载其内容。
  const isContentKey = (key: unknown): key is string => {
    if (key === 'PersonalToken' && menu.isTenantWorkspace) return false
    return isBuiltInContentKey(key) || (typeof key === 'string' && extensionTab()?.key === key)
  }
  const activeKey = ref('BasicInfo')
  const contactTarget = ref<AccountEditTarget>('email-section')
  // 只在当前页面内保留已验证但资料未保存的新值，关闭重开弹窗也能补存；不写入浏览器存储。
  const pendingContactConfirmations = ref<Partial<Record<AccountEditTarget, string>>>({})
  const confirmedContactValue = computed({
    get: () => pendingContactConfirmations.value[contactTarget.value] || '',
    set: (value: string) => { pendingContactConfirmations.value[contactTarget.value] = value },
  })
  const accountInfoVisible = ref(false)
  const homeViewVisible = ref(false)
  const editPasswordVisible = ref(false)
  const loading = ref(false)
  const loadError = ref(false)
  const identities = ref<IdentityItem[]>([])
  const editableProviders = ref<string[]>([])
  const identityLoadState = ref<'loading' | 'ready' | 'failed'>('loading')
  const contactVerificationState = computed<ContactVerificationState>(() => {
    if (identityLoadState.value !== 'ready') return identityLoadState.value
    const provider = contactTarget.value === 'phone-section' ? 'mobile' : 'email'
    return editableProviders.value.includes(provider) ? 'ready' : 'unavailable'
  })
  const thirdAccounts = ref<ThirdAccount[]>([])
  const authorization = ref<CurrentAuthorization>()
  let loadVersion = 0

  /** 仅补充当前账号已有角色的应用名称，避免个人中心依赖角色/应用管理查询权限。 */
  const roleApplicationNames = computed(() => {
    const prefixes = new Map<string, string>()
    if (!user.userInfo.id || authorization.value?.user?.id !== user.userInfo.id) return prefixes
    const dimensions = authorization.value.dimensions
    const typeOf = (dimension: CurrentAuthorization['dimensions'][number]) =>
      typeof dimension.type === 'string' ? dimension.type : dimension.type.id
    const applications = new Map(dimensions.flatMap(dimension => (
      typeOf(dimension) === 'business_application' && dimension.id && dimension.name?.trim()
        ? [[dimension.id, dimension.name.trim()] as const] : []
    )))
    dimensions.forEach(dimension => {
      if (typeOf(dimension) !== 'role' || !dimension.id) return
      const applicationName = applications.get(dimension.options?.applicationId || '')
      if (applicationName) prefixes.set(dimension.id, applicationName)
    })
    return prefixes
  })

  const segments = computed(() => {
    const tab = extensionTab()
    return [
      { label: i18n.global.t('PersonalCenter.basic'), value: 'BasicInfo', icon: 'icon-yuandian', group: 'account' },
      ...(menu.isTenantWorkspace ? [] : [{ label: i18n.global.t('center.data.756829-4'), value: 'PersonalToken', icon: 'icon-yuandian', group: 'account' }]),
      ...(tab ? [{ label: tab.label, value: tab.key, icon: 'icon-yuandian', group: 'account' }] : []),
      { label: i18n.global.t('AccountCenter.messageCenter'), value: 'StationMessage', icon: 'icon-yuandian', group: 'messages' },
      { label: i18n.global.t('PersonalCenter.notifications'), value: 'Subscribe', icon: 'icon-yuandian', group: 'messages' },
    ]
  })
  const navigationGroups = computed(() => [
    { key: 'account', icon: 'UserOutlined', label: i18n.global.t('components.LayoutSidebarUser.accountCenter'), items: segments.value.filter(item => item.group === 'account') },
    { key: 'messages', icon: 'MessageOutlined', label: i18n.global.t('PersonalCenter.messagesGroup'), items: segments.value.filter(item => item.group === 'messages') },
  ])
  const activeGroupTitle = computed(() => navigationGroups.value.find(group => group.items.some(item => item.value === activeKey.value))?.label)
  const activeTitle = computed(() => segments.value.find(item => item.value === activeKey.value)?.label)
  const frameworkItems = computed(() => navigationGroups.value.map(group => ({
    key: group.key, label: group.label, icon: group.icon,
    children: group.items.map(item => ({ key: item.value, label: item.label, icon: item.icon })),
  })))
  // 个人中心仅注册菜单；布局与选中样式交给已有框架，分组为显式启用。
  const frameworkNavigation = useOptionalProjectSecondaryMenu({
    items: frameworkItems, grouped: true,
    defaultActiveKey: isContentKey(initialTab) ? initialTab : 'BasicInfo',
    queryKey: 'tab',
  })
  const hasFrameworkNavigation = !!frameworkNavigation


  const profile = computed<AccountCardProfile>(() => {
    const info: CenterUserInfo = user.userInfo
    const roles = dimensionNames(info.roleList, roleApplicationNames.value)
    const organizations = dimensionNames(info.orgList)
    const getIdentity = (provider: string) => {
      const list = identities.value.filter(item => item.provider === provider)
      // 多个验证身份并存时，优先展示与当前资料联系方式对应的已验证值。
      const contact = provider === 'mobile' ? info.telephone : info.email
      return (list.find(item => item.identity === contact) || list.find(item => item.isPrimary) || list[0])?.identity
    }
    return {
      id: info.id,
      name: info.name || info.username || i18n.global.t('comm.table.empty'),
      username: info.username || i18n.global.t('comm.table.empty'),
      avatar: info.avatar,
      canEdit: isNoCommunity,
      passwordByIdentity: menu.isTenantWorkspace,
      canConfigureHome: !user.isApplicationUser,
      items: [
        { key: 'id', label: i18n.global.t('PersonalCenter.accountIdLabel'), value: info.id || i18n.global.t('comm.table.empty') },
        { key: 'username', label: i18n.global.t('PersonalCenter.account'), value: info.username || i18n.global.t('comm.table.empty') },
        { key: 'roles', label: i18n.global.t('AccountInfo.roles'), value: roles.join('、') || i18n.global.t('PersonalCenter.unassignedRole'), tags: roles, unassigned: !roles.length },
        { key: 'orgs', label: i18n.global.t('AccountInfo.orgs'), value: organizations.join('、') || i18n.global.t('PersonalCenter.unassignedOrganization'), tags: organizations, unassigned: !organizations.length },
        { key: 'mobile', label: i18n.global.t('AccountInfo.basicPhone'), value: maskIdentity(getIdentity('mobile') || info.telephone, 'mobile'), editTarget: isNoCommunity ? 'phone-section' : undefined },
        { key: 'email', label: i18n.global.t('AccountInfo.basicEmail'), value: maskIdentity(getIdentity('email') || info.email, 'email'), editTarget: isNoCommunity ? 'email-section' : undefined },
        ...(info.createTime && dayjs(info.createTime).isValid() ? [{ key: 'createTime', label: i18n.global.t('PersonalCenter.createdAt'), value: dayjs(info.createTime).format('YYYY-MM-DD HH:mm:ss') }] : []),
      ],
      contacts: {
        // 登录身份与通知资料可能不同；只在两者不同时补充真实的通知接收地址。
        mobile: {
          value: getIdentity('mobile') || info.telephone ? maskIdentity(getIdentity('mobile') || info.telephone, 'mobile') : '',
          verified: !!getIdentity('mobile'),
          notificationValue: info.telephone ? maskIdentity(info.telephone, 'mobile') : '',
          notificationSeparate: !!getIdentity('mobile') && getIdentity('mobile') !== info.telephone,
        },
        email: {
          value: maskContactValue(getIdentity('email') || info.email, 'email'), verified: !!getIdentity('email'),
          notificationValue: maskContactValue(info.email, 'email'),
          notificationSeparate: !!getIdentity('email') && getIdentity('email') !== info.email,
        },
      },
      thirdAccounts: thirdAccounts.value.map(item => ({
        key: item.id,
        label: item.name,
        value: i18n.global.t(item.bound ? 'BindThirdAccount.index.483756-0' : 'BindThirdAccount.index.483756-1'),
      })),
    }
  })

  /** 查询前保留现有 authService:identity 能力判断，兼容没有身份服务的 core 宿主。 */
  const loadIdentities = async (): Promise<{ identities: IdentityItem[]; providers: string[] }> => {
    const unsupported = { identities: [], providers: [] }
    if (!isNoCommunity) return unsupported
    const response: unknown = await queryModal('authService:identity')
    const supported = response === true || (
      !!response && typeof response === 'object' && 'result' in response && response.result === true
    )
    if (!supported) {
      if (response === false || (!!response && typeof response === 'object' && 'result' in response && response.result === false)) return unsupported
      throw new Error('Identity capability query failed')
    }
    const [result, providers] = await Promise.all([getSelfIdentities_api(), getIdentityProviders_api()])
    if (result.success === false || providers.success === false || !Array.isArray(result.result) || !Array.isArray(providers.result)) {
      throw new Error('Identity configuration query failed')
    }
    const providerItems: { id: string }[] = providers.result
    return { identities: result.result, providers: providerItems.map(item => item.id) }
  }

  /** 保留接口返回的应用及绑定状态，基本信息只展示其中已绑定的账号。 */
  const loadThirdAccounts = async (): Promise<ThirdAccount[]> => {
    if (!isNoCommunity) return []
    const response: ThirdAccount[] | { success?: boolean; result?: ThirdAccount[] } = await getSsoBinds_api()
    const result = Array.isArray(response) ? response : response?.result
    if ((!Array.isArray(response) && response?.success === false) || !Array.isArray(result)) {
      throw new Error('SSO binding query failed')
    }
    return result
  }

  const loadAuthorization = async (): Promise<CurrentAuthorization> => {
    const options = { applicationScope: false, orgScope: false, hiddenError: true } as const
    const response = await getMe_api(options)
    if (response.success === false || !Array.isArray(response.result?.dimensions)) {
      throw new Error('Current authorization query failed')
    }
    return response.result
  }

  /** 独立加载账户各区块；部分请求失败时保留可用数据并提供重试，不阻塞消息区。 */
  const loadAccount = async () => {
    const version = ++loadVersion
    loading.value = true
    identityLoadState.value = 'loading'
    const results = await Promise.allSettled([user.getUserInfo(), loadIdentities(), loadThirdAccounts(), loadAuthorization()])
    if (version !== loadVersion) return
    const [, identityResult, thirdResult, authorizationResult] = results
    // 名称读取失败时回退资料原名；响应中的账号 ID 必须匹配，旧账号数据不能污染当前展示。
    authorization.value = authorizationResult.status === 'fulfilled' ? authorizationResult.value : undefined
    if (identityResult.status === 'fulfilled') {
      identities.value = identityResult.value.identities
      editableProviders.value = identityResult.value.providers
      identityLoadState.value = 'ready'
    } else {
      identityLoadState.value = 'failed'
    }
    if (thirdResult.status === 'fulfilled') thirdAccounts.value = thirdResult.value
    loadError.value = results.some(result => result.status === 'rejected')
    loading.value = false
  }

  /** 切换主功能时同步旧 Store 页签，通知入口继续使用原大写 key。 */
  const selectContent = (key: unknown) => {
    if (route.name !== centerRoute) return
    activeKey.value = isContentKey(key) ? key : 'BasicInfo'
    accountInfoVisible.value = false
    homeViewVisible.value = false
    if (isBuiltInContentKey(activeKey.value)) user.tabKey = activeKey.value
    if (route.query.tab !== activeKey.value) {
      void router.replace({ query: { ...route.query, tab: activeKey.value }, hash: route.hash })
    }
  }

  /** 兼容联系方式锚点，资料编辑和验证码绑定在独立弹窗内完成。 */
  const openAccountInfo = (target?: AccountEditTarget) => {
    if (!isNoCommunity) return
    selectContent('BasicInfo')
    if (!target) return
    contactTarget.value = target
    accountInfoVisible.value = true
  }

  /** 首页视图只对普通用户开放，应用用户沿用原限制。 */
  const openHomeView = () => {
    if (user.isApplicationUser) return
    accountInfoVisible.value = false
    homeViewVisible.value = true
  }

  /** 历史 HomeView 仍保留，BindThirdAccount 定位基本信息，无效 key 同样回落基本信息。 */
  const applyLegacyTab = (key: unknown) => {
    if (key === 'HomeView' && !user.isApplicationUser) openHomeView()
    else if (key === 'BindThirdAccount') selectContent('BasicInfo')
    else selectContent(key)
  }

  /** 编辑可能变更身份及第三方绑定，关闭后重新读取卡片数据。 */
  const closeAccountInfo = () => {
    accountInfoVisible.value = false
    if (route.query.anchor) {
      const { anchor, ...query } = route.query
      void router.replace({ query })
    }
    void loadAccount()
  }

  watch(() => user.userInfo?.id, () => { pendingContactConfirmations.value = {} })

  // 同步处理 Store 页签，避免排队的回声关闭随后打开的锚点弹窗；外部通知仍可关闭辅助视图。
  watch(() => user.tabKey, applyLegacyTab, { flush: 'sync' })
  watch(() => routerParams.params.value, params => {
    if (params?.tabKey) applyLegacyTab(params.tabKey)
  })
  watch(() => route.query.tab, key => {
    if (key && key !== activeKey.value) applyLegacyTab(key)
  })
  const openContactAnchor = (anchor: unknown) => {
    const tab = extensionTab()
    if (tab && route.query.tab === tab.key) return
    if (anchor === 'email-section' || anchor === 'phone-section') openAccountInfo(anchor)
  }
  watch(() => route.query.anchor, openContactAnchor, { immediate: true })

  // 仅在收到新通知上下文时切换，避免旧消息持续把手动选择的订阅/令牌页切回。
  watch([() => user.messageInfo, () => routerParams.params.value?.row], ([message, row]) => {
    if (message?.topicProvider || row?.topicProvider) selectContent('StationMessage')
  })
  watch(() => user.isApplicationUser, isApplication => {
    if (isApplication) homeViewVisible.value = false
  })

  onMounted(() => {
    const requestedKey = initialTab
    if (requestedKey) applyLegacyTab(requestedKey)
    else selectContent(isContentKey(user.tabKey) ? user.tabKey : 'BasicInfo')
    openContactAnchor(route.query.anchor)
    if (user.messageInfo?.topicProvider || routerParams.params.value?.row?.topicProvider) selectContent('StationMessage')
    void loadAccount()
  })
  onUnmounted(() => {
    // 使尚未返回的卡片请求失效；Store 清理与旧页面保持一致。
    loadVersion += 1
    user.tabKey = tabList[0]?.key || 'HomeView'
    user.other.tabKey = ''
  })

  return {
    activeKey, activeTitle, activeGroupTitle, segments, navigationGroups, frameworkItems, hasFrameworkNavigation, profile, loading, loadError, editableProviders, contactVerificationState, contactTarget, confirmedContactValue,
    accountInfoVisible, homeViewVisible, editPasswordVisible,
    selectContent, loadAccount, openAccountInfo, openHomeView, closeAccountInfo,
  }
}
