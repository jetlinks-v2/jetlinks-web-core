<template>
  <DashBoardCanvas :key="canvasKey" :model-value="dashboard" :catalog="catalog" :templates="base.components"
    :editable="canEdit" :layout-editable="canEdit" :preview-mode="false" @update:model-value="save">
    <template v-if="$slots.widget" #widget="slotProps"><slot name="widget" v-bind="slotProps" /></template>
  </DashBoardCanvas>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { getRequestBaseApi } from '@jetlinks-web-core/utils/request-context'
import DashBoardCanvas from './DashBoardCanvas.vue'
import { applyGridLayout, getGridSettings } from './utils/layout'
import { readDashboardLayout } from './utils/layoutStorage'
import { parsePersonalDashboard, restorePersonalDashboard, savePersonalDashboard, type PersonalDashboard } from './utils/personalDashboard'
import type { DashboardCatalog, DashboardValue } from './types'

const props = defineProps<{ pageCode: string; modelValue: DashboardValue; catalog: DashboardCatalog; storageKey?: string; legacyStorageKeys?: readonly string[] }>()
const auth = useAuthStore(), user = useUserStore(), route = useRoute()
const key = computed(() => props.pageCode && props.storageKey && user.userInfo.id
  ? 'personal-dashboard:v1:' + JSON.stringify([user.userInfo.id, getRequestBaseApi(), getProjectCodeFromLocation(),
    route.params.projectId ?? route.query.projectId ?? '', props.pageCode, props.storageKey]) : undefined)
const canEdit = computed(() => !!key.value && auth.hasPermission(props.pageCode + ':dashboardEdit'))
// 切换菜单、账号或撤销权限时，销毁之前的编辑抽屉及未提交的拖动。
const canvasKey = computed(() => JSON.stringify([key.value, canEdit.value]))
const saved = shallowRef<PersonalDashboard>()
function readSaved() {
  try { saved.value = key.value ? parsePersonalDashboard(localStorage.getItem(key.value)) : undefined }
  catch { saved.value = undefined }
}
watch(key, readSaved, { immediate: true, flush: 'sync' })
function syncStorage(event: StorageEvent) {
  if (event.storageArea === localStorage && (event.key === null || event.key === key.value)) readSaved()
}
onMounted(() => window.addEventListener('storage', syncStorage))
onBeforeUnmount(() => window.removeEventListener('storage', syncStorage))
const base = computed(() => {
  const original = props.modelValue
  if (!key.value || !props.storageKey) return original
  try {
    const layout = readDashboardLayout(localStorage, props.storageKey, props.legacyStorageKeys)
    const ids = new Set(layout?.map(item => item.i))
    if (layout && ids.size === original.components.length && original.components.every(widget => ids.has(widget.id))) {
      return { ...original, components: applyGridLayout(original.components, layout, getGridSettings(original.canvas).columns) }
    }
  } catch { /* 保留页面的默认布局。 */ }
  return original
})
const dashboard = computed(() => restorePersonalDashboard(base.value, props.catalog, saved.value))
function save(value: DashboardValue) {
  if (!key.value || !canEdit.value) return
  saved.value = savePersonalDashboard(base.value, value, props.catalog, saved.value)
  try { localStorage.setItem(key.value, JSON.stringify(saved.value)) } catch { /* 当前会话继续使用已编辑的布局。 */ }
}
</script>
