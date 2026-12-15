<template>
  <component :is="layoutComponent" />
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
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
const controller = useBasicLayoutController(layoutVariant)
const layoutComponent = computed(() => {
  if (layoutVariant.value === 'tenant' && user.isPlatformAdmin) {
    return moduleRegistry.getResourceItem<Component>('saas-manager-ui', 'components', 'AdminLayout') ?? TenantLayoutPage
  }
  return layoutComponents[layoutVariant.value]
})

provideBasicLayoutController(controller)
</script>
