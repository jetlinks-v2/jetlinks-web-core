import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { buildSync, transformSync } from 'esbuild'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { createApp, defineComponent, effectScope, h } from 'vue'
import dayjs from 'dayjs'
import { Subject } from 'rxjs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { bundle } from './component-layers/bundle.mjs'
import { scan } from '../scripts/components/graph.mjs'
import { ui, src } from '../scripts/components/workspace.mjs'
import { boundaries, cycles } from '../scripts/components/boundaries.mjs'

function load(path) {
  const output = buildSync({
    entryPoints: [join(import.meta.dirname, '../src/components', path)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    external: ['vue', 'dayjs']
  })
  const module = { exports: {} }
  new Function('require', 'module', output.outputFiles[0].text)(createRequire(import.meta.url), module)
  return module.exports
}

test('long components still enforce business, template and synchronous cycle boundaries', () => {
  const state = scan('jetlinks-web-core')
  const component = state.components.get(ui + 'CardSelect/RadioButton.vue')
  component.source = '<!-- documented contract -->\n'.repeat(301) + component.source
  boundaries(state)
  assert.deepEqual(state.issues, [])
  const master = ui + 'base/index.ts'
  const history = ui + 'base/Search/util.ts'
  state.graph.get(history).dependencies.add(master)
  state.graph.get(history).dependencies.add(src + 'store/menuApp.ts')
  state.graph.get(master).tags.push(['j-permission-button', 1])
  boundaries(state)
  assert.ok(state.issues.some((problem) => problem.startsWith('同步循环 ')))
  assert.ok(cycles(state.graph).some((group) => group.includes('components/base/index.ts')))
  assert.ok(state.issues.some((problem) => problem.includes('store/menuApp.ts')))
  assert.ok(state.issues.some((problem) => problem.includes('j-permission-button')))
})

test('installing the same registration map twice performs one write per name', () => {
  const app = createApp({})
  const { registerComponents } = load('register.ts')
  const component = defineComponent({ render: () => h('span') })
  const warnings = []
  app.config.warnHandler = (message) => warnings.push(message)
  let writes = 0
  const install = app.component.bind(app)
  app.component = (...args) => {
    if (args.length === 2) writes++
    return install(...args)
  }
  for (let i = 0; i < 2; i++) registerComponents(app, { StatusTag: component })
  assert.equal(writes, 1)
  assert.equal(app.component('StatusTag'), component)
  assert.deepEqual(warnings, [])
})

test('calendar periods retain empty dates, do not mutate source rows, and reject days over five tags', () => {
  const { groupCalendarEvents, repeatCalendarDays } = load('FullCalendar/calendarDates.ts')
  const start = dayjs('2026-12-01')
  const rows = [
    { date: '2026-12-01', id: 'a', name: 'A' },
    ...Array.from({ length: 5 }, (_, i) => ({ date: '2026-12-03', id: String(i), name: String(i) })),
    { date: '2026-12-04', id: 'b', name: 'B' }
  ]
  const next = repeatCalendarDays(rows, start, start.add(2, 'day'), 3)
  assert.equal(next.filter((row) => row.date === '2026-12-03').length, 5)
  assert.equal(next.at(-1).date, '2026-12-05')
  assert.equal(rows.at(-1).date, '2026-12-04')
  assert.deepEqual(groupCalendarEvents(next, [{ date: '2026-12-04', tags: [] }]).at(-1), {
    date: '2026-12-04',
    tags: []
  })
})

test('real browser preserves distinct check contracts, edits a term, clears it and selects calendar dates', async (t) => {
  const pageHtml = await bundle()
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
  await page.route('http://localhost/**', (route) => route.fulfill({ contentType: 'text/html', body: pageHtml }))
  await page.goto('http://localhost/')
  page.setDefaultTimeout(4000)
  assert.equal(await page.evaluate(() => window.stable), true)
  const guarded = page.locator('#guarded .j-check-button-item')
  await expect(guarded.first()).toHaveClass(/selected/)
  await guarded.nth(1).click()
  await page.click('#enable')
  await guarded.nth(1).click()
  assert.deepEqual(await page.evaluate(() => window.state.changes), [])
  await page.click('#allow')
  await guarded.nth(1).click()
  await guarded.nth(2).click()
  await expect(guarded.nth(1)).toHaveClass(/selected/)
  assert.deepEqual(await page.evaluate(() => window.state.changes), ['update', 'change', 'select'])
  assert.equal(await page.evaluate(() => window.options[1].disabled), undefined)
  await page.click('#clear .selected')
  await expect(page.locator('#clear .selected')).toHaveCount(0)
  await page.click('#basic .active')
  await expect(page.locator('#basic .active')).toHaveCount(1)
  await page.click('#grid .active')
  await expect(page.locator('#grid .active')).toHaveCount(0)
  await page.click('#grid-mode')
  await page.locator('#grid .j-card-item').nth(1).click()
  assert.deepEqual(await page.evaluate(() => window.state.changes.slice(-2)), ['0-false', '1-true'])
  await page.click('.condition-filter__chip--value')
  const input = page.locator('.condition-filter__editor--value input')
  await input.fill('updated')
  await input.press('Enter')
  await expect(page.locator('#query')).toContainText('"value":"updated"')
  await page.click('.condition-filter__action--clear')
  await expect(page.locator('#query')).toHaveText('[]')
  await page.click('#restore-object')
  await page.click('.condition-filter__chip--value')
  const objectInput = page.locator('.condition-editor-panel__nested .object-input-fields input')
  await expect(objectInput).toHaveValue('original')
  await objectInput.fill('changed')
  await page.click('.condition-editor-panel__nested > button')
  await expect(page.locator('#query')).toContainText('"value":{"id":"changed"}')
  await page.click('#show-calendar')
  await page.click('#show-calendar')
  await page.click('#show-calendar')
  const dates = page.locator('.fc-daygrid-day:not(.fc-day-other)')
  await dates.first().click()
  await dates.nth(2).click()
  await expect(page.locator('#range')).toHaveText('3')
  await page.click('#show-calendar')
  await page.click('#editable .inline-edit-trigger')
  await page.locator('#editable input').fill('已提交')
  await page.locator('#editable input').press('Enter')
  await expect(page.locator('#editable .inline-edit-trigger')).toHaveText('已提交')
  await expect(page.locator('#editable .inline-edit-trigger')).toBeFocused()
  await page.click('#open-directory')
  await expect(page.locator('.role-list-warp')).toContainText('观察员')
  await expect(page.locator('.position-list-warp')).toContainText('生产部/岗位/')
  await page.click('.org-list-warp .ant-select-selector')
  await expect(page.locator('.ant-select-tree-treenode-disabled')).toContainText('仅回显')
  await page.locator('.ant-select-tree-title').filter({ hasText: '生产部' }).first().click()
  assert.deepEqual(await page.evaluate(() => window.state.selected), ['dept'])
  await page.click('#open-directory')
  await page.route('**/upload', (route) => route.fulfill({ json: { result: { accessUrl: '/demo.csv' } } }))
  await page.click('#open-import')
  const upload = () =>
    page.locator('.ant-modal input[type=file]').setInputFiles({
      name: 'data.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('id\n1')
    })
  await upload()
  await expect(page.locator('.ant-modal .ant-alert-error')).toBeVisible()
  assert.equal(await page.evaluate(() => window.state.success), false)
  await upload()
  await expect(page.locator('.ant-modal .result')).toContainText('导入成功：3')
  assert.equal(await page.evaluate(() => window.state.success), true)
  assert.deepEqual(errors, [])
})

test('legacy template names continue to resolve to their original components', () => {
  const state = scan('jetlinks-web-core')
  const original = {
    jcheckbutton: 'base/CheckButton/CheckButton.vue',
    checkbutton: 'CheckButton/CheckButton.vue',
    jcardselect: 'base/CardSelect/CardSelect.vue',
    jpermissionbutton: 'PermissionButton/index.ts',
    jprotable: 'base/ProTable/ProTable.vue',
    prosearch: 'Search/Search.vue',
    jadvancedsearch: 'base/Search/Advanced/index.vue',
    jecharts: 'Echarts/Echarts.vue',
    jdashboardtimeselect: 'Dashboard/components/TimeSelect.vue',
    registrycomponent: 'RegisterComponents/index.ts',
    remotecomponent: 'RemoteComponent/index.vue',
    formitemrole: 'FormItem/RoleList.vue',
    formitemorg: 'FormItem/OrgList.vue',
    formitemposition: 'FormItem/Position.vue'
  }
  for (const [name, file] of Object.entries(original)) assert.equal(state.registry.get(name), ui + file)
  assert.equal(state.registry.get('fullpage'), src + 'layout/FullPage.vue')
  assert.equal(state.target(ui + 'index.ts', 'CheckButton'), state.registry.get('jcheckbutton'))
  assert.equal(state.target(ui + 'index.ts', 'GuardedCheckButton'), state.registry.get('checkbutton'))
  assert.equal(state.target(ui + 'index.ts', 'VirtualTable'), state.target(ui + 'VirtualTable.ts', 'default'))
  assert.deepEqual(state.issues, [])
})

test('batch import distinguishes failed streams, retry, completion and disposal', () => {
  const { useBatchImport } = createDashboardLoader({
    'vue-i18n': { useI18n: () => ({ t: (key) => key }) },
    '../../utils/shared/document': {},
    '../../utils/shared/feedback': {},
    '../../utils/request-context': {},
    '../../services/file-address': {}
  })('components/BatchImport/useBatchImport.ts')
  const scope = effectScope()
  const subjects = []
  let saved = 0
  const state = scope.run(() =>
    useBatchImport(
      {
        request(url) {
          assert.equal(url, 'file-url')
          const subject = new Subject()
          subjects.push(subject)
          return subject
        }
      },
      () => saved++
    )
  )
  function start() {
    state.uploadChange({ file: { status: 'uploading' } })
    state.uploadChange({ file: { status: 'done', response: { result: { accessUrl: 'file-url' } } } })
    return subjects.at(-1)
  }
  state.uploadChange({ file: { status: 'done', response: { code: 'out_of_quota', result: { resource: 'file' } } } })
  assert.equal(state.result.failureMessage, 'BatchImport.index.fileQuotaExceeded')
  state.uploadChange({ file: { status: 'done', response: {} } })
  assert.equal(state.result.failureMessage, 'Upload.index.805902-1')
  assert.equal(subjects.length, 0)
  start().error(new Error('failed'))
  assert.equal(state.result.failureMessage, 'BatchImport.index.requestFailed')
  assert.equal(state.result.failed, true)
  assert.equal(state.result.loading, false)
  assert.equal(saved, 0)
  const retry = start()
  retry.next({ success: true, result: { total: 8 } })
  retry.complete()
  assert.equal(state.result.failed, false)
  assert.equal(state.result.failureMessage, '')
  assert.equal(state.result.success, 8)
  assert.equal(saved, 1)
  const pending = start()
  assert.ok(pending.observed)
  scope.stop()
  assert.equal(pending.observed, false)
  pending.complete()
  assert.equal(saved, 1)
})

test('local crop does not upload and cancel ignores a late upload result', async () => {
  let remote = false,
    resolveUpload
  const { useCropUpload } = createDashboardLoader({
    '../../api/comm': {
      fileUpload: () =>
        new Promise((resolve) => {
          resolveUpload = resolve
        })
    }
  })('components/Upload/useCropUpload.ts')
  const scope = effectScope()
  const results = []
  const crop = scope.run(() => useCropUpload(() => remote, { complete: (item) => results.push(item), cancel() {} }))
  const image = new Blob(['image'])
  crop.cropper.value = { getCropBlob: (callback) => callback(image) }
  crop.ok()
  assert.equal(results[0], image)
  assert.equal(resolveUpload, undefined)
  remote = true
  crop.ok()
  assert.equal(crop.loading.value, true)
  crop.cancel()
  resolveUpload({ success: true, result: { accessUrl: 'late' } })
  await Promise.resolve()
  assert.equal(results.length, 1)
  assert.equal(crop.loading.value, false)
  scope.stop()
})

test('crop upload preserves blob mime extension and CropperModal defaults to full-resolution valid output', async () => {
  const uploadedNames = []
  const { useCropUpload } = createDashboardLoader({
    '../../api/comm': {
      fileUpload: async (body) => {
        uploadedNames.push(body.get('file')?.name)
        return { success: true, result: { accessUrl: `/api/file/${uploadedNames.at(-1)}` } }
      }
    }
  })('components/Upload/useCropUpload.ts')
  const scope = effectScope()
  const urls = []
  const crop = scope.run(() => useCropUpload(() => true, { complete: (item) => urls.push(item), cancel() {} }))
  for (const [type, expectedExt] of [['image/png', '.png'], ['image/jpeg', '.jpg'], ['image/webp', '.webp']]) {
    crop.cropper.value = { getCropBlob: (callback) => callback(new Blob(['img'], { type })) }
    crop.ok()
    await Promise.resolve()
    assert.ok(uploadedNames.at(-1)?.endsWith(expectedExt), `${type} -> ${uploadedNames.at(-1)}`)
  }
  assert.equal(urls.length, 3)
  scope.stop()

  const cropperSource = readFileSync(join(import.meta.dirname, '../src/components/Upload/Image/CropperModal.tsx'), 'utf8')
  const { code: cropperCode } = transformSync(cropperSource, { loader: 'tsx', format: 'cjs', jsxFactory: 'h' })
  const cropperMod = { exports: {} }
  const cropperMocks = {
    vue: { defineComponent },
    'ant-design-vue': { Modal: () => null },
    'vue-cropper': { VueCropper: () => null },
    'vue-cropper/dist/index.css': {},
    '../useCropUpload': { useCropUpload: () => ({ loading: { value: false }, cropper: { value: null }, cancel() {}, ok() {} }) },
  }
  new Function('require', 'module', 'exports', 'h', cropperCode)(name => cropperMocks[name], cropperMod, cropperMod.exports, h)
  const { default: CropperModal, resolveCropOutputOptions } = cropperMod.exports
  assert.equal(CropperModal.props.full.default, true)
  assert.equal(CropperModal.props.maxImgSize.default, 2560)
  assert.equal(CropperModal.props.infoTrue.default, true)
  assert.deepEqual(resolveCropOutputOptions('jpg', undefined, 'data:image/png;base64,AA=='), { outputType: 'jpeg', outputSize: 0.92 })
  assert.deepEqual(resolveCropOutputOptions(undefined, undefined, 'data:image/png;base64,AA=='), { outputType: 'png', outputSize: 1 })
  assert.deepEqual(resolveCropOutputOptions(undefined, undefined, 'data:image/jpeg;base64,AA=='), { outputType: 'jpeg', outputSize: 0.92 })
  assert.deepEqual(resolveCropOutputOptions(undefined, 0.98, 'data:image/webp;base64,AA=='), { outputType: 'webp', outputSize: 0.98 })
})

test('a cancelled media consumer cannot drop the stream of the other consumer', async (t) => {
  const { fetchMp4Stream } = load('Player/aiOverlay/mp4Fetcher.ts')
  let data
  const body = new ReadableStream({
    start(controller) {
      data = controller
    }
  })
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, body }))
  const { playbackStream, seiStream } = await fetchMp4Stream('demo')
  await seiStream.cancel()
  data.enqueue(new Uint8Array([1, 2, 3]))
  data.close()
  assert.deepEqual([...new Uint8Array(await new Response(playbackStream).arrayBuffer())], [1, 2, 3])
})
