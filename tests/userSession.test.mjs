import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPinia } from 'pinia'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const deferred = queue => options => {
  const response = Promise.withResolvers()
  queue.push({ ...response, options })
  return response.promise
}
const profile = (id, username, type = 'user') => ({
  success: true, result: { id, username, name: username, type: { id: type } },
})

// Execute the production Pinia store; isolate HTTP completion and browser credential storage.
const fixture = (t, cloudTenant = false) => {
  let token = 'admin-token'
  let reloads = 0
  const listeners = new Set()
  if (t) {
    const previous = globalThis.window
    globalThis.window = {
      addEventListener: (event, callback) => { if (event === 'storage') listeners.add(callback) },
      removeEventListener: (event, callback) => listeners.delete(callback),
      location: { reload: () => { reloads++ } },
    }
    t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous })
  }
  const requests = [], authorizations = [], saved = new Map()
  const organizationSync = []
  const load = createModuleLoader({
    './organizationScope': { useOrganizationScopeStore: () => ({
      syncAvailableOrganizations: ids => organizationSync.push(ids), reset: () => organizationSync.push(null),
    }) },
    '@jetlinks-web-core/utils/project-runtime': { isCloudTenantRuntime: () => cloudTenant },
    '@jetlinks-web-core/api/auth': { getMe_api: deferred(authorizations) },
    '@jetlinks-web-core/api/system/user': { detail: deferred(requests) },
    '@jetlinks-web-core/views/account/center/data': { tabList: [{ key: 'HomeView' }] },
    '@jetlinks-web/utils': {
      getToken: () => token,
      LocalStore: { set: (key, value) => saved.set(key, value), remove: key => saved.delete(key) },
    },
  })
  return {
    store: load('store/user.ts').useUserStore(createPinia()), requests, authorizations, saved, organizationSync,
    setToken: value => { token = value },
    storageChanged: () => { for (const callback of listeners) callback() },
    get reloads() { return reloads },
  }
}

const authorization = dimensions => ({ success: true, result: { dimensions } })
const orgList = [{ id: 'team', name: 'Team' }]

for (const [username, cloudTenant, type, ids] of [
  ['admin', false, 'user', []], ['member', true, 'subAccount', []],
  ['member', false, 'subAccount', ['team']], ['owner', false, 'projectOwner', ['team']],
]) {
  test(`organization choices for ${username}/${type} in ${cloudTenant ? 'cloud tenant' : 'runtime'}`, async () => {
    const { store, requests, organizationSync } = fixture(undefined, cloudTenant)
    const loading = store.getUserInfo()
    requests[0].resolve({ success: true, result: { ...profile('user', username, type).result, orgList } })
    await loading
    assert.deepEqual(store.availableOrganizations.map(item => item.id), ids)
    assert.deepEqual(organizationSync, [ids])
  })
}

test('only a complete user profile synchronizes valid organization choices; logout clears the scope', async () => {
  const { store, requests, organizationSync } = fixture()
  store.setUserInfo({ orgList: [] })
  store.setUserInfo({ id: 'user' })
  assert.deepEqual(organizationSync, [])
  const loading = store.getUserInfo()
  requests[0].resolve({ success: true, result: { id: 'user', orgList: [
    null, { id: ' ', name: 'Invalid' }, { id: 'a', name: ' ' }, { id: '0', name: 'Office' },
    { id: '0', name: ' Office ', fullName: ' Region / Office ' },
  ] } })
  await loading
  assert.deepEqual(store.availableOrganizations, [{ id: '0', name: 'Office', fullName: 'Region / Office' }])
  store.setUserInfo({ id: 'user', orgList: [] })
  store.init()
  assert.deepEqual(organizationSync, [['0'], [], null])
})

test('loading a profile alone never queries SaaS identity; concurrent startup awaits the same dimensions', async () => {
  const { store, requests, authorizations, saved, organizationSync } = fixture()
  assert.equal(await store.resolvePlatformAdmin(), false)
  const loaded = store.getUserInfo()
  requests[0].resolve({ success: true, result: { id: 'operator', username: 'operator', orgList } })
  await loaded
  assert.deepEqual(store.availableOrganizations.map(item => item.id), ['team'])
  assert.equal(authorizations.length, 0)
  const first = store.resolvePlatformAdmin()
  store.setUserInfo({ ...store.userInfo, name: 'Operator' })
  const second = store.resolvePlatformAdmin()
  assert.equal(store.isPlatformAdmin, false)
  assert.equal(authorizations.length, 1)
  assert.equal(authorizations[0].options.applicationScope, false)
  assert.equal(authorizations[0].options.orgScope, false)
  authorizations[0].resolve(authorization([{ type: 'role' }]))
  assert.deepEqual(await Promise.all([first, second]), [true, true])
  assert.equal(await store.resolvePlatformAdmin(), true)
  assert.equal(authorizations.length, 1)
  assert.equal(store.isPlatformAdmin, true)
  assert.deepEqual(store.availableOrganizations, [])
  assert.deepEqual(organizationSync, [['team'], ['team'], []])
  assert.equal(store.isSuperAdmin, false)
  assert.equal(store.isAdmin, false)
  assert.deepEqual([...saved.keys()], ['userId', 'user_info'])
  store.init()
  assert.equal(store.isPlatformAdmin, false)
})

