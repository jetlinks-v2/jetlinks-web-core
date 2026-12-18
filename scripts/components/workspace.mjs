import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../../../', import.meta.url))
export const src = 'jetlinks-web-core/src/'
export const ui = src + 'components/'
const ignore = new Set(['tests', '__tests__', 'dist', 'node_modules', 'scripts', 'coverage', 'public'])

/** 同一份工作区边界供 CLI 迁移统计、组件调用和依赖检查复用，含符号链接模块。 */
export function workspace(scope) {
  const files = []
  function walk(folder) {
    for (const item of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (item.name.startsWith('.') || ignore.has(item.name)) continue
      const path = join(folder, item.name)
      if (item.isDirectory()) walk(path)
      else if (/\.(vue|[cm]?[jt]sx?)$/.test(item.name) && !/\.(test|spec|d)\.[^.]+$/.test(item.name))
        files.push(relative(root, path))
    }
  }
  if (!scope || scope === 'jetlinks-web-core') walk(join(root, src))
  const modules = readdirSync(join(root, 'modules'), { withFileTypes: true }).filter(
    (dir) => (dir.isDirectory() || dir.isSymbolicLink()) && (!scope || scope === dir.name)
  )
  for (const dir of modules) walk(join(root, 'modules', dir.name))
  if (!files.length) throw new Error('没有找到需要扫描的源码')
  return { files, modules }
}
