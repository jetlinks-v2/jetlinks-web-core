<script setup lang="ts">
import type { PropType } from 'vue'
import { USER_CENTER_MENU_CODE, USER_CENTER_MENU_BUTTON_CODE } from '@jetlinks-web-core/utils/consts'
import type { AccountCardProfile, AccountEditTarget } from '../../types'
import LoginMethodRow from './LoginMethodRow.vue'
import SsoAuthorization from '../BindThirdAccount/SsoAuthorization.vue'
import { useLoginMethods, type LoginMethodEntry } from './useLoginMethods'

const props = defineProps({ profile: { type: Object as PropType<AccountCardProfile>, required: true } })
const emit = defineEmits<{ (event: 'edit', target: AccountEditTarget): void; (event: 'password'): void; (event: 'notification-settings'): void }>()
const { entries, loading, failed, unbinding, load, canBindSso, bind, unbind, binding, authorizationUrl, bindingState, closeBinding, ssoSettings, canManageSso, openSsoSettings } = useLoginMethods(() => props.profile)
</script>

<template>
  <ContentPanel id="login-methods" :background="false" :padding="0" fill class="login-methods">
    <template #title>
      <h2 class="login-methods__heading">
        <AIcon type="SafetyCertificateOutlined" aria-hidden="true" />
        {{ $t('PersonalCenter.loginMethods') }}
      </h2>
    </template>
    <i18n-t keypath="PersonalCenter.loginMethodsNote" tag="div" class="login-methods__note">
      <template #settings>
        <a-typography-link v-if="canManageSso" @click="openSsoSettings">{{ ssoSettings.label }}</a-typography-link>
        <span v-else>{{ ssoSettings.label }}</span>
      </template>
    </i18n-t>
    <a-alert v-if="failed" type="warning" show-icon :message="$t('PersonalCenter.bindingFailed')" class="login-methods__alert">
      <template #action><a-button type="link" @click="load">{{ $t('AccountCenter.retry') }}</a-button></template>
    </a-alert>
    <a-list :data-source="entries" :loading="loading" :bordered="false" :split="false" class="login-methods__list">
      <template #renderItem="{ item: entry }: { item: LoginMethodEntry }">
        <LoginMethodRow :entry="entry">
          <template v-if="entry.kind === 'mobile' || entry.kind === 'email'" #description>
            <i18n-t :keypath="entry.descriptionKey || ''" tag="span">
              <template #settings><a-typography-link @click="emit('notification-settings')">{{ $t('PersonalCenter.notifications') }}</a-typography-link></template>
            </i18n-t>
          </template>
          <j-permission-button
            v-if="entry.kind === 'password'"
            shape="round"
            :has-permission="profile.passwordByIdentity ? undefined : `${USER_CENTER_MENU_CODE}:${USER_CENTER_MENU_BUTTON_CODE}`"
            :aria-label="$t('AccountInfo.editPassword')"
            @click="emit('password')"
          >
            {{ $t('PersonalCenter.edit') }}
          </j-permission-button>
          <a-button
            v-else-if="entry.kind === 'mobile' || entry.kind === 'email'"
            shape="round"
            :type="profile.contacts?.[entry.kind]?.value ? 'default' : 'primary'"
            :disabled="!profile.canEdit"
            :aria-label="$t(profile.contacts?.[entry.kind]?.value ? 'PersonalCenter.editContact' : 'PersonalCenter.bindContact', { contact: entry.label })"
            @click="emit('edit', entry.kind === 'mobile' ? 'phone-section' : 'email-section')"
          >
            {{ $t(profile.contacts?.[entry.kind]?.value ? 'PersonalCenter.edit' : 'PersonalCenter.bind') }}
          </a-button>
          <template v-else-if="entry.binding">
            <a-popconfirm v-if="entry.binding.bound" :title="$t('BindThirdAccount.index.483756-3')" @confirm="unbind(entry.binding.id)">
              <a-button shape="round" :loading="unbinding === entry.binding.id" :disabled="!!unbinding">
                {{ $t('PersonalCenter.unbind') }}
              </a-button>
            </a-popconfirm>
            <a-tooltip v-else :title="!canBindSso(entry.binding) ? $t('PersonalCenter.bindingUnsupported') : undefined">
              <a-button shape="round" type="primary" :disabled="!canBindSso(entry.binding)" :aria-label="$t('PersonalCenter.bindContact', { contact: entry.label })" @click="bind(entry.binding)">
                {{ $t('PersonalCenter.bind') }}
              </a-button>
            </a-tooltip>
          </template>
        </LoginMethodRow>
      </template>
    </a-list>
  </ContentPanel>
  <SsoAuthorization :binding="binding" :state="bindingState" :url="authorizationUrl" @close="closeBinding" @retry="binding && bind(binding)" />
</template>

<style scoped>
.login-methods :deep(> .content-panel__header) { margin-bottom: var(--space-1); }
.login-methods__heading {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--fs-17);
  font-weight: 600;
  line-height: var(--lh-normal);
  color: var(--text-color);
}
.login-methods__note {
  margin-bottom: var(--space-3);
  font-size: var(--fs-13);
  line-height: var(--lh-relaxed);
  color: var(--text-color-secondary);
}
.login-methods__alert { margin-bottom: var(--space-3); }
.login-methods__list { min-width: 0; margin-inline: calc(-1 * var(--space-3)); }
.login-methods__list :deep(.ant-list-item-action .ant-btn-round) {
  min-width: 4rem;
  border-radius: var(--r-pill);
}
</style>
