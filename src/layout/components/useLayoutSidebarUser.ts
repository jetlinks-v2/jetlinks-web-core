import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'
import { logout } from '@jetlinks-web-core/api/login'
import { clearVerifyCache } from '@jetlinks-web-core/package'
import { jumpLogin } from '@jetlinks-web-core/router'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { normalizeProjectRuntimePath } from '@jetlinks-web-core/utils/project-runtime'
import { getUserAvatarToneClass, resolveUserAvatarInitial } from '@jetlinks-web-core/utils/user-avatar'
import type { CenterTabKey } from '@jetlinks-web-core/views/account/center/data'

export interface UserMenuEntry {
  key: CenterTabKey
  label: string
  count?: number
  icon?: string
}

/** 顶部用户菜单复用账号资料、通知角标和既有个人中心路由。 */
export function useLayoutSidebarUser() {
  const { t } = useI18n()
  const userStore = useUserStore()
  const menuStore = useMenuStore()
  const router = useRouter()
  const open = ref(false)
  const logoutLoading = ref(false)
  const displayName = computed(() => userStore.userInfo?.name || userStore.userInfo?.username || '-')
  const account = computed(() => userStore.userInfo?.username || userStore.userInfo?.id || '-')
  const avatar = computed(() => getFileReadUrl((userStore.userInfo as { avatar?: string })?.avatar))
  const avatarSeed = computed(() => userStore.userInfo?.id || userStore.userInfo?.username || displayName.value)
  const avatarToneClass = computed(() => getUserAvatarToneClass(avatarSeed.value))
  const avatarText = computed(() => resolveUserAvatarInitial(displayName.value))
  const roleList = computed<string[]>(() => {
    const names = (userStore.userInfo.roleList || []).flatMap(role => {
      if (!role || typeof role !== 'object' || !('name' in role)) return []
      return typeof role.name === 'string' && role.name.trim() ? [role.name.trim()] : []
    })
    // 展示接口实际角色并去重，不因角色与用户类型同名而隐藏。
    return [...new Set(names)]
  })
  const primaryRole = computed(() => roleList.value[0] || '')
  const extraRoleCount = computed(() => Math.max(0, roleList.value.length - 1))
  const roleSummary = computed(() => roleList.value.join('、'))
  const menuEntries = computed<UserMenuEntry[]>(() => [
    { key: 'BindThirdAccount', label: t('components.LayoutSidebarUser.accountCenter'), icon: 'UserOutlined' },
    { key: 'StationMessage', label: t('components.LayoutSidebarUser.messageCenter'), count: userStore.unreadNoticeCount, icon: 'BellOutlined' },
    ...(menuStore.isTenantWorkspace ? [] : [{ key: 'PersonalToken' as const, label: t('center.data.756829-4'), icon: 'KeyOutlined' }]),
  ])
  const isAccountCenterActive = computed(() => {
    const current = router?.currentRoute?.value
    if (current?.name === 'account/center' || current?.matched?.some(record => record.name === 'account/center')) {
      return true
    }
    const normalizedPath = current?.path ? normalizeProjectRuntimePath(current.path).replace(/\/+$/, '') : ''
    return normalizedPath === '/account/center'
  })

  const goAccountCenter = (tabKey: CenterTabKey) => {
    open.value = false
    // 显式选择入口时清除旧通知上下文，避免旧消息将个人令牌切回消息中心。
    userStore.messageInfo = {}
    userStore.other.tabKey = ''
    if (tabKey === 'StationMessage' && router.hasRoute('account/message')) {
      menuStore.routerPush('account/message')
      return
    }
    // 同页导航必须携带规范化的 tab；只传临时 params 会清空 query，被框架侧栏重置为默认页。
    // 页面统一从 query 驱动内容和 Store，避免先改 Store 再导航产生两次竞争的路由更新。
    const contentTab = tabKey === 'BindThirdAccount' ? 'BasicInfo' : tabKey
    menuStore.routerPush('account/center', {
      params: { tabKey },
      query: { tab: contentTab },
    })
  }

  const handleLogout = async () => {
    if (logoutLoading.value) return
    // 其他标签页已切换凭证且当前页尚未重载时，旧页面退出不得作用于新会话。
    if (typeof userStore.isCurrentSession === 'function' && !userStore.isCurrentSession()) {
      return
    }
    logoutLoading.value = true
    const logoutToken = getToken() || null
    try {
      const resp = await logout()
      if (resp.success) {
        open.value = false
        clearVerifyCache()
        jumpLogin({ reason: 'logout', expiredToken: logoutToken })
      }
    } finally {
      logoutLoading.value = false
    }
  }

  return {
    open, logoutLoading, displayName, account, roleSummary, roleList, primaryRole, extraRoleCount, avatar, avatarText, avatarToneClass,
    menuEntries, isAccountCenterActive, goAccountCenter, handleLogout,
  }
}
