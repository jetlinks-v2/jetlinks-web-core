import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'

const src = fileURLToPath(new URL('../src/', import.meta.url))

function loadHelpers() {
  const filename = resolve(src, 'views/workbench/services/workbenchHelpers.ts')
  const exports = {}
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText
  new Function('exports', code)(exports)
  return exports
}

const {
  parseWorkbenchPreferences,
  serializeWorkbenchPreferences,
  summarizeSpaceTree,
  build30DayActivityBuckets,
  selectTopQuotaItems,
  shouldShowWorkbenchUsage,
  isWorkbenchFreshProject,
  formatRelativeTime,
  buildStaticQrCells,
} = loadHelpers()

test('parseWorkbenchPreferences 过滤非法块名与步骤键并兼容字符串 JSON', () => {
  const raw = JSON.stringify({
    version: 1,
    hiddenBlocks: { act: true, apps: true, mobile: false },
    quickLinkIds: ['space', 'devices', 'space', ''],
    completedSteps: { space: true, bogus: true, alarm: false },
  })

  const parsed = parseWorkbenchPreferences(raw)
  assert.deepEqual(parsed.hiddenBlocks, { act: true })
  assert.deepEqual(parsed.quickLinkIds, ['space', 'devices'])
  assert.deepEqual(parsed.completedSteps, { space: true, alarm: false })

  const roundTrip = parseWorkbenchPreferences(serializeWorkbenchPreferences(parsed))
  assert.deepEqual(roundTrip, parsed)
})

test('parseWorkbenchPreferences 遇到空值或旧网格配置时安全回退默认偏好', () => {
  const legacy = parseWorkbenchPreferences(JSON.stringify({ views: [{ id: 'v1' }] }))
  assert.deepEqual(legacy, {
    version: 1,
    hiddenBlocks: {},
    quickLinkIds: null,
    completedSteps: {},
  })

  assert.deepEqual(parseWorkbenchPreferences('not-json'), legacy)
  assert.deepEqual(parseWorkbenchPreferences(null), legacy)
})

test('summarizeSpaceTree 正确统计空间总数、下级节点与主空间类型', () => {
  const summary = summarizeSpaceTree(
    [
      {
        id: 'c1',
        name: '星河湾',
        spaceTypeName: '小区',
        children: [
          { id: 'b1', name: '1 栋', children: [{ id: 'f1', name: '1 层' }] },
          { id: 'b2', name: '2 栋' },
        ],
      },
      {
        id: 'c2',
        name: '星河苑',
        spaceTypeName: '小区',
        children: [{ id: 'b3', name: '3 栋' }],
      },
    ],
    '空间',
  )

  assert.equal(summary.topCount, 2)
  assert.equal(summary.childBranchCount, 3)
  assert.equal(summary.total, 6)
  assert.equal(summary.leafCount, 3)
  assert.equal(summary.primaryTypeLabel, '小区')
  assert.equal(summary.items[0].descendantCount, 3)
})

test('build30DayActivityBuckets 补齐连续 30 天并准确计算总数与今日新增', () => {
  const now = new Date(2026, 9, 27, 15, 23).getTime()
  const counts = new Map([
    ['2026-10-27', 5],
    ['2026-10-25', 3],
    ['2026-09-28', 2],
  ])
  const res = build30DayActivityBuckets(counts, now, 30)

  assert.equal(res.days.length, 30)
  assert.equal(res.days[0].dateKey, '2026-09-28')
  assert.equal(res.days[29].dateKey, '2026-10-27')
  assert.equal(res.total, 10)
  assert.equal(res.today, 5)
})

