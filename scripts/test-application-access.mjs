import assert from 'node:assert/strict'

import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const bundle = await build({
  stdin: {
    contents: "export * from './application-access.ts'; export { createApplicationRuntimeHref } from './application-scope.ts'",
    resolveDir: fileURLToPath(new URL('../src/utils/', import.meta.url)),
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
  define: { 'import.meta.env': JSON.stringify({ BASE_URL: '/', VITE_APP_ENVIRONMENT: 'cloud' }) },
})
const {
  APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY,
  consumeApplicationAccessBootstrap,
  consumeProjectApplicationEntry,
  createApplicationAccessDisplayUrl,
  prepareApplicationAccess,
  createApplicationRuntimeHref,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)

const projectStorage = {
  token: 'project-token',
  apiUrl: 'https://api.example.com',
  domain: 'project-code',
  runtime: 'runtime-service',
  id: 'project-id',
  name: 'Project name',
  projectName: 'Project name',
}

assert.equal(
  createApplicationAccessDisplayUrl('application-a', '', 'https://cloud.example.com'),
  'https://cloud.example.com/app/application-a/',
)
assert.equal(
  createApplicationAccessDisplayUrl('/application-a/', '', 'http://localhost:9200'),
  'http://localhost:9200/app/application-a/',
)
assert.equal(
  createApplicationAccessDisplayUrl(
    'application-a',
    'https://application.example.com/custom/path',
    'https://cloud.example.com',
  ),
  'https://application.example.com/app/application-a/',
)

const createDependencies = (initial = new Map([['project-code', projectStorage]])) => {
  const values = new Map(initial)
  const writes = []

  return {
    values,
    writes,
    dependencies: {
      getProjectStorage: code => values.get(code),
      setProjectStorage: (code, value) => {
        writes.push({ code, value })
        values.set(code, value)
      },
      createApplicationRuntimeHref,
      isProjectStorageEnabled: () => true,
    },
  }
}

{
  // 独立部署从根页面进入应用，凭证来自当前登录，不要求先创建项目会话。
  const { dependencies, writes, values } = createDependencies(new Map())
  const accessContext = { token: 'standalone-token', apiUrl: '/api' }
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    applicationName: 'Application A',
    accessContext,
    location: { origin: 'https://standalone.example.com', pathname: '/' },
  }, dependencies)

  assert.equal(result.success, true)
  assert.equal(result.url, 'https://standalone.example.com/app/application-a/#/')
  assert.equal(writes.length, 1)
  assert.equal(values.get('application-a').token, accessContext.token)
  assert.equal(values.get('application-a').scope, 'application-a')
  assert.equal(values.get('application-a').domain, undefined)
  assert.equal(values.get('application-a').id, undefined)
  assert.equal(new URLSearchParams(new URL(result.url).hash.split('?')[1]).has(APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY), false)
  assert.deepEqual(accessContext, { token: 'standalone-token', apiUrl: '/api' })
}

{
  // 已有项目会话仍优先于备用登录上下文，避免替换项目内的凭证和域名。
  const { dependencies, values } = createDependencies()
  prepareApplicationAccess({
    applicationId: 'application-a',
    accessContext: { token: 'standalone-token', apiUrl: '/api' },
    location: { origin: 'https://cloud.example.com', pathname: '/project-code/' },
  }, dependencies)
  assert.equal(values.get('application-a').token, projectStorage.token)
  assert.equal(values.get('application-a').domain, projectStorage.domain)
}

{
  const { dependencies, writes } = createDependencies(new Map())
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    accessContext: { token: '', apiUrl: '/api' },
    location: { origin: 'https://standalone.example.com', pathname: '/' },
  }, dependencies)
  assert.deepEqual(result, { success: false, reason: 'invalid-project-storage' })
  assert.equal(writes.length, 0)
}

// 本地项目会话可能只有凭证；复制时仍需保留当前请求解析出的租户域名。
for (const storedDomain of [undefined, '', '   ']) {
  for (const targetDomain of [undefined, 'https://application.example.com']) {
    const sourceStorage = { ...projectStorage, domain: storedDomain }
    const source = createDependencies(new Map([['project-code', sourceStorage]]))
    const result = prepareApplicationAccess({
      applicationId: 'application-a',
      domain: targetDomain,
      accessContext: { token: 'fallback-token', apiUrl: '/api', domain: 'project-code' },
      location: { origin: 'https://cloud.example.com', pathname: '/project-code/' },
    }, source.dependencies)
    assert.equal(result.success, true)
    assert.equal(result.projectStorage.domain, 'project-code')
    assert.equal(result.projectStorage.token, projectStorage.token)
    assert.equal(result.projectStorage.apiUrl, projectStorage.apiUrl)
    assert.equal(sourceStorage.domain, storedDomain)

    if (targetDomain) {
      const target = createDependencies(new Map())
      const consumed = consumeApplicationAccessBootstrap(new URL(result.url), {
        state: null, replaceState() {},
      }, target.dependencies)
      assert.equal(consumed.status, 'applied')
      assert.equal(target.values.get('application-a').domain, 'project-code')
    } else {
      assert.equal(source.values.get('application-a').domain, 'project-code')
    }
  }
}

