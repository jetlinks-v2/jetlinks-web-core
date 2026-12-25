import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import defaultLoginBackground from '@jetlinks-web-core/assets/login/login-bg.png'
import { isPrivateDeployment } from './deployment'
import { resolvePublicAssetUrl } from './public-asset'

const PRIVATE_LOGIN_BACKGROUND = 'images/login/login.png'
const toCssUrl = (url: string) => `url("${url.replace(/["\\\r\n]/g, '')}")`

/** 与 LoginPageLayout 默认点阵画布一致的 16:9 预览图，未配置服务端背景时用于配置项缩略图。 */
export const DEFAULT_LOGIN_BACKGROUND_PREVIEW = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><pattern id="d" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1" fill="#282342" fill-opacity="0.16"/></pattern></defs><rect width="320" height="180" fill="#f5f6f7"/><rect width="320" height="180" fill="url(#d)"/></svg>',
)}`

/** 登录页和外观预览共用背景优先级；服务端有自定义背景时优先展示，未配置或 SaaS 历史占位图回退默认点阵背景。 */
export function resolveLoginBackground(background?: string) {
  const privateDeployment = isPrivateDeployment()
  const configured = getFileReadUrl(resolvePublicAssetUrl(background))
  const privateDefault = resolvePublicAssetUrl(PRIVATE_LOGIN_BACKGROUND)
  const custom = !!configured && (privateDeployment || configured !== privateDefault)
  const image = custom ? configured : privateDeployment ? privateDefault : defaultLoginBackground
  return {
    image,
    preview: custom ? configured : DEFAULT_LOGIN_BACKGROUND_PREVIEW,
    custom,
    style: {
      '--login-bg-image': custom ? toCssUrl(image) : `var(--jet-login-bg-image, ${toCssUrl(image)})`,
    },
  }
}
