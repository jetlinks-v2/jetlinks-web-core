import { computed, type ComputedRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { WORKBENCH_QUICK_LINKS, WORKBENCH_TARGETS } from '../constants'
import {
  canNavigateWorkbenchTarget,
  navigateWorkbenchAlarm,
  navigateWorkbenchDeviceDetail,
  navigateWorkbenchSpace,
  navigateWorkbenchTarget,
} from '../services/workbenchNavigation'
import type {
  WorkbenchAlarmItem,
  WorkbenchDeviceFilter,
  WorkbenchDeviceItem,
  WorkbenchMenuTarget,
  WorkbenchNoticeItem,
  WorkbenchQuickLinkDefinition,
  WorkbenchRecentVisitItem,
  WorkbenchSetupStepAction,
  WorkbenchSpaceItem,
  WorkbenchStatusChip,
} from '../types'

interface RawRecentEntry {
  id: string
  title: string
  description: string
  icon: string
  fullPath?: string
  loadingTitle?: boolean
  visit?: unknown
}

interface RecentHookResult {
  rows: Ref<RawRecentEntry[]>
  isStarting: Ref<boolean>
  open: (entry: unknown) => void | Promise<void>
}

type UseSaasRecentHook = (variant?: 'private') => RecentHookResult

export interface UseWorkbenchActionsOptions {
  grantedMenuCodes: ComputedRef<ReadonlySet<string>>
  activeQuickLinkIds: Ref<string[]>
  showToast: (text: string, undo?: () => void) => void
  markSingleNoticeRead: (item: WorkbenchNoticeItem) => Promise<void>
}

export function useWorkbenchActions(options: UseWorkbenchActionsOptions) {
  const { t } = useI18n()
  const userStore = useUserStore()
  const menuStore = useMenuStore()

  // 经 moduleRegistry 可选复用数据概览的最近访问能力，避免 core 静态导入业务模块。
  const recentHook = moduleRegistry.getResourceItem<UseSaasRecentHook>(
    'authentication-manager-ui',
    'hooks',
    'useSaasRecent',
  )
  const recentState = typeof recentHook === 'function'
    ? recentHook(isPrivateDeployment() ? 'private' : undefined)
    : null

  const recentItems = computed<WorkbenchRecentVisitItem[]>(() => {
    if (!recentState || recentState.isStarting.value) return []
    return recentState.rows.value
      .filter(row => Boolean(row.visit) && !row.loadingTitle)
      .slice(0, 4)
      .map(row => ({
        id: row.id,
        title: row.title,
        description: row.description,
        icon: row.icon || 'FileOutlined',
        fullPath: row.fullPath,
        raw: row,
      }))
  })

  const displayUserName = computed(() => (
    userStore.userInfo?.name || userStore.userInfo?.username || ''
  ))

  const permittedQuickLinks = computed(() => {
    const codes = options.grantedMenuCodes.value
    menuStore.menuResultCache
    return WORKBENCH_QUICK_LINKS.filter(item => canNavigateWorkbenchTarget(item.target, codes))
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

  const openTarget = (
    target: WorkbenchMenuTarget,
    extraQuery?: Record<string, string>,
    extraParams?: Record<string, unknown>,
  ) => {
    if (!navigateWorkbenchTarget(target, extraQuery, extraParams, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleOpenDeviceTemplate = (templateId?: string) => {
    openTarget(WORKBENCH_TARGETS.addDevice, templateId ? { templateId } : undefined)
  }

  const handleOpenSceneTemplate = (templateId?: string) => {
    if (templateId) openTarget(WORKBENCH_TARGETS.addVisualScene, { templateId })
    else openTarget(WORKBENCH_TARGETS.visualScene)
  }

  const handleChipClick = (chip: WorkbenchStatusChip) => {
    if (chip.anchor) {
      document.querySelector(chip.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (chip.target) openTarget(chip.target)
  }

  const handleOpenAlarm = (item: WorkbenchAlarmItem) => {
    if (!navigateWorkbenchAlarm(item, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleOpenSpace = (item?: WorkbenchSpaceItem) => {
    if (!navigateWorkbenchSpace(item?.id, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleOpenDeviceList = (filter: WorkbenchDeviceFilter) => {
    if (filter === 'online') openTarget(WORKBENCH_TARGETS.devicesOnline)
    else if (filter === 'offline') openTarget(WORKBENCH_TARGETS.devicesOffline)
    else if (filter === 'notActive') openTarget(WORKBENCH_TARGETS.devicesNotActive)
    else openTarget(WORKBENCH_TARGETS.devices)
  }

  const handleOpenDeviceDetail = (device: WorkbenchDeviceItem) => {
    if (!navigateWorkbenchDeviceDetail(device.id, device.isEdgeGateway, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleSetupAction = (action: WorkbenchSetupStepAction) => {
    openTarget(action.target)
  }

  const handleOpenNotice = async (item: WorkbenchNoticeItem) => {
    await options.markSingleNoticeRead(item)
    openTarget(
      WORKBENCH_TARGETS.messageCenter,
      undefined,
      item.raw ? { row: item.raw } : undefined,
    )
  }

  const handleOpenQuickLink = (item: WorkbenchQuickLinkDefinition) => {
    openTarget(item.target)
  }

  const handleOpenRecent = (item: WorkbenchRecentVisitItem) => {
    if (!recentState) return
    void recentState.open(item.raw)
  }

  return {
    displayUserName,
    recentItems,
    visibleQuickLinks,
    availableQuickLinks,
    openTarget,
    handleChipClick,
    handleOpenDeviceTemplate,
    handleOpenSceneTemplate,
    handleOpenAlarm,
    handleOpenSpace,
    handleOpenDeviceList,
    handleOpenDeviceDetail,
    handleSetupAction,
    handleOpenNotice,
    handleOpenQuickLink,
    handleOpenRecent,
  }
}
