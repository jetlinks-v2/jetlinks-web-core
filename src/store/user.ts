import { defineStore } from 'pinia'
import { getMe_api } from '@jetlinks-web-core/api/auth'
import { detail } from '@jetlinks-web-core/api/system/user'
import { isCloudTenantRuntime } from '@jetlinks-web-core/utils/project-runtime'
import { tabList } from "@jetlinks-web-core/views/account/center/data";
import { getToken, LocalStore } from '@jetlinks-web/utils'
import { computed, onScopeDispose, ref } from 'vue'
import { pick } from 'lodash-es'
import { useOrganizationScopeStore } from './organizationScope'
import { isSelfRegistered, platformAdminFromDimensions, type RegistrationSource } from './platformAdmin'

interface UserOrganization {
  id: string
  name: string
  fullName?: string
}

export interface UserInfo {
  id: string;
  username: string;
  avatar?: string;
  type: {
    name: string;
    id: string;
  };
  status: number;
  loggedIn: boolean;
  lastRequestTime: number;
  name: string;
  createTime: number;
  roleList: unknown[];
  orgList: UserOrganization[];
  parentOrgList: unknown[];
  childrenOrgList: unknown[];
  positions: unknown[];
  parentPositions: unknown[];
  tenantDisabled: boolean;
  modifyTime: number;
  gender: {
    text: string;
    value: string;
  };
  register?: RegistrationSource;
  loginInfo: {
    loginTime?: number;
    loginIp?: string;
    loginIpRegion?: string;
  };
}

