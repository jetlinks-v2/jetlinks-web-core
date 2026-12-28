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
import { publishSsoPopupResult } from '@jetlinks-web-core/utils/application-sso'
import { completeAuthorization, readEntry, resolvePopupAuthorizationResult, startAuthorization } from './entry'

const { t } = useI18n()
const route = useRoute()
const entry = ref(readEntry(route.query, route.params))
const failure = ref('')
let redirected = false
const errorKeys = new Map([
  ['error.sso_source_notfound', 'Sso.sourceNotFound'],
  ['error.user_already_exists', 'Sso.userAlreadyExists'],
  ['error.sso_state_invalid', 'Sso.invalidState'],
  ['error.sso_user_disabled', 'Sso.userDisabled'],
  ['access_denied', 'Sso.accessDenied'],
])

function redirect(target: string) {
  window.location.replace(target)
  redirected = true
}

function retry() {
  failure.value = ''
  try {
    redirect(startAuthorization(entry.value))
  } catch {
    failure.value = t('Sso.failed')
  }
}

watch(() => route.fullPath, () => {
  // Hash 跳转后组件可能尚未卸载，不能用目标路由的参数重新判断授权结果。
  if (redirected || (typeof route.path === 'string' && !/^\/sso\/authorize(?:\/|$)/.test(route.path))) return
  entry.value = readEntry(route.query, route.params)
  const current = entry.value
  if (current.error) {
    const key = errorKeys.get(current.error)
    failure.value = t('Sso.rejected', { reason: key ? t(key) : current.error })
  } else if (!current.appId) {
    failure.value = t('Sso.missingApp')
  } else if (!current.authorized) {
    retry()
  } else {
    try {
      if (current.ssoAttempt) {
        // 弹窗 SSO 只透传本次授权凭证给发起方，不提前修改共享项目存储，防止旧弹窗覆盖新尝试会话。
        const result = resolvePopupAuthorizationResult(current)
        if (result) {
          publishSsoPopupResult(current.ssoAttempt, result)
          redirected = true
          window.close()
        } else {
          failure.value = t('Sso.missingSession')
        }
        return
      }
      const target = completeAuthorization(current)
      if (target) redirect(target)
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
