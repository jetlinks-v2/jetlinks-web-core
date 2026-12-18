<template>
  <component :is="layoutComponent" />
</template>

<script setup lang="ts">
import { computed, type Component, type ComputedRef } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { provideBasicLayoutController } from './hooks/basicLayoutContext'
import { useBasicLayoutController } from './hooks/useBasicLayoutController'
import { useBasicLayoutVariant } from './hooks/useBasicLayoutVariant'
import type { BasicLayoutVariant } from './runtime/layoutVariant'
import ApplicationHostPage from './shells/ApplicationHostPage.vue'
import ProjectLayoutPage from './shells/ProjectLayoutPage.vue'
import TenantLayoutPage from './shells/TenantLayoutPage.vue'

defineOptions({ name: 'BasicLayoutPage' })

const layoutComponents = {
  tenant: TenantLayoutPage, // 租户端
  project: ProjectLayoutPage, // 项目端
  application: ApplicationHostPage, // 应用端（模块可声明自带外壳）
} satisfies Record<BasicLayoutVariant, Component>

const layoutVariant = useBasicLayoutVariant()
const user = useUserStore()
// 管理员沿用租户浮岛布局，只替换可见导航，不改动动态路由和按钮权限。
type AdminMenus = () => { routes: ComputedRef<RouteRecordRaw[]> }
const adminMenus = layoutVariant.value === 'tenant'
  ? moduleRegistry.getResourceItem<AdminMenus>('saas-manager-ui', 'hooks', 'useAdminMenus')?.()
  : undefined
const controller = useBasicLayoutController(layoutVariant, () => user.isPlatformAdmin ? adminMenus?.routes.value : undefined)
const layoutComponent = computed(() => layoutComponents[layoutVariant.value])

provideBasicLayoutController(controller)
</script>
