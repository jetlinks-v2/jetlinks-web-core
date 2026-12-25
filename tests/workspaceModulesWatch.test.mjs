import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, mkdir, readFile, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { transform } from 'esbuild'
import { createServer } from 'vite'

async function loadTsModule(relativePath) {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'esm', target: 'node22' })
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

const { dedupeWatchPlugin } = await loadTsModule('../configs/plugin/dedupe-watch.ts')
const {
  WORKSPACE_WATCH_IGNORED,
  resolveWorkspaceRestartTrigger,
  workspaceModulesWatchPlugin,
} = await loadTsModule('../configs/plugin/workspace-modules-watch.ts')

async function waitFor(predicate, message, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs
  while (!(await predicate())) {
    assert.ok(Date.now() < deadline, message)
    await delay(25)
  }
}

test('resolveWorkspaceRestartTrigger 仅对工作区与启用模块的构建/依赖配置触发重启', () => {
  const workspaceRoot = '/tmp/workspace'
  const options = { workspaceRoot, moduleNames: ['mod-a', 'mod-b'], excludedModules: ['mod-b'] }

  assert.deepEqual(resolveWorkspaceRestartTrigger('/tmp/workspace/package.json', options), {
    forceOptimize: true,
    reason: 'package.json',
  })
  assert.deepEqual(resolveWorkspaceRestartTrigger('/tmp/workspace/pnpm-lock.yaml', options), {
    forceOptimize: true,
    reason: 'pnpm-lock.yaml',
  })
  assert.deepEqual(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-a/package.json', options), {
    forceOptimize: true,
    reason: 'modules/mod-a/package.json',
  })
  assert.deepEqual(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-a/vite-plugin.js', options), {
    forceOptimize: false,
    reason: 'modules/mod-a/vite-plugin.js',
  })
  assert.deepEqual(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-a/style/variable.less', options), {
    forceOptimize: false,
    reason: 'modules/mod-a/style/variable.less',
  })

  // 被排除或不在白名单中的模块不触发重启
  assert.equal(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-b/package.json', options), null)
  assert.equal(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-c/package.json', options), null)

  // 普通业务文件与菜单文件由 HMR / glob 失效处理，不重启服务
  assert.equal(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-a/baseMenu.json', options), null)
  assert.equal(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-a/views/home/index.vue', options), null)
  assert.equal(resolveWorkspaceRestartTrigger('/tmp/workspace/modules/mod-a/index.ts', options), null)
  assert.equal(resolveWorkspaceRestartTrigger('/tmp/other/package.json', options), null)

  // Windows 盘符大小写差异应正常匹配
  assert.deepEqual(
    resolveWorkspaceRestartTrigger('c:\\workspace\\modules\\mod-a\\package.json', { workspaceRoot: 'C:\\workspace' }),
    { forceOptimize: true, reason: 'modules/mod-a/package.json' },
  )
})

test('resolveWorkspaceRestartTrigger 兼容软链子模块与软链工作区下的 unlink 路径', async t => {
  const base = await realpath(await mkdtemp(path.join(tmpdir(), 'vite-watch-symlink-')))
  t.after(() => rm(base, { recursive: true, force: true }))

  const realWorkspace = path.join(base, 'real-workspace')
  const linkWorkspace = path.join(base, 'link-workspace')
  const externalModule = path.join(base, 'external-mod')
  await mkdir(path.join(realWorkspace, 'modules'), { recursive: true })
  await mkdir(externalModule, { recursive: true })
  await writeFile(path.join(externalModule, 'package.json'), JSON.stringify({ name: 'ext-mod' }))
  await symlink(externalModule, path.join(realWorkspace, 'modules', 'ext-mod'))
  await symlink(realWorkspace, linkWorkspace)

  // 1. 软链挂载的子模块，事件路径在 workspace/modules/ext-mod 下应命中
  assert.deepEqual(
    resolveWorkspaceRestartTrigger(path.join(realWorkspace, 'modules', 'ext-mod', 'package.json'), {
      workspaceRoot: realWorkspace,
    }),
    { forceOptimize: true, reason: 'modules/ext-mod/package.json' },
  )

  // 2. 软链工作区路径下的 unlink（文件已不存在），应通过祖先目录 realpath 命中
  assert.deepEqual(
    resolveWorkspaceRestartTrigger(path.join(linkWorkspace, 'modules', 'mod-a', 'vite-plugin.js'), {
      workspaceRoot: realWorkspace,
    }),
    { forceOptimize: false, reason: 'modules/mod-a/vite-plugin.js' },
  )
})

test('开发期监听 root 外的 modules 目录：新增/删除页面、新增模块、替换 baseMenu.json 均实时失效且忽略 dist', async t => {
  const workspace = await realpath(await mkdtemp(path.join(tmpdir(), 'vite-workspace-modules-')))
  const root = path.join(workspace, 'core')
  const modulesDir = path.join(workspace, 'modules')
  const modA = path.join(modulesDir, 'mod-a')
  await mkdir(path.join(root, 'src'), { recursive: true })
  await mkdir(path.join(modA, 'views', 'patrol', 'workbench'), { recursive: true })
  await writeFile(path.join(root, 'index.html'), '<!doctype html><title>modules watch</title>')
  await writeFile(path.join(workspace, 'package.json'), JSON.stringify({ name: 'root' }))
  await writeFile(path.join(modA, 'package.json'), JSON.stringify({ name: 'mod-a' }))
  await writeFile(path.join(modA, 'views', 'patrol', 'workbench', 'index.vue'), 'export default "workbench"\n')
  await writeFile(path.join(modA, 'baseMenu.json'), JSON.stringify([{ code: 'patrol-app', name: '旧菜单' }]))
  await writeFile(path.join(modA, 'baseMenu.ts'), 'import menu from "./baseMenu.json"; export default () => menu;\n')
  await writeFile(path.join(modA, 'index.ts'), `
    export const pages = import.meta.glob('./views/**/index.vue')
    export default { getAsyncRoutesMap: () => pages }
  `)
  await writeFile(path.join(root, 'src', 'loader.ts'), `
    export const mods = import.meta.glob('../../modules/*/index.ts', { eager: true })
    export const menus = import.meta.glob(
      ['../../modules/**/baseMenu.json', '!../../modules/**/dist/**', '!../../modules/**/node_modules/**'],
      { eager: true, import: 'default' },
    )
  `)

  const messages = []
  const sockets = new Set()
  let server
  t.after(async () => {
    for (const socket of sockets) socket.close()
    await server?.close()
    await rm(workspace, { recursive: true, force: true })
  })

  server = await createServer({
    root,
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    cacheDir: path.join(workspace, 'cache'),
    plugins: [
      dedupeWatchPlugin(),
      workspaceModulesWatchPlugin({ workspaceRoot: workspace, restartDebounceMs: 60 }),
    ],
    server: {
      host: '127.0.0.1',
      port: 0,
      fs: { allow: [workspace] },
      watch: {
        atomic: false,
        ignored: WORKSPACE_WATCH_IGNORED,
      },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  await server.listen()

  const base = `http://127.0.0.1:${server.httpServer.address().port}`
  const ws = new WebSocket(`${base.replace('http:', 'ws:')}/?token=${server.config.webSocketToken}`, 'vite-hmr')
  sockets.add(ws)
  ws.addEventListener('message', event => messages.push(JSON.parse(event.data)))
  await once(ws, 'open')
  await waitFor(() => messages.some(m => m.type === 'connected'), 'HMR did not connect')

  const idxUrl = `/@fs/${path.join(modA, 'index.ts').replace(/^\/+/, '')}`
  const jsonUrl = `/@fs/${path.join(modA, 'baseMenu.json').replace(/^\/+/, '')}`
  const loaderUrl = '/src/loader.ts'

  const initialIdx = await server.transformRequest(idxUrl)
  assert.ok(initialIdx.code.includes('views/patrol/workbench/index.vue'))
  assert.equal(initialIdx.code.includes('views/patrol/tasks/index.vue'), false)
  const initialJson = await server.transformRequest(jsonUrl)
  assert.ok(initialJson.code.includes('旧菜单'))
  const initialLoader = await server.transformRequest(loaderUrl)
  assert.equal(initialLoader.code.includes('modules/mod-b/index.ts'), false)

  await delay(200)

  // 1. 新增外部模块页面（模拟 git merge 带来新路由文件）
  const tasksFile = path.join(modA, 'views', 'patrol', 'tasks', 'index.vue')
  await mkdir(path.dirname(tasksFile), { recursive: true })
  await writeFile(tasksFile, 'export default "tasks"\n')
  await waitFor(async () => {
    const updated = await server.transformRequest(idxUrl)
    return updated?.code.includes('views/patrol/tasks/index.vue')
  }, 'new module view was not reflected in import.meta.glob')
  await waitFor(() => messages.some(m => m.type === 'full-reload'), 'full-reload was not sent for new view glob')

  // 2. 删除外部模块页面
  await unlink(tasksFile)
  await waitFor(async () => {
    const updated = await server.transformRequest(idxUrl)
    return updated && !updated.code.includes('views/patrol/tasks/index.vue')
  }, 'deleted module view stayed in import.meta.glob')

  // 3. 删除后重建 baseMenu.json（模拟 git checkout / merge 替换）
  await unlink(path.join(modA, 'baseMenu.json'))
  await delay(100)
  await writeFile(path.join(modA, 'baseMenu.json'), JSON.stringify([{ code: 'patrol-app', name: '新菜单' }]))
  await waitFor(async () => {
    const updated = await server.transformRequest(jsonUrl)
    return updated?.code.includes('新菜单')
  }, 'replaced baseMenu.json stayed stale')

  // 4. 新增模块及 baseMenu.json，同时验证 dist/baseMenu.json 被忽略
  const modB = path.join(modulesDir, 'mod-b')
  await mkdir(path.join(modB, 'dist'), { recursive: true })
  await writeFile(path.join(modB, 'index.ts'), 'export default { name: "mod-b" }\n')
  await writeFile(path.join(modB, 'baseMenu.json'), JSON.stringify([{ code: 'mod-b', name: '模块B' }]))
  await writeFile(path.join(modB, 'dist', 'baseMenu.json'), JSON.stringify([{ code: 'dist-only', name: '产物' }]))
  await waitFor(async () => {
    const updated = await server.transformRequest(loaderUrl)
    return updated?.code.includes('modules/mod-b/index.ts') && updated?.code.includes('modules/mod-b/baseMenu.json')
  }, 'newly added module was not picked up by core glob')
  const latestLoader = await server.transformRequest(loaderUrl)
  assert.equal(latestLoader.code.includes('mod-b/dist/baseMenu.json'), false)
})

test('模块 package.json 或 style/variable.less 变更时按防抖触发 server.restart', async t => {
  const workspace = await realpath(await mkdtemp(path.join(tmpdir(), 'vite-workspace-restart-')))
  const root = path.join(workspace, 'core')
  const modA = path.join(workspace, 'modules', 'mod-a')
  const modExcluded = path.join(workspace, 'modules', 'mod-excluded')
  await mkdir(root, { recursive: true })
  await mkdir(path.join(modA, 'style'), { recursive: true })
  await mkdir(modExcluded, { recursive: true })
  await writeFile(path.join(root, 'index.html'), '<!doctype html><title>restart fixture</title>')
  await writeFile(path.join(modA, 'package.json'), JSON.stringify({ name: 'mod-a', version: '1.0.0' }))
  await writeFile(path.join(modA, 'style', 'variable.less'), '@primary: #1677ff;\n')
  await writeFile(path.join(modExcluded, 'package.json'), JSON.stringify({ name: 'mod-excluded' }))

  let server
  t.after(async () => {
    await server?.close()
    await rm(workspace, { recursive: true, force: true })
  })

  server = await createServer({
    root,
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    cacheDir: path.join(workspace, 'cache'),
    plugins: [
      dedupeWatchPlugin(),
      workspaceModulesWatchPlugin({
        workspaceRoot: workspace,
        excludedModules: ['mod-excluded'],
        restartDebounceMs: 80,
      }),
    ],
    server: {
      host: '127.0.0.1',
      port: 0,
      fs: { allow: [workspace] },
      watch: { atomic: false, ignored: WORKSPACE_WATCH_IGNORED },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
  })

  const restarts = []
  server.restart = async (forceOptimize) => {
    restarts.push(!!forceOptimize)
  }

  await delay(200)

  // 被排除模块的 package.json 不应触发重启
  await writeFile(path.join(modExcluded, 'package.json'), JSON.stringify({ name: 'mod-excluded', version: '2.0.0' }))
  await delay(200)
  assert.deepEqual(restarts, [])

  // style/variable.less 触发普通重启 (forceOptimize: false)
  await writeFile(path.join(modA, 'style', 'variable.less'), '@primary: #2f54eb;\n')
  await waitFor(() => restarts.length === 1, 'style/variable.less did not trigger restart')
  assert.deepEqual(restarts, [false])

  // 连续触发 style/variable.less + package.json 时合并为一次 forceOptimize: true 重启
  await writeFile(path.join(modA, 'style', 'variable.less'), '@primary: #52c41a;\n')
  await writeFile(path.join(modA, 'package.json'), JSON.stringify({ name: 'mod-a', version: '1.1.0' }))
  await waitFor(() => restarts.length === 2, 'package.json did not trigger restart')
  await delay(200)
  assert.deepEqual(restarts, [false, true])
})

test('Vite 原生 restart 期间会取消旧防抖定时器，不会对新 server 触发二次重启', async t => {
  const workspace = await realpath(await mkdtemp(path.join(tmpdir(), 'vite-workspace-restart-cleanup-')))
  const root = path.join(workspace, 'core')
  const modA = path.join(workspace, 'modules', 'mod-a')
  await mkdir(root, { recursive: true })
  await mkdir(modA, { recursive: true })
  await writeFile(path.join(root, 'index.html'), '<!doctype html><title>restart cleanup</title>')
  await writeFile(path.join(modA, 'package.json'), JSON.stringify({ name: 'mod-a', version: '1.0.0' }))

  let server
  t.after(async () => {
    await server?.close()
    await rm(workspace, { recursive: true, force: true })
  })

  server = await createServer({
    root,
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    cacheDir: path.join(workspace, 'cache'),
    plugins: [
      dedupeWatchPlugin(),
      workspaceModulesWatchPlugin({ workspaceRoot: workspace, restartDebounceMs: 300 }),
    ],
    server: {
      host: '127.0.0.1',
      port: 0,
      fs: { allow: [workspace] },
      watch: { atomic: false, ignored: WORKSPACE_WATCH_IGNORED },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  await server.listen()
  await delay(150)

  // 先改 package.json 排入一个 300ms 的旧防抖定时器，再在到期前立即触发真实 server.restart()
  await writeFile(path.join(modA, 'package.json'), JSON.stringify({ name: 'mod-a', version: '1.0.1' }))
  await delay(60)
  await server.restart()

  const postRestartCalls = []
  server.restart = async (forceOptimize) => { postRestartCalls.push(!!forceOptimize) }
  await delay(500)
  assert.deepEqual(postRestartCalls, [])

  // 重启后的新 server 监听仍保持有效，再次改动 package.json 应正常触发一次重启
  await writeFile(path.join(modA, 'package.json'), JSON.stringify({ name: 'mod-a', version: '1.0.2' }))
  await waitFor(() => postRestartCalls.length === 1, 'restarted server did not keep watching package.json')
  assert.deepEqual(postRestartCalls, [true])
})
