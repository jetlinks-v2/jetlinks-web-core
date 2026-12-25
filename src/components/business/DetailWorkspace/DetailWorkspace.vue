<template>
  <div v-if="embedded" class="detail-workspace detail-workspace--embedded">
    <DetailWorkspaceSkeleton
      v-if="status === 'loading'"
      embedded
      :show-tabs="false"
      :body-preset="skeletonPreset"
    />
    <div v-else-if="status === 'not-found'" class="detail-workspace__state">
      <CloudEmpty
        :heading="notFoundTitle || t('components.DetailWorkspace.notFoundTitle')"
        :description="notFoundDescription || t('components.DetailWorkspace.notFoundDescription')"
      />
    </div>
    <div v-else-if="status === 'error'" class="detail-workspace__state">
      <a-alert type="error" show-icon :message="errorMessage || t('components.DetailWorkspace.loadFailed')">
        <template #action>
          <a-button size="small" @click="emit('retry')">
            {{ t('components.DetailWorkspace.retry') }}
          </a-button>
        </template>
      </a-alert>
    </div>
    <div v-else class="detail-workspace__embedded-body">
      <slot />
    </div>
  </div>

  <template v-else>
    <PageChrome v-if="backLabel">
      <PageBack :label="backLabel" @back="handleBack" />
    </PageChrome>

    <FullPage class="detail-workspace" flex transparent-background :padding="0">
      <section class="detail-workspace__surface">
        <DetailWorkspaceSkeleton
          v-if="status === 'loading'"
          :body-preset="skeletonPreset"
          :tab-count="skeletonTabCount"
          :show-tabs="showSkeletonTabs"
        />

        <div v-else-if="status === 'not-found'" class="detail-workspace__state">
          <CloudEmpty
            type="page"
            :heading="notFoundTitle || t('components.DetailWorkspace.notFoundTitle')"
            :description="notFoundDescription || t('components.DetailWorkspace.notFoundDescription')"
          >
            <slot name="empty-actions">
              <a-button type="primary" @click="handleBack">
                {{ backLabel || t('components.DetailWorkspace.backToList') }}
              </a-button>
            </slot>
          </CloudEmpty>
        </div>

        <div v-else-if="status === 'error'" class="detail-workspace__state">
          <div class="detail-workspace__error-card" role="alert">
            <a-alert
              type="error"
              show-icon
              :message="errorMessage || t('components.DetailWorkspace.loadFailed')"
            />
            <div class="detail-workspace__error-actions">
              <a-button type="primary" @click="emit('retry')">
                {{ t('components.DetailWorkspace.retry') }}
              </a-button>
              <a-button v-if="backLabel" @click="handleBack">
                {{ backLabel }}
              </a-button>
            </div>
          </div>
        </div>

        <template v-else>
          <div class="detail-workspace__header">
            <slot name="header" />
            <slot name="header-extra" />
            <SlantedTabs
              v-if="tabs.length"
              class="detail-workspace__tabs"
              :active-key="activeTab"
              :options="tabs"
              size="auto"
              flush
              @change="handleTabChange"
            >
              <template v-if="$slots['tab-extra']" #tab-extra="slotProps">
                <slot name="tab-extra" v-bind="slotProps" />
              </template>
            </SlantedTabs>
          </div>

          <div v-if="$slots['sub-tabs'] || subTabs.length > 1" class="detail-workspace__sub-tabs">
            <slot name="sub-tabs">
              <div class="detail-workspace__sub-pills" role="tablist">
                <button
                  v-for="sub in subTabs"
                  :key="sub.key"
                  type="button"
                  role="tab"
                  class="detail-workspace__sub-pill"
                  :class="{ 'is-active': sub.key === activeSubTab }"
                  :aria-selected="sub.key === activeSubTab"
                  :disabled="sub.disabled"
                  @click="handleSubTabChange(sub.key)"
                >
                  <AIcon v-if="sub.icon" :type="sub.icon" aria-hidden="true" />
                  <span>{{ sub.label }}</span>
                </button>
              </div>
            </slot>
          </div>

          <div
            class="detail-workspace__body"
            :class="{
              'detail-workspace__body--scroll': bodyScroll === 'auto',
              'detail-workspace__body--reading-cap': constrainReadingWidth,
            }"
          >
            <div :key="entityId || 'detail-body'" class="detail-workspace__body-inner">
              <slot />
            </div>
          </div>
        </template>
      </section>
    </FullPage>

    <slot name="overlays" />
  </template>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import FullPage from '../../../layout/FullPage.vue'
