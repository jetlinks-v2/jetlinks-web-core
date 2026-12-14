<template>
  <div
    ref="bubbleRef"
    v-if="canUseAi"
    v-show="showAiButton"
    class="ai-float-btn-wrapper"
    :class="[
      bubbleConfig.className,
      {
        'ai-float-btn-wrapper--active': showAiDrawer,
        'ai-float-btn-wrapper--ready': isBubbleReady,
        'ai-float-btn-wrapper--dragging': isBubbleDragging,
        [`ai-float-btn-wrapper--dock-${bubbleDockSide}`]: bubbleDockSide !== 'free',
      },
    ]"
    :style="bubbleStyle"
    @pointerdown="handleBubbleDragStart"
    @click="handleBubbleClick"
  >
    <span class="ai-float-btn__halo" />
    <a-badge
      class="ai-float-btn__badge"
      :count="bubbleUnreadCount"
      :overflow-count="99"
    >
      <button
        type="button"
        :aria-label="bubbleAriaLabel"
        :title="bubbleAriaLabel"
        class="ai-float-btn"
      >
        <span class="ai-float-btn__core">
          <span class="ai-float-btn__robot" aria-hidden="true">
            <AIcon
              v-if="bubbleConfig.icon"
              :type="bubbleConfig.icon"
              class="ai-float-btn__robot-icon"
            />
            <RobotOutlined v-else class="ai-float-btn__robot-icon" />
            <span
              v-if="bubbleConfig.iconBadge"
              class="ai-float-btn__robot-badge"
              aria-hidden="true"
            >
              <AIcon
                :type="bubbleConfig.iconBadge"
                class="ai-float-btn__robot-badge-icon"
              />
            </span>
            <span class="ai-float-btn__robot-scan" />
          </span>
        </span>
        <span class="ai-float-btn__status" />
      </button>
    </a-badge>
  </div>
  <!-- 全局浮动对话框 -->
  <AiChatDrawer
    ref="drawerRef"
    @close="onClose"
    @anchor-drag="handlePanelAnchorDrag"
    @panel-size-change="handlePanelSizeChange"
    v-if="(canUseAi && drawerMounted) || localAgentChatView"
    :open="!!localAgentChatView || (canUseAi && showAiDrawer && showAiButton)"
    :normal-mounted="canUseAi && drawerMounted"
    :local-chat="localAgentChatView"
    :agentList="agentList"
    :active-client-id="activeClientId"
    :parameters="parameters"
    :anchorRect="bubbleAnchorRect"
    :anchorDragging="isBubbleDragging"
    :initialPanelSize="manualPanelSize"
    @background-message="handleBackgroundMessage"
  />
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AiChatDrawer from './AiChatDrawer.vue'
import { useAIStore, useAuthStore } from '@jetlinks-web-core/store'
import { ACCESS_AI_AGENT_CODE, USER_CENTER_MENU_CODE } from '@jetlinks-web-core/utils/consts'
import { storeToRefs } from 'pinia'
import { useFloatingBubble } from './useFloatingBubble'
import { useLocalAgentChatStore } from './useLocalAgentChat'
import { RobotOutlined } from '@ant-design/icons-vue'
import {
  hasPendingAiAgentHandoff,
  resolveAiAgentConversationHandoffKey,
  resolveAiAgentHandoffTarget,
} from './agentHandoff'
import './AiChatLauncher.less'

const { t: $t } = useI18n()
const route = useRoute()
const aiStore = useAIStore()
const authStore = useAuthStore()
// 所有页面共用个人中心的按钮权限，权限尚未加载时也不挂载会话。
const canUseAi = computed(() => authStore.hasPermission(`${USER_CENTER_MENU_CODE}:${ACCESS_AI_AGENT_CODE}`))
const localChat = useLocalAgentChatStore()
const { view: localAgentChatView } = storeToRefs(localChat)
const {
  showAiDrawer,
  showAiButton,
  agentList,
  parameters,
  bubbleConfig,
  bubbleUnreadCount,
  activeClientId,
  pendingClientId,
} = storeToRefs(aiStore)
const drawerRef = ref()
const manualPanelSize = ref()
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

const onToggle = () => {
  aiStore.setDrawer(!showAiDrawer.value)
}

const handleBubbleClick = (event) => {
  if (consumeBubbleDragClick()) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (localAgentChatView.value) {
    localChat.close()
    aiStore.setDrawer(true)
  } else onToggle()
}

const handlePanelAnchorDrag = (delta) => {
  moveBubbleBy(delta)
}

const handlePanelSizeChange = (size) => {
  manualPanelSize.value = size
}

const handleBackgroundMessage = () => {
  aiStore.incrementBubbleUnread()
}

const normalizeScopeText = (value) => String(value || '').trim()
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
</script>
