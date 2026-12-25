export { default as DetailWorkspace } from './DetailWorkspace.vue'
export { default as DetailActionMenu } from './DetailActionMenu.vue'
export { default as DetailTabErrorFallback } from './DetailTabErrorFallback.vue'
export { default as DetailWorkspaceSkeleton } from '../../PageRouteSkeleton/DetailSkeleton.vue'
export { createDetailAsyncTab } from './createDetailAsyncTab'
export { provideDetailLeaveGuard, useRegisterDetailLeaveGuard } from './useDetailLeaveGuard'
export { DETAIL_LEAVE_GUARD_KEY } from './types'
export type {
  DetailActionMenuItem,
  DetailLeaveGuardContext,
  DetailLeaveGuardFn,
  DetailSkeletonBodyPreset,
  DetailWorkspaceStatus,
  DetailWorkspaceSubTab,
  DetailWorkspaceTabOption,
} from './types'
export type { CreateDetailAsyncTabOptions } from './createDetailAsyncTab'