{
  const source = createDependencies(new Map())
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    domain: 'application.example.com',
    accessContext: { token: 'standalone-token', apiUrl: 'https://api.example.com' },
    location: { origin: 'https://standalone.example.com', pathname: '/' },
  }, source.dependencies)
  assert.equal(result.success, true)
  assert.equal(source.writes.length, 0)
  const target = createDependencies(new Map())
  let cleanedUrl = ''
  const consumed = consumeApplicationAccessBootstrap(new URL(result.url), {
    state: null,
    replaceState: (_state, _unused, url) => { cleanedUrl = String(url) },
  }, target.dependencies)
  assert.equal(consumed.status, 'applied')
  assert.equal(target.values.get('application-a').scope, 'application-a')
  assert.equal(target.values.get('application-a').token, 'standalone-token')
  assert.equal(cleanedUrl, '/app/application-a/#/')
}

{
  const { dependencies, writes } = createDependencies()
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    applicationName: 'Application A',
    currentProjectCode: 'project-code',
    path: '/device/list',
    location: {
      origin: 'https://cloud.example.com',
      pathname: '/project-code/',
    },
  }, dependencies)

  assert.equal(result.success, true)
  assert.equal(result.crossOrigin, false)
  assert.equal(
    result.url,
    'https://cloud.example.com/app/application-a/#/device/list',
  )
  assert.deepEqual(writes, [{
    code: 'application-a',
    value: {
      ...projectStorage,
      name: 'Application A',
      scope: 'application-a',
    },
  }])
}

{
  const { dependencies, writes } = createDependencies(new Map([['application-a', projectStorage]]))
  const result = prepareApplicationAccess({
    applicationId: 'application-b',
    applicationName: 'Application B',
    location: {
      origin: 'https://cloud.example.com',
      pathname: '/app/application-a/',
    },
  }, dependencies)

  assert.equal(result.success, true)
  assert.equal(writes[0].code, 'application-b')
  assert.equal(writes[0].value.id, 'project-id')
  assert.equal(writes[0].value.domain, 'project-code')
  assert.equal(writes[0].value.scope, 'application-b')
}

{
  const source = createDependencies()
  const result = prepareApplicationAccess({
    applicationId: 'application-cross-origin',
    applicationName: 'Cross origin application',
    domain: 'application.example.com',
    currentProjectCode: 'project-code',
    location: {
      origin: 'https://cloud.example.com',
      pathname: '/project-code/',
    },
  }, source.dependencies)

  assert.equal(result.success, true)
  assert.equal(result.crossOrigin, true)
  assert.equal(source.writes.length, 0)

  const targetUrl = new URL(result.url)
  assert.equal(targetUrl.origin, 'https://application.example.com')
  assert.equal(targetUrl.pathname, '/app/application-cross-origin/')
  const targetHashQuery = new URLSearchParams(targetUrl.hash.split('?')[1])
  assert.equal(targetHashQuery.get('applicationScope'), null)
  assert.ok(targetHashQuery.has(APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY))

  const target = createDependencies(new Map())
  let cleanedUrl = ''
  const consumed = consumeApplicationAccessBootstrap(
    targetUrl,
    {
      state: { source: 'test' },
      replaceState: (_state, _unused, url) => {
        cleanedUrl = String(url)
      },
    },
    target.dependencies,
  )

  assert.equal(consumed.status, 'applied')
  assert.deepEqual(target.writes, [{
    code: 'application-cross-origin',
    value: {
      ...projectStorage,
      name: 'Cross origin application',
      scope: 'application-cross-origin',
    },
  }])
  assert.equal(
    cleanedUrl,
    '/app/application-cross-origin/#/',
  )
}

{
  const source = createDependencies()
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    applicationName: 'Application A',
    currentProjectCode: 'project-code',
    path: '/device/list',
    location: {
      origin: 'https://project.example.com',
      pathname: '/project/',
    },
  }, {
    ...source.dependencies,
    createApplicationRuntimeHref: (code, path) => `/project/#${path}?applicationScope=${code}`,
    isProjectStorageEnabled: () => false,
  })

  assert.equal(result.success, true)
  assert.equal(result.crossOrigin, false)
  assert.equal(
    result.url,
    'https://project.example.com/project/#/device/list?applicationScope=application-a',
  )
  assert.equal(source.writes.length, 0)
}

{
  const source = createDependencies()
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    applicationName: 'Application A',
    domain: 'application.example.com',
    currentProjectCode: 'project-code',
    location: {
      origin: 'https://project.example.com',
      pathname: '/project/',
    },
  }, {
    ...source.dependencies,
    createApplicationRuntimeHref: (code, path) => `/project/#${path}?applicationScope=${code}`,
    isProjectStorageEnabled: () => false,
  })

  assert.deepEqual(result, { success: false, reason: 'missing-project-storage' })
  assert.equal(source.writes.length, 0)
}

