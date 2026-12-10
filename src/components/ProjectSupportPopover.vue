<template>
  <a-popover :title="t('ProjectExpansion.contactTitle')" trigger="click" placement="bottomRight">
    <template #content>
      <div class="project-support-popover__content">
        <QRCode :value="contactUrl" :size="112" aria-hidden="true" />
        <a :href="contactUrl" target="_blank" rel="noopener noreferrer">
          {{ t('ProjectExpansion.officialContact') }}
        </a>
      </div>
    </template>
    <slot />
  </a-popover>
</template>

<script setup lang="ts">
import { QRCode } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const contactUrl = 'https://www.jetlinks.cn/contact'
</script>

<style scoped>
.project-support-popover__content {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
}
</style>
