<template>
  <div class="menu-panel">
    <div class="menu-style">
      <div class="menu-img">
        <img :src="Menu" alt="" aria-hidden="true" />
      </div>
      <div class="menu-info">
        <b class="menu-info__title">{{ $t("Menu.index.459633-0", [menusData.count]) }}</b>
        <div class="menu-info__desc">{{ $t("Menu.index.459633-2") }}</div>
      </div>
    </div>

    <a-alert v-if="loadError" type="error" show-icon :message="$t('InitMenu.loadFailed')">
      <template #action>
        <a-button size="small" :loading="loading" @click="getCloudMenu">{{ $t('PlatformSettings.retry') }}</a-button>
      </template>
    </a-alert>

    <a-spin :spinning="loading">
      <div v-if="tabGroups.length" class="menu-tree-panel">
        <a-tabs v-model:activeKey="activeTabKey" class="menu-owner-tabs">
          <a-tab-pane v-for="group in tabGroups" :key="group.key">
            <template #tab>
              <span class="menu-owner-tab">
                <span>{{ getTabLabel(group) }}</span>
                <span class="menu-owner-tab__count">{{ group.count }}</span>
              </span>
            </template>
          </a-tab-pane>
        </a-tabs>
        <a-table
          :key="activeTabKey"
          :data-source="activeMenus"
          :columns="columns"
          :pagination="false"
          :row-key="rowKey"
          :scroll="{ x: 640, y: '35rem' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'name'">
              {{ getMenuDisplayName(record) }}
            </template>
          </template>
        </a-table>
      </div>
      <CloudEmpty
        v-else-if="!loading && !loadError"
        class="menu-tree-empty"
        :description="$t('Menu.index.459633-4')"
      />
    </a-spin>
  </div>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ACCESS_AI_AGENT_CODE_DATA, USER_CENTER_MENU_DATA } from '../data/baseMenu'
import BaseMenuData, { mergeTrees, handleMenuOptions } from '../data'
import { updateMenus, systemVersion, queryModule, getSystemPermission } from '@jetlinks-web-core/api/initHome'
import { OpenMicroApp, OWNER_KEY } from '@jetlinks-web-core/utils/consts'
import { BASE_API } from '@jetlinks-web/constants'
import { useApplication } from '@jetlinks-web-core/store'
import { saveAgentList } from '@jetlinks-web-core/api/comm'
import { getAgentPagePointDeclarations } from '@jetlinks-web-core/utils/agent-page-points'
import { listSubscribedAppMetas, resolveModuleAppDisplayName } from '@jetlinks-web-core/layout/runtime/subscribedModules'
import { Menu } from '@jetlinks-web-core/assets/init-home'
import {
  APP_MENU_OWNER, BASE_MENU_OWNER, applyMenuDefaults, buildInitMenuPayloads, countLeafMenus,
  getMenuRowKey, groupMenusForInitTabs, normalizeMenuOwner, resolveActiveInitMenuTab, resolveMenuDisplayName,
  type MenuFilter, type MenuInitTabGroup, type MenuItem,
} from './utils'

const props = defineProps<{ filterMenu?: MenuFilter; queryProtocol?: boolean }>()
const { t: $t, te, locale } = useI18n()
const translateExists = typeof te === 'function' ? te : undefined
const app = useApplication()
const defaultOwner = normalizeMenuOwner(OWNER_KEY, BASE_MENU_OWNER)

const menusData = reactive({ count: 0, current: [] as MenuItem[] })
const loading = ref(true)
const loadError = ref(false)
const hasAgentPermission = ref(false)
const activeTabKey = ref('')

const orderedAppIds = computed(() => listSubscribedAppMetas().map(item => item.meta.appId))
const tabGroups = computed(() => groupMenusForInitTabs(menusData.current, defaultOwner, orderedAppIds.value))
const activeMenus = computed(() => tabGroups.value.find(group => group.key === activeTabKey.value)?.menus || [])
watch(tabGroups, groups => { activeTabKey.value = resolveActiveInitMenuTab(groups, activeTabKey.value) }, { immediate: true })

const columns = computed(() => [
  { dataIndex: 'code', title: $t('InitMenu.column.code'), ellipsis: true, fixed: 'left' as const },
  { dataIndex: 'name', title: $t('InitMenu.column.name'), ellipsis: true, fixed: 'left' as const },
  { dataIndex: 'url', title: $t('InitMenu.column.url'), ellipsis: true },
  { dataIndex: 'sortIndex', title: $t('InitMenu.column.sortIndex'), width: 100 },
])

const getTabLabel = (group: MenuInitTabGroup) => {
  void locale.value
  if (group.appId) {
    return resolveModuleAppDisplayName(group.appId, $t, translateExists)
  }
  if (group.owner === defaultOwner || group.owner === BASE_MENU_OWNER) return $t('InitMenu.owner.iot')
  if (group.owner === APP_MENU_OWNER) return $t('InitMenu.owner.app')
  return group.owner
}
const getMenuDisplayName = (record: MenuItem) => resolveMenuDisplayName(record, String(locale.value || ''))
const rowKey = (record: MenuItem) => getMenuRowKey(record, defaultOwner)