test('self-registration takes precedence over empty dimensions and the built-in admin fallback', async () => {
  for (const register of ['myself', { value: 'myself', text: '自主注册' }, { id: ' MySeLf ' }, ' MYSELF ']) {
    const { store, requests, authorizations } = fixture()
    const loaded = store.getUserInfo()
    requests[0].resolve({ success: true, result: { ...profile('user-id', 'admin').result, register } })
    await loaded
    const result = store.resolvePlatformAdmin()
    authorizations[0]?.resolve(authorization([]))
    assert.equal(await result, false)
    assert.equal(store.isPlatformAdmin, false)
    assert.equal(authorizations.length, 0)
  }
})

test('a self-registration profile update invalidates cached and pending platform identity', async () => {
  for (const cached of [true, false]) {
    const { store, authorizations } = fixture()
    const user = profile('user-id', 'operator').result
    store.setUserInfo(user)
    const previous = store.resolvePlatformAdmin()
    if (cached) {
      authorizations[0].resolve(authorization([]))
      assert.equal(await previous, true)
    }
    store.setUserInfo({ ...user, register: 'myself' })
    assert.equal(store.isPlatformAdmin, false)
    if (!cached) {
      authorizations[0].resolve(authorization([]))
      assert.equal(await previous, false)
    }
    assert.equal(await store.resolvePlatformAdmin(), false)
    assert.equal(authorizations.length, 1)
  }
})

test('other registration sources retain tenant dimension checks, even for admin or project owners', async () => {
  for (const [username, dimensions, expected, register] of [
    ['admin', [], true],
    ['operator', [], true, 'backstage'],
    ['operator', [{ type: 'tenant' }], false, { value: 'backstage' }],
    ['admin', [{ type: 'tenant' }], false],
    ['admin', [null, {}, { type: { id: 'tenant' } }], false],
    ['member', [{ type: {} }, { type: 'tenant' }], false],
    ['member', [{ type: { id: 'tenant' }, options: { ignore: false } }], false],
    ['member', [{ type: 'tenant', options: { ignore: true } }, { type: 'tenant' }], false],
    ['operator', [{ type: { id: 'tenant' }, options: { ignore: true } }], true],
    ['operator', [], true],
  ]) {
    const { store, authorizations } = fixture()
    store.setUserInfo({ ...profile('user-id', username, 'projectOwner').result, register })
    const result = store.resolvePlatformAdmin()
    authorizations[0].resolve(authorization(dimensions))
    assert.equal(await result, expected)
    assert.equal(store.isPlatformAdmin, expected)
    assert.equal(await store.resolvePlatformAdmin(), expected)
    assert.equal(authorizations.length, 1)
  }
})

test('unavailable dimensions only fall back to the built-in admin and can be retried', async () => {
  for (const username of ['admin', 'operator']) {
    const { store, authorizations } = fixture()
    store.setUserInfo(profile('user-id', username).result)
    for (const failure of [{ success: false }, authorization(undefined), authorization([{}]), new Error('offline')]) {
      const pending = store.resolvePlatformAdmin()
      authorizations.at(-1).resolve(failure instanceof Error ? Promise.reject(failure) : failure)
      assert.equal(await pending, username === 'admin')
      assert.equal(store.isPlatformAdmin, username === 'admin')
    }
    const retry = store.resolvePlatformAdmin()
    authorizations.at(-1).resolve(authorization([{ type: 'tenant' }]))
    assert.equal(await retry, false)
    assert.equal(authorizations.length, 5)
  }
})

test('reset, account changes and credential changes discard pending identity without replacing the new request', async () => {
  for (const change of ['reset', 'profile', 'token']) {
    const { store, authorizations, setToken, organizationSync } = fixture()
    store.setUserInfo(profile('admin-id', 'admin').result)
    const old = store.resolvePlatformAdmin()
    if (change === 'reset') store.init()
    if (change === 'token') setToken('member-token')
    store.setUserInfo(change === 'profile' ? profile('new', 'member').result : profile('admin-id', 'admin').result)
    const current = store.resolvePlatformAdmin()
    const syncCount = organizationSync.length
    authorizations[0].resolve(authorization([]))
    assert.equal(await old, false)
    assert.equal(organizationSync.length, syncCount)
    assert.equal(store.isPlatformAdmin, false)
    const duplicate = store.resolvePlatformAdmin()
    assert.equal(authorizations.length, 2)
    authorizations[1].resolve(authorization([{ type: 'tenant' }]))
    assert.deepEqual(await Promise.all([current, duplicate]), [false, false])
  }
})

