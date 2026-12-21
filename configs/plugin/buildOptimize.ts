import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

const SOURCEMAP_STRIP_PLUGINS = new Set([
  'unplugin-auto-import',
  'unplugin-vue-components',
  'jetlinks:has-menu',
])

const requireFromCore = createRequire(import.meta.url)

interface MutableSfcDescriptor {
  filename: string
  source: string
  template: { ast?: unknown } | null
  script: unknown
  scriptSetup: unknown
  styles: unknown[]
  customBlocks: unknown[]
}

interface MutableSfcScriptResult {
  scriptAst?: unknown
  scriptSetupAst?: unknown
  map?: unknown
}

/**
 * 生产构建专用的轻量 Vue SFC 编译器包装与 buildEnd 清理插件。
 * 根因：@vitejs/plugin-vue 在生产构建期间会在模块级 descriptorCache / hmrCache 中永久强引用全部 6000+ SFC 描述符，
 * 同时通过 clientCache(WeakMap<descriptor, script>) 连锁滞留全部 @babel/parser scriptAst/scriptSetupAst 与模板 AST，
 * 在 3.7 万模块规模下造成 ~1.5-1.7GB 无用 V8 堆常驻（直拖到 tree-shaking 与 renderChunk）。
 *
 * 状态归属与释放时机：
 * - compileScript 返回后立即剥离生产构建永远不会再读的 scriptAst/scriptSetupAst（仅 dev HMR 使用），
 *   若 inlineTemplate 已完成内联模板编译则同步释放 descriptor.template.ast，并清理同文件的冗余 hmrCache 副本；
 * - compileTemplate 返回后释放结果与对应描述符的 template.ast；
 * - buildEnd 阶段（全部 Vue transform/load 已结束、Rollup tree-shaking 与分块开始前）清空 compiler-sfc parseCache
 *   并置空所有缓存描述符的大字段，彻底释放内存。
 */
export function createLeanVueBuildSupport(): {
  compiler: any
  cleanupPlugin: Plugin
} {
  const baseCompiler = requireFromCore('vue/compiler-sfc')
  const descriptorsByFile = new Map<string, Set<MutableSfcDescriptor>>()

  const trackDescriptor = (descriptor: MutableSfcDescriptor | undefined) => {
    if (!descriptor?.filename) return
    let set = descriptorsByFile.get(descriptor.filename)
    if (!set) {
      set = new Set()
      descriptorsByFile.set(descriptor.filename, set)
    }
    set.add(descriptor)
  }

  const wipeDescriptor = (descriptor: MutableSfcDescriptor) => {
    descriptor.source = ''
    descriptor.template = null
    descriptor.script = null
    descriptor.scriptSetup = null
    descriptor.styles = []
    descriptor.customBlocks = []
  }

  const leanCompiler = new Proxy(baseCompiler, {
    get(target, prop, receiver) {
      if (prop === 'parse') {
        return (source: string, options?: Record<string, unknown>) => {
          const result = target.parse(source, options)
          trackDescriptor(result?.descriptor)
          return result
        }
      }
      if (prop === 'compileScript') {
        return (descriptor: MutableSfcDescriptor, options?: { inlineTemplate?: boolean; sourceMap?: boolean }) => {
          const result = target.compileScript(descriptor, options) as MutableSfcScriptResult
          if (result) {
            result.scriptAst = undefined
            result.scriptSetupAst = undefined
            if (options?.sourceMap === false) {
              result.map = undefined
            }
          }
          if (options?.inlineTemplate && descriptor?.template) {
            descriptor.template.ast = undefined
          }
          // 清理 @vitejs/plugin-vue 在生产构建 transformMain 中顺手写入 hmrCache 的冗余副本
          const tracked = descriptor?.filename ? descriptorsByFile.get(descriptor.filename) : undefined
          if (tracked && tracked.size > 1) {
            for (const other of tracked) {
              if (other !== descriptor) {
                wipeDescriptor(other)
                tracked.delete(other)
              }
            }
          }
          return result
        }
      }
      if (prop === 'compileTemplate') {
        return (options: { filename?: string; ast?: unknown }) => {
          const result = target.compileTemplate(options)
          if (result && 'ast' in result) {
            result.ast = undefined
          }
          const tracked = options?.filename ? descriptorsByFile.get(options.filename) : undefined
          if (tracked) {
            for (const desc of tracked) {
              if (desc.template) {
                desc.template.ast = undefined
              }
            }
          }
          return result
        }
      }
      return Reflect.get(target, prop, receiver)
    },
  })

  const cleanupPlugin: Plugin = {
    name: 'jetlinks:release-vue-sfc-cache',
    apply: 'build',
    buildEnd() {
      for (const set of descriptorsByFile.values()) {
        for (const desc of set) {
          wipeDescriptor(desc)
        }
      }
      descriptorsByFile.clear()
      baseCompiler.parseCache?.clear?.()
    },
  }

  return { compiler: leanCompiler, cleanupPlugin }
}

/**
 * 生产构建关闭 sourcemap 时剥离第三方 transform 插件硬编码生成的高精度中间映射，
 * 避免 Rollup 在整个构图与分块阶段滞留数百 MB 的 sourcemapChain 与 sourcesContent。
 */
export function stripBuildSourcemapPlugin(): Plugin {
  return {
    name: 'jetlinks:strip-build-sourcemap',
    apply: 'build',
    configResolved(resolved) {
      if (resolved.build.sourcemap) return
      for (const plugin of resolved.plugins) {
        if (!plugin || !plugin.transform || !SOURCEMAP_STRIP_PLUGINS.has(plugin.name)) continue
        const isObjectHook = typeof plugin.transform === 'object'
        const original = isObjectHook ? plugin.transform.handler : plugin.transform
        if (typeof original !== 'function') continue
        const wrapped = async function (this: unknown, ...args: unknown[]) {
          const result = await original.apply(this, args)
          if (result && typeof result === 'object' && 'map' in result && result.map) {
            return { ...result, map: null }
          }
          return result
        }
        if (isObjectHook) {
          ;(plugin.transform as { handler: typeof wrapped }).handler = wrapped
        } else {
          ;(plugin as { transform: typeof wrapped }).transform = wrapped
        }
      }
    },
  }
}
