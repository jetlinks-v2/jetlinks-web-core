<template>
  <component
    :is="shellComponent"
    v-if="shellComponent"
    class="jl-app-scope"
    :data-jl-app="applicationId"
    :app-logo="moduleMeta?.logoUrl"
  />
  <ApplicationLayoutPage v-else :app-logo="moduleMeta?.logoUrl" />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { getApplicationRuntimeEntry } from '@jetlinks-web-core/utils/project-runtime'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { resolveApplicationShell, type ResolvedApplicationShell } from '../runtime/applicationShell'
import {
  collectModuleFallbackNames,
  formatModuleDocumentTitle,
  getSubscribedAppMeta,
  resolveProjectDisplayName,
  resolveSubscribedAppName,
} from '../runtime/subscribedModules'
import ApplicationLayoutPage from './ApplicationLayoutPage.vue'

defineOptions({ name: 'ApplicationHostPage' })

/**
 * 应用端外壳分派。
 *
 * 应用自带外壳由模块在 `getApplicationShell()` 里声明并按固定 `appId` 或菜单标识命中；
 * 未命中任何声明时回落到默认 `ApplicationLayoutPage`。外壳组件复用同一棵组件树，因此菜单、
 * 权限、路由、`contentPanelOverrides` 与默认布局完全一致。
 */
const menuStore = useMenuStore()
const systemStore = useSystemStore()
const { t, te, locale } = useI18n()

const runtimeEntry = computed(() => getApplicationRuntimeEntry())

const resolvedShell = computed<ResolvedApplicationShell | undefined>(() => {
  const entry = runtimeEntry.value
  if (entry.type !== 'application') return undefined

  // 菜单先于布局路由完成加载（`ensureMenuRoutes` 在 `next()` 之前执行），首帧即可求值。
  const hasMenu = (code: string) => !!code && menuStore.hasMenu(code)

  return resolveApplicationShell({ applicationId: entry.applicationId, hasMenu })
})

const applicationId = computed(() => runtimeEntry.value.applicationId)
const moduleMeta = computed(() => runtimeEntry.value.kind === 'module'
  ? getSubscribedAppMeta(applicationId.value)?.meta
  : undefined)

// 固定模块应用态统一同步浏览器标签页标题为「{模块名} - {项目名}」并更新默认应用壳品牌名。
// 同时监听 front 配置、layout.title 与菜单缓存，防止子壳层二次拉取 front 配置覆盖，并兼容动态新增 appId 的菜单名兜底。
watch(
  [
    applicationId,
    () => runtimeEntry.value.kind,
    () => systemStore.systemInfo?.front,
    () => systemStore.systemInfo?.front?.title,
    () => systemStore.layout.title,
    () => menuStore.menuResultCache,
    locale,
  ],
  ([appId, kind, _front, frontTitle, _layoutTitle, menuCache]) => {
    if (kind !== 'module' || !appId) return
    const resolvedMeta = moduleMeta.value
    const fallbackName = collectModuleFallbackNames(Array.isArray(menuCache) ? menuCache : []).get(appId)
    const moduleName = resolvedMeta
      ? resolveSubscribedAppName(resolvedMeta, t, te)
      : (fallbackName || appId)
    const projectName = resolveProjectDisplayName(frontTitle)
    if (moduleName && systemStore.layout.title !== moduleName) {
      systemStore.layout.title = moduleName
    }
    const documentTitle = formatModuleDocumentTitle(moduleName, projectName)
    if (documentTitle) {
      systemStore.changeTitle(documentTitle)
    }
  },
  { immediate: true },
)

// 同一模块只创建一次异步组件，避免菜单变化时重复实例化外壳。
const shellComponents = new Map<string, Component>()

const shellComponent = computed<Component | undefined>(() => {
  const resolved = resolvedShell.value
  if (!resolved) return undefined

  const cached = shellComponents.get(resolved.moduleName)
  if (cached) return cached

  const component = defineAsyncComponent(resolved.declaration.component)
  shellComponents.set(resolved.moduleName, component)
  return component
})
</script>
