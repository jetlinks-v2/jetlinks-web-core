import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

// 直接打包生产 URL 生成器；仅隔离与 URL 无关的存储及请求依赖。
const scenarios = [
  { environment: 'saas', scope: 'project', base: '/' },
  { environment: 'saas', scope: 'auto', base: '/' },
  { environment: 'cloud', scope: 'project', base: '/' },
  { environment: '', scope: 'project', base: '/' },
  { environment: '', scope: 'project', base: '/iot/' },
  { environment: '', scope: 'auto', base: '/iot/' },
]
let assertions = 0
for (const scenario of scenarios) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/utils/project-runtime.ts', import.meta.url))],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    define: {
      'import.meta.env': JSON.stringify({
        VITE_APP_ENVIRONMENT: scenario.environment,
        VITE_APP_RUNTIME_SCOPE: scenario.scope,
        VITE_APP_PROJECT_CODE: 'fixed-project',
        BASE_URL: scenario.base,
      }),
    },
    plugins: [{
      name: 'isolate-unrelated-runtime-services',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/(project-storage|request-context)$/ }, args => ({
          path: args.path, namespace: 'runtime-service-stub',
        }))
        builder.onLoad({ filter: /.*/, namespace: 'runtime-service-stub' }, () => ({
          contents: 'export const getProjectStorage = () => undefined; export const isProjectStorageEnabled = () => true; export const isFromCloud = () => false;',
        }))
      },
    }],
  })
  globalThis.window = { location: { pathname: '/current-project/' } }
  const { createProjectRuntimeHref, createApplicationRuntimeHref, createCurrentRuntimeHref, redirectLegacyProjectHash } = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
  )
  for (const project of ['p_p9m9b7', 'other-project', '', '项目 A']) {
    const prefix = !scenario.environment
      ? scenario.base
      : project ? `/${encodeURIComponent(project)}/` : '/'
    for (const route of ['/visualization/ai-editor/draft', '/visualization/preview/draft']) {
      const query = '?aiPromptWorkflow=page&name=%E6%B5%8B%E8%AF%95'
      assert.equal(createProjectRuntimeHref(project, `${route}${query}`), `${prefix}#${route}${query}`)
      assert.equal(createProjectRuntimeHref(project, `/project/legacy${route}${query}`), `${prefix}#${route}${query}`)
      assertions += 2
    }
  }
  const path = '/visualization/preview/draft?mode=preview'
  const appHref = scenario.environment
    ? `/app/app%20A/#${path}`
    : `${scenario.base}#${path}&applicationScope=app+A`
  assert.equal(createApplicationRuntimeHref('app A', path), appHref)
  const url = new URL(appHref, 'https://runtime.example')
  window.location = { pathname: url.pathname, hash: url.hash, search: url.search }
  window.sessionStorage = { getItem: () => null, setItem() {} }
  assert.equal(createCurrentRuntimeHref(path), appHref)
  assertions += 2

  assert.equal(redirectLegacyProjectHash('#/project/old/visualization/preview/draft?mode=preview'), true)
  assert.equal(window.location.href, `${!scenario.environment ? scenario.base : '/old/'}#/visualization/preview/draft?mode=preview`)
  assertions += 2
}
console.log(`project-runtime href: ${assertions} assertions passed across ${scenarios.length} deployment configurations`)
