import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { createRequire } from 'node:module'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { buildSync } from 'esbuild'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import { chromium, expect } from '@playwright/test'

const root = path.resolve(import.meta.dirname, '..')
const require = createRequire(import.meta.url)
function loadSource(entry, environment = '') {
  const output = buildSync({
    entryPoints: [path.resolve(root, entry)],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: environment, VITE_TOKEN_KEY: 'test-key' }) },
    external: ['vue', 'lodash-es', 'vue-router']
  })
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', output.outputFiles[0].text)(mod, mod.exports, require)
  return mod.exports
}
const aliases = loadSource('configs/shared-ui.ts').sharedUiAliases(path.join(root, 'src'))

test('legacy entry points resolve to local sources without capturing package metadata', () => {
  for (const id of [
    'components',
    'components/es/BadgeStatus/color',
    'components/es/Search/hooks/useTermOptions',
    'components/es/locale/zh-CN',
    'components/es/locale/en-US',
    'components/es/ProLayout/RouteContext',
    'components/es/ProLayout/defaultSettings',
    'components/es/ProTable/hooks',
    'components/es/ProTable/Pagination',
    'components/es/ProTable/Pagination.js',
    'components/es/VirtualTable',
    'utils',
    'utils/src/storage',
    'hooks'
  ]) {
    const source = '@jetlinks-web/' + id
    const matches = aliases.filter((alias) => alias.find.test(source))
    assert.equal(matches.length, 1, source)
    const target = source.replace(matches[0].find, matches[0].replacement)
    assert.ok(target.startsWith(path.join(root, 'src/')))
    assert.doesNotMatch(target, /node_modules/)
    assert.ok(
      ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].some((suffix) => existsSync(target + suffix)),
      source
    )
  }
  for (const name of ['hooks/package.json', 'core', 'constants', 'types', 'vite']) {
    assert.ok(!aliases.some((alias) => alias.find.test('@jetlinks-web/' + name)))
  }
})

test('migrated UI sources are typed and independent of CLI implementations and direct API imports', () => {
  for (const dir of ['components/base', 'hooks/shared', 'utils/shared']) {
    const base = path.join(root, 'src', dir)
    for (const name of readdirSync(base, { recursive: true }).filter((file) => /\.(ts|vue|tsx|jsx)$/.test(file))) {
      const source = readFileSync(path.join(base, name), 'utf8')
      assert.doesNotMatch(source, /['"]@jetlinks-web\/(components|hooks|utils)(?:\/|['"])/, name)
      if (/\.(vue|tsx|jsx)$/.test(name)) {
        assert.doesNotMatch(source, /from ['"][^'"]*\/api\//, name)
      }
      if (name.endsWith('.vue')) assert.match(source, /<script[^>]+lang=['"]ts['"]/, name)
    }
  }
})

test('legacy and core components, hooks and utils share one instance in a Vue application', async (t) => {
  const entry = path.join(root, 'tests/sharedUiFixture.ts')
  const outputs = await build({
    root,
    configFile: false,
    logLevel: 'error',
    resolve: { alias: [...aliases, { find: '@jetlinks-web-core', replacement: path.join(root, 'src') }] },
    plugins: [vue(), vueJsx()],
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.VITE_TOKEN_KEY': '"test-key"' },
    build: {
      write: false,
      minify: false,
      lib: { entry, formats: ['iife'], name: 'SharedUiTest' },
      rollupOptions: { output: { inlineDynamicImports: true } }
    }
  })
  const chunks = [outputs]
    .flat()
    .flatMap((result) => result.output)
    .filter((item) => item.type === 'chunk')
  const modules = chunks.flatMap((item) => Object.keys(item.modules))
  assert.deepEqual(
    modules.filter((id) => /node_modules\/@jetlinks-web\/(components|hooks|utils)\//.test(id)),
    []
  )
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '<main id="app"></main>' }))
  await page.goto('http://local.test/')
  await page.addScriptTag({ content: chunks.find((item) => item.isEntry).code })
  assert.deepEqual(errors, [])
  // 采集运行时按命名空间加载整个 hooks 和 utils 包。逐项对照已发布的 ES 导出，避免漏掉静态扫描看不到的成员。
  const available = await page.evaluate(() => window.sharedNames)
  for (const name of ['hooks', 'utils', 'components']) {
    const manifest = require.resolve('@jetlinks-web/' + name + '/package.json')
    const file = name === 'components' ? 'es/components.js' : require(manifest).module
    const { metafile } = buildSync({
      entryPoints: [path.join(path.dirname(manifest), file)],
      format: 'esm',
      write: false,
      metafile: true
    })
    const missing = Object.values(metafile.outputs)[0].exports.filter((key) => !available[name].includes(key))
    assert.deepEqual(missing.sort(), name === 'components' ? ['FullPage', 'Search', 'TimeFormat'] : [], name)
  }
  const result = await page.evaluate(() => window.sharedChecks)
  assert.deepEqual(result, {
    installed: true,
    permission: true,
    table: true,
    layout: true,
    events: true,
    hooks: true,
    storage: true,
    messages: true
  })
  await expect(page.locator('#guard')).toBeDisabled()
  await page.evaluate(() => (window.sharedState.allowed = true))
  await page.locator('#guard').click()
  assert.equal(await page.evaluate(() => window.sharedState.clicked), 1)
  await expect(page.locator('.j-scrollbar__thumb')).toHaveCount(2)
  await expect(page.locator('.ant-select-auto-complete input')).toHaveValue('initial')
  await expect(page.locator('.value-item-warp input')).toHaveValue('12')
  await expect(page.locator('.j-check-button-item.selected')).toHaveCount(1)
  await page.locator('.j-check-button-item').click()
  await expect(page.locator('.j-check-button-item.selected')).toHaveCount(0)
  await expect(page.locator('.ant-empty-description').first()).toHaveText('No items')
  await expect(page.locator('#markdown strong')).toHaveText('Demo')
  await expect(page.locator('#virtual .ant-table-row').first()).toContainText('Row 0')
  assert.ok((await page.locator('#virtual .ant-table-row').count()) < 100)
  await page.evaluate(() => window.scrollToMiddle())
  await expect(page.locator('#virtual')).toContainText('Row 50')
  await expect(page.locator('.JSearch-item--value').first()).toBeVisible()
  await page.locator('.JSearch-footer .more-btn').first().click()
  await expect(page.locator('.JSearch-item--value')).toHaveCount(6)
  await page.locator('.j-card-select-item').nth(1).click()
  await expect(page.locator('.j-card-select-item.active')).toHaveText('Second')
  await expect(page.locator('#editable')).toContainText('Editable')
  await expect(page.locator('.jetlinks-drag-modal')).toHaveCount(2)
  const box = page.locator('.jetlinks-drag-modal').last()
  const prevWidth = await box.evaluate((el) => el.style.width)
  const handle = box.locator('.drag-bottom-right')
  await handle.dispatchEvent('mousedown', { clientX: 5, clientY: 5 })
  await page.mouse.move(65, 50)
  await page.mouse.up()
  assert.notEqual(await box.evaluate((el) => el.style.width), prevWidth)
  assert.equal(
    await page
      .locator('.jetlinks-drag-modal')
      .first()
      .evaluate((el) => el.style.width),
    prevWidth
  )
  await page.evaluate(() => window.stopSharedUi())
  assert.deepEqual(errors, [])
})
