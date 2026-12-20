import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

// 与应用访问测试一致，打包生产模块及其路径依赖，避免 Node 直接加载无扩展名的 TS 导入。
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/utils/application-scope.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const {
  APPLICATION_SCOPE_HEADER,
  PROJECT_APPLICATION_SCOPE,
  applyApplicationScopeHeaders,
  getApplicationScopeFromLocation,
  isBusinessApplicationEndpointMissing,
  isProjectApplicationScope,
  normalizeBusinessApplications,
  resolveMenuApplicationScope,
  selectApplicationScope,
  setApplicationScope,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)

const applications = [
  { id: 'application-a' },
  { id: 'application-b' },
]

assert.equal(selectApplicationScope(applications, 'application-b')?.id, 'application-b')
assert.equal(selectApplicationScope(applications, 'removed-application')?.id, 'application-a')
assert.equal(selectApplicationScope([], 'application-a'), undefined)
assert.equal(isProjectApplicationScope(PROJECT_APPLICATION_SCOPE), true)

const organizationScope = { 'x-asset-scope': 'org:organization-a' }
applyApplicationScopeHeaders(organizationScope, undefined, 'application-a', false)
assert.deepEqual(organizationScope, { [APPLICATION_SCOPE_HEADER]: 'org:organization-a' })
const projectScope = { [APPLICATION_SCOPE_HEADER]: 'business_application:application-a' }
applyApplicationScopeHeaders(projectScope, undefined, 'application-a', false)
assert.deepEqual(projectScope, {})

const values = new Map()
const storage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key),
}

assert.equal(resolveMenuApplicationScope(undefined, { pathname: '/app/application-b/', search: '' }, storage), 'application-b')
setApplicationScope('application-a', storage)
assert.equal(getApplicationScopeFromLocation({ search: '' }, storage), 'application-a')
assert.equal(
  getApplicationScopeFromLocation({ search: '?applicationScope=application-b' }, storage),
  'application-b',
)
assert.equal(
  getApplicationScopeFromLocation({
    search: '?applicationScope=legacy-application',
    hash: '#/?applicationScope=application-a',
  }, storage),
  'application-a',
)
assert.equal(getApplicationScopeFromLocation({ search: '' }, storage), 'application-a')
setApplicationScope(undefined, storage)
assert.equal(getApplicationScopeFromLocation({ search: '' }, storage), undefined)

setApplicationScope('application-a', storage)
assert.equal(resolveMenuApplicationScope(undefined, { search: '' }, storage), 'application-a')
assert.equal(resolveMenuApplicationScope('application-b', { search: '' }, storage), 'application-b')
assert.equal(resolveMenuApplicationScope(false, { search: '' }, storage), undefined)
setApplicationScope(PROJECT_APPLICATION_SCOPE, storage)
assert.equal(getApplicationScopeFromLocation({ search: '' }, storage), PROJECT_APPLICATION_SCOPE)
assert.equal(resolveMenuApplicationScope(undefined, { search: '' }, storage), undefined)
assert.equal(resolveMenuApplicationScope(PROJECT_APPLICATION_SCOPE, { search: '' }, storage), undefined)

assert.equal(isBusinessApplicationEndpointMissing({ status: 404 }), true)
assert.equal(isBusinessApplicationEndpointMissing({ response: { status: 404 } }), true)
assert.equal(isBusinessApplicationEndpointMissing({ response: { data: { status: 404 } } }), true)
assert.equal(isBusinessApplicationEndpointMissing({ status: 500 }), false)
assert.equal(isBusinessApplicationEndpointMissing({ success: true, result: applications }), false)

assert.deepEqual(normalizeBusinessApplications({ success: true, result: applications }), applications)
assert.deepEqual(normalizeBusinessApplications({ success: true, result: { data: applications } }), applications)
assert.deepEqual(normalizeBusinessApplications({ success: true, result: applications[0] }), [applications[0]])
assert.deepEqual(normalizeBusinessApplications(applications), applications)
assert.deepEqual(normalizeBusinessApplications({ success: true, result: [] }), [])

console.log('business application context tests passed')
