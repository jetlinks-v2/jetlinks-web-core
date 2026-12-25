import { getToken } from '../../../utils/shared/storage'
import { isSameAccountReloginSuccessor } from '../../../router/login-transition'

export interface AccountSessionUserLike {
  userInfo?: { id?: string }
  isCurrentSession?: () => boolean
}

export interface AccountSessionGuard {
  expectedToken?: string
  startUserId?: string
  isSessionValid: () => boolean
}

/** 固定发起个人中心敏感写操作时的会话与用户身份，跨异步校验与请求发送前复核，防止换号后误写新账号。 */
export function createAccountSessionGuard(
  user?: AccountSessionUserLike,
  isDisposed?: () => boolean,
): AccountSessionGuard {
  const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
  const expectedToken = hasRuntimeStorage ? (getToken() || '') : undefined
  const startUserId = user?.userInfo?.id

  const isSessionValid = () => {
    if (isDisposed?.()) return false
    if (typeof user?.isCurrentSession === 'function' && !user.isCurrentSession()) return false
    if (expectedToken !== undefined && hasRuntimeStorage) {
      const currentToken = getToken() || ''
      if (currentToken !== expectedToken && !isSameAccountReloginSuccessor(expectedToken, currentToken)) {
        return false
      }
    }
    if (startUserId !== undefined && user?.userInfo?.id !== startUserId) return false
    return true
  }

  return { expectedToken, startUserId, isSessionValid }
}
