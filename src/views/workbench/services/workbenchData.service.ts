import dayjs from 'dayjs'
import { request } from '@jetlinks-web/core'
import { getReceivedNoticeProviders } from '@jetlinks-web-core/api/account/center'
import {
  changeStatus_api,
  getUnreadNoPagingList_api,
  queryLevel,
} from '@jetlinks-web-core/api/account/notificationRecord'
import { markNoticeProvidersRead } from '@jetlinks-web-core/layout/components/noticeListHandler'
import { resolveNoticeTexts } from '@jetlinks-web-core/layout/components/noticeTextResolver'
import type {
  WorkbenchActivitySummary,
  WorkbenchAlarmItem,
  WorkbenchAlarmSummary,
  WorkbenchDeviceFilter,
  WorkbenchDeviceItem,
  WorkbenchDeviceSummary,
  WorkbenchNoticeItem,
  WorkbenchNoticeSummary,
  WorkbenchQuotaItem,
  WorkbenchSpaceSummary,
  WorkbenchUsageSummary,
} from '../types'
import {
  build30DayActivityBuckets,
  selectTopQuotaItems,
  summarizeSpaceTree,
  type RawSpaceNode,
} from './workbenchHelpers'

type JsonRecord = Record<string, unknown>

const EDGE_ACCESS_PROVIDERS = new Set([
  'agent-device-gateway',
  'agent-media-device-gateway',
  'official-edge-gateway',
])

const OPERATIONAL_NOTICE_PATTERN = /告警|巡检|工单|场景|alarm|inspect|scene|workorder/i

const recordOf = (value: unknown): JsonRecord => (
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : {}
)

const unwrapResult = (response: unknown): unknown => {
  const rec = recordOf(response)
  if ('result' in rec) return rec.result
  const data = recordOf(rec.data)
  if ('result' in data) return data.result
  return response
}

const assertOkResponse = (response: unknown): void => {
  const rec = recordOf(response)
  const data = recordOf(rec.data)
  if (rec.success === false || data.success === false) {
    throw new Error(String(rec.message || data.message || 'Request failed'))
  }
  if (typeof rec.status === 'number' && rec.status >= 400) {
    throw new Error(String(rec.message || `HTTP ${rec.status}`))
  }
}

const textOf = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = recordOf(value)
      const text = textOf(nested.text, nested.name, nested.value)
      if (text) return text
    }
  }
  return ''
}

const countOf = (response: unknown): number => {
  assertOkResponse(response)
  const result = unwrapResult(response)
  const rec = recordOf(result)
  const raw = Object.keys(rec).length ? rec.total ?? rec.count : result
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) return 0
  return Math.floor(value)
}

const rowsOf = (response: unknown): JsonRecord[] => {
  assertOkResponse(response)
  const result = unwrapResult(response)
  if (Array.isArray(result)) return result.map(recordOf)
  const rec = recordOf(result)
  if (Array.isArray(rec.data)) return rec.data.map(recordOf)
  return []
}

const toTimestamp = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value)
    if (Number.isFinite(num) && num > 0) return num
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

const normalizeLevelNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  const rec = recordOf(value)
  if (rec.value !== undefined) return normalizeLevelNumber(rec.value)
  if (rec.level !== undefined) return normalizeLevelNumber(rec.level)
  return undefined
}

const loadAlarmLevelMap = async (): Promise<Map<number, string>> => {
  const map = new Map<number, string>()
  try {
    const response = await queryLevel()
    const result = unwrapResult(response)
    const list = Array.isArray(result) ? result : Array.isArray(recordOf(result).levels) ? recordOf(result).levels as unknown[] : []
    for (const item of list) {
      const rec = recordOf(item)
      const level = normalizeLevelNumber(rec.level ?? rec.id ?? rec.value)
      const label = textOf(rec.title, rec.name, rec.text)
      if (level !== undefined && label) map.set(level, label)
    }
  } catch {
    // 告警等级字典加载失败时降级为默认文案，不阻断告警卡。
  }
  return map
}

export interface AlarmLabelOptions {
  severeLabel: string
  generalLabel: string
}

