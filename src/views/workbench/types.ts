export type WorkbenchHideableBlockKey = 'act' | 'setup' | 'quick' | 'mobile'

export type WorkbenchSetupStepKey = 'space' | 'people' | 'device' | 'alarm' | 'inspect'

export type WorkbenchDeviceFilter = 'all' | 'online' | 'offline'

export type WorkbenchActivityKind = 'alarm' | 'workOrder'

export type WorkbenchTone = 'default' | 'info' | 'ok' | 'warn' | 'bad'

export interface WorkbenchAsyncSection<T> {
  loading: boolean
  error: string | null
  data: T
}

export interface WorkbenchMenuTarget {
  menus: readonly string[]
  query?: Record<string, string>
  params?: Record<string, string>
  fallbackPath?: string
}

export interface WorkbenchMetricItem {
  key: string
  label: string
  value: number | string
  tone?: 'default' | 'bad'
}

export interface WorkbenchStatusChip {
  key: string
  label: string
  color: string
  anchor?: string
  target?: WorkbenchMenuTarget
}

export interface WorkbenchAlarmItem {
  id: string
  name: string
  levelValue?: number
  levelLabel: string
  isSevere: boolean
  targetName: string
  alarmTime?: number
}

export interface WorkbenchAlarmSummary {
  totalAll: number
  pending: number
  severe: number
  recent30d: number
  handled30d: number
  configCount: number
  items: WorkbenchAlarmItem[]
}

export interface WorkbenchSpaceItem {
  id: string
  name: string
  typeName: string
  childCount: number
  descendantCount: number
}

export interface WorkbenchSpaceSummary {
  total: number
  topCount: number
  childBranchCount: number
  leafCount: number
  primaryTypeLabel: string
  items: WorkbenchSpaceItem[]
}

export interface WorkbenchDeviceItem {
  id: string
  name: string
  productName: string
  spaceName: string
  state: 'online' | 'offline' | 'notActive'
  stateLabel: string
  lastReportTime?: number
  isEdgeGateway: boolean
}

export interface WorkbenchDeviceSummary {
  total: number
  online: number
  offline: number
  items: WorkbenchDeviceItem[]
  filteredTotal: number
}

export interface WorkbenchActivityBucket {
  dateKey: string
  label: string
  count: number
}

export interface WorkbenchActivitySummary {
  days: WorkbenchActivityBucket[]
  total: number
  today: number
}

export interface WorkbenchNoticeItem {
  id: string
  title: string
  category: string
  notifyTime?: number
  topicProvider?: string
  isOperational: boolean
}

export interface WorkbenchNoticeSummary {
  unreadTotal: number
  items: WorkbenchNoticeItem[]
  providers: string[]
}

export interface WorkbenchQuotaItem {
  id: string
  label: string
  usage: number
  limit: number | null
  unlimited: boolean
  unit: string
  percent: number
  status: 'ok' | 'near' | 'out' | 'inf'
}

export interface WorkbenchUsageSummary {
  items: WorkbenchQuotaItem[]
  allUnlimited: boolean
}

export interface WorkbenchSetupStepAction {
  labelKey: string
  target?: WorkbenchMenuTarget
  staticNoticeKey?: string
}

export interface WorkbenchSetupStepDefinition {
  key: WorkbenchSetupStepKey
  titleKey: string
  descKey: string
  icon: string
  showSpaceTree?: boolean
  actions: readonly WorkbenchSetupStepAction[]
}

export interface WorkbenchSetupStepView extends WorkbenchSetupStepDefinition {
  done: boolean
  autoCompleted: boolean
}

export interface WorkbenchQuickLinkDefinition {
  id: string
  labelKey: string
  icon: string
  target: WorkbenchMenuTarget
  isDefault?: boolean
}

export interface WorkbenchPersistedPreferences {
  version: 1
  hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>>
  quickLinkIds: string[] | null
  completedSteps: Partial<Record<WorkbenchSetupStepKey, boolean>>
}

export interface WorkbenchToastState {
  text: string
  undo?: () => void
}
