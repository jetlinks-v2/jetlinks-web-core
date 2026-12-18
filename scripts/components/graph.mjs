import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'
import { root, src, ui, workspace } from './workspace.mjs'

const normalize = (tag) => tag.replaceAll('-', '').toLowerCase()
const code = /\.(?:[cm]?[jt]sx?|vue)$/
const suffixes = ['', '.ts', '.tsx', '.js', '.vue', '/index.ts', '/index.tsx', '/index.js', '/index.vue']

function resolveSource(files, from, spec) {
  let path = spec
    .replace(/^@jetlinks-web\/components(?=\/es\/|$)/, '@jetlinks-web-core/components/base')
    .replace('/base/es/', '/base/')
    .replace(/(components\/base\/ProTable\/Pagination)\.js$/, '$1')
    .replace(/^@jetlinks-web\/hooks$/, src + 'hooks/shared/compat.ts')
    .replace(/^@jetlinks-web\/utils$/, src + 'utils/shared/index.ts')
    .replace(/^@jetlinks-web-core\//, src)
  if (from.startsWith(src)) path = path.replace(/^@\//, src)
  if (path.startsWith('.')) path = join(dirname(from), path)
  if (path.startsWith('modules/') && from.startsWith(src)) return path
  if (!path.startsWith(src)) return
  for (const ext of suffixes) if (files.has(path + ext)) return path + ext
}

function analyze(file, source, resolve) {
  const imports = new Map(),
    exports = new Map(),
    stars = [],
    uses = [],
    tags = [],
    registrations = []
  const dependencies = new Set(),
    externals = new Set(),
    locals = new Map(),
    blocked = new Set()
  const isCore = file.startsWith(src)
  function script(text, offset, kind) {
    const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, kind)
    const line = (node) => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + offset
    const binding = (spec, name, local, node, reexport = false, lazy = false) => {
      const path = resolve(file, spec)
      if (path) {
        if (path.startsWith('modules/') || (lazy && file.startsWith(ui) && path.startsWith(src + 'api/')))
          externals.add(path)
        if (!lazy) dependencies.add(path)
        uses.push({ path, name, line: line(node), reexport })
      } else if (isCore && !spec.startsWith('.')) externals.add(spec)
      if (local) (reexport ? exports : imports).set(local, [path, name])
      if (reexport && name === '*') stars.push(path)
    }
    function register(name, value) {
      if (name && value) registrations.push([name, value])
    }
    for (const node of ast.statements) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        const out = ts.isExportDeclaration(node)
        const clause = out ? node : node.importClause
        if (clause?.isTypeOnly) continue
        const spec = node.moduleSpecifier?.text
        if (!out && clause?.name) binding(spec, 'default', clause.name.text, node)
        const names = out ? node.exportClause : clause?.namedBindings
        if (names?.elements) {
          for (const item of names.elements) {
            if (item.isTypeOnly) continue
            const key = (item.propertyName || item.name).text
            if (spec) binding(spec, key, item.name.text, item, out)
            else exports.set(item.name.text, key)
          }
        } else if (spec && (names || out || !clause)) binding(spec, '*', names?.name?.text, node, out)
      }
      if (ts.isVariableStatement(node)) {
        for (const decl of node.declarationList.declarations) {
          const name = decl.name.text,
            value = decl.initializer
          if (!name || !value) continue
          blocked.add(normalize(name))
          const expression = value.getText(ast)
          const lazy = expression.match(/^defineAsyncComponent\s*\([\s\S]*?import\(['"]([^'"]+)/)
          if (lazy) locals.set(name, [resolve(file, lazy[1]), 'default'])
          const alias = expression.match(/^(?:Object\.assign|withInstall)\((\w+)/)
          if (alias) locals.set(name, alias[1])
          if (node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) exports.set(name, name)
          if (/^(?:globals|\w+Globals)$/.test(name)) {
            let object = value
            while (ts.isSatisfiesExpression(object) || ts.isAsExpression(object)) object = object.expression
            for (const prop of object.properties ?? [])
              register(prop.name?.text, prop.initializer?.text ?? prop.name?.text)
          }
        }
      }
      if (ts.isExportAssignment(node)) {
        const expr = node.expression.getText(ast)
        const name = expr.match(/^(?:(?:withInstall|Object\.assign)\()?(\w+)/)?.[1]
        if (name) exports.set('default', name)
      }
    }
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))
        tags.push([node.tagName.getText(ast), line(node)])
      if (ts.isCallExpression(node)) {
        if (file.startsWith(ui) && (node.expression.text === 'fetch' || node.expression.expression?.text === 'axios'))
          externals.add('直接 HTTP 调用')
        const [first, second] = node.arguments
        const fn = node.expression.text ?? node.expression.name?.text
        if (first && ts.isStringLiteralLike(first)) {
          if (node.expression.kind === ts.SyntaxKind.ImportKeyword || fn === 'require')
            binding(first.text, 'default', null, node, false, true)
          if (['resolveComponent', 'resolveDynamicComponent', 'h'].includes(fn)) tags.push([first.text, line(node)])
          if (
            fn === 'component' &&
            second &&
            file.startsWith(ui) &&
            /^(index|hostGlobals|base|business\/index|base\/index)\.ts$/.test(file.slice(ui.length))
          )
            register(first.text, second.text)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(ast)
  }
  let language = /\.tsx?$/.test(file) ? 'TS' : 'JS'
  if (file.endsWith('.vue')) {
    const { descriptor, errors } = parse(source, { filename: file, sourceMap: false })
    const blocks = [descriptor.script, descriptor.scriptSetup].filter(Boolean)
    language = blocks.length ? (blocks.every((block) => /^tsx?$/.test(block.lang)) ? 'TS' : 'JS') : '仅模板'
    if (file.startsWith(ui) && errors.length) throw new Error(file + ': ' + errors[0].message)
    for (const block of [descriptor.script, descriptor.scriptSetup]) {
      if (block)
        script(
          block.content,
          block.loc.start.line,
          /^(jsx|tsx)$/.test(block.lang) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
        )
    }
    function visit(node) {
      if (node.tagType === 1) {
        const tag = node.tag === 'component' ? node.props.find((p) => p.name === 'is')?.value?.content : node.tag
        if (tag) tags.push([tag, node.loc.start.line])
      }
      node.children?.forEach(visit)
    }
    if (descriptor.template?.ast) visit(descriptor.template.ast)
  } else script(source, 1)
  return { language, imports, exports, stars, locals, blocked, registrations, dependencies, externals, uses, tags }
}

export function scan(scope) {
  const { files, modules } = workspace(scope)
  const paths = new Set(files),
    graph = new Map(),
    components = new Map()
  const resolve = (file, spec) => resolveSource(paths, file, spec)
  for (const file of files) {
    if (!code.test(file)) continue
    const source = readFileSync(join(root, file), 'utf8')
    const info = analyze(file, source, resolve)
    graph.set(file, info)
    if (
      (file.startsWith(ui) &&
        (file.endsWith('.vue') || /FunctionalComponent<|function SpacerRow|\bdefineComponent\s*\(/.test(source))) ||
      file === src + 'layout/FullPage.vue'
    )
      components.set(file, { source, refs: new Map(), names: [], globals: [] })
  }

  // 顺着转出、别名、异步工厂和 withInstall 回到同一个实现，类型导入不计入运行时调用。
  function target(path, name, seen = new Set()) {
    if (!path || seen.has(path + '#' + name)) return
    seen.add(path + '#' + name)
    if (components.has(path) && (name === 'default' || path.endsWith('.tsx'))) return path
    if (path === ui + 'AssetRelationEditor/index.ts' && name === 'assetRelationMaintainer')
      return ui + 'AssetRelationEditor/index.vue'
    const info = graph.get(path)
    if (!info) return
    const value = info.exports.get(name) ?? name
    const source = typeof value === 'string' ? (info.locals.get(value) ?? info.imports.get(value)) : value
    if (Array.isArray(source)) return target(...source, seen)
    if (source) return target(path, source, seen)
    for (const star of info.stars) {
      const found = target(star, name, new Set(seen))
      if (found) return found
    }
  }
  function exported(path, visited = new Set()) {
    if (visited.has(path) || !graph.has(path)) return []
    visited.add(path)
    const info = graph.get(path)
    return [...info.exports.keys(), ...info.stars.flatMap((star) => exported(star, visited))].filter(
      (key) => key !== 'default'
    )
  }
  const registry = new Map(),
    issues = []
  const entry = ui + 'index.ts'
  for (const name of new Set(exported(entry))) {
    const path = target(entry, name)
    if (path) components.get(path).names.push(name)
  }
  for (const [file, info] of graph) {
    if (!file.startsWith(ui)) continue
    for (const [name, key] of info.registrations) {
      const path = target(file, key)
      if (!path) {
        issues.push('无法解析注册 ' + name + ' @ ' + file)
        continue
      }
      if (registry.has(normalize(name))) issues.push('重复注册 ' + name)
      registry.set(normalize(name), path)
      components.get(path).globals.push(name)
    }
  }
  for (const [file, info] of graph) {
    const record = (path, line, kind) => {
      if (!path || path === file) return
      const refs = components.get(path)?.refs
      if (refs && (!refs.has(file) || (kind === 'tag' && refs.get(file).kind !== 'tag'))) refs.set(file, { line, kind })
    }
    const aliases = new Map([...info.imports].map(([name, ref]) => [normalize(name), target(...ref)]))
    for (const { path, name, line, reexport } of info.uses) {
      if (
        !reexport &&
        !(
          file.startsWith(ui) &&
          (/\/index\.ts$/.test(file) || file === ui + 'base/controls.ts') &&
          !components.has(file)
        ) &&
        !info.registrations.length &&
        ![entry, ui + 'FormItem/index.ts'].includes(file)
      )
        record(target(path, name), line, 'import')
    }
    for (const [name, ref] of info.locals) {
      if (Array.isArray(ref)) aliases.set(normalize(name), target(...ref))
    }
    for (const [tag, line] of info.tags) {
      const key = normalize(tag)
      if (aliases.has(key)) record(aliases.get(key), line, 'tag')
      else if (!info.blocked.has(key)) record(registry.get(key), line, 'tag')
    }
  }
  return { files, modules, graph, components, issues, registry, target, exported }
}
