import type {
  WorkbenchActivityBucket,
  WorkbenchActivitySummary,
  WorkbenchHideableBlockKey,
  WorkbenchPersistedPreferences,
  WorkbenchQuotaItem,
  WorkbenchSetupStepKey,
  WorkbenchSpaceItem,
  WorkbenchSpaceSummary,
} from '../types'

const VALID_HIDEABLE_KEYS = new Set<WorkbenchHideableBlockKey>(['act', 'setup', 'quick', 'mobile'])
const VALID_STEP_KEYS = new Set<WorkbenchSetupStepKey>(['space', 'people', 'device', 'alarm', 'inspect'])

export const createDefaultPreferences = (): WorkbenchPersistedPreferences => ({
  version: 1,
  hiddenBlocks: {},
  quickLinkIds: null,
  completedSteps: {},
})

export const parseWorkbenchPreferences = (raw: unknown): WorkbenchPersistedPreferences => {
  let payload: unknown = raw
  if (typeof payload === 'string') {
    const trimmed = payload.trim()
    if (!trimmed) return createDefaultPreferences()
    try {
      payload = JSON.parse(trimmed)
    } catch {
      return createDefaultPreferences()
    }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return createDefaultPreferences()
  }

  const record = payload as Record<string, unknown>
  const hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>> = {}
  if (record.hiddenBlocks && typeof record.hiddenBlocks === 'object' && !Array.isArray(record.hiddenBlocks)) {
    for (const [key, value] of Object.entries(record.hiddenBlocks as Record<string, unknown>)) {
      if (VALID_HIDEABLE_KEYS.has(key as WorkbenchHideableBlockKey) && value === true) {
        hiddenBlocks[key as WorkbenchHideableBlockKey] = true
      }
    }
  }

  const completedSteps: Partial<Record<WorkbenchSetupStepKey, boolean>> = {}
  if (record.completedSteps && typeof record.completedSteps === 'object' && !Array.isArray(record.completedSteps)) {
    for (const [key, value] of Object.entries(record.completedSteps as Record<string, unknown>)) {
      if (VALID_STEP_KEYS.has(key as WorkbenchSetupStepKey) && typeof value === 'boolean') {
        completedSteps[key as WorkbenchSetupStepKey] = value
      }
    }
  }

  const quickLinkIds = Array.isArray(record.quickLinkIds)
    ? [...new Set(record.quickLinkIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))]
    : null

  return {
    version: 1,
    hiddenBlocks,
    quickLinkIds,
    completedSteps,
  }
}

export const serializeWorkbenchPreferences = (prefs: WorkbenchPersistedPreferences): string => (
  JSON.stringify({
    version: 1,
    hiddenBlocks: prefs.hiddenBlocks,
    quickLinkIds: prefs.quickLinkIds,
    completedSteps: prefs.completedSteps,
  })
)

export interface RawSpaceNode {
  id?: string
  name?: string
  code?: string
  spaceTypeName?: string
  type?: string
  children?: RawSpaceNode[]
}

const countDescendants = (node: RawSpaceNode): number => {
  const children = Array.isArray(node.children) ? node.children : []
  return children.reduce((sum, child) => sum + 1 + countDescendants(child), 0)
}

const countLeaves = (nodes: readonly RawSpaceNode[]): number => {
  let leaves = 0
  for (const node of nodes) {
    const children = Array.isArray(node.children) ? node.children : []
    if (!children.length) leaves += 1
    else leaves += countLeaves(children)
  }
  return leaves
}

/** 汇总空间树的核心指标与顶层空间列表（最多展示前 4 个）。 */
export const summarizeSpaceTree = (
  tree: readonly RawSpaceNode[],
  fallbackTypeLabel: string,
): WorkbenchSpaceSummary => {
  const validRoots = tree.filter(node => Boolean(node && (node.id || node.name)))
  const items: WorkbenchSpaceItem[] = validRoots.map((node, index) => {
    const children = Array.isArray(node.children) ? node.children : []
    return {
      id: String(node.id || `space-${index}`),
      name: String(node.name || node.code || node.id || '').trim() || `Space ${index + 1}`,
      typeName: String(node.spaceTypeName || node.type || '').trim() || fallbackTypeLabel,
      childCount: children.length,
      descendantCount: countDescendants(node),
    }
  })

  const total = validRoots.reduce((sum, node) => sum + 1 + countDescendants(node), 0)
  const childBranchCount = items.reduce((sum, item) => sum + item.childCount, 0)
  const leafCount = countLeaves(validRoots)
  const typeCounts = new Map<string, number>()
  for (const item of items) {
    typeCounts.set(item.typeName, (typeCounts.get(item.typeName) || 0) + 1)
  }
  const primaryTypeLabel = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1])[0]?.[0] || fallbackTypeLabel

  return {
    total,
    topCount: items.length,
    childBranchCount,
    leafCount,
    primaryTypeLabel,
    items,
  }
}

