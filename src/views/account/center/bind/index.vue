<template>
  <AuthorizationCard :title="t('bind.index.350992-0')">
    <a-space v-if="loading" role="status"><a-spin />{{ t('Sso.loading') }}</a-space>
    <div v-else class="binding">
      <a-alert v-if="error" type="error" show-icon :message="error" role="alert" />
      <template v-if="info">
        <div class="context">
          <AIcon type="SafetyCertificateOutlined" aria-hidden="true" />
          {{ t('Sso.context', { app: appName }) }}
        </div>
        <div class="accounts">
          <template v-if="user && !usePassword">
            <div class="identity">
              <a-avatar :size="40" :src="getFileReadUrl(user.avatar) || logo" />
              <small>{{ t('Sso.current') }}</small>
              <strong>{{ user.name || user.username }}</strong>
              <span v-if="user.name && user.name !== user.username">{{ user.username }}</span>
            </div>
            <AIcon type="LinkOutlined" class="connector" aria-hidden="true" />
          </template>
          <div class="identity">
            <a-avatar :size="40" :src="getFileReadUrl(info.result?.avatar) || providerIcon" />
            <small>{{ t('Sso.thirdParty') }}</small>
            <strong>{{ info.result?.name || info.result?.userId || appName }}</strong>
            <span v-if="info.result?.name && info.result.userId">{{ info.result.userId }}</span>
          </div>
        </div>
        <a-form v-if="usePassword" layout="vertical" :model="form" :disabled="submitting" @finish="submit">
          <a-form-item name="username" :label="t('bind.index.350992-6')" :rules="[{ required: true, whitespace: true, message: t('bind.index.350992-7') }]">
            <a-input v-model:value="form.username" size="large" autocomplete="username" :placeholder="t('bind.index.350992-7')" />
          </a-form-item>
          <a-form-item name="password" :label="t('bind.index.350992-8')" :rules="[{ required: true, message: t('bind.index.350992-9') }]">
            <a-input-password v-model:value="form.password" size="large" autocomplete="current-password" :placeholder="t('bind.index.350992-9')" />
          </a-form-item>
          <a-form-item v-if="captcha" name="verifyCode" :label="t('bind.index.350992-11')" :rules="[{ required: true, message: t('bind.index.350992-10') }]">
            <div class="captcha">
              <a-input v-model:value="form.verifyCode" size="large" autocomplete="off" :placeholder="t('bind.index.350992-10')" />
              <a-button size="large" :aria-label="t('Sso.refresh')" @click="refreshCaptcha"><img :src="captcha.base64" alt="" /></a-button>
            </div>
          </a-form-item>
          <a-button v-if="!ready" block :loading="refreshing" @click="refreshCaptcha">{{ t('Sso.refresh') }}</a-button>
          <a-button v-else type="primary" size="large" block html-type="submit" :loading="submitting">{{ t('bind.index.350992-12') }}</a-button>
        </a-form>
        <a-button v-else type="primary" size="large" block :loading="submitting" @click="submit">{{ t('Sso.bindCurrent') }}</a-button>
        <a-button v-if="user" type="link" block :disabled="submitting || refreshing" @click="switchAccount">
          {{ t(usePassword ? 'Sso.useCurrent' : 'Sso.other') }}
        </a-button>
      </template>
      <a-space v-else wrap>
        <a-button v-if="entry.bindCode" type="primary" @click="load">{{ t('Sso.reload') }}</a-button>
        <a-button :href="entry.login">{{ t('Sso.back') }}</a-button>
      </a-space>
    </div>
  </AuthorizationCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import AuthorizationCard from '@jetlinks-web-core/views/sso/authorize/AuthorizationCard.vue'
import logo from '@jetlinks-web-core/assets/bindPage/jetlinksLogo.png'
import wechat from '@jetlinks-web-core/assets/bindPage/wechat-webapp.png'
import dingTalk from '@jetlinks-web-core/assets/bindPage/dingtalk.png'
import thirdParty from '@jetlinks-web-core/assets/apply/third-party.png'
import { useBinding } from './useBinding'

defineOptions({ name: 'AccountBind' })
const { t } = useI18n()
const { entry, info, user, form, captcha, usePassword, loading, submitting, refreshing, ready, error, load, refreshCaptcha, switchAccount, submit } = useBinding()
const icons = new Map([['dingtalk-ent-app', dingTalk], ['wechat-webapp', wechat]])
const provider = computed(() => info.value?.applicationProvider || entry.value.appProvider)
const providerIcon = computed(() => icons.get(provider.value) || thirdParty)
const appName = computed(() => info.value?.applicationName || provider.value || entry.value.appId || t('Sso.thirdParty'))
</script>

<style lang="less" scoped>
.binding, .identity {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.context, .accounts, .captcha {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.context {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--r-3);
  color: var(--jet-theme-primary);
  background: var(--jet-theme-primary-soft);
}

.accounts { align-items: stretch; }
.connector { align-self: center; color: var(--jet-theme-text-secondary); }
.identity {
  flex: 1;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: var(--space-4);
  gap: var(--space-1);
  border: 1px solid var(--jet-theme-border-secondary);
  border-radius: var(--r-3);
  text-align: center;
  color: var(--jet-theme-text-secondary);

  small { margin-top: var(--space-2); font-size: var(--fs-12); }
  strong { color: var(--jet-theme-text-title); font-size: var(--fs-16); }
}

.captcha {
  input { min-width: 0; }
  button { padding-inline: var(--space-1); }
  img { display: block; max-width: 100%; }
}

@media (max-width: 30rem) {
  .accounts { flex-direction: column; gap: var(--space-2); }
  .binding :deep(.ant-btn) { white-space: normal; height: auto; min-height: 2.5rem; }
}
</style>