test('an authorization for another user is discarded and a cached admin cannot survive a token change', async () => {
  const { store, authorizations, setToken } = fixture()
  store.setUserInfo(profile('admin-id', 'admin').result)
  const mismatch = store.resolvePlatformAdmin()
  authorizations[0].resolve({ success: true, result: { user: { id: 'other' }, dimensions: [] } })
  assert.equal(await mismatch, false)
  assert.equal(store.isPlatformAdmin, false)
  const current = store.resolvePlatformAdmin()
  authorizations[1].resolve(authorization([]))
  assert.equal(await current, true)
  assert.equal(store.isCurrentSession(), true)
  setToken('new-token')
  assert.equal(store.isCurrentSession(), false)
  assert.equal(await store.resolvePlatformAdmin(), false)
  assert.equal(store.isPlatformAdmin, false)
  assert.equal(authorizations.length, 2)
})

test('a late response from the previous account cannot replace the current account', async () => {
  const f = fixture()
  const oldLogin = f.store.getUserInfo()
  f.setToken('member-token')
  const currentLogin = f.store.getUserInfo()
  f.requests[1].resolve(profile('member-id', 'test-member'))
  await currentLogin
  f.requests[0].resolve(profile('admin-id', 'admin'))
  await oldLogin
  assert.equal(f.store.userInfo.username, 'test-member')
  assert.equal(f.store.isSuperAdmin, false)
  assert.equal(f.store.isAdmin, false)
  assert.equal(f.saved.get('userId'), 'member-id')
  assert.equal(f.saved.get('user_info').username, 'test-member')
})

test('a pending user response cannot restore the account after session reset', async () => {
  const f = fixture()
  const pending = f.store.getUserInfo()
  f.store.init()
  f.requests[0].resolve(profile('admin-id', 'admin'))
  await pending
  assert.deepEqual(f.store.userInfo, {})
  assert.equal(f.store.isSuperAdmin, false)
  assert.equal(f.store.isAdmin, false)
  assert.equal(f.saved.has('userId'), false)
  assert.equal(f.saved.has('user_info'), false)
})

test('concurrent requests for the same session preserve the current account', async () => {
  const f = fixture()
  const first = f.store.getUserInfo()
  const second = f.store.getUserInfo()
  f.requests[1].resolve(profile('admin-id', 'admin'))
  await second
  f.requests[0].resolve(profile('admin-id', 'admin'))
  await first
  assert.equal(f.store.userInfo.username, 'admin')
  assert.equal(f.store.isSuperAdmin, true)
  assert.equal(f.store.isAdmin, true)
  assert.equal(f.saved.get('userId'), 'admin-id')
})

test('another tab changing or removing the active credential reloads the stale session', t => {
  for (const token of ['member-token', undefined]) {
    const f = fixture(t)
    f.setToken(token)
    f.storageChanged()
    assert.equal(f.reloads, 1)
  }
})

test('unrelated storage and same credential changes preserve the current page', t => {
  const f = fixture(t)
  f.storageChanged()
  f.setToken('admin-token')
  f.storageChanged()
  assert.equal(f.reloads, 0)
})

test('a login handled in the current tab updates its session without reloading', async t => {
  const f = fixture(t)
  f.setToken('member-token')
  f.store.init()
  const pending = f.store.getUserInfo()
  f.requests[0].resolve(profile('member-id', 'test-member'))
  await pending
  f.storageChanged()
  assert.equal(f.reloads, 0)
  assert.equal(f.store.userInfo.username, 'test-member')
})

test('a logged-out tab does not reload when another tab writes a new credential', t => {
  const f = fixture(t)
  f.setToken(undefined)
  f.store.init()
  f.setToken('new-tab-token')
  f.storageChanged()
  assert.equal(f.reloads, 0)
})

test('same-account relogin updates the session token snapshot without triggering spurious reloads', t => {
  const f = fixture(t)
  f.setToken('refreshed-token')
  f.store.syncSessionToken()
  assert.equal(f.store.isCurrentSession(), true)
  f.storageChanged()
  assert.equal(f.reloads, 0)
})

test('patchUserInfo updates profile only for the current session and never rebinds a newer token to stale user info', t => {
  const f = fixture(t)
  f.store.setUserInfo(profile('user-a', 'alice').result)
  assert.equal(f.store.isCurrentSession(), true)
  assert.equal(f.store.patchUserInfo({ name: 'Alice Updated' }), true)
  assert.equal(f.store.userInfo.name, 'Alice Updated')

  f.setToken('token-b')
  assert.equal(f.store.isCurrentSession(), false)
  assert.equal(f.store.patchUserInfo({ name: 'Late Alice' }), false)
  assert.equal(f.store.isCurrentSession(), false)
  assert.equal(f.store.userInfo.name, 'Alice Updated')
})
