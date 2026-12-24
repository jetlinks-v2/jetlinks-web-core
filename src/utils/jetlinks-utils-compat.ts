import { TOKEN_KEY } from '@jetlinks-web/constants'
import { getProjectIdFromPathname } from './project-path'
import { getProjectStorage, isProjectStorageEnabled, setProjectStorage } from './project-storage'

// 共享包只识别单段项目路径。其余工具直接复用原入口，避免改变业务模块导入。
export * from '@jetlinks-web/utils/dist/index'
export { getProjectIdFromPathname }

const currentStorageKey = () => isProjectStorageEnabled() ? getProjectIdFromPathname() : ''

/** 项目或应用无凭证时不能回退到云平台主账号。 */
export const getProjectToken = () => {
  const key = currentStorageKey()
  return key ? getProjectStorage(key)?.token : localStorage.getItem(TOKEN_KEY)
}

export const getToken = getProjectToken

export const setToken = (token: string) => {
  const key = currentStorageKey()
  if (key) setProjectStorage(key, { ...getProjectStorage(key), token })
  else localStorage.setItem(TOKEN_KEY, token)
}

export const removeToken = () => {
  const key = currentStorageKey()
  if (!key) return localStorage.removeItem(TOKEN_KEY)

  const storage = getProjectStorage(key)
  if (storage) {
    delete storage.token
    setProjectStorage(key, storage)
  }
}
