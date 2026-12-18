<template>
  <main class="wb2-page">
    <WorkbenchHero
      :user-name="displayUserName"
      :chips="statusChips"
      @chip-click="handleChipClick"
    />

    <div class="wb2-layout">
      <div class="wb2-col wb2-col--main">
        <WorkbenchAskBar
          v-model="askQuery"
          @submit="submitAskQuery"
          @register-input="registerAskInput"
        />

        <div class="wb2-pair">
          <WorkbenchAlarmCard
            :section="alarms"
            :is-fresh="isFresh"
            @open-list="openTarget(WORKBENCH_TARGETS.alarmList)"
            @open-config="openTarget(WORKBENCH_TARGETS.alarmConfig)"
            @open-item="handleOpenAlarm"
            @retry="reloadAlarms"
          />

          <WorkbenchSpaceCard
            :section="spaces"
            @open-space="openTarget(WORKBENCH_TARGETS.space)"
            @retry="reloadSpaces"
          />
        </div>

        <WorkbenchDeviceCard
          :section="devices"
          :filter="deviceFilter"
          @open-list="handleOpenDeviceList"
          @add-device="openTarget(WORKBENCH_TARGETS.addDevice)"
          @open-detail="handleOpenDeviceDetail"
          @change-filter="setDeviceFilter"
          @retry="reloadDevices()"
        />

        <WorkbenchActivityCard
          v-if="isBlockVisible('act')"
          :section="activity"
          :kind="activityKind"
          :is-fresh="isFresh"
          @change-kind="setActivityKind"
          @hide="hideBlock('act')"
          @retry="reloadActivity"
        />
      </div>

      <div class="wb2-col wb2-col--side">
        <WorkbenchSetupCard
          v-if="isBlockVisible('setup')"
          :steps="setupSteps"
          @action="handleSetupAction"
          @toggle-complete="setStepCompleted"
          @hide="hideBlock('setup')"
        />

        <WorkbenchNoticesCard
          :section="notices"
          :marking-all="markingNoticesRead"
          @open-center="openTarget(WORKBENCH_TARGETS.messageCenter)"
          @open-item="handleOpenNotice"
          @mark-all-read="markAllNoticesRead"
          @retry="reloadNotices"
        />

        <WorkbenchQuickLinksCard
          v-if="isBlockVisible('quick')"
          :active-links="visibleQuickLinks"
          :available-links="availableQuickLinks"
          @open="handleOpenQuickLink"
          @add="addQuickLink"
          @remove="removeQuickLink"
          @hide="hideBlock('quick')"
        />

        <WorkbenchUsageCard
          v-if="showUsage"
          :section="usage"
          @open-usage="openTarget(WORKBENCH_TARGETS.usage)"
          @renew="handleStaticPlanAction('renew')"
          @expand="handleStaticPlanAction('expand')"
          @retry="reloadUsage"
        />

        <WorkbenchMobileCard
          v-if="isBlockVisible('mobile')"
          :seed="mobileQrSeed"
          @hide="hideBlock('mobile')"
        />

        <WorkbenchCustomizePanel
          :hidden-blocks="preferences.hiddenBlocks"
          @toggle="setBlockVisible"
        />
      </div>
    </div>

    <WorkbenchAiDrawer
      :open="drawerOpen"
      :initial-prompt="pendingPrompt"
      :ai-component="aiWorkspaceComponent"
      @close="closeDrawer"
    />

    <Transition name="wb2-toast-fade">
      <div v-if="toast" class="wb2-toast" role="status">
        <span>{{ toast.text }}</span>
        <button
          v-if="toast.undo"
          type="button"
          class="wb2-toast__undo"
          @click="triggerUndo"
        >
          {{ $t('projectWorkbench.common.undo') }}
        </button>
      </div>
    </Transition>
  </main>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import WorkbenchActivityCard from './components/WorkbenchActivityCard.vue'
import WorkbenchAiDrawer from './components/WorkbenchAiDrawer.vue'
import WorkbenchAlarmCard from './components/WorkbenchAlarmCard.vue'
import WorkbenchAskBar from './components/WorkbenchAskBar.vue'
import WorkbenchCustomizePanel from './components/WorkbenchCustomizePanel.vue'
import WorkbenchDeviceCard from './components/WorkbenchDeviceCard.vue'
import WorkbenchHero from './components/WorkbenchHero.vue'
import WorkbenchMobileCard from './components/WorkbenchMobileCard.vue'
import WorkbenchNoticesCard from './components/WorkbenchNoticesCard.vue'
import WorkbenchQuickLinksCard from './components/WorkbenchQuickLinksCard.vue'
import WorkbenchSetupCard from './components/WorkbenchSetupCard.vue'
import WorkbenchSpaceCard from './components/WorkbenchSpaceCard.vue'
import WorkbenchUsageCard from './components/WorkbenchUsageCard.vue'
import { useWorkbenchActions } from './composables/useWorkbenchActions'
import { useWorkbenchAiDrawer } from './composables/useWorkbenchAiDrawer'
import { useWorkbenchData } from './composables/useWorkbenchData'
import { useWorkbenchPreferences } from './composables/useWorkbenchPreferences'
import { WORKBENCH_TARGETS } from './constants'

defineOptions({ name: 'ProjectWorkbenchPage' })

const { t: $t } = useI18n()

const {
  preferences,
  toast,
  activeQuickLinkIds,
  showToast,
  triggerUndo,
  isBlockVisible,
  hideBlock,
  setBlockVisible,
  addQuickLink,
  removeQuickLink,
  setStepCompleted,
} = useWorkbenchPreferences()

const {
  showUsage,
  isFresh,
  alarms,
  spaces,
  devices,
  activity,
  notices,
  usage,
  deviceFilter,
  activityKind,
  markingNoticesRead,
  setupSteps,
  statusChips,
  setDeviceFilter,
  setActivityKind,
  reloadAlarms,
  reloadSpaces,
  reloadDevices,
  reloadActivity,
  reloadNotices,
  reloadUsage,
  markSingleNoticeRead,
  markAllNoticesRead,
} = useWorkbenchData(preferences)

const {
  askQuery,
  askInputEl,
  drawerOpen,
  pendingPrompt,
  aiWorkspaceComponent,
  submitAskQuery,
  closeDrawer,
} = useWorkbenchAiDrawer()

const {
  displayUserName,
  mobileQrSeed,
  visibleQuickLinks,
  availableQuickLinks,
  openTarget,
  handleChipClick,
  handleOpenAlarm,
  handleOpenDeviceList,
  handleOpenDeviceDetail,
  handleSetupAction,
  handleOpenNotice,
  handleOpenQuickLink,
  handleStaticPlanAction,
} = useWorkbenchActions({
  activeQuickLinkIds,
  showToast,
  markSingleNoticeRead,
})

const registerAskInput = (el: HTMLInputElement | null) => {
  askInputEl.value = el
}
</script>

<style lang="less" src="./workbench.less"></style>
