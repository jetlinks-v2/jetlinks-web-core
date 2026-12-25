import { existsSync, realpathSync } from 'node:fs'
import * as path from 'node:path'
import type { Plugin } from 'vite'

export interface WorkspaceModulesWatchOptions {
  /** 仓库根目录（含 modules/、package.json、pnpm-lock.yaml）。 */
  workspaceRoot: string
  /** `--module-name` 指定的白名单模块。 */
  moduleNames?: string[] | null
  /** `--exclude-modules` 指定的排除模块。 */
  excludedModules?: string[]
  /** 合并批量 git 操作引起的连续配置变更，避免短时间重复重启。 */
  restartDebounceMs?: number
}

export type WorkspaceRestartTrigger = {
  forceOptimize: boolean
  reason: string
}

/** 排除模块产物与测试报告，防止目录监听引入构建噪音。 */
export const WORKSPACE_WATCH_IGNORED = [
  '**/dist/**',
  '**/playwright-report/**',
  '**/.turbo/**',
]

const isWindowsDrivePath = (value: string) => /^[A-Za-z]:[\\/]/.test(value)

const resolveLogicalPath = (value: string) => (
  isWindowsDrivePath(value) ? path.win32.resolve(value) : path.resolve(value)
)

const normalizePath = (value: string) => value
  .replace(/\\/g, '/')
  .replace(/^[A-Za-z]:\//, match => match.toLowerCase())

const resolveRealpathWithAncestor = (value: string) => {
  const resolved = resolveLogicalPath(value)
  if (isWindowsDrivePath(resolved) && process.platform !== 'win32') return resolved
  try {
    return realpathSync(resolved)
  } catch {
    // 处理 unlink 删除事件或尚不存在的文件：向上寻找最近存在的祖先目录做 realpath，再拼回后缀。
    const missingSegments: string[] = []
    let cursor = resolved
    while (true) {
      const parent = path.dirname(cursor)
      if (parent === cursor) return resolved
      missingSegments.unshift(path.basename(cursor))
      cursor = parent
      try {
        return path.join(realpathSync(cursor), ...missingSegments)
      } catch {
        // 继续向上回溯
      }
    }
  }
}

const relativeWithin = (root: string, target: string): string | null => {
  const normalizedRoot = normalizePath(root).replace(/\/+$/, '')
  const normalizedTarget = normalizePath(target)
  const prefix = `${normalizedRoot}/`
  if (!normalizedTarget.startsWith(prefix)) return null
  return normalizedTarget.slice(prefix.length)
}

const isModuleEnabled = (
  moduleName: string,
  moduleNames?: string[] | null,
  excludedModules: string[] = [],
) => {
  if (excludedModules.includes(moduleName)) return false
  if (moduleNames?.length && !moduleNames.includes(moduleName)) return false
  return true
}

/**
 * 判定工作区外围配置变更是否需要重启 Vite 开发服务：
 * - `package.json` / `pnpm-lock.yaml` 影响模块别名与预构建依赖，需要 `forceOptimize` 重启；
 * - `modules/<name>/vite-plugin.js` 在配置加载期读取，`style/variable.less` 为模块级样式变量约定入口，均触发普通重启；
 * - 业务源码、页面 `views`、`baseMenu.json`、`locales` 走 Vite 原生 glob 失效与 HMR，不触发重启。
 */
export function resolveWorkspaceRestartTrigger(
  filePath: string,
  options: Pick<WorkspaceModulesWatchOptions, 'workspaceRoot' | 'moduleNames' | 'excludedModules'>,
): WorkspaceRestartTrigger | null {
  // 优先按逻辑路径匹配，确保软链挂载到 modules/<name> 下的外部模块仍能命中工作区前缀。
  const logicalRoot = resolveLogicalPath(options.workspaceRoot)
  const logicalTarget = resolveLogicalPath(filePath)
  const relative = relativeWithin(logicalRoot, logicalTarget)
    ?? relativeWithin(resolveRealpathWithAncestor(logicalRoot), resolveRealpathWithAncestor(logicalTarget))
  if (!relative) return null

  if (relative === 'package.json' || relative === 'pnpm-lock.yaml') {
    return { forceOptimize: true, reason: relative }
  }

  const moduleMatch = relative.match(/^modules\/([^/]+)\/(.+)$/)
  if (!moduleMatch) return null
  const [, moduleName, moduleRelative] = moduleMatch
  if (!isModuleEnabled(moduleName, options.moduleNames, options.excludedModules)) {
    return null
  }

  if (moduleRelative === 'package.json') {
    return { forceOptimize: true, reason: relative }
  }
  if (moduleRelative === 'vite-plugin.js' || moduleRelative === 'style/variable.less') {
    return { forceOptimize: false, reason: relative }
  }
  return null
}

/**
 * 宿主 Vite root 位于 `jetlinks-web-core/`，同级 `../modules/` 落在 root 外：
 * Vite 默认仅按需监听已加载的单个外部文件，导致 `git pull/merge` 新增或删除
 * `views/.../index.vue`、`baseMenu.ts`、`locales/...` 时 `import.meta.glob` 不会失效。
 *
 * 本插件在开发期将 `../modules` 目录与根依赖清单纳入 watcher，保证外部模块的文件增删改
 * 实时同步到 Vite 模块图与 glob 映射，并在模块配置/依赖变化时防抖重启服务。
 */
export function workspaceModulesWatchPlugin(options: WorkspaceModulesWatchOptions): Plugin {
  const debounceMs = options.restartDebounceMs ?? 200

  return {
    name: 'jetlinks-workspace-modules-watch',
    apply: 'serve',
    configureServer(server) {
      const workspaceRoot = resolveRealpathWithAncestor(options.workspaceRoot)
      const modulesDir = path.join(workspaceRoot, 'modules')
      const watchTargets = [
        modulesDir,
        path.join(workspaceRoot, 'package.json'),
        path.join(workspaceRoot, 'pnpm-lock.yaml'),
      ].filter(target => existsSync(target))

      if (watchTargets.length) {
        server.watcher.add(watchTargets)
      }

      const watcher = server.watcher
      let closed = false
      let timer: ReturnType<typeof setTimeout> | undefined
      let pendingForceOptimize = false
      let pendingReason = ''

      const clearTimer = () => {
        if (timer) {
          clearTimeout(timer)
          timer = undefined
        }
      }

      const dispose = () => {
        if (closed) return
        closed = true
        clearTimer()
        watcher.off('add', onFsEvent)
        watcher.off('change', onFsEvent)
        watcher.off('unlink', onFsEvent)
      }

      const scheduleRestart = (trigger: WorkspaceRestartTrigger) => {
        if (closed) return
        pendingForceOptimize ||= trigger.forceOptimize
        pendingReason = trigger.reason
        clearTimer()
        timer = setTimeout(() => {
          timer = undefined
          if (closed) return
          const forceOptimize = pendingForceOptimize
          const reason = pendingReason
          pendingForceOptimize = false
          pendingReason = ''
          server.config.logger.info(
            `[workspace-modules-watch] ${reason} changed, restarting Vite server${forceOptimize ? ' (force re-optimize deps)' : ''}...`,
            { timestamp: true },
          )
          void server.restart(forceOptimize).catch((error) => {
            server.config.logger.error(`[workspace-modules-watch] Failed to restart server: ${error instanceof Error ? error.message : String(error)}`)
          })
        }, debounceMs)
      }

      const onFsEvent = (rawPath: string) => {
        if (closed) return
        const resolved = path.resolve(watcher.options?.cwd || process.cwd(), rawPath)
        const trigger = resolveWorkspaceRestartTrigger(resolved, {
          workspaceRoot,
          moduleNames: options.moduleNames,
          excludedModules: options.excludedModules,
        })
        if (trigger) scheduleRestart(trigger)
      }

      watcher.on('add', onFsEvent)
      watcher.on('change', onFsEvent)
      watcher.on('unlink', onFsEvent)

      // Vite 8 的 server.restart() 内部走 _closeServer("restart") 并关闭旧 watcher，
      // 不会调用覆写的 server.close()；包装当前实例的 watcher.close 保证与新 server 隔离清理。
      const originalWatcherClose = watcher.close.bind(watcher)
      watcher.close = () => {
        dispose()
        return originalWatcherClose()
      }
    },
  }
}
