import { Modal, QRCode, Space } from 'ant-design-vue'
import { computed, h, onScopeDispose, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useUserStore } from '../store/user'
import { isSaaS } from '../utils/consts'
import { getProjectCodeFromLocation, isApplicationRuntime } from '../utils/project-runtime'

const contactUrl = 'https://www.jetlinks.cn/contact'

export function useProjectExpansionContact() {
  const user = useUserStore()
  const route = useRoute()
  const { t } = useI18n()
  const projectCode = computed(() => route.path && getProjectCodeFromLocation())
  const canExpand = computed(() => isSaaS && !!projectCode.value && !isApplicationRuntime()
    && ['projectOwner', 'projectManager'].includes(user.userInfo.type?.id ?? ''))
  let modal: ReturnType<typeof Modal.info> | undefined

  function close() {
    modal?.destroy()
    modal = undefined
  }

  watch([projectCode, canExpand], close)
  onScopeDispose(close)

  function expand() {
    if (!canExpand.value || modal) return
    const opened = Modal.info({
      title: t('ProjectExpansion.contactTitle'),
      content: h(Space, { direction: 'vertical' }, () => [
        h(QRCode, { value: contactUrl, size: 112, bordered: false }),
        h('a', { href: contactUrl, target: '_blank', rel: 'noopener noreferrer' }, t('ProjectExpansion.officialContact')),
      ]),
      okText: t('ProjectExpansion.confirm'),
      centered: true,
      closable: true,
      afterClose: () => { if (modal === opened) modal = undefined },
    })
    modal = opened
  }

  return { canExpand, expand }
}
