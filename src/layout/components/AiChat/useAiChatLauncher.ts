import { computed, ref, unref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import type { FloatingPanelPosition, FloatingPanelRect, FloatingPanelSize } from './floatingPanelGeometry'
import { useAIStore } from '@jetlinks-web-core/store'
import { storeToRefs } from 'pinia'
import { useFloatingBubble } from './useFloatingBubble'
import { useLocalAgentChatStore } from './useLocalAgentChat'
import {
  readAiAgentHandoff,
  resolveAiAgentConversationHandoffKey,
  resolveAiAgentHandoffTarget,
} from './agentHandoff'

/** 两种入口共享权限、局部会话切换和抽屉状态，只有宿主负责挂载及消息交接。 */
export function useAiChatAction() {
  const aiStore = useAIStore()
  const localChat = useLocalAgentChatStore()
  const { view: localAgentChatView } = storeToRefs(localChat)
  const {
    agentList,
    showAiDrawer,
    showAiButton,
    bubbleConfig,
    bubbleUnreadCount,
  } = storeToRefs(aiStore)

  // 全局入口以授权部署查询结果为准，本地会话独立挂载。
  const hasDeployment = computed(() => agentList.value.length > 0)
  const canUseAi = computed(() => showAiButton.value && hasDeployment.value)
  const canToggle = computed(() => hasDeployment.value && (showAiButton.value || !!localAgentChatView.value))
  const active = computed(() => Boolean(
    localAgentChatView.value || (canUseAi.value && showAiDrawer.value)
  ))

  const toggle = () => {
    if (!canToggle.value) return
    if (localAgentChatView.value) {
      localChat.close()
      aiStore.setDrawer(true)
    } else {
      aiStore.setDrawer(!showAiDrawer.value)
    }
  }

  return {
    aiStore, localChat, localAgentChatView, agentList, canToggle, canUseAi, showAiDrawer, showAiButton,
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
  const { aiStore, localChat, canUseAi, showAiDrawer, agentList, localAgentChatView, bubbleConfig } = action
  const { parameters, activeClientId, pendingClientId } = storeToRefs(aiStore)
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
    && !pendingClientId.value
  ))

  watch(
    () => [
      canUseAi.value,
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
      if (!hasStableTargetAgent.value) return
      const handoff = readAiAgentHandoff(target)
      // Some page actions open the drawer explicitly after preparing a draft. Their handoff
      // must remain available for prefill, but must not reopen the drawer on later route changes.
      if (!handoff || handoff.autoOpen === false) return
      aiStore.setDrawer(true)
    },
    { immediate: true },
  )

  return {
    ...action, parameters, activeClientId, drawerRef, manualPanelSize, drawerMounted,
    bubbleAriaLabel, bubbleRef, bubbleStyle, resolvedAnchorRect, bubbleDockSide, isBubbleReady,
    isBubbleDragging, handleBubbleDragStart, handleBubbleClick, onClose, handlePanelAnchorDrag,
    handlePanelSizeChange, handleBackgroundMessage,
  }
}