/** 查询工作台告警汇总与最新 4 条待处理告警。 */
export async function fetchWorkbenchAlarms(labels: AlarmLabelOptions): Promise<WorkbenchAlarmSummary> {
  const now = Date.now()
  const from30d = dayjs(now).subtract(29, 'day').startOf('day').valueOf()

  const [
    pendingResp,
    severeResp,
    recent30dResp,
    handled30dResp,
    totalAllResp,
    configCountResp,
    levelMap,
  ] = await Promise.all([
    request.post(
      '/alarm/record/_query',
      {
        paging: true,
        pageIndex: 0,
        pageSize: 4,
        sorts: [
          { name: 'level', order: 'asc' },
          { name: 'alarmTime', order: 'desc' },
        ],
        terms: [{ column: 'state', termType: 'eq', value: 'warning' }],
      },
      { hiddenError: true },
    ),
    request.post(
      '/alarm/record/_count',
      {
        terms: [
          { column: 'state', termType: 'eq', value: 'warning' },
          { column: 'level', termType: 'eq', value: 1 },
        ],
      },
      { hiddenError: true },
    ).catch(() => ({ result: 0 })),
    request.post(
      '/alarm/record/_count',
      {
        terms: [{ column: 'alarmTime', termType: 'btw', value: [from30d, now] }],
      },
      { hiddenError: true },
    ).catch(() => ({ result: 0 })),
    request.post(
      '/alarm/record/_count',
      {
        terms: [
          { column: 'state', termType: 'not', value: 'warning' },
          { column: 'alarmTime', termType: 'btw', value: [from30d, now] },
        ],
      },
      { hiddenError: true },
    ).catch(() => ({ result: 0 })),
    request.post('/alarm/record/_count', { terms: [] }, { hiddenError: true }).catch(() => ({ result: 0 })),
    request.post('/alarm/config/_count', { terms: [] }, { hiddenError: true }).catch(() => ({ result: 0 })),
    loadAlarmLevelMap(),
  ])

  const pendingRows = rowsOf(pendingResp)
  const pendingTotal = countOf(pendingResp)
  const items: WorkbenchAlarmItem[] = pendingRows.map((row, index) => {
    const levelValue = normalizeLevelNumber(row.level)
    const isSevere = levelValue === 1
    const latest = recordOf(row.latestHistory)
    const targetName = textOf(row.targetName, latest.sourceName, row.sourceName, row.targetId)
    const levelLabel = (levelValue !== undefined ? levelMap.get(levelValue) : '')
      || (isSevere ? labels.severeLabel : labels.generalLabel)

    return {
      id: textOf(row.id) || `alarm-${index}`,
      name: textOf(row.alarmName, row.alarmConfigName, targetName) || labels.generalLabel,
      levelValue,
      levelLabel,
      isSevere,
      targetName,
      alarmTime: toTimestamp(row.alarmTime ?? row.lastAlarmTime),
    }
  })

  const totalAll = Math.max(countOf(totalAllResp), pendingTotal)
  return {
    totalAll,
    pending: pendingTotal,
    severe: countOf(severeResp),
    recent30d: Math.max(countOf(recent30dResp), pendingTotal),
    handled30d: countOf(handled30dResp),
    configCount: countOf(configCountResp),
    items,
  }
}

/** 查询当前项目空间树并汇总用于工作台空间卡片。 */
export async function fetchWorkbenchSpaces(fallbackTypeLabel: string): Promise<WorkbenchSpaceSummary> {
  const response = await request.post(
    '/space/_query/tree',
    {
      paging: false,
      sorts: [{ name: 'sortIndex', order: 'asc' }],
    },
    { hiddenError: true },
  )
  const tree = rowsOf(response) as unknown as RawSpaceNode[]
  return summarizeSpaceTree(tree, fallbackTypeLabel)
}

const queryDeviceSpaceNames = async (deviceIds: readonly string[]): Promise<Map<string, string>> => {
  const map = new Map<string, string>()
  const uniqueIds = [...new Set(deviceIds.filter(Boolean))]
  if (!uniqueIds.length) return map

  try {
    const response = await request.post(
      '/space/data-bind/_query/no-paging',
      {
        paging: false,
        terms: [{ column: 'deviceId', termType: 'in', value: uniqueIds }],
      },
      { hiddenError: true },
    )
    for (const row of rowsOf(response)) {
      const ext = recordOf(row.extensions)
      const deviceId = textOf(row.deviceId, ext.deviceId)
      const spaceName = textOf(ext.spaceName, row.spaceName)
      if (deviceId && spaceName && !map.has(deviceId)) {
        map.set(deviceId, spaceName)
      }
    }
  } catch {
    // 空间绑定查询失败时保留“未绑定空间”展示，不影响设备列表渲染。
  }
  return map
}

export interface DeviceLabelOptions {
  onlineLabel: string
  offlineLabel: string
  notActiveLabel: string
  unboundSpaceLabel: string
}

