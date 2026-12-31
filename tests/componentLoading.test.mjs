import assert from 'node:assert/strict'
import { before, after, test } from 'node:test'
import { chromium, expect } from '@playwright/test'
import { bundle } from './component-layers/bundle.mjs'

let browser, html
before(async () => {
  html = await bundle('loading.ts', {
    '../../api/system/calendar': 'export const queryEvents = (...args) => window.queryEvents(...args); export const saveEvents = () => {}',
    '../utils/modules': 'export const modules = () => ({})',
    './PlatformAppearancePreview.vue': 'export default () => null',
    './PlatformImageSetting.vue': 'export default () => null',
    './PlatformTextSetting.vue': 'export default () => null'
  })
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
})
after(() => browser?.close())

async function mount(t) {
  const page = await browser.newPage({ viewport: { width: 960, height: 900 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.route('http://localhost/**', route => route.fulfill({ contentType: 'text/html', body: html }))
  await page.goto('http://localhost/')
  return page
}

test('ProTable external loading suppresses empty content, aligns visible columns and retains rows with one spinner', async t => {
  const page = await mount(t)
  const rows = page.locator('.jtable-skeleton-row')
  const spin = page.locator('.ant-spin-spinning')
  await expect(rows).toHaveCount(6)
  await expect(rows.first().locator('td')).toHaveCount(2)
  assert.equal((await rows.first().locator('td').first().boundingBox()).width, 180)
  await expect(page.locator('#empty')).toHaveCount(0)
  await expect(spin).toHaveCount(0)
  await page.evaluate(() => { window.state.table.loading = false })
  await expect(page.locator('#empty')).toBeVisible()
  await page.evaluate(() => Object.assign(window.state.table, { dataSource: [{ id: 1, name: 'Alpha' }], loading: true }))
  await expect(spin).toHaveCount(1)
  await expect(rows).toHaveCount(0)
  await expect(page.locator('.ant-table-tbody')).toContainText('Alpha')
  await page.evaluate(() => { window.state.table.loading = { spinning: false } })
  await expect(spin).toHaveCount(0)
  await expect(page.locator('.ant-table-tbody')).toContainText('Alpha')
})

test('ProTable drops fallback scrolling on empty tables and keeps an explicit height limit', async t => {
  const page = await mount(t)
  await page.evaluate(() => { window.state.table.loading = false })
  const content = page.locator('.ant-table-content')
  for (const scroll of [undefined, { x: '100%' }, false]) {
    await page.evaluate(value => { window.state.table.scroll = value }, scroll)
    await expect(content).toHaveCSS('overflow-x', 'visible')
    assert.equal(await content.evaluate(el => el.scrollWidth - el.clientWidth), 0)
  }
  await page.evaluate(() => { window.state.table.scroll = { y: 400 } })
  await expect(page.locator('.ant-table-body')).toHaveCSS('max-height', '400px')
})

test('ProTable keeps wide headers scrollable and fixed actions visible after filtering to zero rows', async t => {
  const page = await mount(t)
  await page.evaluate(() => {
    document.querySelector('#app').style.overflow = 'hidden'
    // The isolated fixture omits the global border-box rule from src/style.css.
    document.querySelector('.jtable-body-spin').style.boxSizing = 'border-box'
    Object.assign(window.state.table, {
      loading: false, dataSource: [{ id: 1 }], scroll: { x: 1400 },
      columns: [
        { title: 'Name', dataIndex: 'name', width: 800 },
        { title: 'Status', dataIndex: 'status' },
        { title: 'Actions', dataIndex: 'actions', fixed: 'right', width: 120 }
      ]
    })
  })
  await expect(page.locator('.ant-table-row')).toHaveCount(1)
  await page.evaluate(() => { window.state.table.dataSource = [] })
  await expect(page.locator('#empty')).toBeVisible()
  const content = page.locator('.ant-table-content')
  await expect(content).toHaveCSS('overflow-x', 'auto')
  const actions = page.locator('thead th', { hasText: 'Actions' })
  await expect(actions).toBeInViewport({ ratio: 1 })
  const distance = await content.evaluate(el => {
    el.scrollLeft = el.scrollWidth
    return el.scrollLeft
  })
  assert.ok(distance > 0)
  await expect(page.locator('thead th', { hasText: 'Status' })).toBeInViewport({ ratio: 1 })
  await expect(actions).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => { window.state.table.flush = true })
  await expect(actions).toBeInViewport({ ratio: 1 })
})

test('ProTable skeleton and table share the selection width including flush and custom widths', async t => {
  const page = await mount(t)
  for (const [flush, rowSelection, width] of [[false, {}, 32], [true, {}, 48], [true, { columnWidth: 64 }, 64]]) {
    await page.evaluate(props => Object.assign(window.state.table, props), { flush, rowSelection, loading: true })
    assert.equal((await page.locator('.jtable-skeleton-head th').first().boundingBox()).width, width)
    await page.evaluate(() => { window.state.table.loading = false })
    assert.equal((await page.locator('th.ant-table-selection-column').boundingBox()).width, width)
  }
})

test('ProTable request, reload, CARD grid, TREE and opt-out follow the same loading contract', async t => {
  const page = await mount(t)
  await page.evaluate(() => {
    window.state.table = {
      mode: 'CARD', skeletonRows: 3, gridColumns: [2],
      request: () => new Promise(resolve => { window.finish = data => resolve({ success: true, result: { data } }) })
    }
  })
  await expect(page.locator('.jtable-skeleton-card')).toHaveCount(3)
  await expect(page.locator('#empty')).toHaveCount(0)
  assert.equal(await page.locator('.jtable-skeleton-cards').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 2)
  await page.evaluate(() => window.finish([{ id: 1, name: 'Beta' }]))
  await expect(page.locator('.jtable-card-items')).toContainText('Beta')
  await page.evaluate(() => window.reload())
  await expect(page.locator('.ant-spin-spinning')).toHaveCount(1)
  await expect(page.locator('.jtable-card-items')).toContainText('Beta')
  await page.evaluate(() => window.finish([]))
  await expect(page.locator('#empty')).toBeVisible()
  await page.evaluate(() => { window.state.table = { mode: 'TABLE', type: 'TREE', dataSource: [], loading: true, skeletonRows: 2 } })
  await expect(page.locator('.jtable-skeleton-row')).toHaveCount(2)
  await page.evaluate(() => Object.assign(window.state.table, { type: 'PAGE', skeleton: false }))
  await expect(page.locator('.jtable-skeleton')).toHaveCount(0)
  await expect(page.locator('.ant-spin-spinning')).toHaveCount(1)
})

test('FullCalendar keeps its view mounted through load, failure and retry, ignoring late month failures', async t => {
  const page = await mount(t)
  await page.evaluate(() => {
    window.requests = []
    window.queryEvents = (from, to) => new Promise((resolve, reject) => window.requests.push({ from, to, resolve, reject }))
    window.state.view = 'calendar'
  })
  await expect(page.locator('.calendar-toolbar-skeleton')).toBeVisible()
  await expect(page.locator('.calendar-skeleton__week')).toHaveCount(7)
  await expect(page.locator('.calendar-skeleton__week').last().locator('span')).toHaveCount(7)
  await page.evaluate(() => window.requests[0].resolve({ success: false }))
  const alert = page.locator('.ant-alert-error')
  for (const [lang, message, retry] of [
    ['en', 'Could not load calendar events.', 'Retry'],
    ['ja', 'カレンダーの予定を読み込めませんでした。', '再試行'],
    ['zh', '日历事件加载失败', /重\s*试/]
  ]) {
    await page.evaluate(lang => { window.locale.value = lang }, lang)
    await expect(alert).toContainText(message)
    await expect(alert.getByRole('button')).toHaveText(retry)
  }
  await alert.getByRole('button').click()
  await expect(page.locator('.calendar-skeleton')).toBeVisible()
  await page.evaluate(() => window.requests[1].reject(Error('offline')))
  await alert.getByRole('button').click()
  await page.evaluate(() => window.requests[2].resolve({ success: true, result: [] }))
  await expect(page.locator('.fc-daygrid-day').first()).toBeVisible()
  await page.locator('.calendar-toolbar .ant-space button').last().click()
  await page.waitForFunction(() => window.requests.length === 4)
  await page.locator('.calendar-toolbar .ant-space button').first().click()
  await page.evaluate(() => window.requests[3].reject(Error('late failure')))
  await expect(page.locator('.calendar-skeleton, .ant-alert-error')).toHaveCount(0)
  assert.equal(await page.evaluate(() => new Set(window.requests.map(item => item.from)).size), 2)
})

test('PlatformSettings shares both skeletons, honors hidden address and keeps disabled detail actions visible', async t => {
  const page = await mount(t)
  await page.evaluate(() => {
    document.documentElement.dataset.projectShellTheme = 'wq1'
    window.state.view = 'settings'
  })
  const cards = page.locator('.platform-card')
  await expect(cards).toHaveCount(3)
  await expect(cards.first()).toHaveCSS('box-shadow', 'none')
  await expect(page.locator('[data-field="base-path"]')).toBeVisible()
  await page.evaluate(() => Object.assign(window.state.settings, { mode: 'form', hidden: ['base-path'] }))
  await expect(cards).toHaveCount(2)
  await expect(page.locator('[data-field="base-path"], .ant-spin')).toHaveCount(0)
  await page.evaluate(() => { window.state.settings.loading = false })
  await expect(page.locator('.section-actions')).toHaveCount(0)
  await page.evaluate(() => Object.assign(window.state.settings, { mode: 'detail', hidden: [] }))
  await expect(page.locator('.section-actions button:disabled')).toHaveCount(3)
  await expect(page.locator('.status-tag--borderless')).toBeVisible()
  await expect(cards.first()).toHaveCSS('box-shadow', 'none')
  await page.locator('.section-actions').first().hover()
  await expect(page.locator('.ant-tooltip-inner')).toContainText('没有编辑权限')
  await page.evaluate(() => { delete document.documentElement.dataset.projectShellTheme })
  await expect(cards.first()).not.toHaveCSS('box-shadow', 'none')
})

test('calendar toolbar fits compact and 4K layouts in three languages and dark skeletons honor reduced motion', async t => {
  const page = await mount(t)
  await page.evaluate(() => {
    window.queryEvents = async () => ({ success: true, result: [] })
    window.state.view = 'calendar'
  })
  const toolbar = page.locator('.calendar-toolbar')
  await expect(toolbar).toBeVisible()
  const calendar = page.locator('.calendarContainer')
  const lightSurface = await calendar.evaluate(el => getComputedStyle(el).backgroundColor)
  for (const width of [960, 3840]) {
    await page.setViewportSize({ width, height: width === 960 ? 850 : 2160 })
    await page.evaluate(width => {
      if (width === 3840) window.applyDarkTheme()
      document.documentElement.style.fontSize = width === 960 ? '16px' : '28px'
      document.querySelector('#app').style.width = width === 960 ? '640px' : '100%'
    }, width)
    for (const [lang, title] of [['en', 'Calendar maintenance'], ['ja', 'カレンダーメンテナンス'], ['zh', '日历维护']]) {
      await page.evaluate(lang => { window.locale.value = lang }, lang)
      await expect(toolbar).toContainText(title)
      assert.ok(await toolbar.evaluate(el => {
        const [dates, actions] = Array.from(el.children, item => item.getBoundingClientRect())
        return el.scrollWidth <= el.clientWidth && (dates.right <= actions.left || dates.bottom <= actions.top)
      }), lang + ' ' + width)
    }
  }
  await expect(calendar).not.toHaveCSS('background-color', lightSurface)
  await page.evaluate(() => {
    window.queryEvents = () => new Promise(() => {})
  })
  await page.locator('.calendar-toolbar .ant-space button').last().click()
  const line = page.locator('.calendar-skeleton__week i').first()
  await expect(line).toHaveCSS('animation-name', 'none')
  const darkGradient = await line.evaluate(el => getComputedStyle(el).backgroundImage)
  assert.notEqual(darkGradient, 'none')
  await page.evaluate(() => { window.state.view = 'table' })
  const block = page.locator('.jtable-skeleton-block').first()
  await expect(block).toHaveCSS('animation-name', 'none')
  await expect(block).toHaveCSS('background-image', darkGradient)
})
