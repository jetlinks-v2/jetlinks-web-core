<template>
  <component
    :is="routeLoading.loadingComponent"
    v-if="showLoadingComponent"
    :class="{ 'page-route-loading-overlay': routeLoading.overlay }"
  />
  <RouterView
    v-if="shouldRenderRouteContent"
    v-slot="{ Component, route: matchedRoute }"
  >
    <PageRouteSkeleton
      v-if="showRouteLoading && routeLoading.visible && !routeLoading.overlay && !Component"
      :variant="skeletonVariant"
    />
    <Transition
      v-else-if="transition"
      name="page-route-transition"
      mode="out-in"
      appear
    >
      <div
        v-if="Component"
        :key="resolveStageKey(matchedRoute)"
        class="page-route-view__stage"
      >
        <Suspense :timeout="skeletonVariant === 'content' ? 0 : -1">
          <component :is="Component" />
          <template #fallback>
            <template v-if="!routeLoading.overlay">
              <component
                :is="activeRouteLoadingComponent"
                v-if="activeRouteLoadingComponent"
              />
              <PageRouteSkeleton
                v-else
                :variant="skeletonVariant"
              />
            </template>
          </template>
        </Suspense>
      </div>
    </Transition>
    <Suspense v-else :timeout="skeletonVariant === 'content' ? 0 : -1">
      <component
        :is="Component"
        v-if="Component"
      />
      <template #fallback>
        <template v-if="!routeLoading.overlay">
          <component
            :is="activeRouteLoadingComponent"
            v-if="activeRouteLoadingComponent"
          />
          <PageRouteSkeleton
            v-else
            :variant="skeletonVariant"
          />
        </template>
      </template>
    </Suspense>
  </RouterView>
</template>

<script setup lang="ts">
import { inject, unref } from 'vue'
import { viewDepthKey, type RouteLocationNormalizedLoaded } from 'vue-router'
import PageRouteSkeleton from '../PageRouteSkeleton/index.vue'
import { useRouteLoadingStore } from '@jetlinks-web-core/store/route-loading'

defineOptions({ name: 'PageRouteView' })

type RouteSkeletonVariant = 'content' | 'layout'

const props = withDefaults(defineProps<{
  showRouteLoading?: boolean
  skeletonVariant?: RouteSkeletonVariant
  transition?: boolean
}>(), {
  showRouteLoading: true,
  skeletonVariant: 'content',
  transition: false,
})

const routeLoading = useRouteLoadingStore()
const route = useRoute()
const injectedDepth = inject(viewDepthKey, 0)
// 嵌套页的加载组件由内容区承载，避免切换子路由时卸载整个布局。
const nestedLayout = computed(() => props.skeletonVariant === 'layout' && route.matched.length > 1)
const showLoadingComponent = computed(() => (
  props.showRouteLoading && routeLoading.visible && routeLoading.loadingComponent
  && (!nestedLayout.value || routeLoading.overlay)
))
const shouldRenderRouteContent = computed(() => !showLoadingComponent.value || routeLoading.overlay)

// afterEach 会先结束导航 pending，当前路由 meta 继续为异步后代保留同一个 fallback。
const activeRouteLoadingComponent = computed(() => (
  nestedLayout.value ? undefined : routeLoading.loadingComponent || route.meta.routeLoadingComponent
))

// 按当前 RouterView 嵌套深度取 key：中间容器保活，叶路由按 path 过渡，改 query 不重挂载。
const resolveStageKey = (matchedRoute: RouteLocationNormalizedLoaded): string => {
  const depth = unref(injectedDepth)
  const record = matchedRoute.matched[depth]
  if (depth < matchedRoute.matched.length - 1 && record) {
    return record.path || String(record.name || depth)
  }
  return matchedRoute.path
}
</script>

<style scoped lang="less">
.page-route-loading-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
}

.page-route-view__stage {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.page-route-transition-enter-active {
  transition:
    opacity 200ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 200ms cubic-bezier(0.23, 1, 0.32, 1);
  will-change: opacity, transform;
}

.page-route-transition-leave-active {
  transition: opacity 110ms cubic-bezier(0.23, 1, 0.32, 1);
  will-change: opacity;
}

.page-route-transition-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.page-route-transition-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .page-route-transition-enter-active,
  .page-route-transition-leave-active {
    transition: opacity 120ms ease;
    will-change: opacity;
  }

  .page-route-transition-enter-from,
  .page-route-transition-leave-to {
    transform: none;
  }
}
</style>