/** 查询设备总数、在线/离线计数以及当前筛选条件下的前 5 台设备。 */
export async function fetchWorkbenchDevices(
  filter: WorkbenchDeviceFilter,
  labels: DeviceLabelOptions,
): Promise<WorkbenchDeviceSummary> {
  const filterTerms = filter === 'online'
    ? [{ column: 'state', termType: 'eq', value: 'online' }]
    : filter === 'offline'
      ? [{ column: 'state', termType: 'eq', value: 'offline' }]
      : []

  const [totalResp, onlineResp, offlineResp, pageResp] = await Promise.all([
    request.post('/device/instance/_count', { terms: [] }, { hiddenError: true }),
    request.post(
      '/device/instance/_count',
      { terms: [{ column: 'state', termType: 'eq', value: 'online' }] },
      { hiddenError: true },
    ),
    request.post(
      '/device/instance/_count',
      { terms: [{ column: 'state', termType: 'eq', value: 'offline' }] },
      { hiddenError: true },
    ),
    request.post(
      '/device/instance/detail/_query',
      {
        paging: true,
        pageIndex: 0,
        pageSize: 5,
        sorts: [{ name: 'createTime', order: 'desc' }],
        terms: filterTerms,
        context: {
          includeTags: false,
          includeRelations: false,
          includeBind: false,
          includeFirmwareInfos: false,
          includeParent: false,
        },
      },
      { hiddenError: true },
    ),
  ])

  const rows = rowsOf(pageResp)
  const deviceIds = rows.map(row => textOf(row.id)).filter(Boolean)
  const spaceNameMap = await queryDeviceSpaceNames(deviceIds)

  const items: WorkbenchDeviceItem[] = rows.map((row, index) => {
    const id = textOf(row.id) || `device-${index}`
    const stateObj = recordOf(row.state)
    const rawState = textOf(stateObj.value, row.state).toLowerCase()
    const state: WorkbenchDeviceItem['state'] = rawState === 'online'
      ? 'online'
      : rawState === 'offline'
        ? 'offline'
        : 'notActive'
    const stateLabel = textOf(stateObj.text)
      || (state === 'online' ? labels.onlineLabel : state === 'offline' ? labels.offlineLabel : labels.notActiveLabel)
    const accessProvider = textOf(row.accessProvider, recordOf(row.product).accessProvider)

    return {
      id,
      name: textOf(row.name, id),
      productName: textOf(row.productName, recordOf(row.product).name) || '—',
      spaceName: spaceNameMap.get(id) || textOf(row.spaceName) || labels.unboundSpaceLabel,
      state,
      stateLabel,
      lastReportTime: toTimestamp(row.onlineTime ?? row.offlineTime ?? row.modifyTime ?? row.createTime),
      isEdgeGateway: EDGE_ACCESS_PROVIDERS.has(accessProvider),
    }
  })

  const total = countOf(totalResp)
  const online = Math.min(countOf(onlineResp), total)
  const offline = Math.min(countOf(offlineResp), total)
  const filteredTotal = countOf(pageResp) || (filter === 'online' ? online : filter === 'offline' ? offline : total)

  return {
    total,
    online,
    offline,
    items,
    filteredTotal,
  }
}

/** 查询近 30 天每天新增告警数量，用于活动柱状图。 */
export async function fetchWorkbenchAlarmActivity(): Promise<WorkbenchActivitySummary> {
  const now = Date.now()
  const from = dayjs(now).subtract(29, 'day').startOf('day')
  const payload = {
    columns: [{ column: 'id', alias: 'count', aggregation: 'COUNT' }],
    groupByTime: {
      column: 'alarmTime',
      alias: 'time',
      interval: '1d',
      format: 'yyyy-MM-dd',
      from: from.format('YYYY-MM-DD HH:mm:ss'),
      to: dayjs(now).format('YYYY-MM-DD HH:mm:ss'),
    },
    filter: {
      terms: [{ column: 'alarmTime', termType: 'btw', value: [from.valueOf(), now] }],
    },
    limit: 60,
  }

  let response: unknown
  try {
    response = await request.post('/alarm/record/_aggregation', payload, { hiddenError: true })
    assertOkResponse(response)
  } catch {
    response = await request.post('/alarm/record/device/_aggregation', payload, { hiddenError: true })
  }

  const counts = new Map<string, number>()
  for (const item of rowsOf(response)) {
    const row = Object.keys(recordOf(item.value)).length ? recordOf(item.value) : item
    const rawTime = textOf(row.time, item.time, row.date)
    const dateKey = rawTime.slice(0, 10)
    const count = Number(row.count ?? item.count ?? 0)
    if (dateKey && Number.isFinite(count)) {
      counts.set(dateKey, (counts.get(dateKey) || 0) + Math.max(0, Math.floor(count)))
    }
  }

  return build30DayActivityBuckets(counts, now, 30)
}

