import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const resolve = path => fileURLToPath(new URL(path, import.meta.url))

// 直接加载 2.21 共享工具实际使用的存储实现，校验入口与凭证隔离。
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
      export * from './shared/storage'
      export { parseRuntimePathEntry, getProjectCodeFromPathname, getApplicationIdFromPathname } from './project-path'
    `, resolveDir: resolve('../src/utils/') },
    bundle: true, write: false, platform: 'node', format: 'cjs',
    resolveExtensions: ['.mjs', '.ts', '.js', '.json'],
    define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: environment, VITE_TOKEN_KEY: 'X-Access-Token' }) },
  })
  const module = { exports: {} }
  new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
  return { utils: module.exports, values, location: window.location }
}

test('SaaS application, project and cloud tokens are isolated', async t => {
  const { utils, values, location } = await fixture(t, 'saas')
  assert.deepEqual(utils.parseRuntimePathEntry('/app/a%20b/'), { type: 'app', id: 'a b', storageKey: 'a b' })
  assert.deepEqual(utils.parseRuntimePathEntry('/app/a%20b/extra'), { type: 'module-app', projectCode: 'a b', appId: 'extra', storageKey: 'a b' })
  assert.deepEqual(utils.parseRuntimePathEntry('/app/default/fire-control/index.html'), { type: 'module-app', projectCode: '', appId: 'fire-control', storageKey: '' })
  assert.deepEqual(utils.parseRuntimePathEntry('/app/default/'), { type: 'app', id: 'default', storageKey: 'default' })
  assert.deepEqual(utils.parseRuntimePathEntry('/default/'), { type: 'project', code: 'default', storageKey: 'default' })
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
