import { computed, ref } from 'vue'
import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'
import useClipboard from 'vue-clipboard3'
import { onlyMessage } from '@jetlinks-web/utils'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { updateMeInfo_api } from '@jetlinks-web-core/api/account/center'
import { getToken } from '../../../../utils/shared/storage'
import { isSameAccountReloginSuccessor } from '../../../../router/login-transition'
import type { AccountCardItem, AccountCardProfile } from '../types'

/** 资料修改继续提交完整用户资料，串行保存避免头像与姓名相互覆盖。 */
export function useBasicProfile(profile: () => AccountCardProfile) {
  const user = useUserStore()
  const { t } = useI18n()
  const { toClipboard } = useClipboard()
  const saving = ref(false)
  const saveError = ref(false)
  const accountType = computed(() => t(user.isSubAccount
    ? 'components.LayoutSidebarUser.subAccount' : 'components.LayoutSidebarUser.mainAccount'))
  const userType = computed(() => user.userInfo.type?.name !== accountType.value ? user.userInfo.type?.name : '')
  const fields = computed<AccountCardItem[]>(() => {
    const items = ['username', 'mobile', 'email', 'orgs', 'roles']
      .flatMap(key => profile().items.filter(item => item.key === key))
    // 登录成功会覆盖此时间，因此展示“最近登录”，不冒充本次之前的登录时间。
    const loginTime = Number(user.userInfo.loginInfo?.loginTime)
    const date = dayjs(loginTime)
    if (Number.isFinite(loginTime) && loginTime > 0 && date.isValid()) {
      items.push({
        key: 'loginTime',
        label: t('PersonalCenter.latestLogin'),
        value: date.format('YYYY-MM-DD HH:mm:ss'),
      })
    }
    return items
  })
  async function save(patch: { name?: string; avatar?: string }, messageKey: string): Promise<boolean> {
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
    const expectedToken = hasRuntimeStorage ? (getToken() || '') : undefined
    const startUserId = user.userInfo?.id
    const isSessionValid = () => {
      if (typeof user.isCurrentSession === 'function' && !user.isCurrentSession()) return false
      if (expectedToken !== undefined && hasRuntimeStorage) {
        const currentToken = getToken() || ''
        if (currentToken !== expectedToken && !isSameAccountReloginSuccessor(expectedToken, currentToken)) {
          return false
        }
      }
      if (startUserId !== undefined && user.userInfo?.id !== startUserId) return false
      return true
    }
    if (saving.value || !profile().canEdit || !isSessionValid()) return false
    saving.value = true
    saveError.value = false
    try {
      const response = await updateMeInfo_api(
        { ...user.userInfo, ...patch },
        expectedToken !== undefined ? { expectedToken } : undefined,
      )
      if (response.success === false || (response.success !== true && response.status !== 200)) throw new Error('Profile update failed')
      // 保存请求在途期间若另一标签页已切换会话，迟到响应不得覆盖或重新绑定当前会话身份。
      if (!isSessionValid()) return false
      if (typeof user.patchUserInfo === 'function') {
        if (!user.patchUserInfo(patch)) return false
      } else {
        user.setUserInfo({ ...user.userInfo, ...patch })
      }
      try {
        await user.getUserInfo()
        if (!isSessionValid()) return false
        onlyMessage(t(messageKey), 'success')
      } catch {
        if (!isSessionValid()) return false
        onlyMessage(t('PersonalCenter.savedRefreshFailed'), 'warning')
      }
      return true
    } catch {
      if (isSessionValid()) saveError.value = true
      return false
    } finally {
      saving.value = false
    }
  }
  async function saveName(value: string): Promise<boolean> {
    const name = value.trim()
    if (!name) {
      onlyMessage(t('AccountInfo.basicNamePlaceholder'), 'warning')
      return false
    }
    if (name !== user.userInfo.name) return save({ name }, 'PersonalCenter.prototype.nameChanged')
    return true
  }
  function saveAvatar(avatar: string) { return avatar === user.userInfo.avatar ? Promise.resolve(true) : save({ avatar }, avatar ? 'PersonalCenter.prototype.avatarChanged' : 'PersonalCenter.prototype.avatarReset') }
  /** 使用剪贴板插件复制原始账号 ID，兼容 HTTP 页面。 */
  async function copyAccountId(accountId: string): Promise<void> {
    if (!accountId) return
    try {
      await toClipboard(accountId)
      onlyMessage(t('PersonalCenter.copySuccess'), 'success')
    } catch {
      onlyMessage(t('PersonalCenter.copyFailed'), 'error')
    }
  }
  return { saving, saveError, fields, accountType, userType, saveName, saveAvatar, copyAccountId }
}
