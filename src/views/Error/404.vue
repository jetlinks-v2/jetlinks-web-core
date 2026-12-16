<template>
  <a-result status="404" title="404">
    <template #extra>
      <a-button type="primary" @click="goHome">{{ t('Error.backHome') }}</a-button>
    </template>
  </a-result>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { navigateToErrorHome } from '@jetlinks-web-core/views/Error/navigation'

defineOptions({ name: '404Page' })

const { t } = useI18n()
const goHome = () => navigateToErrorHome()
</script>
