import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { WORKBENCH_QUICK_LINKS, WORKBENCH_TARGETS } from '../constants'
import {
  canNavigateWorkbenchTarget,
  collectGrantedMenuCodes,
  navigateWorkbenchDeviceDetail,
  navigateWorkbenchTarget,
} from '../services/workbenchNavigation'
import type {
  WorkbenchAlarmItem,
  WorkbenchDeviceFilter,
  WorkbenchDeviceItem,
  WorkbenchMenuTarget,
  WorkbenchNoticeItem,
  WorkbenchQuickLinkDefinition,
  WorkbenchSetupStepAction,
  WorkbenchStatusChip,
} from '../types'

export interface UseWorkbenchActionsOptions {
  activeQuickLinkIds: Ref<string[]>
  showToast: (text: string, undo?: () => void) => void
  markSingleNoticeRead: (item: WorkbenchNoticeItem) => Promise<void>
}

export function useWorkbenchActions(options: UseWorkbenchActionsOptions) {
  const { t } = useI18n()
  const userStore = useUserStore()
  const menuStore = useMenuStore()

  const displayUserName = computed(() => (
    userStore.userInfo?.name || userStore.userInfo?.username || ''
  ))

  const mobileQrSeed = computed(() => {
    const projectCode = getProjectCodeFromLocation() || 'jetlinks'
    return `${projectCode}:${userStore.userInfo?.id || userStore.userInfo?.username || 'user'}`
  })

  const grantedMenuCodes = computed(() => {
    menuStore.menuResultCache
    return collectGrantedMenuCodes()
  })

  const permittedQuickLinks = computed(() => {
    const codes = grantedMenuCodes.value
    const matched = WORKBENCH_QUICK_LINKS.filter(item => (
      item.id === 'inspection' || canNavigateWorkbenchTarget(item.target, codes)
    ))
    return matched.length ? matched : WORKBENCH_QUICK_LINKS
  })

  const visibleQuickLinks = computed(() => {
    const map = new Map(permittedQuickLinks.value.map(item => [item.id, item]))
    return options.activeQuickLinkIds.value
      .map(id => map.get(id))
      .filter((item): item is WorkbenchQuickLinkDefinition => Boolean(item))
  })

  const availableQuickLinks = computed(() => {
    const activeSet = new Set(visibleQuickLinks.value.map(item => item.id))
    return permittedQuickLinks.value.filter(item => !activeSet.has(item.id))
  })

  const openTarget = (target: WorkbenchMenuTarget, extraQuery?: Record<string, string>) => {
    if (!navigateWorkbenchTarget(target, extraQuery)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleChipClick = (chip: WorkbenchStatusChip) => {
    if (chip.anchor) {
      document.querySelector(chip.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (chip.target) openTarget(chip.target)
  }

  const handleOpenAlarm = (item: WorkbenchAlarmItem) => {
    openTarget(WORKBENCH_TARGETS.alarmList, { id: item.id })
  }

  const handleOpenDeviceList = (filter: WorkbenchDeviceFilter) => {
    if (filter === 'online') openTarget(WORKBENCH_TARGETS.devicesOnline)
    else if (filter === 'offline') openTarget(WORKBENCH_TARGETS.devicesOffline)
    else openTarget(WORKBENCH_TARGETS.devices)
  }

  const handleOpenDeviceDetail = (device: WorkbenchDeviceItem) => {
    if (!navigateWorkbenchDeviceDetail(device.id, device.isEdgeGateway)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleSetupAction = (action: WorkbenchSetupStepAction) => {
    if (action.target && navigateWorkbenchTarget(action.target)) return
    if (action.staticNoticeKey) {
      options.showToast(t(action.staticNoticeKey))
      return
    }
    options.showToast(t('projectWorkbench.toast.routeUnavailable'))
  }

  const handleOpenNotice = async (item: WorkbenchNoticeItem) => {
    await options.markSingleNoticeRead(item)
    openTarget(WORKBENCH_TARGETS.messageCenter)
  }

  const handleOpenQuickLink = (item: WorkbenchQuickLinkDefinition) => {
    if (navigateWorkbenchTarget(item.target)) return
    if (item.id === 'inspection') {
      options.showToast(t('projectWorkbench.toast.staticInspectionEntry'))
      return
    }
    options.showToast(t('projectWorkbench.toast.routeUnavailable'))
  }

  const handleStaticPlanAction = (action: 'renew' | 'expand') => {
    options.showToast(
      action === 'renew'
        ? t('projectWorkbench.toast.staticRenewHint')
        : t('projectWorkbench.toast.staticExpandHint'),
    )
  }

  return {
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
  }
}