import AIcon from '../../base/Icon'
import CloudEmpty from '../../CloudEmpty/index.vue'
import PageBack from '../../PageBack/index.vue'
import PageChrome from '../../PageChrome/index.vue'
import DetailWorkspaceSkeleton from '../../PageRouteSkeleton/DetailSkeleton.vue'
import SlantedTabs from '../../SlantedTabs/index.vue'
import type { SlantedTabKey } from '../../SlantedTabs/types'
import type {
  DetailSkeletonBodyPreset,
  DetailWorkspaceStatus,
  DetailWorkspaceSubTab,
  DetailWorkspaceTabOption,
} from './types'
import { provideDetailLeaveGuard } from './useDetailLeaveGuard'

defineOptions({ name: 'DetailWorkspace' })

const props = withDefaults(defineProps<{
  entityId?: string
  status?: DetailWorkspaceStatus
  embedded?: boolean
  backLabel?: string
  errorMessage?: string
  notFoundTitle?: string
  notFoundDescription?: string
  skeletonPreset?: DetailSkeletonBodyPreset
  skeletonTabCount?: number
  showSkeletonTabs?: boolean
  tabs?: DetailWorkspaceTabOption[]
  activeTab?: string
  subTabs?: DetailWorkspaceSubTab[]
  activeSubTab?: string
  bodyScroll?: 'auto' | 'none'
  constrainReadingWidth?: boolean
  guardRouteLeave?: boolean
  routeUpdateKeys?: string[]
}>(), {
  entityId: '',
  status: 'ready',
  embedded: false,
  backLabel: '',
  errorMessage: '',
  notFoundTitle: '',
  notFoundDescription: '',
  skeletonPreset: 'split',
  skeletonTabCount: 5,
  showSkeletonTabs: true,
  tabs: () => [],
  activeTab: undefined,
  subTabs: () => [],
  activeSubTab: undefined,
  bodyScroll: 'auto',
  constrainReadingWidth: false,
  guardRouteLeave: true,
  routeUpdateKeys: () => ['tab', 'sub'],
})

const emit = defineEmits<{
  back: []
  retry: []
  'update:activeTab': [key: string]
  tabChange: [key: string]
  'update:activeSubTab': [key: string]
  subTabChange: [key: string]
}>()

const { t } = useI18n()
const { confirmLeave } = provideDetailLeaveGuard()

let confirmingLeave = false

async function runConfirmLeave() {
  if (confirmingLeave) return false
  confirmingLeave = true
  try {
    return await confirmLeave()
  } finally {
    confirmingLeave = false
  }
}

// 启用路由守卫时由 onBeforeRoute* 统一拦截导航，避免异步 emit 双弹窗或定时豁免误放行无关跳转。
const shouldGuardLocally = () => !props.guardRouteLeave || props.embedded

async function handleTabChange(rawKey: SlantedTabKey) {
  const key = String(rawKey)
  if (props.activeTab !== undefined && key === props.activeTab) return
  if (shouldGuardLocally() && !(await runConfirmLeave())) return
  emit('update:activeTab', key)
  emit('tabChange', key)
}

async function handleSubTabChange(key: string) {
  if (props.activeSubTab !== undefined && key === props.activeSubTab) return
  if (shouldGuardLocally() && !(await runConfirmLeave())) return
  emit('update:activeSubTab', key)
  emit('subTabChange', key)
}

async function handleBack() {
  if (shouldGuardLocally() && !(await runConfirmLeave())) return
  emit('back')
}

onBeforeRouteLeave(async () => {
  if (!props.guardRouteLeave || props.embedded) return true
  return await runConfirmLeave()
})

onBeforeRouteUpdate(async (to, from) => {
  if (!props.guardRouteLeave || props.embedded) return true
  const pathChanged = to.path !== from.path
  const queryChanged = props.routeUpdateKeys.some(key => to.query[key] !== from.query[key])
  if (pathChanged || queryChanged) {
    return await runConfirmLeave()
  }
  return true
})

defineExpose({ confirmLeave: runConfirmLeave })
</script>

<style scoped lang="less" src="./detailWorkspace.less"></style>
