<template>
  <a-tooltip v-if="visible" :title="tooltipText">
    <a-badge size="small" :count="unreadCount" :overflow-count="99" :offset="[-2, 1]">
      <button
        ref="buttonRef"
        type="button"
        class="project-shell-header__action project-shell-header__ai-action"
        :class="{ 'is-active': active }"
        :aria-label="tooltipText"
        :aria-expanded="active"
        @click="toggle"
      >
        <picture class="flex">
          <source media="(prefers-reduced-motion: reduce)" :srcset="`${aiChatIcon}#still`" />
          <img :src="aiChatIcon" width="28" height="28" alt="" draggable="false" />
        </picture>
      </button>
    </a-badge>
  </a-tooltip>
</template>

<script setup lang="ts">
import aiChatIcon from '../../../assets/layout/ai-chat.svg'
import { useProjectHeaderAiAction, useProjectHeaderAiAnchor } from '../../hooks/useProjectHeaderAiAction'

const buttonRef = useProjectHeaderAiAnchor()
const { visible, active, unreadCount, tooltipText, toggle } = useProjectHeaderAiAction()
</script>