const getProvidersFn = async () => {
  const req: any = await systemVersion()
  if (req.success && req.result?.edition === 'community') return false
  try {
    const res = await queryModule()
    return res.success && res.result.length
  } catch {
    return false
  }
}

const getSystemPermissionData = async (BaseMenu: MenuItem[]) => {
  const hasProtocol = props.queryProtocol === false ? true : await getProvidersFn()
  const resp = await getSystemPermission()
  if (!resp.success) {
    loadError.value = true
    return
  }
  const _permission = resp.result.map((item: any) => JSON.parse(item).id)
  const permissionTree = filterMenuByPermission(_permission, BaseMenu, hasProtocol)
  const newTree = props.filterMenu ? await props.filterMenu(permissionTree) : permissionTree
  menusData.current = newTree
  menusData.count = menuCount(newTree)
  hasAgentPermission.value = _permission.includes('ai-agent-deploy')
}

/**
 * 过滤菜单
 */
const filterMenuByPermission = (
  permissions: string[],
  menus: MenuItem[],
  hasProtocol: boolean,
): MenuItem[] => {
  return menus.filter((item) => {
    let isShow = false
    if (item.showPage && item.showPage.length) {
      isShow = item.showPage.some((pItem) => permissions.includes(pItem))
    }
    if (item.buttons?.length) {
      item.buttons = item.buttons.filter((bItem) =>
        bItem.permissions?.some((permission) => permissions.includes(permission.permission)),
      )
    }
    if (item.children && item.children.length) {
      item.children = filterMenuByPermission(permissions, item.children, hasProtocol)
    }
    if (!hasProtocol && item.options?.hasProtocol) return false
    return isShow || !!item.children?.length
  })
}

/**
 * 计算菜单数量
 */
const menuCount = (menus: MenuItem[]) => countLeafMenus(menus)

const initMenu = async (): Promise<boolean> => {
  if (loading.value || loadError.value) return false
  // 菜单接口按顶层 owner 分批写入，保留每个 owner 下的完整子树。
  applyMenuDefaults(menusData.current, defaultOwner)
  const userCenterMenu = hasAgentPermission.value
    ? {
        ...USER_CENTER_MENU_DATA,
        buttons: USER_CENTER_MENU_DATA.buttons.some(button => button.id === ACCESS_AI_AGENT_CODE_DATA.id)
          ? USER_CENTER_MENU_DATA.buttons
          : [...USER_CENTER_MENU_DATA.buttons, ACCESS_AI_AGENT_CODE_DATA],
      }
    : USER_CENTER_MENU_DATA
  const menusByOwner = buildInitMenuPayloads(menusData.current, userCenterMenu, defaultOwner)

  try {
    // 并行提交所有 owner 分组，必须全部成功后才能继续保存后续初始化数据。
    const responses = await Promise.all([...menusByOwner.entries()].map(([owner, menus]) => updateMenus(menus, owner)))
    if (!responses.every((response) => response.success)) return false
    if (hasAgentPermission.value) {
      const resp = await saveAgentList(getAgentPagePointDeclarations())
      return resp.success
    }
    return true
  } catch {
    return false
  }
}

const getCloudMenu = async () => {
  loading.value = true
  loadError.value = false
  try {
    let bseMenus = await BaseMenuData(defaultOwner)
    if (app.appList.length > 0 && OpenMicroApp) {
      for (const item of app.appList.filter(entry => !entry.path.startsWith('http'))) {
        const _path = item.path.startsWith('/') ? item.path : '/' + item.path
        const resp = await fetch(`${window.location.protocol}//${document.location.host}${BASE_API}${_path}/baseMenu.json`)
        if (resp.ok) bseMenus = mergeTrees(bseMenus, handleMenuOptions(await resp.json(), item), defaultOwner)
      }
    }
    await getSystemPermissionData(bseMenus)
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

getCloudMenu()

defineExpose({ updateMenu: initMenu })
</script>
<style lang="less" scoped>
.menu-panel { display: flex; flex-direction: column; gap: var(--space-4); }
.menu-style { display: flex; align-items: center; gap: var(--space-4); }
.menu-info { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
.menu-info__title { color: var(--text-color); font-variant-numeric: tabular-nums; }
.menu-info__desc { color: var(--text-color-secondary); }
.menu-tree-panel { overflow: hidden; padding: var(--space-3) var(--space-4); background: var(--bg); border: 1px solid var(--line-strong); border-radius: var(--r-1); }
.menu-owner-tabs :deep(.ant-tabs-nav) { margin-bottom: var(--space-3); }
.menu-owner-tab { display: inline-flex; align-items: center; gap: var(--space-2); }
.menu-owner-tab__count { padding: 0 var(--space-2); border-radius: var(--r-2); background: var(--shell-surface-subtle); color: var(--text-color-secondary); font-size: var(--fs-12); font-variant-numeric: tabular-nums; }
.menu-tree-empty { padding: var(--space-6) 0; }
</style>
