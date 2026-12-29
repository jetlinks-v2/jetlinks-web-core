<script setup lang="ts">
import { computed, ref, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { resolvePublicAssetUrl } from '@jetlinks-web-core/utils/public-asset'
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { getUserAvatarToneClass, resolveUserAvatarInitial } from '@jetlinks-web-core/utils/user-avatar'
import LoginMethods from './LoginMethods/index.vue'
import { useBasicProfile } from './useBasicProfile'
import type { AccountCardItem, AccountCardProfile, AccountEditTarget } from '../types'

const props = defineProps({ profile: { type: Object as PropType<AccountCardProfile>, required: true } })
const emit = defineEmits<{ (event: 'edit', target: AccountEditTarget): void; (event: 'password'): void; (event: 'notification-settings'): void }>()
const { t } = useI18n()
const { saving, saveError, saveName, saveAvatar, copyAccountId, fields } = useBasicProfile(() => props.profile)
const nameError = ref('')

async function saveDisplayName(value: string) {
  const name = value.trim()
  nameError.value = !name ? t('PersonalCenter.nameRequired') : [...name].length > 20 ? t('PersonalCenter.nameTooLong', { count: [...name].length }) : ''
  if (nameError.value) return false
  const saved = await saveName(name)
  if (!saved) nameError.value = t('PersonalCenter.saveFailed')
  return saved
}

const avatarSrc = computed(() => getFileReadUrl(resolvePublicAssetUrl(props.profile.avatar)))
const avatarInitial = computed(() => resolveUserAvatarInitial(props.profile.name || props.profile.username))
const accountId = computed(() => props.profile.items.find(item => item.key === 'id')?.value || '')
const avatarToneClass = computed(() => getUserAvatarToneClass(props.profile.id || props.profile.username || props.profile.name))
const shortAccountId = computed(() => accountId.value.length > 10
  ? `${accountId.value.slice(0, 4)}…${accountId.value.slice(-6)}` : accountId.value)

const organizationFields = computed<AccountCardItem[]>(() => {
  const items = ['roles', 'orgs', 'createTime'].flatMap(key => {
    const item = props.profile.items.find(field => field.key === key)
    return item ? [item] : key === 'createTime' ? [{ key, label: t('PersonalCenter.createdAt'), value: '—' }] : []
  })
  // 最近登录来源于既有用户资料；缺失时不能用当前时间或活跃时间代替。
  return [...items, fields.value.find(item => item.key === 'loginTime') || { key: 'loginTime', label: t('PersonalCenter.latestLogin'), value: '—' }]
})
const organizationIcons: Record<string, string> = {
  roles: 'SafetyCertificateOutlined', orgs: 'ApartmentOutlined', createTime: 'CalendarOutlined', loginTime: 'ClockCircleOutlined',
}
const orgNote = computed(() => (
  organizationFields.value.some(item => item.unassigned) ? '' : t('PersonalCenter.orgNote')
))
</script>

<template>
  <div class="account-basic">
    <a-alert v-if="saveError" type="error" show-icon :message="$t('PersonalCenter.saveFailed')" />
    <ContentPanel :background="false" :padding="0" fill class="account-basic__profile">
      <div class="account-basic__profile-top">
        <div v-if="profile.canEdit && !saving" class="account-basic__avatar-uploader" :title="$t('PersonalCenter.changeAvatar')">
          <ImageUpload
            :value="profile.avatar || ''" :disabled="saving" :size="2" accept="image/jpeg,image/png"
            :border-style="{ border: 'none', borderRadius: 'var(--r-pill)' }"
            :style="{ padding: 0, background: 'transparent' }"
            :cropper-props="{ fixed: true, fixedNumber: [1, 1], autoCropWidth: 200, autoCropHeight: 200 }"
            @update:value="saveAvatar"
          >
            <template #content>
              <a-avatar :src="avatarSrc" class="account-basic__avatar jl-user-avatar" :class="avatarToneClass" aria-hidden="true" data-no-translate>{{ avatarInitial }}</a-avatar>
              <span class="account-basic__avatar-camera" aria-hidden="true"><AIcon type="CameraOutlined" /></span>
              <span class="account-basic__visually-hidden">{{ $t('PersonalCenter.changeAvatar') }}</span>
            </template>
          </ImageUpload>
        </div>
        <a-avatar v-else :src="avatarSrc" class="account-basic__avatar jl-user-avatar" :class="avatarToneClass" :aria-label="$t('AccountInfo.avatar')" data-no-translate>{{ avatarInitial }}</a-avatar>
        <div class="account-basic__identity">
          <div class="account-basic__name">
            <InputEditable
              v-if="profile.canEdit"
              :value="profile.name" trigger="icon" :label="$t('AccountCenter.editField', { field: $t('PersonalCenter.nameLabel') })"
              :max-length="20" :disabled="saving" :save="saveDisplayName" :error="nameError"
            />
            <span v-else>{{ profile.name }}</span>
          </div>
          <div v-if="profile.canEdit" class="account-basic__item-hint">{{ $t('PersonalCenter.nameHint') }}</div>
          <div class="account-basic__metadata">
            <span class="account-basic__field" :title="$t('PersonalCenter.usernameHint')">
              {{ $t('PersonalCenter.account') }}
              <span class="account-basic__mono" :title="profile.username" data-no-translate>{{ profile.username }}</span>
            </span>
            <span class="account-basic__field" :title="$t('PersonalCenter.accountIdHint')">
              {{ $t('PersonalCenter.accountIdLabel') }}
              <span class="account-basic__mono" :title="accountId" data-no-translate>{{ shortAccountId }}</span>
              <a-tooltip :title="$t('PersonalCenter.copyId')">
                <a-button type="text" size="small" class="account-basic__copy-btn" :aria-label="$t('PersonalCenter.copyId')" @click="copyAccountId(accountId)">
                  <template #icon><AIcon type="CopyOutlined" /></template>
                </a-button>
              </a-tooltip>
            </span>
          </div>
        </div>
      </div>

      <div class="account-basic__organization">
        <dl class="account-basic__fields">
          <div v-for="item in organizationFields" :key="item.key" class="account-basic__cell">
            <dt><AIcon :type="organizationIcons[item.key]" aria-hidden="true" />{{ item.label }}</dt>
            <dd>
              <a-tooltip v-if="item.tags?.length" :trigger="['hover', 'click']" placement="top" destroy-tooltip-on-hide>
                <template #title>
                  <div class="account-basic__tags-tooltip" tabindex="0">
                    <div v-for="(tag, index) in item.tags" :key="index" class="account-basic__tags-tooltip-item">{{ tag }}</div>
                  </div>
                </template>
                <a-button type="text" class="account-basic__tags-trigger">
                  <span class="account-basic__tags-summary">
                    <a-tag :bordered="false" class="account-basic__tag-first">{{ item.tags[0] }}</a-tag>
                    <a-tag v-if="item.tags.length > 1" :bordered="false" class="account-basic__tag-more">+{{ item.tags.length - 1 }}</a-tag>
                  </span>
                </a-button>
              </a-tooltip>
              <span v-else>{{ item.value }}</span>
            </dd>
          </div>
        </dl>
        <div v-if="orgNote" class="account-basic__item-hint account-basic__organization-note">{{ orgNote }}</div>
      </div>
    </ContentPanel>
    <LoginMethods :profile="profile" @edit="emit('edit', $event)" @password="emit('password')" @notification-settings="emit('notification-settings')" />
  </div>
</template>

<style scoped lang="less">
.account-basic {
  --account-avatar-size: 5rem;
  container: account-basic / inline-size;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;

  &__profile-top { display: flex; align-items: center; gap: var(--space-6); }
  &__identity { flex: 1; min-width: 0; }
  &__name {
    max-width: 32rem;
    font-size: var(--fs-22);
    font-weight: 600;
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
    color: var(--text-color);
  }
  &__name :deep(.input-editable:has(.is-editing)) { width: 100%; }
  &__name :deep(.input-editable__action) { color: var(--text-color-secondary); }
  &__name :deep(.input-editable__error) { font-size: var(--fs-13); font-weight: 400; }
  &__item-hint { font-size: var(--fs-12); color: var(--text-color-secondary); line-height: var(--lh-relaxed); }
  &__metadata, &__field { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
  &__metadata {
    gap: var(--space-3);
    margin-top: var(--space-2);
    color: var(--text-color-secondary);
    font-size: var(--fs-13);
  }
  &__field { white-space: nowrap; }
  &__field + &__field { flex-shrink: 0; }
  &__field + &__field::before {
    content: '';
    height: 1em;
    border-inline-start: 1px solid var(--line);
    margin-inline-end: var(--space-1);
  }
  &__mono {
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--font-mono);
    color: var(--text-color);
  }
  &__copy-btn.ant-btn { flex: none; color: var(--text-color-secondary); }
  &__avatar-uploader {
    width: var(--account-avatar-size);
    height: var(--account-avatar-size);
    flex: none;
    :deep(.ant-upload.ant-upload-select.ant-upload-select-picture-card) { margin: 0; border: 0; background: transparent; }
    :deep(.ant-upload[role='button']:focus-visible) { outline: 2px solid var(--jet-theme-primary); outline-offset: -2px; border-radius: var(--r-pill); }
    &:hover .account-basic__avatar-camera, &:focus-within .account-basic__avatar-camera { opacity: 1; }
  }
  &__avatar.ant-avatar {
    flex: none;
    width: var(--account-avatar-size);
    height: var(--account-avatar-size);
    line-height: var(--account-avatar-size);
    font-size: var(--fs-32);
    font-weight: 600;
  }
  &__avatar-camera {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 45%);
    color: white;
    font-size: var(--fs-22);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--duration-fast) ease;
  }
  &__visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  &__organization {
    margin-top: var(--space-5);
    padding: var(--space-4) var(--space-5);
    border-radius: var(--r-5);
    background: var(--shell-surface-subtle);
  }
  &__fields {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    row-gap: var(--space-4);
    margin: 0;
  }
  &__cell {
    min-width: 0;
    padding-inline: var(--space-5);
    border-inline-start: 1px solid var(--shell-divider, var(--line));
    &:first-child { border: 0; padding-inline-start: 0; }
    &:last-child { padding-inline-end: 0; }
    dt { display: flex; align-items: center; gap: var(--space-2); font-size: var(--fs-13); color: var(--text-color-secondary); }
    dd {
      margin: var(--space-2) 0 0;
      color: var(--text-color);
      font-size: var(--fs-14);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
  }
  &__tags-trigger.ant-btn { max-width: 100%; height: auto; padding: 0; border: 0; vertical-align: top; }
  &__tags-trigger:focus-visible { outline: 2px solid var(--jet-theme-primary); outline-offset: 2px; }
  &__tags-summary { display: flex; align-items: center; gap: var(--space-1); min-width: 0; }
  &__tags-summary .ant-tag { margin: 0; border-radius: var(--r-2); background: var(--bg); color: var(--text-color); }
  &__tag-first.ant-tag { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &__tag-more.ant-tag { flex: none; }
  &__tags-tooltip { max-width: min(20rem, 75vw); max-height: 15rem; overflow: auto; }
  &__tags-tooltip-item { overflow-wrap: anywhere; line-height: var(--lh-relaxed); }
  &__organization-note { margin-top: var(--space-4); }
}
@container account-basic (max-width: 52rem) {
  .account-basic__fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .account-basic__cell:nth-child(odd) { border: 0; padding-inline-start: 0; }
  .account-basic__cell:nth-child(even) { padding-inline-end: 0; }
}
@container account-basic (max-width: 38rem) {
  .account-basic__profile-top { align-items: flex-start; gap: var(--space-4); }
  .account-basic__metadata { flex-direction: column; align-items: flex-start; gap: var(--space-1); }
  .account-basic__field { max-width: 100%; }
  .account-basic__field + .account-basic__field::before { display: none; }
}
@container account-basic (max-width: 25rem) {
  .account-basic__profile-top { gap: var(--space-3); }
  .account-basic__cell { padding-inline: var(--space-3); }
  .account-basic__cell dd { font-size: var(--fs-13); }
}
@container account-basic (max-width: 21rem) {
  .account-basic__profile-top { flex-direction: column; }
  .account-basic__identity { width: 100%; }
  .account-basic__fields { grid-template-columns: minmax(0, 1fr); }
  .account-basic__fields .account-basic__cell { padding-inline: 0; border: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .account-basic__avatar-camera { transition: none; }
}
</style>