/** 根据 30 天时间窗口与每日计数映射生成完整连续的 30 根柱状图数据。 */
export const build30DayActivityBuckets = (
  countsByDate: ReadonlyMap<string, number>,
  nowMs: number,
  daysCount = 30,
): WorkbenchActivitySummary => {
  const dayMs = 86_400_000
  const baseDate = new Date(nowMs)
  const startOfToday = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()).getTime()
  const days: WorkbenchActivityBucket[] = []

  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const dt = new Date(startOfToday - i * dayMs)
    const y = dt.getFullYear()
    const m = String(dt.getMonth() + 1).padStart(2, '0')
    const d = String(dt.getDate()).padStart(2, '0')
    const dateKey = `${y}-${m}-${d}`
    days.push({
      dateKey,
      label: `${dt.getMonth() + 1}/${dt.getDate()}`,
      count: Math.max(0, countsByDate.get(dateKey) || 0),
    })
  }

  const total = days.reduce((sum, item) => sum + item.count, 0)
  const today = days.length ? days[days.length - 1].count : 0
  return { days, total, today }
}

/** 排序并选取使用情况卡片的 Top 4 额度指标。 */
export const selectTopQuotaItems = (
  items: readonly WorkbenchQuotaItem[],
  maxItems = 4,
): { items: WorkbenchQuotaItem[]; allUnlimited: boolean } => {
  const limited = items
    .filter(item => !item.unlimited && item.limit !== null && item.limit > 0)
    .sort((a, b) => b.percent - a.percent || b.usage - a.usage)

  if (limited.length > 0) {
    return {
      items: limited.slice(0, maxItems),
      allUnlimited: false,
    }
  }

  const unlimited = items
    .filter(item => item.unlimited)
    .sort((a, b) => b.usage - a.usage)
    .slice(0, maxItems)

  return {
    items: unlimited,
    allUnlimited: unlimited.length > 0,
  }
}

/** 仅在非私有化、项目运行态（非独立应用壳）且存在有效项目编码时展示「使用情况」。 */
export const shouldShowWorkbenchUsage = (context: {
  isPrivate: boolean
  isProjectRuntime: boolean
  isApplicationRuntime: boolean
  projectCode: string
}): boolean => (
  !context.isPrivate
  && context.isProjectRuntime
  && !context.isApplicationRuntime
  && context.projectCode.trim().length > 0
)

/** 根据真实业务计数判定项目是否处于「刚开通（空项目）」阶段。 */
export const isWorkbenchFreshProject = (counts: {
  deviceTotal: number
  spaceTotal: number
  alarmTotal: number
  alarmConfigCount: number
}): boolean => (
  counts.deviceTotal <= 0
  && counts.spaceTotal <= 0
  && counts.alarmTotal <= 0
  && counts.alarmConfigCount <= 0
)

export interface RelativeTimeLabels {
  justNow: string
  minutesAgo: (n: number) => string
  hoursAgo: (n: number) => string
  daysAgo: (n: number) => string
  never: string
}

/** 统一相对时间格式化，供告警列表与设备最后上报时间复用。 */
export const formatRelativeTime = (
  timestamp: number | undefined,
  nowMs: number,
  labels: RelativeTimeLabels,
): string => {
  if (!timestamp || !Number.isFinite(timestamp)) return labels.never
  const diffMin = Math.floor((nowMs - timestamp) / 60_000)
  if (diffMin < 1) return labels.justNow
  if (diffMin < 60) return labels.minutesAgo(diffMin)
  if (diffMin < 1440) return labels.hoursAgo(Math.floor(diffMin / 60))
  return labels.daysAgo(Math.floor(diffMin / 1440))
}

/** 格式化通知短时间戳（MM-DD HH:mm）。 */
export const formatShortMonthDayTime = (timestamp: number | undefined): string => {
  if (!timestamp || !Number.isFinite(timestamp)) return ''
  const dt = new Date(timestamp)
  if (Number.isNaN(dt.getTime())) return ''
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  const hh = String(dt.getHours()).padStart(2, '0')
  const mi = String(dt.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

/** 生成确定性的静态 21×21 手机端演示二维码矩阵（纯前端无外链依赖）。 */
export const buildStaticQrCells = (seedText: string, size = 21): Array<{ x: number; y: number }> => {
  let hash = 2166136261
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  let state = hash >>> 0
  const nextRand = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const cells: Array<{ x: number; y: number }> = []
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const inFinder = (x < 8 && y < 8)
        || (x > size - 9 && y < 8)
        || (x < 8 && y > size - 9)
      if (!inFinder && nextRand() < 0.47) {
        cells.push({ x, y })
      }
    }
  }
  return cells
}
