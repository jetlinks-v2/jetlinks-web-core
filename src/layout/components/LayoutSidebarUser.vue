<template>
  <div
    class="layout-sidebar-user"
    :class="{ 'layout-sidebar-user--collapsed': collapsed, 'layout-sidebar-user--sider': variant === 'sider' }"
  >
    <a-dropdown
      v-model:open="open"
      :placement="variant === 'sider' ? 'topLeft' : 'bottomRight'"
      :trigger="['click']"
      overlay-class-name="layout-sidebar-user-overlay"
    >
      <a-tooltip :title="variant === 'sider' && collapsed && !open ? displayName : ''" placement="right">
        <a-button
          class="layout-sidebar-user__card"
          :class="{ 'is-active': variant === 'sider' && isAccountCenterActive }"
          :aria-expanded="open"
          :aria-current="variant === 'sider' && isAccountCenterActive ? 'page' : undefined"
          :aria-label="variant === 'sider'
            ? `${$t('components.LayoutSidebarUser.accountCenter')}：${displayName}`
            : $t('components.LayoutSidebarUser.accountCenter')"
        >
          <a-avatar :size="variant === 'sider' ? 34 : 36" :src="avatar" class="layout-sidebar-user__avatar jl-user-avatar" :class="avatarToneClass">
            <template #icon><span translate="no" data-no-translate>{{ avatarText }}</span></template>
          </a-avatar>
          <span v-if="variant === 'sider' && !collapsed" class="layout-sidebar-user__trigger-info" data-no-translate>
            <span class="layout-sidebar-user__trigger-name">{{ displayName }}</span>
            <span class="layout-sidebar-user__trigger-account">{{ account }}</span>
          </span>
        </a-button>
      </a-tooltip>

      <template #overlay>
        <div class="layout-sidebar-user__menu">
          <div class="layout-sidebar-user__summary">
            <a-avatar :size="48" :src="avatar" class="layout-sidebar-user__avatar layout-sidebar-user__summary-avatar jl-user-avatar" :class="avatarToneClass">
              <template #icon><span translate="no" data-no-translate>{{ avatarText }}</span></template>
            </a-avatar>
            <div class="layout-sidebar-user__summary-content">
              <div class="layout-sidebar-user__title-row">
                <span class="layout-sidebar-user__name" :title="displayName" translate="no" data-no-translate>{{ displayName }}</span>
              </div>
              <div class="layout-sidebar-user__account-row">
                <span class="layout-sidebar-user__account" :title="`${$t('AccountInfo.basicUsername')}：${account}`">
                  {{ account }}
                </span>
              </div>
              <div v-if="primaryRole" class="layout-sidebar-user__roles-row">
                <a-tag class="layout-sidebar-user__role-tag" :bordered="false">
                  <j-ellipsis class="layout-sidebar-user__role-name">{{ primaryRole }}</j-ellipsis>
                </a-tag>
                <a-tooltip v-if="extraRoleCount > 0" placement="bottom">
                  <template #title>
                    <div class="layout-sidebar-user__roles-tooltip">
                      <div class="layout-sidebar-user__roles-tooltip-title">{{ $t('AccountInfo.roles') }}：</div>
                      <div v-for="role in roleList" :key="role" class="layout-sidebar-user__roles-tooltip-item">
                        {{ role }}
                      </div>
                    </div>
                  </template>
                  <a-tag class="layout-sidebar-user__role-tag layout-sidebar-user__role-tag--more" :bordered="false">
                    +{{ extraRoleCount }}
                  </a-tag>
                </a-tooltip>
              </div>
            </div>
          </div>
          <div class="layout-sidebar-user__divider" />
          <div class="layout-sidebar-user__menu-content">
            <RegistryComponent pageCode="layout" code="sidebarUserMenu" @click="open = false">
              <a-button
                v-for="entry in menuEntries"
                :key="entry.key"
                class="layout-sidebar-user__menu-item"
                type="text"
                @click="goAccountCenter(entry.key)"
              >
                <AIcon v-if="entry.icon" class="layout-sidebar-user__menu-icon" :type="entry.icon" aria-hidden="true" />
                <span class="layout-sidebar-user__menu-text">{{ entry.label }}</span>
                <a-badge v-if="entry.count" size="small" :count="entry.count" :overflow-count="BADGE_OVERFLOW_COUNT" />
              </a-button>
            </RegistryComponent>
          </div>
          <div class="layout-sidebar-user__divider" />
          <div class="layout-sidebar-user__footer">
            <a-button
              class="layout-sidebar-user__menu-item layout-sidebar-user__menu-item--logout"
              type="text"
              :loading="logoutLoading"
              :disabled="logoutLoading"
              :aria-busy="logoutLoading"
              @click="handleLogout"
            >
              <AIcon v-if="!logoutLoading" class="layout-sidebar-user__menu-icon" type="LogoutOutlined" aria-hidden="true" />
              <span class="layout-sidebar-user__menu-text">{{ $t('components.LayoutSidebarUser.logout') }}</span>
            </a-button>
          </div>
        </div>
      </template>
    </a-dropdown>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { BADGE_OVERFLOW_COUNT } from './noticeUtils'
import { useLayoutSidebarUser } from './useLayoutSidebarUser'

defineOptions({ name: 'LayoutSidebarUser' })

defineProps({
  variant: {
    type: String as PropType<'header' | 'sider'>,
    default: 'header',
  },
  collapsed: {
    type: Boolean,
    default: false
  }
})

const { t: $t } = useI18n()
const {
  open, logoutLoading, displayName, account, roleList, primaryRole, extraRoleCount,
  avatar, avatarText, avatarToneClass, menuEntries, isAccountCenterActive, goAccountCenter, handleLogout,
} = useLayoutSidebarUser()
</script>

