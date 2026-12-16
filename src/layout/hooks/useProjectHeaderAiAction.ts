import { computed, inject, provide, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAiChatAction } from '../components/AiChat/useAiChatLauncher'

const anchorKey: InjectionKey<ShallowRef<HTMLElement | null>> = Symbol('project-header-ai-anchor')

// 由模板 ref 直接写入和清空，跨越注册组件后仍与当前项目壳层一一对应。
export function provideProjectHeaderAiAnchor() {
  const anchor = shallowRef<HTMLElement | null>(null)
  provide(anchorKey, anchor)
  return anchor
}

export function useProjectHeaderAiAnchor() {
  return inject(anchorKey, null) ?? shallowRef<HTMLElement | null>(null)
}

export function useProjectHeaderAiAction() {
  const { t } = useI18n()
  const {
    canUseAi, showAiButton, localAgentChatView, active, toggle, bubbleConfig, bubbleUnreadCount,
  } = useAiChatAction()
  const visible = computed(() => canUseAi.value && (showAiButton.value || !!localAgentChatView.value))
  const unreadCount = computed(() => bubbleUnreadCount.value)
  const tooltipText = computed<string>(() => bubbleConfig.value.tooltip || t('projectShell.aiAssistant'))

  return { visible, active, unreadCount, tooltipText, toggle }
}