export const useUserStore = defineStore('user', () => {
  let sessionVersion = 0
  let sessionToken = getToken()
  const isCurrentSession = () => sessionToken === getToken()
  if (typeof window !== 'undefined') {
    const synchronizeSession = () => {
      // 仅当前标签页已持有有效会话时才响应跨标签页凭证变更；未登录页（如退出页/注册页/SSO 等待页）不因其他标签页登录而重载，避免误清新 token。
      if (sessionToken && !isCurrentSession()) window.location.reload()
    }
    window.addEventListener('storage', synchronizeSession)
    onScopeDispose(() => window.removeEventListener('storage', synchronizeSession))
  }
  const userInfo = ref<Partial<UserInfo>>({})
  // 仅内置 admin 账号；isAdmin 还包含项目管理员和项目所有者。
  const isSuperAdmin = ref(false)
  const isAdmin = ref(false)
  const isPlatformAdmin = ref(false)
  const organizationScope = useOrganizationScopeStore()
  const availableOrganizations = computed(() => {
    if (isCloudTenantRuntime() || isSuperAdmin.value || isPlatformAdmin.value) return []
    if (!Array.isArray(userInfo.value.orgList)) return []
    const organizations = new Map<string, UserOrganization>()
    for (const item of userInfo.value.orgList) {
      if (typeof item?.id !== 'string' || typeof item.name !== 'string') continue
      const id = item.id.trim()
      const name = item.name.trim()
      const fullName = typeof item.fullName === 'string' ? item.fullName.trim() : undefined
      if (id && name) organizations.set(id, { id, name, fullName })
    }
    return [...organizations.values()]
  })
  const syncOrganizations = () => {
    organizationScope.syncAvailableOrganizations(availableOrganizations.value.map(item => item.id))
  }
  let platformAdminQuery: Promise<boolean> | undefined
  const clearPlatformAdmin = () => {
    platformAdminQuery = undefined
    isPlatformAdmin.value = false
  }
  const isApplicationUser = ref(false)
  const isSubAccount = computed(() => userInfo.value?.type?.id === 'subAccount')
  const accountTypeName = computed(() => isSubAccount.value ? '子账号' : '主账号')
  const tabKey = ref(tabList?.[0]?.key || 'HomeView') // 个人中心的tabKey,
  const other = {
    tabKey: '' // 站内信的tabkey
  }
  const messageInfo = ref<Record<string, any>>({})
  const alarmUpdateCount = ref(0)
  const unreadNoticeCount = ref(0)
  /**
   * 设置用户信息
   * @param data
   */
  const setUserInfo = (data: Partial<UserInfo>) => {
    const token = getToken()
    if (!data.id || token !== sessionToken || data.id !== userInfo.value.id
      || data.username !== userInfo.value.username || isSelfRegistered(data.register)) {
      clearPlatformAdmin()
    }
    sessionToken = token
    userInfo.value = data
    isSuperAdmin.value = data.username === 'admin'
    if (isSuperAdmin.value || (data.id && Array.isArray(data.orgList))) syncOrganizations()
  }

  /** 仅在当前会话仍然一致时局部更新展示资料，绝不把旧账号资料重新绑定到其他标签页的新凭证。 */
  const patchUserInfo = (patch: Partial<UserInfo>) => {
    if (!isCurrentSession()) return false
    const next = { ...userInfo.value, ...patch }
    if (next.id !== userInfo.value.id || next.username !== userInfo.value.username || isSelfRegistered(next.register)) {
      clearPlatformAdmin()
    }
    userInfo.value = next
    isSuperAdmin.value = next.username === 'admin'
    if (isSuperAdmin.value || (next.id && Array.isArray(next.orgList))) syncOrganizations()
    return true
  }

  const resolvePlatformAdmin = (): Promise<boolean> => {
    const token = getToken()
    const userId = userInfo.value.id
    if (!token || token !== sessionToken || !userId || isSelfRegistered(userInfo.value.register)) {
      clearPlatformAdmin()
      return Promise.resolve(false)
    }
    if (platformAdminQuery) return platformAdminQuery

    isPlatformAdmin.value = false
    const options = { applicationScope: false, orgScope: false, hiddenError: true } as const
    const pending: Promise<boolean> = getMe_api(options)
      .catch(() => undefined)
      .then(response => {
        if (platformAdminQuery !== pending || token !== getToken()) return false
        if (response?.result?.user?.id && response.result.user.id !== userId) {
          platformAdminQuery = undefined
          return false
        }
        const result = response?.success ? platformAdminFromDimensions(response.result?.dimensions) : undefined
        if (result === undefined) platformAdminQuery = undefined
        isPlatformAdmin.value = result ?? isSuperAdmin.value
        if (isPlatformAdmin.value) syncOrganizations()
        return isPlatformAdmin.value
      })
    platformAdminQuery = pending
    return pending
  }

  /**
   * 获取用户信息
   */
  const getUserInfo = async () => {
    const token = getToken()
    if (token !== sessionToken) clearPlatformAdmin()
    const version = sessionVersion
    const resp = await detail()
    if (token !== getToken() || version !== sessionVersion) return
    if (resp.success) {
      const userInfo = pick(resp.result, ['id', 'username', 'name', 'avatar'])
      setUserInfo(resp.result)
      isAdmin.value = isSuperAdmin.value || ['projectManager', 'projectOwner'].includes(resp.result?.type?.id)
      isApplicationUser.value = resp.result.type?.id === 'application'
      LocalStore.set('userId', resp.result?.id)
      LocalStore.set('user_info', userInfo)
    }
  }
  const updateAlarm = () => {
    alarmUpdateCount.value += 1
  }

  const init = () => {
    sessionVersion++
    organizationScope.reset()
    setUserInfo({})
    isAdmin.value = false
    isApplicationUser.value = false
    tabKey.value = tabList?.[0]?.key || 'HomeView'
    other.tabKey = ''
    messageInfo.value = {}
    alarmUpdateCount.value = 0
    unreadNoticeCount.value = 0
    LocalStore.remove('userId')
    LocalStore.remove('user_info')
  }

  const syncSessionToken = () => {
    sessionToken = getToken()
  }

  return {
    tabKey,
    other,
    messageInfo,
    userInfo,
    availableOrganizations,
    alarmUpdateCount,
    unreadNoticeCount,
    isSuperAdmin,
    isAdmin,
    isPlatformAdmin,
    isCurrentSession,
    syncSessionToken,
    resolvePlatformAdmin,
    isApplicationUser,
    isSubAccount,
    accountTypeName,
    getUserInfo,
    setUserInfo,
    patchUserInfo,
    updateAlarm,
    init
  }
})
