<template>
  <div
    ref="bubbleRef"
    v-if="canUseAi && !hideFloatingLauncher"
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
import { RobotOutlined } from '@ant-design/icons-vue'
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
  canUseAi, showAiButton, showAiDrawer, active, localAgentChatView, agentList, activeClientId,
  parameters, bubbleConfig, bubbleUnreadCount, bubbleAriaLabel, drawerMounted, drawerRef,
  bubbleRef, bubbleStyle, resolvedAnchorRect, bubbleDockSide, isBubbleReady, isBubbleDragging,
  manualPanelSize, handleBubbleDragStart, handleBubbleClick, onClose, handlePanelAnchorDrag,
  handlePanelSizeChange, handleBackgroundMessage,
} = useAiChatLauncher(props)
</script>
