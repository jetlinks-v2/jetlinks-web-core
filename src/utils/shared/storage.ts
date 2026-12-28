import { TOKEN_KEY } from '@jetlinks-web/constants'

import { getProjectIdFromPathname } from '../project-path'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from '../project-storage'

export { getProjectIdFromPathname }
export { getProjectStorage, getProjectStorageKey, isProjectStorageEnabled, PROJECT_STORAGE_PREFIX, type ProjectStorageInfo } from '../project-storage'

export const LocalStore = {
  set(key: string, data: any) {
    if (typeof localStorage === 'undefined' || typeof localStorage.setItem !== 'function') return
    localStorage.setItem(
      key,
      typeof data === 'string' ? data : JSON.stringify(data),
    )
  },
  get(key: string) {
    if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null
    const dataStr = localStorage.getItem(key)
    try {
      if (dataStr) {
        const data = JSON.parse(dataStr)
        return data && typeof data === 'object' ? data : dataStr
      } else {
        return dataStr
      }
    } catch (e) {
      return dataStr
    }
  },
  remove(key: string) {
    if (typeof localStorage === 'undefined' || typeof localStorage.removeItem !== 'function') return
    localStorage.removeItem(key)
  },
  removeAll() {
    if (typeof localStorage === 'undefined' || typeof localStorage.clear !== 'function') return
    localStorage.clear()
  },
}

export const getProjectToken = () => {
  if (isProjectStorageEnabled()) { // saas环境
    const projectId = getProjectIdFromPathname()
    if (projectId) {
      return getProjectStorage(projectId)?.token
    } else {
      return LocalStore.get(TOKEN_KEY)
    }
  }
  return LocalStore.get(TOKEN_KEY);
}

export const getToken = () => {
  return getProjectToken()
}
export const setToken = (value: string) => {
  if (isProjectStorageEnabled()) { // saas环境,先获取当前环境token
    const projectId = getProjectIdFromPathname()
    if (!projectId) {
      LocalStore.set(TOKEN_KEY, value)
      return
    }

    const obj = getProjectStorage(projectId) || {}
    obj.token = value
    setProjectStorage(projectId, obj)
    return
  }

  LocalStore.set(TOKEN_KEY, value)
}

export const removeToken = () => {
  if (isProjectStorageEnabled()) { // saas环境,先获取当前环境token
    const projectId = getProjectIdFromPathname()
    if (!projectId) {
      LocalStore.remove(TOKEN_KEY)
      return
    }

    const obj = getProjectStorage(projectId)
    if (obj) {
      delete obj.token
      setProjectStorage(projectId, obj)
    }
    return
  }
  LocalStore.remove(TOKEN_KEY)
}
