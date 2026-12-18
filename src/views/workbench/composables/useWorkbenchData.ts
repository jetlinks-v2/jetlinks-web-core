import { computed, onMounted, reactive, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  getProjectCodeFromLocation,
  isApplicationRuntime,
  isProjectRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import { WORKBENCH_SETUP_STEPS, WORKBENCH_TARGETS } from '../constants'
import {
  fetchWorkbenchAlarmActivity,
  fetchWorkbenchAlarms,
  fetchWorkbenchDevices,
  fetchWorkbenchNotices,
  fetchWorkbenchSpaces,
  fetchWorkbenchUsage,
  markAllWorkbenchNoticesRead,
  markWorkbenchNoticeRead,
} from '../services/workbenchData.service'
import {
  build30DayActivityBuckets,
  isWorkbenchFreshProject,
  shouldShowWorkbenchUsage,
} from '../services/workbenchHelpers'
import type {
  WorkbenchActivityKind,
  WorkbenchActivitySummary,
  WorkbenchAlarmSummary,
  WorkbenchAsyncSection,
  WorkbenchDeviceFilter,
  WorkbenchDeviceSummary,
  WorkbenchNoticeItem,
  WorkbenchNoticeSummary,
  WorkbenchPersistedPreferences,
  WorkbenchSetupStepKey,
  WorkbenchSetupStepView,
  WorkbenchSpaceSummary,
  WorkbenchStatusChip,
  WorkbenchUsageSummary,
} from '../types'

const emptyAlarms = (): WorkbenchAlarmSummary => ({
  totalAll: 0,
  pending: 0,
  severe: 0,
  recent30d: 0,
  handled30d: 0,
  configCount: 0,
  items: [],
})

const emptySpaces = (): WorkbenchSpaceSummary => ({
  total: 0,
  topCount: 0,
  childBranchCount: 0,
  leafCount: 0,
  primaryTypeLabel: '',
  items: [],
})

const emptyDevices = (): WorkbenchDeviceSummary => ({
  total: 0,
  online: 0,
  offline: 0,
  items: [],
  filteredTotal: 0,
})

const emptyActivity = (): WorkbenchActivitySummary => (
  build30DayActivityBuckets(new Map(), Date.now(), 30)
)

const emptyNotices = (): WorkbenchNoticeSummary => ({
  unreadTotal: 0,
  items: [],
  providers: [],
})

const emptyUsage = (): WorkbenchUsageSummary => ({
  items: [],
  allUnlimited: false,
})

export function useWorkbenchData(preferences: Ref<WorkbenchPersistedPreferences>) {
  const { t } = useI18n()
  const userStore = useUserStore()
  const isPrivate = isPrivateDeployment()
  const showUsage = computed(() => shouldShowWorkbenchUsage({
    isPrivate,
    isProjectRuntime: isProjectRuntime(),
    isApplicationRuntime: isApplicationRuntime(),
    projectCode: getProjectCodeFromLocation(),
  }))

  const alarms = reactive<WorkbenchAsyncSection<WorkbenchAlarmSummary>>({
    loading: true,
    error: null,
    data: emptyAlarms(),
  })

  const spaces = reactive<WorkbenchAsyncSection<WorkbenchSpaceSummary>>({
    loading: true,
    error: null,
    data: emptySpaces(),
  })

  const devices = reactive<WorkbenchAsyncSection<WorkbenchDeviceSummary>>({
    loading: true,
    error: null,
    data: emptyDevices(),
  })

  const activity = reactive<WorkbenchAsyncSection<WorkbenchActivitySummary>>({
    loading: true,
    error: null,
    data: emptyActivity(),
  })

  const notices = reactive<WorkbenchAsyncSection<WorkbenchNoticeSummary>>({
    loading: true,
    error: null,
    data: emptyNotices(),
  })

  const usage = reactive<WorkbenchAsyncSection<WorkbenchUsageSummary>>({
    loading: showUsage.value,
    error: null,
    data: emptyUsage(),
  })

  const deviceFilter = ref<WorkbenchDeviceFilter>('all')
  const activityKind = ref<WorkbenchActivityKind>('alarm')
  const markingNoticesRead = ref(false)
  let deviceSeq = 0

  const errorMessageOf = (error: unknown): string => (
    error instanceof Error && error.message
      ? error.message
      : t('projectWorkbench.common.loadFailed')
  )

  const reloadAlarms = async () => {
    alarms.loading = true
    alarms.error = null
    try {
      alarms.data = await fetchWorkbenchAlarms({
        severeLabel: t('projectWorkbench.alarm.severe'),
        generalLabel: t('projectWorkbench.alarm.general'),
      })
    } catch (error) {
      alarms.error = errorMessageOf(error)
    } finally {
      alarms.loading = false
    }
  }

  const reloadSpaces = async () => {
    spaces.loading = true
    spaces.error = null
    try {
      spaces.data = await fetchWorkbenchSpaces(t('projectWorkbench.space.defaultType'))
    } catch (error) {
      spaces.error = errorMessageOf(error)
    } finally {
      spaces.loading = false
    }
  }

  const reloadDevices = async (filter: WorkbenchDeviceFilter = deviceFilter.value) => {
    const seq = ++deviceSeq
    devices.loading = true
    devices.error = null
    try {
      const next = await fetchWorkbenchDevices(filter, {
        onlineLabel: t('projectWorkbench.device.status.online'),
        offlineLabel: t('projectWorkbench.device.status.offline'),
        notActiveLabel: t('projectWorkbench.device.status.notActive'),
        unboundSpaceLabel: t('projectWorkbench.device.unboundSpace'),
      })
      if (seq !== deviceSeq) return
      devices.data = next
    } catch (error) {
      if (seq !== deviceSeq) return
      devices.error = errorMessageOf(error)
    } finally {
      if (seq === deviceSeq) devices.loading = false
    }
  }

  const reloadActivity = async () => {
    activity.loading = true
    activity.error = null
    try {
      activity.data = await fetchWorkbenchAlarmActivity()
    } catch (error) {
      activity.error = errorMessageOf(error)
    } finally {
      activity.loading = false
    }
  }

  const reloadNotices = async () => {
    notices.loading = true
    notices.error = null
    try {
      notices.data = await fetchWorkbenchNotices(
        t('projectWorkbench.notices.defaultCategory'),
        isFresh.value,
      )
    } catch (error) {
      notices.error = errorMessageOf(error)
    } finally {
      notices.loading = false
    }
  }

  const reloadUsage = async () => {
    if (!showUsage.value) {
      usage.loading = false
      usage.error = null
      usage.data = emptyUsage()
      return
    }
    usage.loading = true
    usage.error = null
    try {
      usage.data = await fetchWorkbenchUsage()
    } catch (error) {
      usage.error = errorMessageOf(error)
    } finally {
      usage.loading = false
    }
  }

  const setDeviceFilter = (filter: WorkbenchDeviceFilter) => {
    if (deviceFilter.value === filter && !devices.error) return
    deviceFilter.value = filter
    void reloadDevices(filter)
  }

  const setActivityKind = (kind: WorkbenchActivityKind) => {
    activityKind.value = kind
  }

  const isFresh = computed(() => {
    if (devices.loading && spaces.loading && alarms.loading) return false
    return isWorkbenchFreshProject({
      deviceTotal: devices.data.total,
      spaceTotal: spaces.data.total,
      alarmTotal: alarms.data.totalAll,
      alarmConfigCount: alarms.data.configCount,
    })
  })

  const autoStepCompletion = computed<Record<WorkbenchSetupStepKey, boolean>>(() => ({
    space: spaces.data.total > 0,
    people: false,
    device: devices.data.total > 0,
    alarm: alarms.data.configCount > 0 || alarms.data.totalAll > 0,
    inspect: false,
  }))

  const setupSteps = computed<WorkbenchSetupStepView[]>(() => (
    WORKBENCH_SETUP_STEPS.map(step => {
      const manual = preferences.value.completedSteps[step.key]
      const autoCompleted = autoStepCompletion.value[step.key]
      const done = manual !== undefined ? manual : autoCompleted
      return {
        ...step,
        done,
        autoCompleted,
      }
    })
  ))

  const completedStepCount = computed(() => setupSteps.value.filter(step => step.done).length)
  const allStepsDone = computed(() => (
    setupSteps.value.length > 0 && completedStepCount.value === setupSteps.value.length
  ))

  const statusChips = computed<WorkbenchStatusChip[]>(() => {
    const chips: WorkbenchStatusChip[] = []

    if (!allStepsDone.value) {
      chips.push({
        key: 'setup',
        color: '#1677ff',
        anchor: '#wb-setup',
        label: isFresh.value
          ? t('projectWorkbench.hero.freshProgress', {
            done: completedStepCount.value,
            total: setupSteps.value.length,
          })
          : t('projectWorkbench.hero.setupProgress', {
            done: completedStepCount.value,
            total: setupSteps.value.length,
          }),
      })
    }

    if (!isFresh.value) {
      if (!alarms.loading && !alarms.error) {
        if (alarms.data.pending > 0) {
          chips.push({
            key: 'alarm',
            color: alarms.data.severe > 0 ? '#f53f3f' : '#ff7d00',
            target: WORKBENCH_TARGETS.alarmList,
            label: alarms.data.severe > 0
              ? t('projectWorkbench.hero.pendingAlarmsWithSevere', {
                pending: alarms.data.pending,
                severe: alarms.data.severe,
              })
              : t('projectWorkbench.hero.pendingAlarms', {
                pending: alarms.data.pending,
              }),
          })
        } else {
          chips.push({
            key: 'alarm',
            color: '#c9cdd4',
            target: WORKBENCH_TARGETS.alarmList,
            label: t('projectWorkbench.hero.noPendingAlarms'),
          })
        }
      }

      if (!devices.loading && !devices.error && devices.data.total > 0) {
        chips.push(
          devices.data.offline > 0
            ? {
              key: 'device',
              color: '#ff7d00',
              target: WORKBENCH_TARGETS.devicesOffline,
              label: t('projectWorkbench.hero.offlineDevices', {
                count: devices.data.offline,
              }),
            }
            : {
              key: 'device',
              color: '#00b42a',
              target: WORKBENCH_TARGETS.devices,
              label: t('projectWorkbench.hero.allDevicesOnline'),
            },
        )
      }
    }

    return chips
  })

  const markSingleNoticeRead = async (item: WorkbenchNoticeItem) => {
    try {
      await markWorkbenchNoticeRead(item.id)
      notices.data = {
        ...notices.data,
        unreadTotal: Math.max(0, notices.data.unreadTotal - 1),
        items: notices.data.items.filter(current => current.id !== item.id),
      }
      userStore.updateAlarm()
    } catch {
      // 单条已读失败不阻断页面跳转
    }
  }

  const markAllNoticesRead = async () => {
    if (markingNoticesRead.value || !notices.data.unreadTotal) return
    markingNoticesRead.value = true
    try {
      await markAllWorkbenchNoticesRead(
        notices.data.providers,
        notices.data.items.map(item => item.id),
      )
      notices.data = {
        ...notices.data,
        unreadTotal: 0,
        items: [],
      }
      userStore.updateAlarm()
    } catch {
      // 保留当前未读状态以便重试
    } finally {
      markingNoticesRead.value = false
    }
  }

  const loadAll = async () => {
    await Promise.all([
      reloadAlarms(),
      reloadSpaces(),
      reloadDevices('all'),
      reloadActivity(),
      reloadUsage(),
    ])
    await reloadNotices()
  }

  watch(
    () => userStore.alarmUpdateCount,
    () => {
      void reloadNotices()
    },
  )

  onMounted(() => {
    void loadAll()
  })

  return {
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
    completedStepCount,
    allStepsDone,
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
  }
}
