import { defineStore } from 'pinia'
import { detail } from '@jetlinks-web-core/api/system/user'
import { tabList } from "@jetlinks-web-core/views/account/center/data";
import { getToken, LocalStore } from '@jetlinks-web/utils'
import { onScopeDispose } from 'vue'
import { pick } from 'lodash-es'

export interface UserInfo {
  id: string;
  username: string;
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
  orgList: unknown[];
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
  register: {
    text: string;
    value: string;
  };
  loginInfo: {
    loginTime?: number;
    loginIp?: string;
    loginIpRegion?: string;
  };
}

export const useUserStore = defineStore('user', () => {
  let sessionVersion = 0
  let sessionToken = getToken()
  if (typeof window !== 'undefined') {
    const synchronizeSession = () => {
      if (sessionToken !== getToken()) window.location.reload()
    }
    window.addEventListener('storage', synchronizeSession)
    onScopeDispose(() => window.removeEventListener('storage', synchronizeSession))
  }
  const userInfo = ref<Partial<UserInfo>>({})
  // 仅内置 admin 账号；isAdmin 还包含项目管理员和项目所有者。
  const isSuperAdmin = ref(false)
  const isAdmin = ref(false)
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
    sessionToken = getToken()
    userInfo.value = data
    isSuperAdmin.value = data.username === 'admin'
  }

  /**
   * 获取用户信息
   */
  const getUserInfo = async () => {
    const token = getToken()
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

  return {
    tabKey,
    other,
    messageInfo,
    userInfo,
    alarmUpdateCount,
    unreadNoticeCount,
    isSuperAdmin,
    isAdmin,
    isApplicationUser,
    isSubAccount,
    accountTypeName,
    getUserInfo,
    setUserInfo,
    updateAlarm,
    init
  }
})
