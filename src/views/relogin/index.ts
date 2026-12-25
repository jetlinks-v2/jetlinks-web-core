import { createApp } from 'vue'
import { CanceledError } from 'axios'
import { getToken, removeToken } from '@jetlinks-web-core/utils/shared/storage'
import pinia from '@jetlinks-web-core/store/pinia'
import { useUserStore } from '@jetlinks-web-core/store/user'
import i18n from '@jetlinks-web-core/locales'
import { clearVerifyCache } from '@jetlinks-web-core/package'
import { jumpLogin } from '@jetlinks-web-core/router'
import Relogin from './index.vue'

/** 成功后放行请求；换号或退出以取消异常结束旧等待队列，并释放独立应用和容器。 */
export const openRelogin = async (): Promise<unknown> => {
  const expiredToken = getToken() || undefined
  // 登录页及退出后的迟到 401 已无可恢复会话，不能再次创建弹窗。
  if (!expiredToken) {
    throw new CanceledError('relogin_canceled')
  }
  // 仅从当前有效 User Store 会话快照确认原账号身份，禁止退回读取可被其他标签页改写的共享 LocalStore('userId')。
  const userStore = useUserStore(pinia)
  const storeUserId = typeof userStore?.userInfo?.id === 'string' && userStore.userInfo.id.trim()
    ? userStore.userInfo.id.trim()
    : undefined
  const expectedUserId = typeof userStore?.isCurrentSession === 'function' && userStore.isCurrentSession()
    ? storeUserId
    : undefined

  const container = document.createElement('div')
  const app = createApp(Relogin).use(pinia).use(i18n)
  document.body.appendChild(container)
  try {
    const dialog = app.mount(container) as InstanceType<typeof Relogin>
    const result = await dialog.open({ expiredToken, expectedUserId })
    if (result === 'switched') {
      // 换账号续登已建立新会话并由弹窗接管重建页面；必须拒绝旧账号的等待队列，不能在新账号下重放旧请求，也不能清理新凭证。
      throw new CanceledError('relogin_account_switched')
    }
    if (!result) {
      const latestToken = getToken() || undefined
      // 弹窗打开期间若另一标签页已写入新凭证，只拒绝旧等待队列，不得误删新会话或回跳登录页。
      if (latestToken && latestToken !== expiredToken) {
        throw new CanceledError('relogin_canceled')
      }
      // jumpLogin 异步清理会话；仅当仍属于原失效会话时才先移除凭证，封住跳转前迟到响应的续登入口。
      if (latestToken === expiredToken) {
        removeToken()
      }
      clearVerifyCache()
      jumpLogin({ expiredToken })
      // 请求库仅在回调 reject 时拒绝等待队列，返回 null 会留下未结束的请求。
      throw new CanceledError('relogin_canceled')
    }
    return result
  } finally {
    app.unmount()
    container.remove()
  }
}
