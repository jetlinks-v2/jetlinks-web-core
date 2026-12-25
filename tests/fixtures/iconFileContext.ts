// 图标库的独立构建没有 Vite 环境和登录状态，保留真实的文件地址转换。
export const getApplicationAccessContext = () => ({ apiUrl: '/api', token: '' })
export const getBaseApi = () => '/api'
export const getImage = (value: string) => value
export const getToken = () => ''
export const TOKEN_KEY_URL = ':token'
