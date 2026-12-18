/**
 * 统计工作区静态调用点。保留原始位置供逐模块核对，动态模块只记录整包入口。
 * 从 core 运行 node scripts/audit-shared-ui.mjs [模块名]，默认扫描所有已检出的模块。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root, workspace } from './components/workspace.mjs'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'

const scope = process.argv[2]
const tags = [
  'AIcon',
  'BadgeStatus',
  'CardSelect',
  'CheckButton',
  'ConfigProvider',
  'Ellipsis',
  'Empty',
  'FullPage',
  'PermissionButton',
  'ProLayout',
  'PageContainer',
  'ProTable',
  'Scrollbar',
  'Search',
  'AdvancedSearch',
  'ValueItem',
  'TimeFormat',
  'DragModal',
  'EditTable',
  'EditTableFormItem',
  'Markdown',
  'AutoComplete',
  'Title',
  'VirtualTable'
].map((name) => (name === 'AIcon' ? name : 'J' + name))
const normalize = (tag) => tag.replaceAll('-', '').toLowerCase()
const byTag = new Map(tags.map((tag) => [normalize(tag), tag]))
const entries = new Map()

function record(key, file, line) {
  if (!entries.has(key)) entries.set(key, new Set())
  entries.get(key).add(file + ':' + line)
}

function scanScript(source, file, offset, kind) {
  if (!source.includes('@jetlinks-web') && !/[<"'](?:[aA]-?[iI]con|[jJ]-?[a-zA-Z])/.test(source)) return
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, kind)
  const line = (node) => offset + ast.getLineAndCharacterOfPosition(node.getStart(ast)).line
  const add = (path, symbol, node) => {
    if (/^@jetlinks-web(?:-core)?\//.test(path)) record(path + '#' + symbol, file, line(node))
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const path = node.moduleSpecifier?.text
      if (!path) return
      const clause = ts.isImportDeclaration(node) ? node.importClause : undefined
      if (clause?.name) add(path, 'default', node)
      const bindings = ts.isImportDeclaration(node) ? clause?.namedBindings : node.exportClause
      if (bindings?.elements) {
        for (const item of bindings.elements) add(path, (item.propertyName || item.name).text, item)
      } else if (bindings || !clause) add(path, '*', node)
    } else if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = byTag.get(normalize(node.tagName.getText(ast)))
      if (tag) record('tag/' + tag, file, line(node))
    } else if (ts.isCallExpression(node) && ts.isStringLiteralLike(node.arguments[0] || {})) {
      const value = node.arguments[0].text
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.text === 'require')
        add(value, '*', node)
      if (['resolveComponent', 'resolveDynamicComponent', 'h'].includes(node.expression.text)) {
        const tag = byTag.get(normalize(value))
        if (tag) record('tag/' + tag, file, line(node))
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
}

function scan(file) {
  const source = readFileSync(join(root, file), 'utf8')
  if (!file.endsWith('.vue')) return scanScript(source, file, 1)
  if (!/@jetlinks-web|<(?:[aA]-?[iI]con|[jJ]-?[a-zA-Z])/.test(source)) return
  const { descriptor } = parse(source, { filename: file, sourceMap: false })
  for (const block of [descriptor.script, descriptor.scriptSetup]) {
    if (block)
      scanScript(
        block.content,
        file,
        block.loc.start.line,
        block.lang === 'tsx' || block.lang === 'jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      )
  }
  function template(node) {
    if (node.tag) {
      const tag = byTag.get(normalize(node.tag))
      if (tag) record('tag/' + tag, file, node.loc.start.line)
    }
    node.children?.forEach(template)
  }
  if (descriptor.template?.ast) template(descriptor.template.ast)
}

const { files, modules } = workspace(scope)
files.forEach(scan)
const result = Object.fromEntries(
  [...entries]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, locations]) => [name, { count: locations.size, locations: [...locations].sort() }])
)
console.log(JSON.stringify({ modules: modules.length, files: files.length, entries: result }, null, 2))
