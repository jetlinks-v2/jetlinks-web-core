import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import { createMemoryHistory, createRouter } from 'vue-router'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const require = createRequire(import.meta.url)

function loadTs(filename, stubs = {}) {
  const code = ts.transpileModule(readFileSync(filename, 'utf8').replaceAll('import.meta.env', '({})'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', code)((id) => {
    if (Object.hasOwn(stubs, id)) return stubs[id]
    return require(id)
  }, mod, mod.exports)
  return mod.exports
}

test('resolveApiErrorDescription replaces empty 500/404 undefined strings with translated fallbacks', () => {
  const { resolveApiErrorDescription, isSilentErrorRequest } = loadTs(resolve(src, 'utils/api-error-handler.ts'), {
    vue: {},
    'ant-design-vue': {},
    '@jetlinks-web/core': { request: {} },
    '@jetlinks-web-core/locales': {},
    '@jetlinks-web-core/store/pinia': {},
    '@jetlinks-web-core/store/verify': {},
    '@jetlinks-web-core/views/verify/index.vue': {},
  })

  const dict = {
    'comm.api.timeout': 'Timeout',
    'comm.api.serverError': 'Server unavailable',
    'comm.api.notFound': 'Resource not found',
    'comm.api.forbidden': 'Forbidden',
    'comm.api.requestFailed': 'Request failed',
    'error.resource_not_found': 'Translated resource missing',
  }
  const t = (key) => dict[key] ?? key
  const te = (key) => Object.hasOwn(dict, key)

  assert.equal(resolveApiErrorDescription('undefined', 500, { response: { status: 500 } }, t, te), 'Server unavailable')
  assert.equal(resolveApiErrorDescription('undefined undefined', 404, { response: { status: 404 } }, t, te), 'Resource not found')
  assert.equal(resolveApiErrorDescription('error.resource_not_found', 404, { response: { status: 404 } }, t, te), 'Translated resource missing')
  assert.equal(resolveApiErrorDescription('Custom error', 400, { response: { status: 400 } }, t, te), 'Custom error')

  assert.equal(isSilentErrorRequest({ silent: true }, 500), true)
  assert.equal(isSilentErrorRequest({ hiddenError: true }, 500), true)
  assert.equal(isSilentErrorRequest({ url: '/organization/workspaces/_query?isCount=true' }, 404), true)
  assert.equal(isSilentErrorRequest({ url: '/console/project/installed-applications' }, 404), true)
  assert.equal(isSilentErrorRequest({ url: '/console/project' }, 500), false)
})

test('concurrent disposable requests retry with their own verification keys and tokens', async t => {
  const documentBefore = globalThis.document
  globalThis.document = { createElement: () => ({ remove() {} }), body: { appendChild() {} } }
  t.after(() => { globalThis.document = documentBefore })
  const prompts = []
  const { handleVerifyAndRetry } = loadTs(resolve(src, 'utils/api-error-handler.ts'), {
    vue: {
      createApp: ({ render }) => ({ use() { return this }, mount: render, unmount() {} }),
      h: (_, props) => { prompts.push(props) },
    },
    'ant-design-vue': {},
    '@jetlinks-web/core': { request: config => config.headers },
    '@jetlinks-web-core/locales': {},
    '@jetlinks-web-core/store/pinia': {},
    '@jetlinks-web-core/store/verify': {},
    '@jetlinks-web-core/views/verify/index.vue': {},
  })
  const retry = key => handleVerifyAndRetry({
    config: { method: 'put', url: '/protected' },
    response: { data: { result: { key, type: 'identity', disposable: true } } },
  })
  const first = retry('first')
  const second = retry('second')
  assert.equal(prompts.length, 1)
  prompts[0].onSuccess({ ...prompts[0].verifyResult, token: 'proof-1' })
  assert.equal((await first)['x-verify-key'], 'first')
  assert.equal(prompts[1].verifyResult.key, 'second')
  prompts[1].onSuccess({ ...prompts[1].verifyResult, token: 'proof-2' })
  assert.equal((await second)['x-verify-token'], 'proof-2')
})

test('NOT_FOUND_ROUTE catches unmatched routes while allowing dynamic routes added later to win', async () => {
  const { NOT_FOUND_ROUTE } = loadTs(resolve(src, 'router/basic.ts'), {
    '@jetlinks-web/utils': {},
    '@jetlinks-web-core/store/user': {},
    '@jetlinks-web-core/utils/application-scope': {},
    './types': { RouteSecurityLevel: { PUBLIC: 'PUBLIC', AUTHENTICATED: 'AUTHENTICATED', SUPER_ADMIN: 'SUPER_ADMIN', AUTHORIZED: 'AUTHORIZED' } },
    './login-navigation': { isActiveLogoutLoginReason: () => false },
    '@jetlinks-web-core/views/login/utils/redirect': { clearLoginTransientState: () => {}, rememberLoginRedirect: () => {} },
    '@jetlinks-web-core/views/Error/404.vue': { template: '<div />' },
  })

  assert.equal(NOT_FOUND_ROUTE.path, '/:pathMatch(.*)*')
  assert.equal(NOT_FOUND_ROUTE.name, 'error')

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [NOT_FOUND_ROUTE],
  })

  await router.push('/infrastructure/logs/access')
  assert.equal(router.currentRoute.value.name, 'error')

  router.addRoute({ path: '/operation/base/Region', name: 'operation/base/Region', component: { template: '<div />' } })
  await router.push('/operation/base/Region')
  assert.equal(router.currentRoute.value.name, 'operation/base/Region')
})
