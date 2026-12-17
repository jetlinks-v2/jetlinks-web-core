<template>
  <a-tooltip v-if="visible" :title="tooltipText">
    <a-badge size="small" :count="unreadCount" :overflow-count="99" :offset="[-4, 5]">
      <button
        ref="buttonRef"
        type="button"
        class="project-shell-header__action project-shell-header__ai-action"
        :class="{ 'is-active': active }"
        :aria-label="tooltipText"
        :aria-expanded="active"
        @click="toggle"
      >
        <svg
          width="18" height="18" viewBox="0 0 16 16" fill="none"
          stroke="currentColor" stroke-width="1.4" stroke-linecap="round"
          stroke-linejoin="round" aria-hidden="true"
        >
          <path d="M8 2.1c3.4 0 6 2.3 6 5.2s-2.6 5.2-6 5.2c-.7 0-1.4-.1-2-.3L3 13.6l.7-2.6C2.7 10 2 8.7 2 7.3 2 4.4 4.6 2.1 8 2.1z" />
          <path d="M8 4.8c.3 1.4.9 2 2.3 2.3-1.4.3-2 .9-2.3 2.3-.3-1.4-.9-2-2.3-2.3 1.4-.3 2-.9 2.3-2.3z" />
        </svg>
      </button>
    </a-badge>
  </a-tooltip>
</template>

<script setup lang="ts">
import { useProjectHeaderAiAction, useProjectHeaderAiAnchor } from '../../hooks/useProjectHeaderAiAction'

const buttonRef = useProjectHeaderAiAnchor()
const { visible, active, unreadCount, tooltipText, toggle } = useProjectHeaderAiAction()
</script>
