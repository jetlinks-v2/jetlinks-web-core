import type { InjectionKey } from 'vue'
import type { SlantedTabOption } from '../../SlantedTabs/types'
import type { PermissionPopConfirmConfig } from '../../PermissionButton/usePermissionButton'
import type { DetailSkeletonBodyPreset } from '../../PageRouteSkeleton/DetailSkeleton.vue'

export type DetailWorkspaceStatus = 'loading' | 'ready' | 'not-found' | 'error'

export type { DetailSkeletonBodyPreset }

export type DetailWorkspaceTabOption = SlantedTabOption

export interface DetailWorkspaceSubTab {
  key: string
  label: string
  icon?: string
  disabled?: boolean
}

export interface DetailActionMenuItem {
  key: string
  label: string
  icon?: string
  permission?: string | string[] | boolean
  disabled?: boolean
  tooltip?: string
  danger?: boolean
  separated?: boolean
  popConfirm?: PermissionPopConfirmConfig | null
  hidden?: boolean
  loading?: boolean
}

export type DetailLeaveGuardFn = () => boolean | Promise<boolean>

export interface DetailLeaveGuardContext {
  register: (guard: DetailLeaveGuardFn) => () => void
  confirmLeave: () => Promise<boolean>
}

export const DETAIL_LEAVE_GUARD_KEY: InjectionKey<DetailLeaveGuardContext> = Symbol('detail-workspace-leave-guard')
