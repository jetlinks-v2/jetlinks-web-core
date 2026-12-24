<script setup lang="ts">
import { useI18n } from 'vue-i18n'
defineProps<{ valid: boolean; next?: string }>()
defineEmits<{ finish: []; cancel: [] }>()
const { t } = useI18n()
</script>

<template>
  <span class="operation-controls">
    <a-button type="link" size="small" :disabled="!next && !valid" :title="next || t('components.ProcessEditor.apply')"
      :aria-label="next || t('components.ProcessEditor.apply')" @click="$emit('finish')">
      <AIcon :type="next ? 'ArrowRightOutlined' : 'CheckOutlined'" />
    </a-button>
    <a-button type="text" size="small" :title="t('components.ProcessEditor.cancel')" :aria-label="t('components.ProcessEditor.cancel')"
      @click="$emit('cancel')"><AIcon type="CloseOutlined" /></a-button>
  </span>
</template>

<style scoped>
.operation-controls { display: flex; align-items: center; justify-content: flex-end; gap: 2px; min-height: var(--step-line); }
.operation-controls .ant-btn { padding-inline: 4px; }
.operation-controls .ant-btn-text { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
</style>
