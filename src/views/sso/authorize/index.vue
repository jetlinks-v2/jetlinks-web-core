<template>
  <AuthorizationCard :title="t('auth.index.559799-0')">
    <template v-if="failure">
      <a-alert type="error" show-icon :message="failure" role="alert" />
      <a-space class="actions" wrap>
        <a-button v-if="entry.appId" type="primary" @click="retry">{{ t('Sso.retry') }}</a-button>
        <a-button :href="entry.login">{{ t('Sso.back') }}</a-button>
      </a-space>
    </template>
    <a-space v-else role="status"><a-spin />{{ t('Sso.pending') }}</a-space>
  </AuthorizationCard>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AuthorizationCard from './AuthorizationCard.vue'
import { completeAuthorization, readEntry, startAuthorization } from './entry'

const { t } = useI18n()
const route = useRoute()
const entry = ref(readEntry(route.query, route.params))
const failure = ref('')

function retry() {
  failure.value = ''
  try {
    window.location.replace(startAuthorization(entry.value))
  } catch {
    failure.value = t('Sso.failed')
  }
}

watch(() => route.fullPath, () => {
  entry.value = readEntry(route.query, route.params)
  const current = entry.value
  if (current.error) {
    failure.value = t('Sso.rejected', { reason: current.error })
  } else if (!current.appId) {
    failure.value = t('Sso.missingApp')
  } else if (!current.authorized) {
    retry()
  } else {
    try {
      const target = completeAuthorization(current)
      if (target) window.location.replace(target)
      else failure.value = t('Sso.missingSession')
    } catch {
      failure.value = t('Sso.failed')
    }
  }
}, { immediate: true })
</script>

<style scoped>
.actions { margin-top: var(--space-6); }
</style>
