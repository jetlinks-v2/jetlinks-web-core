import { computed, ref, unref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import type { FloatingPanelPosition, FloatingPanelRect, FloatingPanelSize } from './floatingPanelGeometry'
import { useAIStore, useAuthStore } from '@jetlinks-web-core/store'
import { ACCESS_AI_AGENT_CODE, USER_CENTER_MENU_CODE } from '@jetlinks-web-core/utils/consts'
import { storeToRefs } from 'pinia'
import { useFloatingBubble } from './useFloatingBubble'
import { useLocalAgentChatStore } from './useLocalAgentChat'
import {
  hasPendingAiAgentHandoff,
  resolveAiAgentConversationHandoffKey,
  resolveAiAgentHandoffTarget,
} from './agentHandoff'

/** 两种入口共享权限、局部会话切换和抽屉状态，只有宿主负责挂载及消息交接。 */
export function useAiChatAction() {
  const aiStore = useAIStore()
  const authStore = useAuthStore()
  // 所有页面共用个人中心的按钮权限，权限尚未加载时也不挂载会话。
  const canUseAi = computed(() => authStore.hasPermission(`${USER_CENTER_MENU_CODE}:${ACCESS_AI_AGENT_CODE}`))
  const localChat = useLocalAgentChatStore()
  const { view: localAgentChatView } = storeToRefs(localChat)
  const {
    showAiDrawer,
    showAiButton,
    bubbleConfig,
    bubbleUnreadCount,
  } = storeToRefs(aiStore)

  const active = computed(() => Boolean(
    localAgentChatView.value || (canUseAi.value && showAiDrawer.value && showAiButton.value)
  ))

  const toggle = () => {
    if (!canUseAi.value) return
    if (localAgentChatView.value) {
      localChat.close()
      aiStore.setDrawer(true)
    } else {
      aiStore.setDrawer(!showAiDrawer.value)
    }
  }

  return {
    aiStore, localChat, localAgentChatView, canUseAi, showAiDrawer, showAiButton,
    bubbleConfig, bubbleUnreadCount, active, toggle,
  }
}

export function useAiChatLauncher(props: {
  hideFloatingLauncher: boolean
  externalAnchorEl: HTMLElement | null
}) {
  const { t: $t } = useI18n()
  const route = useRoute()
  const action = useAiChatAction()
  const { aiStore, localChat, canUseAi, showAiDrawer, showAiButton, localAgentChatView, bubbleConfig } = action
  const { agentList, parameters, activeClientId, pendingClientId } = storeToRefs(aiStore)
  const drawerRef = ref<{ movePanelBy: (delta: FloatingPanelPosition) => void }>()
  const manualPanelSize = ref<FloatingPanelSize>()
  const drawerMounted = ref(false)
  const bubbleAriaLabel = computed(() => bubbleConfig.value.tooltip || $t('components.AiChat.open'))
  const {
    bubbleRef,
    bubbleStyle,
    bubbleAnchorRect,
    bubbleDockSide,
    isBubbleReady,
    isBubbleDragging,
    handleBubbleDragStart,
    consumeBubbleDragClick,
    moveBubbleBy,
  } = useFloatingBubble({
    onDragMove: (delta) => {
      if (showAiDrawer.value || localAgentChatView.value) {
        drawerRef.value?.movePanelBy?.(delta)
      }
    },
  })

  const onClose = () => {
    if (localAgentChatView.value) localChat.close()
    else aiStore.setDrawer(false)
  }

  // 抽屉挂载前快照顶栏位置，打开期间保留用户拖动后的位置。
  const externalRect = ref<FloatingPanelRect>()
  watch(
    () => Boolean(props.hideFloatingLauncher && props.externalAnchorEl && (showAiDrawer.value || localAgentChatView.value)),
    (ready) => {
      const element = props.externalAnchorEl
      if (!ready || !element) {
        externalRect.value = undefined
        return
      }
      const { left: x, top: y, width, height } = element.getBoundingClientRect()
      externalRect.value = { x, y, width, height }
    },
    { immediate: true, flush: 'sync' },
  )
  const resolvedAnchorRect = computed(() => props.hideFloatingLauncher ? externalRect.value : unref(bubbleAnchorRect))

  const handleBubbleClick = (event: MouseEvent) => {
    if (consumeBubbleDragClick()) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    action.toggle()
  }

  const handlePanelAnchorDrag = (delta: FloatingPanelPosition) => {
    if (!props.hideFloatingLauncher) moveBubbleBy(delta)
  }

  const handlePanelSizeChange = (size: FloatingPanelSize) => {
    manualPanelSize.value = size
  }

  const handleBackgroundMessage = () => {
    aiStore.incrementBubbleUnread()
  }

  const normalizeScopeText = (value: unknown) => String(value || '').trim()
  const pendingHandoffKey = computed(() => normalizeScopeText(parameters.value?.handoffKey))

  const pendingScopeKey = computed(() => normalizeScopeText(
    parameters.value?.scopeKey
    || parameters.value?.scopeId
    || parameters.value?.projectId
    || parameters.value?.draftId
    || parameters.value?.editorId
    || parameters.value?.id,
  ))

  watch([canUseAi, showAiDrawer], ([allowed, open]) => {
    if (!allowed) {
      // 撤权与普通收起不同：卸载旧会话，重新授权后等待用户主动打开。
      drawerMounted.value = false
      if (open) aiStore.setDrawer(false)
      return
    }
    if (open) {
      drawerMounted.value = true
      aiStore.clearBubbleUnread()
    }
  }, { immediate: true })

  const pendingHandoffTarget = computed(() => {
    const target = resolveAiAgentHandoffTarget({
      handoffKey: pendingHandoffKey.value,
      clientId: activeClientId.value || parameters.value?.clientId,
      subjectType: parameters.value?.subjectType,
      subjectId: parameters.value?.subjectId,
      scopeType: parameters.value?.scopeType || parameters.value?.projectType,
      scopeKey: pendingScopeKey.value,
      routeName: parameters.value?.routeName,
      menuCode: parameters.value?.menuCode,
      path: parameters.value?.path,
    }, route)
    return {
      ...target,
      handoffKey: resolveAiAgentConversationHandoffKey(target),
    }
  })

  const hasStableTargetAgent = computed(() => (
    canUseAi.value
    && showAiButton.value
    && !pendingClientId.value
    && agentList.value.length > 0
  ))

  watch(
    () => [
      canUseAi.value,
      showAiButton.value,
      activeClientId.value,
      pendingClientId.value,
      agentList.value.length,
      parameters.value?.handoffKey,
      parameters.value?.subjectType,
      parameters.value?.subjectId,
      parameters.value?.scopeType,
      parameters.value?.scopeKey,
      parameters.value?.scopeId,
      parameters.value?.projectId,
      parameters.value?.draftId,
      parameters.value?.editorId,
      parameters.value?.id,
      parameters.value?.routeName,
      parameters.value?.menuCode,
      parameters.value?.path,
      route.name,
      route.path,
    ],
    () => {
      const target = pendingHandoffTarget.value
      if (!hasStableTargetAgent.value || !hasPendingAiAgentHandoff(target)) {
        return
      }
      aiStore.setDrawer(true)
    },
    { immediate: true },
  )

  return {
    ...action, agentList, parameters, activeClientId, drawerRef, manualPanelSize, drawerMounted,
    bubbleAriaLabel, bubbleRef, bubbleStyle, resolvedAnchorRect, bubbleDockSide, isBubbleReady,
    isBubbleDragging, handleBubbleDragStart, handleBubbleClick, onClose, handlePanelAnchorDrag,
    handlePanelSizeChange, handleBackgroundMessage,
  }
}