{
  const { dependencies, writes } = createDependencies(new Map())
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    currentProjectCode: 'missing-project',
    location: {
      origin: 'https://cloud.example.com',
      pathname: '/missing-project/',
    },
  }, dependencies)

  assert.deepEqual(result, { success: false, reason: 'missing-project-storage' })
  assert.equal(writes.length, 0)
}

{
  const invalidStorage = { ...projectStorage, token: '' }
  const { dependencies, writes } = createDependencies(new Map([['project-code', invalidStorage]]))
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    currentProjectCode: 'project-code',
    location: {
      origin: 'https://cloud.example.com',
      pathname: '/project-code/',
    },
  }, dependencies)

  assert.deepEqual(result, { success: false, reason: 'invalid-project-storage' })
  assert.equal(writes.length, 0)
}

{
  // API 地址允许留空，此时由统一请求层使用部署配置中的默认地址。
  const defaultApiStorage = { ...projectStorage, apiUrl: '' }
  const { dependencies } = createDependencies(new Map([['project-code', defaultApiStorage]]))
  const result = prepareApplicationAccess({
    applicationId: 'application-a',
    currentProjectCode: 'project-code',
    location: {
      origin: 'https://cloud.example.com',
      pathname: '/project-code/',
    },
  }, dependencies)

  assert.equal(result.success, true)
  assert.equal(result.projectStorage.apiUrl, '')
}

{
  const target = createDependencies(new Map())
  const url = new URL('https://application.example.com/another-application/?applicationScope=application-a#/')
  url.searchParams.set(APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY, JSON.stringify({
    version: 1,
    applicationCode: 'application-a',
    applicationId: 'application-a',
    projectStorage,
  }))
  let cleanedUrl = ''
  const consumed = consumeApplicationAccessBootstrap(
    url,
    {
      state: null,
      replaceState: (_state, _unused, nextUrl) => {
        cleanedUrl = String(nextUrl)
      },
    },
    target.dependencies,
  )

  assert.deepEqual(consumed, { status: 'invalid', reason: 'application-code-mismatch' })
  assert.equal(target.writes.length, 0)
  assert.equal(cleanedUrl, '/another-application/?applicationScope=application-a#/')
}

// 兼容旧链接仍要求匹配的 Scope；新入口以路径为准，同时拒绝矛盾的交接信息。
for (const [path, expected] of [
  ['/application-a/#/?applicationScope=application-a', 'applied'],
  ['/application-a/#/', 'invalid'],
  ['/app/application-a/#/?applicationScope=application-b', 'invalid'],
  ['/app/application-b/#/', 'invalid'],
  ['/app/application-a/#/overview?tab=1', 'applied'],
]) {
  const target = createDependencies(new Map())
  const url = new URL(path, 'https://application.example.com')
  url.searchParams.set(APPLICATION_ACCESS_BOOTSTRAP_QUERY_KEY, JSON.stringify({
    version: 1, applicationCode: 'application-a', applicationId: 'application-a',
    projectStorage: { ...projectStorage, scope: 'application-a' },
  }))
  let cleaned
  const result = consumeApplicationAccessBootstrap(url, {
    state: null, replaceState: (_state, _unused, next) => { cleaned = next },
  }, target.dependencies)
  assert.equal(result.status, expected)
  assert.equal(target.writes.length, expected === 'applied' ? 1 : 0)
  assert.equal(cleaned, path)
}

{
  const { dependencies, values } = createDependencies(new Map())
  const location = new URL('https://runtime.example/project-code/#/application-entry?token=project-token&pCode=project-code&pName=Project&applicationId=application-a')
  const history = { state: null, replaceState: (_, __, target) => { location.href = new URL(target, location).href } }
  const context = consumeProjectApplicationEntry(location, history, dependencies)
  assert.equal(context.token, 'project-token')
  assert.equal(values.get('project-code'), context)
  assert.equal(location.hash.includes('token='), false)
  assert.equal(location.hash.includes('applicationId=application-a'), true)
  assert.equal(consumeProjectApplicationEntry(location, history, dependencies), undefined)
}

{
  const { dependencies, writes } = createDependencies(new Map())
  const location = new URL('https://runtime.example/project-a/#/application-entry?token=project-token&pCode=project-b&applicationId=application-a')
  const history = { state: null, replaceState: (_, __, target) => { location.href = new URL(target, location).href } }
  assert.equal(consumeProjectApplicationEntry(location, history, dependencies), undefined)
  assert.equal(writes.length, 0)
  assert.equal(location.hash.includes('token='), false)
}

{
  const { dependencies, values } = createDependencies(new Map())
  const location = new URL('https://runtime.example/project-code/#/?projectEntry=true&token=project-token&pCode=project-code&pId=project-id')
  const history = { state: null, replaceState: (_, __, target) => { location.href = new URL(target, location).href } }
  const context = consumeProjectApplicationEntry(location, history, dependencies)
  assert.equal(context.token, 'project-token')
  assert.equal(values.get('project-code'), context)
  assert.equal(location.hash, '#/?pCode=project-code&pId=project-id')
}

console.log('application access tests passed')
