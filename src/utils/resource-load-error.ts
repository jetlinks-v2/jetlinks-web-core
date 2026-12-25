import { h } from 'vue'
import { Modal } from 'ant-design-vue'
import i18n from '@jetlinks-web-core/locales'
import { isResourceLoadError } from './resource-load-error-pattern'

type ResourceLoadErrorTranslator = (key: string) => string

let resourceLoadDialog: ReturnType<typeof Modal.warning> | undefined

/**
 * 资源错误由 App 的事件监听和 Router 的 onError 共同触发，弹窗状态放在模块级以去重。
 * 调用方可传入当前组件的 t，路由入口未挂载时则回退到全局 i18n 实例。
 */
export const showResourceLoadErrorDialog = (
  error: unknown,
  translate?: ResourceLoadErrorTranslator,
): boolean => {
  if (!isResourceLoadError(error) || resourceLoadDialog) return false

  const t = translate || ((key: string) => String(i18n.global.t(key)))
  resourceLoadDialog = Modal.warning({
    title: t('app.resourceLoadError.title'),
    content: h('div', { style: { whiteSpace: 'pre-line' } }, t('app.resourceLoadError.content')),
    okText: t('app.resourceLoadError.refresh'),
    centered: true,
    closable: false,
    maskClosable: false,
    keyboard: false,
    onOk: () => window.location.reload(),
    afterClose: () => { resourceLoadDialog = undefined },
  })
  return true
}

/** App 卸载时释放 Ant Design 静态弹窗，避免热更新或宿主切换遗留遮罩。 */
export const destroyResourceLoadErrorDialog = () => {
  resourceLoadDialog?.destroy()
  resourceLoadDialog = undefined
}
