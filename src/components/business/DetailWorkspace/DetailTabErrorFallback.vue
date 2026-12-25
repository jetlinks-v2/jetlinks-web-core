<template>
  <div class="detail-tab-error" role="alert">
    <a-alert
      type="error"
      show-icon
      :message="message || t('components.DetailWorkspace.tabLoadFailed')"
    >
      <template v-if="onRetry" #action>
        <a-button size="small" @click="handleRetry">
          {{ t('components.DetailWorkspace.retry') }}
        </a-button>
      </template>
    </a-alert>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineOptions({ name: 'DetailTabErrorFallback' })

const props = defineProps<{
  message?: string
  onRetry?: () => void
}>()

const { t } = useI18n()

function handleRetry() {
  props.onRetry?.()
}
</script>

<style scoped lang="less">
.detail-tab-error {
  padding: var(--space-4) var(--space-6);
}
</style>
