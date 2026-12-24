import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { test } from 'node:test'

const source = await readFile(new URL('../src/utils/resource-load-error-pattern.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm', target: 'node22' })
const { isResourceLoadError } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('动态模块和 Vite 过期依赖错误统一识别', () => {
  for (const message of [
    'Failed to fetch dynamically imported module: /assets/page.js',
    'TypeError: Importing a module script failed',
    'error loading dynamically imported module',
    'HTTP 504 Outdated Optimize Dep',
    'ERR_OUTDATED_OPTIMIZED_DEP',
    'Unable to preload CSS for /assets/page.css',
    'Loading CSS chunk 12 failed',
  ]) {
    assert.equal(isResourceLoadError(new Error(message)), true, message)
  }
})

test('普通接口错误不触发资源刷新提示', () => {
  for (const value of [undefined, null, '', new Error('Request failed with status code 500'), 'network timeout']) {
    assert.equal(isResourceLoadError(value), false, String(value))
  }
})
