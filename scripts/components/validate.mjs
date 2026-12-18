import { compileTemplate } from 'vue/compiler-sfc'
import { dirname, join, relative } from 'node:path'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { root, ui } from './workspace.mjs'

/** 在写入前也检查目标文件，避免示例、锚点或按需文档在重命名后静默失效。 */
export function validate(files) {
  const errors = []
  const inputs = new Map(files)
  inputs.set(ui + 'README.md', readFileSync(join(root, ui, 'README.md'), 'utf8'))
  for (const [file, text] of inputs) {
    const anchors = new Set()
    for (const [, id] of text.matchAll(/<a id="(ui-[^"]+)"/g)) {
      if (anchors.has(id)) errors.push('重复契约 ' + file + '#' + id)
      anchors.add(id)
    }
    for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(link)) continue
      const [name, hash] = link.split('#')
      const target = join(dirname(file), decodeURIComponent(name))
      if (!inputs.has(target) && !existsSync(join(root, target))) errors.push(file + ' 找不到 ' + link)
      if (hash?.startsWith('ui-') && !inputs.get(target)?.includes('id="' + hash + '"'))
        errors.push(file + ' 未找到契约 ' + link)
    }
    for (const [, source] of text.matchAll(/```vue\n([\s\S]*?)\n```/g)) {
      if (source.includes('<script')) continue
      const compiled = compileTemplate({ source, filename: file, id: file })
      for (const error of compiled.errors) errors.push(file + ' 模板示例 ' + (error.message || error))
    }
  }
  for (const entry of readdirSync(join(root, ui), { recursive: true })) {
    if (!entry.endsWith('/API.md')) continue
    const path = join(root, ui, entry)
    if (!inputs.has(relative(root, path)) && readFileSync(path, 'utf8').startsWith('<!-- 由 pnpm docs:components'))
      errors.push('过期契约，核实后移除 ' + entry)
  }
  if (errors.length) throw new Error(errors.join('\n'))
}