/** 查询当前账号有效未读通知（最多返回前 3 条展示）。 */
export async function fetchWorkbenchNotices(
  fallbackCategory: string,
  filterOutOperational = false,
): Promise<WorkbenchNoticeSummary> {
  let providers: string[] = []
  try {
    const providerResp = await getReceivedNoticeProviders()
    const rawProviders: unknown[] = Array.isArray(providerResp?.result) ? providerResp.result : []
    providers = [...new Set<string>(
      rawProviders
        .map(item => textOf(recordOf(item).provider))
        .filter((id): id is string => Boolean(id)),
    )]
  } catch {
    providers = []
  }

  const response = await getUnreadNoPagingList_api({
    pageSize: 30,
    sorts: [{ name: 'notifyTime', order: 'desc' }],
    terms: providers.length
      ? [{ column: 'topicProvider', termType: 'in', value: providers }]
      : [],
  })

  const rawRecords = rowsOf(response)
  const resolved = await resolveNoticeTexts(rawRecords)
  const mapped: WorkbenchNoticeItem[] = resolved.map((record, index) => {
    const title = textOf(record.title, record.topicName, record.message) || fallbackCategory
    const category = textOf(record.noticeTag, record.topicName) || fallbackCategory
    const topicProvider = textOf(record.topicProvider)
    return {
      id: textOf(record.id) || `notice-${index}`,
      title,
      category,
      notifyTime: toTimestamp(record.notifyTime ?? record.createTime),
      topicProvider: topicProvider || undefined,
      isOperational: OPERATIONAL_NOTICE_PATTERN.test(`${category} ${topicProvider} ${title}`),
    }
  })

  const filtered = filterOutOperational
    ? mapped.filter(item => !item.isOperational)
    : mapped

  return {
    unreadTotal: filtered.length,
    items: filtered.slice(0, 3),
    providers,
  }
}

/** 标记单条通知为已读。 */
export async function markWorkbenchNoticeRead(id: string): Promise<void> {
  if (!id) return
  await changeStatus_api('_read', [id])
}

/** 标记全部未读通知为已读。 */
export async function markAllWorkbenchNoticesRead(
  providers: readonly string[],
  itemIds: readonly string[],
): Promise<void> {
  if (providers.length) {
    await markNoticeProvidersRead(providers)
    return
  }
  if (itemIds.length) {
    await changeStatus_api('_read', [...itemIds])
  }
}

/** 查询当前项目租户额度与用量（Top 4）。 */
export async function fetchWorkbenchUsage(): Promise<WorkbenchUsageSummary> {
  const response = await request.get('/tenant/me/limits', undefined, { hiddenError: true })
  assertOkResponse(response)
  const result = unwrapResult(response)
  const resources = Array.isArray(result)
    ? result
    : Array.isArray(recordOf(result).data)
      ? recordOf(result).data as unknown[]
      : []

  const items: WorkbenchQuotaItem[] = []
  for (const resource of resources) {
    const resRec = recordOf(resource)
    const resourceId = textOf(resRec.id)
    const metrics = Array.isArray(resRec.metrics) ? resRec.metrics : []
    for (const metric of metrics) {
      const mRec = recordOf(metric)
      const def = recordOf(mRec.metric)
      const lim = recordOf(mRec.limit)
      const metricId = textOf(def.id, mRec.metricId)
      if (!metricId) continue

      const usageNum = Number(mRec.usage ?? 0)
      const usage = Number.isFinite(usageNum) && usageNum >= 0 ? usageNum : 0
      const rawLimit = lim.limit ?? lim.value
      const limitNum = rawLimit === undefined || rawLimit === null || rawLimit === '' ? null : Number(rawLimit)
      const validLimit = limitNum !== null && Number.isFinite(limitNum) ? limitNum : null
      const unlimited = validLimit === -1
      const percent = !unlimited && validLimit !== null && validLimit > 0
        ? Math.min(Math.round((usage / validLimit) * 1000) / 10, 100)
        : 0
      const ratio = !unlimited && validLimit !== null && validLimit > 0 ? usage / validLimit : 0
      const status: WorkbenchQuotaItem['status'] = unlimited
        ? 'inf'
        : ratio >= 1
          ? 'out'
          : ratio >= 0.8
            ? 'near'
            : 'ok'

      items.push({
        id: `${resourceId}:${metricId}`,
        label: metricId === 'entityQuota'
          ? textOf(resRec.name, resourceId)
          : textOf(def.name, metricId),
        usage,
        limit: validLimit,
        unlimited,
        unit: textOf(def.unit, lim.unit),
        percent,
        status,
      })
    }
  }

  return selectTopQuotaItems(items, 4)
}
