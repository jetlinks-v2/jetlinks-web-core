import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const resolve = path => fileURLToPath(new URL(path, import.meta.url))

// 打包真实工具包和兼容层，确保根别名不会拦截原入口或丢失其他导出。
const fixture = async (t, environment) => {
  const values = new Map()
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
  const window = { location: { pathname: '/' }, localStorage: storage }
  const original = { window: globalThis.window, localStorage: globalThis.localStorage }
  Object.assign(globalThis, { window, localStorage: storage })
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  const bundle = await build({
    stdin: { contents: `
      export * from '@jetlinks-web/utils'
      export { parseRuntimePathEntry, getProjectCodeFromPathname, getApplicationIdFromPathname } from './project-path'
    `, resolveDir: resolve('../src/utils/') },
    bundle: true, write: false, platform: 'node', format: 'cjs',
    resolveExtensions: ['.mjs', '.ts', '.js', '.json'],
    define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: environment, VITE_TOKEN_KEY: 'X-Access-Token' }) },
    plugins: [{ name: 'compat', setup(builder) {
      builder.onResolve({ filter: /^@jetlinks-web\/utils$/ }, () => ({ path: resolve('../src/utils/jetlinks-utils-compat.ts') }))
    } }],
  })
  const module = { exports: {} }
  new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
  return { utils: module.exports, values, location: window.location }
}

test('SaaS application, project and cloud tokens are isolated', async t => {
  const { utils, values, location } = await fixture(t, 'saas')
  assert.equal(typeof utils.randomString, 'function')
  assert.deepEqual(utils.parseRuntimePathEntry('/app/a%20b/extra'), { type: 'app', id: 'a b', storageKey: 'a b' })
  assert.deepEqual(utils.parseRuntimePathEntry('/p_test/extra'), { type: 'project', code: 'p_test', storageKey: 'p_test' })
  for (const path of ['/', '/index.html', '/app', '/app/', '/api/', '/edge/', '/assets/', '/app/%ZZ']) {
    assert.deepEqual(utils.parseRuntimePathEntry(path), { type: 'root' })
  }
  utils.setToken('cloud')
  assert.equal(values.get('X-Access-Token'), 'cloud')
  for (const [path, key] of [['/app/a', 'a'], ['/app/b/', 'b'], ['/p_test/', 'p_test']]) {
    location.pathname = path
    assert.equal(utils.getToken(), undefined)
    assert.equal(utils.getProjectIdFromPathname(), key)
    assert.equal(utils.getProjectCodeFromPathname(), key === 'p_test' ? key : '')
    assert.equal(utils.getApplicationIdFromPathname(), key === 'p_test' ? '' : key)
    utils.setToken(key)
    assert.equal(utils.getProjectToken(), key)
    assert.equal(JSON.parse(values.get('project_' + key)).token, key)
  }
  location.pathname = '/app/a/'
  utils.removeToken()
  assert.equal(utils.getToken(), undefined)
  assert.equal(values.has('project_app'), false)
  location.pathname = '/app/b/'
  assert.equal(utils.getToken(), 'b')
  location.pathname = '/'
  assert.equal(utils.getToken(), 'cloud')
})

test('private installation directories use only the root token', async t => {
  const { utils, values, location } = await fixture(t, '')
  location.pathname = '/iot/'
  utils.setToken('private')
  assert.equal(utils.getToken(), 'private')
  assert.deepEqual([...values.keys()], ['X-Access-Token'])
  utils.removeToken()
  assert.equal(values.size, 0)
})
