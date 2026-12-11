<template>
  <div class="wb-aiv" :class="{ 'is-side-min': sideCollapsed }">
    <section class="wb-aiv__main" :aria-label="$t('projectWorkbench.views.aiAssistant')">
      <component :is="aiDialogueComponent" v-if="aiDialogueComponent" />
      <div v-else class="wb-aiv__fallback">
        <CloudEmpty type="page" :description="$t('projectWorkbench.ai.unavailable')" />
      </div>
    </section>

    <Transition name="wb-side-swap" mode="out-in">
      <aside
        v-if="sideCollapsed"
        key="collapsed"
        class="wb-aiv__side wb-aiv__side--min"
        :aria-label="$t('projectWorkbench.cards.apps.title')"
      >
      <a-tooltip :title="$t('projectWorkbench.ai.expandSide')" placement="left">
        <button
          type="button"
          class="wb-aiv__toggle wb-aiv__toggle--min"
          :aria-expanded="false"
          :aria-label="$t('projectWorkbench.ai.expandSide')"
          @click="emit('toggle-side')"
        >
          <AIcon type="MenuUnfoldOutlined" />
        </button>
      </a-tooltip>

      <div class="wb-aiv__dock">
        <a-tooltip
          v-for="app in orderedApps"
          :key="app.code"
          :title="app.describe ? `${app.name}：${app.describe}` : app.name"
          placement="left"
        >
          <button
            type="button"
            class="wb-aiv__dock-btn"
            :aria-label="app.name"
            @click="menuAppStore.enterApp(app.code)"
          >
            <AppIconBadge :app="app" :size="34" />
          </button>
        </a-tooltip>
      </div>
    </aside>

      <aside
        v-else
        key="expanded"
        class="wb-aiv__side"
        :aria-label="$t('projectWorkbench.ai.sideAriaLabel')"
      >
      <section class="wb-aiv__card">
        <div class="wb-card__hd">
          <span class="wb-card__title">
            <AIcon type="DashboardOutlined" class="wb-card__icon" aria-hidden="true" />
            <span>{{ $t('projectWorkbench.cards.kpi.title') }}</span>
          </span>
          <button type="button" class="wb-card__go" @click="goOverview">
            {{ $t('projectHeader.nav.overview') }} ›
          </button>
          <a-tooltip :title="$t('projectWorkbench.ai.collapseSide')" placement="left">
            <button
              type="button"
              class="wb-aiv__toggle"
              :aria-expanded="true"
              :aria-label="$t('projectWorkbench.ai.collapseSide')"
              @click="emit('toggle-side')"
            >
              <AIcon type="MenuFoldOutlined" />
            </button>
          </a-tooltip>
        </div>

        <component
          :is="kpiComponent"
          v-if="kpiComponent"
          mode="compact"
          :columns="2"
          :max-items="4"
        />
        <div v-else class="wb-card-empty">
          <span>{{ $t('projectWorkbench.cards.overviewUnavailable') }}</span>
        </div>
      </section>

      <section class="wb-aiv__card wb-aiv__apps">
        <div class="wb-card__hd">
          <span class="wb-card__title">
            <AIcon type="AppstoreOutlined" class="wb-card__icon" aria-hidden="true" />
            <span>{{ $t('projectWorkbench.cards.apps.title') }}</span>
            <span class="wb-card__count">{{ $t('projectWorkbench.apps.count', { count: apps.length }) }}</span>
          </span>
        </div>

        <WorkbenchAppsCard
          density="mini"
          @toast="(text, undo) => emit('toast', text, undo)"
        />
      </section>
      </aside>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import AppIconBadge from '@jetlinks-web-core/layout/components/AppIconBadge.vue'
import WorkbenchAppsCard from './WorkbenchAppsCard.vue'
import {
  resolveAiDialogueComponent,
  resolveOverviewKpiComponent,
} from '../workbenchCards'

defineOptions({ name: 'WorkbenchAiView' })

defineProps<{
  sideCollapsed: boolean
}>()

const emit = defineEmits<{
  'toggle-side': []
  toast: [text: string, undo?: () => void]
}>()

const { t: $t } = useI18n()
const router = useRouter()
const menuAppStore = useMenuAppStore()
const { apps } = storeToRefs(menuAppStore)

const registryRevision = ref(0)
const disposeRegistry = moduleRegistry.onChange(() => {
  registryRevision.value += 1
})
onUnmounted(disposeRegistry)

const aiDialogueComponent = computed(() => {
  registryRevision.value
  return resolveAiDialogueComponent()
})

const kpiComponent = computed(() => {
  registryRevision.value
  return resolveOverviewKpiComponent()
})

const orderedApps = computed(() => menuAppStore.filterApps('all', ''))

const goOverview = () => {
  void router.push('/overview')
}
</script>
