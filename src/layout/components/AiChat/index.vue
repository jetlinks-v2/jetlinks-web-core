<template>
  <div
    ref="bubbleRef"
    v-if="canUseAi && !hideFloatingLauncher"
    v-show="showAiButton"
    class="ai-float-btn-wrapper"
    :class="[
      bubbleConfig.className,
      {
        'ai-float-btn-wrapper--active': active,
        'ai-float-btn-wrapper--ready': isBubbleReady,
        'ai-float-btn-wrapper--dragging': isBubbleDragging,
        [`ai-float-btn-wrapper--dock-${bubbleDockSide}`]: bubbleDockSide !== 'free',
      },
    ]"
    :style="bubbleStyle"
    @pointerdown="handleBubbleDragStart"
    @click="handleBubbleClick"
  >
    <a-badge
      class="ai-float-btn__badge"
      :count="active ? 0 : bubbleUnreadCount"
      :overflow-count="99"
    >
      <button
        type="button"
        :aria-label="bubbleAriaLabel"
        :aria-expanded="active"
        :title="bubbleAriaLabel"
        class="ai-float-btn"
      >
        <span class="ai-float-btn__icon" aria-hidden="true">
          <svg
            v-if="active"
            class="ai-float-btn__svg"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
          >
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
          <AIcon
            v-else-if="bubbleConfig.icon"
            :type="bubbleConfig.icon"
            class="ai-float-btn__custom-icon"
          />
          <svg
            v-else
            class="ai-float-btn__svg"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path d="M10 1.75c.45 4.2 3.05 6.8 8.25 8.25-5.2 1.45-7.8 4.05-8.25 8.25-.45-4.2-3.05-6.8-8.25-8.25 5.2-1.45 7.8-4.05 8.25-8.25Z" />
          </svg>
        </span>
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
    :open="active"
    :normal-mounted="canUseAi && drawerMounted"
    :local-chat="localAgentChatView"
    :agentList="agentList"
    :active-client-id="activeClientId"
    :parameters="parameters"
    :anchorRect="resolvedAnchorRect"
    :anchorDragging="isBubbleDragging"
    :initialPanelSize="manualPanelSize"
    @background-message="handleBackgroundMessage"
  />
</template>

<script setup lang="ts">
import AiChatDrawer from './AiChatDrawer.vue'
import { useAiChatLauncher } from './useAiChatLauncher'
import './AiChatLauncher.less'

const props = withDefaults(defineProps<{
  hideFloatingLauncher?: boolean
  externalAnchorEl?: HTMLElement | null
}>(), {
  hideFloatingLauncher: false,
  externalAnchorEl: null,
})

const {
  canUseAi, showAiButton, active, localAgentChatView, agentList, activeClientId,
  parameters, bubbleConfig, bubbleUnreadCount, bubbleAriaLabel, drawerMounted, drawerRef,
  bubbleRef, bubbleStyle, resolvedAnchorRect, bubbleDockSide, isBubbleReady, isBubbleDragging,
  manualPanelSize, handleBubbleDragStart, handleBubbleClick, onClose, handlePanelAnchorDrag,
  handlePanelSizeChange, handleBackgroundMessage,
} = useAiChatLauncher(props)
</script>
