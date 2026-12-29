<template>
  <a-result status="403" title="403" :sub-title="subTitle">
    <template #extra>
      <div v-if="isModuleAppForbidden" class="error-403-actions">
        <a-button type="primary" @click="goProjectWorkbench">
          {{ t('Error403.backToWorkbench') }}
        </a-button>
        <a-button v-if="canGoRoleManagement" @click="goRoleManagement">
          {{ t('Error403.goToRoleManagement') }}
        </a-button>
      </div>
      <div v-else-if="noMenu" class="error-403-no-menu">
        <dl class="account-info">
          <div><dt>{{ t('PersonalCenter.nameLabel') }}</dt><dd>{{ userInfo.name || '—' }}</dd></div>
          <div><dt>{{ t('EditInfo.index.557023-5') }}</dt><dd>{{ userInfo.username || '—' }}</dd></div>
          <div>
            <dt>{{ t('EditInfo.index.557023-7') }}</dt>
            <dd v-if="roles.length" class="role-list">
              <a-tag v-for="role in roles" :key="role">{{ role }}</a-tag>
            </dd>
            <dd v-else>{{ Array.isArray(userInfo.roleList) && !userInfo.roleList.length ? t('PersonalCenter.unassignedRole') : '—' }}</dd>
          </div>
        </dl>
        <a-button v-if="canGoAccountCenter" type="primary" @click="goAccountCenter">
          {{ t('components.LayoutSidebarUser.accountCenter') }}
        </a-button>
      </div>
      <a-button v-else type="primary" @click="goHome">{{ t('Error.backHome') }}</a-button>
    </template>
  </a-result>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, inject, onMounted, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { routerKey, useRoute } from 'vue-router'
import { NO_MENU_REASON } from '@jetlinks-web-core/router/forbidden'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { getModuleAppIdFromPathname } from '@jetlinks-web-core/utils/project-path'
import { dimensionNames } from '@jetlinks-web-core/utils/user-dimensions'
import { navigateToErrorHome, navigateToErrorProjectRuntime } from '@jetlinks-web-core/views/Error/navigation'

defineOptions({ name: '403Page' })

const ROLE_MENU_CODE = 'system/Role'
const { t } = useI18n()
const route = useRoute()
const router = inject(routerKey, undefined)
const menu = useMenuStore()
const { userInfo } = storeToRefs(useUserStore())

const isModuleAppForbidden = computed(() => {
  if (typeof window === 'undefined') return false
  return Boolean(getModuleAppIdFromPathname(window.location.pathname, import.meta.env?.BASE_URL))
})
const noMenu = computed(() => !isModuleAppForbidden.value && route.query.reason === NO_MENU_REASON && menu.hasNoAccessibleMenu)
const canGoAccountCenter = computed(() => Boolean(menu.isProjectAccountHome))
const subTitle = computed(() => {
  if (isModuleAppForbidden.value) return t('Error403.moduleUnavailable')
  if (noMenu.value) return t('Error403.noMenus')
  return undefined
})
const roles = computed(() => [...new Set(dimensionNames(userInfo.value.roleList))])

// 模块应用 403 下「前往角色管理」默认 fail-closed，仅在确认账号拥有项目平台 system/Role 菜单权限时呈现。
const canGoRoleManagement = ref(false)
let probeGeneration = 0
let probeController: AbortController | undefined

const cancelRoleProbe = () => {
  probeController?.abort()
  probeController = undefined
}

const probeRoleAccess = async () => {
  cancelRoleProbe()
  const generation = ++probeGeneration
  canGoRoleManagement.value = false

  if (!isModuleAppForbidden.value || typeof menu.hasProjectMenuAccess !== 'function') {
    return
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : undefined
  probeController = controller
  try {
    const allowed = await menu.hasProjectMenuAccess(
      ROLE_MENU_CODE,
      controller ? { signal: controller.signal } : undefined,
    )
    if (generation !== probeGeneration || controller?.signal.aborted) return
    canGoRoleManagement.value = Boolean(allowed)
  } catch {
    if (generation !== probeGeneration || controller?.signal.aborted) return
    canGoRoleManagement.value = false
  } finally {
    if (probeController === controller) probeController = undefined
  }
}

onMounted(() => {
  void probeRoleAccess()
})

watch(isModuleAppForbidden, () => {
  void probeRoleAccess()
})

onScopeDispose(() => {
  probeGeneration += 1
  cancelRoleProbe()
})

const goHome = () => navigateToErrorHome()
const goAccountCenter = () => {
  if (router) {
    void router.push({ name: 'account/center', query: { tab: 'BasicInfo' } })
    return
  }
  navigateToErrorProjectRuntime('/account/center?tab=BasicInfo')
}
const goProjectWorkbench = () => navigateToErrorProjectRuntime('/workbench')
const goRoleManagement = () => navigateToErrorProjectRuntime('/system/Role')
</script>

<style scoped lang="less">
.error-403-no-menu {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  max-width: 100%;
}

.error-403-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
}

.account-info {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3) var(--space-6);
  max-width: 100%;
  margin: 0;
  padding: var(--space-3) var(--space-4);
  background: var(--shell-surface-subtle);
  border-radius: var(--r-2);
  text-align: start;

  > div, .role-list { display: flex; align-items: baseline; gap: var(--space-2); min-width: 0; }
  dt { flex: none; color: var(--text-color-secondary); }
  dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .role-list { flex-wrap: wrap; }
  .ant-tag { max-width: 100%; margin: 0; white-space: normal; }
}
@media (max-width: 576px) {
  .account-info { flex-direction: column; }
}
</style>
