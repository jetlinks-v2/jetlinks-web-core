<template>
  <main class="application-entry-page">
    <a-spin v-if="loading" :tip="t('applicationEntry.loading')" />
    <a-result v-else status="error" :title="t('applicationEntry.failed')" :sub-title="errorMessage">
      <template #extra>
        <a-button type="primary" @click="retry">{{ t('components.DocumentHelp.retry') }}</a-button>
      </template>
    </a-result>
  </main>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useApplicationEntry } from './useApplicationEntry'

const { t } = useI18n()
const { loading, errorMessage, retry } = useApplicationEntry()
</script>

<style scoped>
.application-entry-page {
  display: grid;
  min-height: 100vh;
  padding: var(--space-5);
  place-items: center;
}
</style>
