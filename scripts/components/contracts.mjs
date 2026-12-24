import ts from 'typescript'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { root, ui, src } from './workspace.mjs'

// 使用工作区 vue-tsc 配套的 Vue/Volar 版本，避免引入第二套 SFC 类型解析器。
const require = createRequire(import.meta.url)
const fromVueTsc = createRequire(require.resolve('vue-tsc'))
const vue = fromVueTsc('@vue/language-core')
const { proxyCreateProgram } = fromVueTsc('@volar/typescript')

export function componentProgram() {
  const base = join(root, 'jetlinks-web-core')
  const config = vue.createParsedCommandLine(ts, ts.sys, join(base, 'tsconfig.json'))
  const options = { ...config.options, jsxImportSource: 'vue', strict: true, noEmit: true, allowNonTsExtensions: true }
  config.vueOptions.globalTypesPath = vue.createGlobalTypesWriter(config.vueOptions, ts.sys.writeFile)
  const create = proxyCreateProgram(ts, ts.createProgram, () => ({
    languagePlugins: [vue.createVueLanguagePlugin(ts, options, config.vueOptions, (id) => id)]
  }))
  const program = create({
    host: ts.createCompilerHost(options),
    options,
    rootNames: ts.sys.readDirectory(join(base, 'src'), ['.ts', '.tsx', '.vue', '.d.ts'])
  })
  const checker = program.getTypeChecker()
  const source = (path) => program.getSourceFile(join(root, path))
  const moduleExports = (path) => checker.getExportsOfModule(source(path).symbol)
  function contract(path, text) {
    const file = source(path)
    const symbol = moduleExports(path).find((item) => item.name === 'default')
    const type = symbol && checker.getTypeOfSymbolAtLocation(symbol, file)
    const instance = type?.getConstructSignatures()[0]?.getReturnType()
    const definition = /defineProps\((\w+)\)/.exec(text)?.[1]
    const fn = type?.getCallSignatures()[0]
    const read = (item) => item && checker.getTypeOfSymbolAtLocation(item, file)
    const prop = (key) => read(instance?.getProperty(key))
    const props = prop('$props') ?? read(fn?.parameters[0])
    const context = read(fn?.parameters[1])?.getNonNullableType()
    const slots = prop('$slots') ?? read(context?.getProperty('slots'))
    const emit = prop('$emit') ?? read(context?.getProperty('emit'))
    const fields = (props?.getProperties() || [])
      .filter((item) => !/^(?:key|ref|ref_key|ref_for|onVnode\w+)$/.test(item.name))
      .filter((item) => !['class', 'style'].includes(item.name) || checker.typeToString(read(item)) !== 'unknown')
      .map((item) => {
        const name = item.name
        const type = checker.typeToString(read(item)).replace(/ \| undefined$/, '')
        return {
          name,
          type: type.includes('__VLS_') ? '见源码类型' : type,
          required: !(item.flags & ts.SymbolFlags.Optional)
        }
      })
    const signatures = {}
    const events = (emit?.getCallSignatures() || []).flatMap((signature) => {
      const key = read(signature.parameters[0])
      const names = (key?.isUnion() ? key.types : [key]).flatMap((value) =>
        value?.isStringLiteral() ? [value.value] : []
      )
      const args = signature.parameters
        .slice(1)
        .map((p) => p.name + ': ' + checker.typeToString(read(p)))
        .join(', ')
      if (!/any\[\]|__VLS_|import\(/.test(args)) {
        const params = args.replace(/^args: \[(.*)\]$/, '$1')
        for (const name of names) signatures[name] = name + '(' + params + ')'
      }
      return names
    })
    const names = new Set(slots?.getProperties().map((item) => item.name))
    for (const match of text.matchAll(/(?:\$?slots\??\.([\w-]+)|\$?slots\[['"]([\w-]+)['"]\])/g))
      names.add(match[1] || match[2])
    const exposed = new Set()
    if (/\bdefineExpose\b/.test(text)) {
      for (const item of instance?.getProperties() ?? [])
        if (!/^[$_]/.test(item.name) && !props?.getProperty(item.name)) exposed.add(item.name)
    }
    // 对象式 expose 按 AST 读键，方法形参中的逗号不能当成成员分隔符。
    const script = text.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] || text
    function collect(node) {
      if (ts.isCallExpression(node) && ['expose', 'defineExpose'].includes(node.expression.text)) {
        const value = node.arguments[0]
        if (value && ts.isObjectLiteralExpression(value))
          for (const property of value.properties) if (property.name?.text) exposed.add(property.name.text)
      }
      ts.forEachChild(node, collect)
    }
    collect(
      ts.createSourceFile(
        path,
        script,
        ts.ScriptTarget.Latest,
        false,
        path.endsWith('tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      )
    )
    for (const match of text.matchAll(/<slot\b[^>]*?\sname=["']([\w-]+)["']/g)) names.add(match[1])
    if (!events.length)
      for (const match of script.replace(/\/\/[^\n]*/g, '').matchAll(/\(e(?:vent)?:\s*['"]([^'"]+)['"][,)]/g))
        events.push(match[1])
    const optionsExpose = text.match(/\bexpose:\s*\[([^\]]+)\]/)?.[1]
    if (optionsExpose) for (const part of optionsExpose.matchAll(/['"](\w+)['"]/g)) exposed.add(part[1])
    if (definition && !fields.length) {
      const variable = file.statements.find(
        (n) =>
          ts.isImportDeclaration(n) &&
          n.importClause?.namedBindings?.elements?.some((item) => item.name.text === definition)
      )
      const name = variable?.importClause.namedBindings.elements.find((item) => item.name.text === definition)?.name
      const shape = name && checker.getTypeAtLocation(name)
      for (const key of shape?.getProperties() || []) {
        const entry = read(key)
        fields.push({
          name: key.name,
          type: checker
            .typeToString(read(entry.getProperty('type')) || entry)
            .replace(/^PropType<(.+)>$/, '$1')
            .replace(/^(Boolean|Number|String)Constructor$/, (_, type) => type.toLowerCase()),
          required: !!entry.getProperty('required')
        })
      }
    }
    if (path.includes('/FormItem/') && text.includes('createDirectoryField(')) events.push('update:value', 'change')
    if (text.includes('getSlot'))
      for (const match of script.replace(/\/\/[^\n]*/g, '').matchAll(/slots, props, ['"](\w+)['"]/g))
        names.add(match[1])
    const eventNames = new Set(events)
    if (path.endsWith('/VirtualScroll/index.vue')) {
      exposed.add('getScrollTop')
      exposed.add('scrollTo')
    }
    return {
      props: fields.filter(
        (item) => !/^on[A-Z]/.test(item.name) || !eventNames.has(item.name[2].toLowerCase() + item.name.slice(3))
      ),
      functional: !!fn && !instance,
      signatures,
      events: [...eventNames],
      slots: [...names].filter(
        (key) =>
          (!key.startsWith('__') && !['value', 'map', 'filter'].includes(key)) || text.includes('name="' + key + '"')
      ),
      expose: [...exposed]
    }
  }
  return { program, contract, moduleExports }
}

export function typecheck() {
  const { program } = componentProgram()
  const paths = [
    ui,
    src + 'services/',
    src + 'api/condition-options.ts',
    src + 'utils/action-value.ts',
    src + 'api/comm.ts',
    src + 'layout/FullPage.vue',
    src + 'hooks/shared/',
    src + 'utils/shared/'
  ]
  const selected = program
    .getSourceFiles()
    .filter((file) => paths.some((path) => file.fileName.startsWith(join(root, path))))
  if (!program.getCompilerOptions().strict || !selected.some((file) => file.fileName.endsWith('/ConditionFilter.vue')))
    throw new Error('未加载严格模式的 Vue 组件')
  const diagnostics = [
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
    ...selected.flatMap((file) => [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)])
  ]
  if (diagnostics.length) {
    const host = { getCurrentDirectory: () => root, getCanonicalFileName: (name) => name, getNewLine: () => '\n' }
    console.error(ts.formatDiagnostics(diagnostics, host))
    process.exitCode = 1
  }
  console.log('strict', selected.length, 'files,', diagnostics.length, 'diagnostics')
}
