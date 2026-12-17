import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const login = { name: 'Login', path: '/login', component: {} }
const load = createModuleLoader({ './basic': { login } })
const { resolveCoreRoutes } = load('router/coreRoutes.ts')
const { RouteSecurityLevel } = load('router/types.ts')

test('redirect-only overrides retain their target and menu and token policies', () => {
  const root = {
    name: 'saas-tenant-root', path: '/', redirect: '/console/index',
    meta: { hideInMenu: true, skipMenuFetch: true, security: RouteSecurityLevel.AUTHENTICATED, runtimeScope: 'tenant' },
  }
  const { routes, menuFilterPaths, tokenFilterPaths } = resolveCoreRoutes([root])
  assert.deepEqual(routes, [login, root])
  assert.deepEqual(menuFilterPaths, ['/'])
  assert.deepEqual(tokenFilterPaths, [])
})

test('named views and parents with children are route targets without a default component', () => {
  const views = { name: 'Views', path: '/views', components: { sidebar: {} } }
  const parent = {
    name: 'Parent', path: '/parent',
    children: [{ path: '/child', component: {}, meta: { security: RouteSecurityLevel.PUBLIC } }],
  }
  const { routes, tokenFilterPaths } = resolveCoreRoutes([views, parent])
  assert.deepEqual(routes, [login, views, parent])
  assert.deepEqual(tokenFilterPaths, ['/child'])
})

test('overrides without a route target still remove the existing route', () => {
  for (const removal of [{ name: 'Login' }, { name: 'Login', component: undefined }, { name: 'Login', path: '/login', children: [] }]) {
    assert.deepEqual(resolveCoreRoutes([removal]).routes, [])
  }
})

test('a hidden redirect override leaves the original route intact', () => {
  const override = {
    name: 'Login', path: '/login', redirect: '/other',
    meta: { handleHideInMenuFn: context => context.hasResponeMenu },
  }
  assert.deepEqual(resolveCoreRoutes([override], { hasResponeMenu: true }).routes, [login])
})