test('selectTopQuotaItems 有限额时按使用率降序取前 4 项，全不限时展示不限项', () => {
  const mixed = selectTopQuotaItems([
    { id: 'a', label: 'A', usage: 10, limit: 100, unlimited: false, unit: '', percent: 10, status: 'ok' },
    { id: 'b', label: 'B', usage: 90, limit: 100, unlimited: false, unit: '', percent: 90, status: 'near' },
    { id: 'c', label: 'C', usage: 100, limit: 100, unlimited: false, unit: '', percent: 100, status: 'out' },
    { id: 'd', label: 'D', usage: 50, limit: 100, unlimited: false, unit: '', percent: 50, status: 'ok' },
    { id: 'e', label: 'E', usage: 20, limit: 100, unlimited: false, unit: '', percent: 20, status: 'ok' },
    { id: 'f', label: 'F', usage: 500, limit: -1, unlimited: true, unit: '', percent: 0, status: 'inf' },
  ])

  assert.equal(mixed.allUnlimited, false)
  assert.deepEqual(mixed.items.map(item => item.id), ['c', 'b', 'd', 'e'])

  const unlimitedOnly = selectTopQuotaItems([
    { id: 'u1', label: '设备', usage: 0, limit: -1, unlimited: true, unit: '台', percent: 0, status: 'inf' },
    { id: 'u2', label: '产品', usage: 4, limit: -1, unlimited: true, unit: '个', percent: 0, status: 'inf' },
  ])
  assert.equal(unlimitedOnly.allUnlimited, true)
  assert.deepEqual(unlimitedOnly.items.map(item => item.id), ['u2', 'u1'])
})

test('shouldShowWorkbenchUsage 仅在项目态且存在项目编码时展示使用情况', () => {
  assert.equal(shouldShowWorkbenchUsage({
    isPrivate: false,
    isProjectRuntime: true,
    isApplicationRuntime: false,
    projectCode: 'proj-01',
  }), true)

  // 超管直接登录无项目编码：不展示
  assert.equal(shouldShowWorkbenchUsage({
    isPrivate: false,
    isProjectRuntime: false,
    isApplicationRuntime: false,
    projectCode: '',
  }), false)

  // 项目运行态但缺少项目编码：不展示
  assert.equal(shouldShowWorkbenchUsage({
    isPrivate: false,
    isProjectRuntime: true,
    isApplicationRuntime: false,
    projectCode: '   ',
  }), false)

  // 私有化或应用壳：不展示
  assert.equal(shouldShowWorkbenchUsage({
    isPrivate: true,
    isProjectRuntime: true,
    isApplicationRuntime: false,
    projectCode: 'proj-01',
  }), false)
  assert.equal(shouldShowWorkbenchUsage({
    isPrivate: false,
    isProjectRuntime: true,
    isApplicationRuntime: true,
    projectCode: 'proj-01',
  }), false)
})

test('isWorkbenchFreshProject 仅在设备/空间/告警/告警配置均为 0 时判定刚开通', () => {
  assert.equal(isWorkbenchFreshProject({ deviceTotal: 0, spaceTotal: 0, alarmTotal: 0, alarmConfigCount: 0 }), true)
  assert.equal(isWorkbenchFreshProject({ deviceTotal: 1, spaceTotal: 0, alarmTotal: 0, alarmConfigCount: 0 }), false)
  assert.equal(isWorkbenchFreshProject({ deviceTotal: 0, spaceTotal: 2, alarmTotal: 0, alarmConfigCount: 0 }), false)
  assert.equal(isWorkbenchFreshProject({ deviceTotal: 0, spaceTotal: 0, alarmTotal: 0, alarmConfigCount: 1 }), false)
})

test('formatRelativeTime 与 buildStaticQrCells 输出稳定', () => {
  const now = 1_700_000_000_000
  const labels = {
    justNow: '刚刚',
    minutesAgo: (n) => `${n} 分钟前`,
    hoursAgo: (n) => `${n} 小时前`,
    daysAgo: (n) => `${n} 天前`,
    never: '从未上报',
  }
  assert.equal(formatRelativeTime(undefined, now, labels), '从未上报')
  assert.equal(formatRelativeTime(now - 20_000, now, labels), '刚刚')
  assert.equal(formatRelativeTime(now - 15 * 60_000, now, labels), '15 分钟前')
  assert.equal(formatRelativeTime(now - 3 * 3_600_000, now, labels), '3 小时前')
  assert.equal(formatRelativeTime(now - 2 * 86_400_000, now, labels), '2 天前')

  const qrA = buildStaticQrCells('proj-1:user-1')
  const qrB = buildStaticQrCells('proj-1:user-1')
  assert.deepEqual(qrA, qrB)
  assert.ok(qrA.length > 40)
  assert.equal(qrA.some(cell => cell.x < 8 && cell.y < 8), false)
})
