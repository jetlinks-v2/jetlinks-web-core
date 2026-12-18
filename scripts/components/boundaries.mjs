import { ui, src } from './workspace.mjs'

// 强连通分量只包含静态运行依赖。类型、懒加载和模板候选不构成同步初始化环。
export function cycles(graph) {
  const stack = [],
    active = new Set(),
    indices = new Map(),
    low = new Map(),
    result = []
  function visit(file) {
    indices.set(file, indices.size)
    low.set(file, indices.get(file))
    stack.push(file)
    active.add(file)
    for (const child of graph.get(file).dependencies) {
      if (!graph.has(child)) continue
      if (!indices.has(child)) {
        visit(child)
        low.set(file, Math.min(low.get(file), low.get(child)))
      } else if (active.has(child)) low.set(file, Math.min(low.get(file), indices.get(child)))
    }
    if (low.get(file) !== indices.get(file)) return
    const group = []
    while (stack.length) {
      const last = stack.pop()
      group.push(last)
      active.delete(last)
      if (last === file) break
    }
    if ((group.length > 1 || graph.get(file).dependencies.has(file)) && group.some((item) => item.startsWith(ui)))
      result.push(group.sort().map((item) => item.slice(src.length)))
  }
  for (const file of graph.keys()) if (file.startsWith(ui) && !indices.has(file)) visit(file)
  return result
}

export function closure(graph, files) {
  const found = new Set(files)
  for (const file of found) for (const dependency of graph.get(file)?.dependencies || []) found.add(dependency)
  return found
}

/** 基础入口按可达依赖检查，包含旧目录中的叶子组件及其 hooks，不只检查 base/ 前缀。 */
export function boundaries({ graph, components, issues, registry, exported, target }) {
  const basic = closure(graph, [
    ...[...graph.keys()].filter((file) => file.startsWith(ui + 'base/')),
    ui + 'MCarousel/index.vue',
    ui + 'ResponsiveToolbar/index.vue',
    ui + 'CardSelect/RadioButton.vue'
  ])
  const platform = ui + 'business/index.ts'
  const business = new Set(
    exported(platform)
      .map((name) => target(platform, name))
      .filter(Boolean)
  )
  for (const group of cycles(graph)) issues.push('同步循环 ' + group.join(' → '))
  for (const [file, item] of graph) {
    if (!file.startsWith(ui)) continue
    const source = components.get(file)?.source
    for (const spec of item.externals) {
      if (/^@[^/]+-ui\/|(?:^|\/)modules\//.test(spec)) issues.push('模块私有依赖 ' + file + ' → ' + spec)
      if (source && (/^(?:@jetlinks-web\/core|axios|直接 HTTP 调用)$/.test(spec) || spec.startsWith(src + 'api/')))
        issues.push('组件直接引入请求层 ' + file)
    }
    for (const dependency of item.dependencies) {
      if (source && dependency.startsWith(src + 'api/')) issues.push('组件直接依赖 API ' + file + ' → ' + dependency)
      if (dependency === ui + 'index.ts') issues.push('内部回引根入口 ' + file)
    }
  }
  for (const file of basic) {
    if (business.has(file) || /\/src\/(api|services|store|router|layout|views|components\/business)\//.test(file))
      issues.push('基础组件依赖平台业务 ' + file)
    const item = graph.get(file)
    if (!item) continue
    for (const { path } of item.uses) {
      if (business.has(path) || /\/src\/(api|store|services|views|components\/business)\//.test(path))
        issues.push('基础组件引用业务实现 ' + file + ' → ' + path)
    }
    for (const [tag] of item.tags) {
      const path = registry.get(tag.replaceAll('-', '').toLowerCase())
      if (path && business.has(path) && !item.imports.has(tag))
        issues.push('基础模板依赖业务标签 ' + file + ' → ' + tag)
    }
    for (const spec of item.externals)
      if (/^(pinia|axios|@jetlinks-web\/core|@[^/]+-ui\/)/.test(spec))
        issues.push('基础组件越界 ' + file + ' → ' + spec)
  }
  return basic
}
