import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const bundled = await build({
  stdin: { contents: "export { resolveApplicationEntry } from './src/utils/application-entry'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  plugins: [{ name: 'entry-boundaries', setup(context) {
    context.onResolve({ filter: /^@jetlinks-web\/core$/ }, () => ({ path: 'http', namespace: 'fixture' }))
    context.onResolve({ filter: /^@jetlinks-web-core\/utils\/(application-access|request-context)$/ }, ({ path }) => ({ path, namespace: 'fixture' }))
    context.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http'
      ? `export const request = { get: (...args) => globalThis.entry.get(...args), post: (...args) => globalThis.entry.post(...args) };`
      : path.endsWith('application-access')
        ? `export const prepareApplicationAccess = value => { globalThis.entry.prepared.push(value); return globalThis.entry.prepare(value); };`
        : `export const getApplicationAccessContext = () => ({ token: 'project-token', apiUrl: '/api', domain: 'project-a' });`, loader: 'js' }))
  } }],
})
const compiled = { exports: {} }
new Function('require', 'module', bundled.outputFiles[0].text)(require, compiled)
const { resolveApplicationEntry } = compiled.exports

function fixture(options = {}) {
  const state = {
    calls: [], prepared: [], prepare: () => ({ success: true, url: 'https://runtime.example/app-a/#/?applicationScope=app-a' }),
    async get(path, data, config) {
      this.calls.push({ method: 'get', path, config })
      if (path.endsWith('/me')) {
        if (options.membershipError) throw options.membershipError
        return options.membership || { success: true, result: [{ id: 'app-a' }] }
      }
      return options.target || { success: true, result: { provider: 'third-party', location: 'https://training.example/ui?code=one-time-code' } }
    },
    async post(path, data, config) {
      this.calls.push({ method: 'post', path, config })
      if (options.bindingError) throw options.bindingError
      return { success: true, result: {} }
    },
  }
  globalThis.entry = state
  return state
}

for (const value of [undefined, '', '   ', ['app-a', 'app-b']]) test(`invalid application target ${JSON.stringify(value)} does not request credentials`, async () => {
  const state = fixture()
  await assert.rejects(resolveApplicationEntry(value), /applicationEntry.invalidTarget/)
  assert.deepEqual(state.calls, [])
})

test('existing member follows only server-generated third-party redirect without project credentials', async () => {
  const state = fixture()
  assert.equal(await resolveApplicationEntry('app-a'), 'https://training.example/ui?code=one-time-code')
  assert.deepEqual(state.calls.map(call => call.path), ['/business-application/me', '/business-application/app-a/_redirect'])
  assert.equal(state.calls[1].config.tenantDomain, false)
  assert.equal(state.calls.every(call => call.config.applicationScope === false), true)
  assert.deepEqual(state.prepared, [])
})

test('non-member uses the protected self-binding endpoint before redirecting', async () => {
  const state = fixture({ membership: { success: true, result: [] } })
  await resolveApplicationEntry('app-a')
  assert.deepEqual(state.calls.map(call => call.path), ['/business-application/me', '/business-application/app-a/users/me/_bind', '/business-application/app-a/_redirect'])
})

test('membership failure is preserved and does not attempt binding or redirect', async () => {
  const denied = new Error('403 denied')
  const state = fixture({ membershipError: denied })
  await assert.rejects(resolveApplicationEntry('app-a'), error => error === denied)
  assert.equal(state.calls.length, 1)
})

test('failed self-binding stops before the authorization redirect endpoint', async () => {
  const state = fixture({ membership: { success: true, result: [] }, bindingError: new Error('403 denied') })
  await assert.rejects(resolveApplicationEntry('app-a'), /403 denied/)
  assert.equal(state.calls.length, 2)
})

test('unavailable membership response cannot be treated as an empty member list', async () => {
  const state = fixture({ membership: { success: false, result: [] } })
  await assert.rejects(resolveApplicationEntry('app-a'), /applicationEntry.failed/)
  assert.equal(state.calls.length, 1)
})

test('unsafe third-party protocol is rejected', async () => {
  const state = fixture({ target: { success: true, result: { provider: 'third-party', location: 'javascript:alert(1)' } } })
  await assert.rejects(resolveApplicationEntry('app-a'), /applicationEntry.invalidTarget/)
  assert.deepEqual(state.prepared, [])
})

test('official entry derives application bootstrap only from trusted redirect metadata', async () => {
  const state = fixture({ target: { success: true, result: { provider: 'official', name: 'App A', customDomain: 'https://app.example', location: 'https://api.example/app-a' } } })
  assert.equal(await resolveApplicationEntry('app-a'), 'https://runtime.example/app-a/#/?applicationScope=app-a')
  assert.deepEqual(state.prepared, [{ applicationId: 'app-a', applicationName: 'App A', domain: 'https://app.example', accessContext: { token: 'project-token', apiUrl: '/api', domain: 'project-a' } }])
})

test('missing or unknown provider does not guess how to hand off project credentials', async () => {
  const state = fixture({ target: { success: true, result: { location: 'https://training.example/ui' } } })
  await assert.rejects(resolveApplicationEntry('app-a'), /applicationEntry.unavailable/)
  assert.deepEqual(state.prepared, [])
})

test('leaving the entry page stops the remaining credential flow', async () => {
  const state = fixture()
  assert.equal(await resolveApplicationEntry('app-a', () => false), undefined)
  assert.deepEqual(state.calls, [])
})

test('leaving while membership is loading prevents subsequent binding and redirect', async () => {
  let active = true
  let release
  const state = fixture()
  state.get = async (path, data, config) => {
    state.calls.push({ method: 'get', path, config })
    await new Promise(resolve => { release = resolve })
    return { success: true, result: [] }
  }
  const pending = resolveApplicationEntry('app-a', () => active)
  active = false
  release()
  assert.equal(await pending, undefined)
  assert.equal(state.calls.length, 1)
})
