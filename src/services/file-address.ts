import { resolveFileUrl } from '@jetlinks-web-core/utils/file-url'
import { getImage, getToken } from '@jetlinks-web/utils'
import { TOKEN_KEY_URL } from '@jetlinks-web/constants'
import { getBaseApi } from '@jetlinks-web-core/utils/request-context'

export const FileStatic = '/file/upload'
export const FileStaticPath = () => `${getBaseApi()}${FileStatic}`
export const getFileUrlById = (id: string) =>
  resolveFileUrl(id) || `${getBaseApi()}/file/${id}?${TOKEN_KEY_URL}=${getToken()}`
/** Local image resources and server files retain the same public URL semantics. */
export const getImageUrl = (id: string) =>
  id.includes('localhost') ? getImage(id.replace('localhost', '')) : getFileUrlById(id)
