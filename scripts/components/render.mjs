import { dirname, relative, join } from 'node:path'
import { readdirSync } from 'node:fs'
import { root, src, ui } from './workspace.mjs'
import { examples } from './examples.mjs'

const code = (value) => '`' + value.replaceAll('`', "'") + '`'
const names = (keys) => (keys.length ? keys.map(code).join('、') : '—')
const link = (from, to, label) => '[' + label + '](' + relative(dirname(from), to).replaceAll(' ', '%20') + ')'
const modulePath = (record) => '@jetlinks-web-core/components' + (record.importPath ? '/' + record.importPath : '')
const doc = (record) => (record.layer === 'layout' ? src : ui) + record.family + '/API.md'
const key = (record) => 'ui-' + record.name.toLowerCase()
const apiLink = (from, record) => link(from, doc(record) + '#' + key(record), record.name)
const notice = '<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->\n\n'
const extraSlots = {
  ProLayout: ['breadcrumbRender'],
  CrudTable: ['转发的列槽'],
  EditDialog: ['按 schema 转发的字段槽'],
  ProTable: ['card', 'emptyText', '列 key 或 dataIndex'],
  EditTable: ['列 dataIndex', '转发的表格插槽'],
  Empty: ['default', 'description', 'image'],
  VirtualTable: ['Ant Table 透传槽'],
  AutoTree: ['Ant Tree 透传槽'],
  ModelConfig: ['model-add-file-dialog', 'add-file-dialog']
}
const headings = { base: '基础组件', business: '通用业务组件', layout: '布局' }
function snippet(record) {
  const { name, contract } = record
  if (examples[name]) return examples[name]
  const required = contract.props.filter((prop) => prop.required)
  const chosen = required.length
    ? required
    : contract.props
        .filter((p) => !/^(?:on[A-Z]|class|style|disabled|loading|size|mode|type|key)/.test(p.name))
        .slice(0, 1)
  const bindings = chosen.map(({ name }) => ' :' + name + '="' + name + '"').join('')
  return '<' + name + bindings + (contract.slots.includes('default') ? '><slot /></' + name + '>' : ' />')
}
function knownEvent(name, event) {
  if (['CardSelect', 'CheckButton', 'GuardedCheckButton', 'IconCardSelect'].includes(name)) {
    if (event === 'update:value') return 'update:value(value)'
    if (event === 'select' && name === 'IconCardSelect') return 'select(value, key, selected)'
    return event + '(value, optionOrOptions)'
  }
  if (name.startsWith('FormItem') && event === 'change') return 'change(value, label, extra)'
  return event
}

function section(record) {
  const from = doc(record)
  const { name, role, avoid, symbol, contract, globals, example, effects, note } = record
  const reference = example
    ? link(from, example.file + '#L' + example.line, example.file + ' L' + example.line) +
      (example.file.startsWith(ui) ? '（组件内部组合）' : example.file.startsWith(src) ? '（宿主）' : '（模块）')
    : '工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。'
  const binding = symbol ? '{ ' + symbol + (symbol === name ? '' : ' as ' + name) + ' }' : name
  const props = contract.props
    .map((field) => code(field.name + (field.required ? '' : '?') + ': ' + field.type))
    .join('、')
  const slots = [...new Set([...contract.slots, ...(extraSlots[name] || [])])]
  const instance = name === 'AutoTree' ? '透传 Ant Tree 实例，包括 scrollTo' : names(contract.expose)
  return [
    '<a id="' + key(record) + '"></a>',
    '## ' + name,
    '',
    role + '。' + avoid + '。',
    '',
    '- ' +
      headings[record.layer] +
      ' · ' +
      record.action +
      ' · ' +
      link(from, record.path, '源码和类型') +
      ' · 全局 ' +
      names(globals),
    '- 类型　' +
      code(
        name === 'AssetRelationEditor'
          ? 'typeof assetRelationMaintainer'
          : contract.functional
            ? 'Parameters<typeof ' + name + '>[0]'
            : 'InstanceType<typeof ' + name + ">['$props']"
      ),
    '- Props　' + (props || '—'),
    '- Emits　' + names(contract.events.map((event) => contract.signatures[event] || knownEvent(name, event))),
    '- Slots　' + names(slots),
    '- Expose　' + instance,
    '- 使用注意　' +
      (note ? note + '。' : '') +
      (effects.length ? '涉及' + effects.join('、') + '。' : '未检测到内置请求、存储或订阅。'),
    '- 引用　' + reference,
    '',
    '```ts',
    name === 'AssetRelationEditor'
      ? "import { assetRelationMaintainer } from '@jetlinks-web-core/components/AssetRelationEditor'"
      : 'import ' + binding + " from '" + modulePath(record) + "'",
    '```',
    '',
    name === 'AssetRelationEditor' ? '```ts' : '```vue',
    name === 'AssetRelationEditor'
      ? "const objectRelationMaintainers = { 'asset:org': assetRelationMaintainer }"
      : snippet(record),
    '```',
    ''
  ].join('\n')
}
export function documents(records, scan) {
  const files = new Map()
  const inventory = 'jetlinks-web-core/docs/组件治理清单.md'
  const published = records.filter((item) => item.common)
  for (const [file, items] of Object.entries(Object.groupBy(published, doc))) {
    const guide = readdirSync(join(root, dirname(file))).find((name) => name.toLowerCase() === 'readme.md')
    const links = [link(file, ui + 'README.md', '按场景选型'), link(file, inventory, '调用与迁移风险')]
    if (guide) links.push(link(file, join(dirname(file), guide), '场景说明'))
    items.sort((a, b) => Number(!!b.names.length) - Number(!!a.names.length))
    const body = [
      notice + '# ' + items[0].family + ' 调用契约',
      '',
      links.join(' · '),
      '',
      '脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。',
      '',
      ...items.map(section)
    ]
    files.set(file, body.join('\n'))
  }

  for (const layer of ['base', 'business']) {
    const file = ui + layer + '/README.md'
    const list = published.filter((item) => item.layer === layer).sort((a, b) => a.name.localeCompare(b.name, 'en'))
    files.set(
      file,
      [
        notice + '# ' + headings[layer] + '使用指南',
        '',
        '[场景选型与新增条件](../README.md) · [全量清单](../../../docs/组件治理清单.md)',
        '',
        layer === 'base'
          ? '优先选择 Ant Design Vue 原生控件。需要项目样式、窗口渲染或统一交互时选下列控件。输入用 props，动作由 emits 或显式回调交还使用方。列表由容器分别管理加载、错误与成功空态。'
          : '由页面 hook 提供权限、国际化文案和已授权数据。请求写在 api，聚合、下载和历史写入归服务，响应式状态与清理由 hook 管理。待下沉与兼容项仅用于维护现有契约。',
        '',
        '点组件名查最小示例、接口和生产引用。根入口指 ' +
          code('@jetlinks-web-core/components') +
          '，其他路径相对此入口。全局名只在已安装宿主插件时使用。',
        '',
        '| 组件 | 场景 | 导入位置 | 全局名 | 选择边界 | 处理 |',
        '| --- | --- | --- | --- | --- | --- |',
        ...list.map(
          (r) =>
            '| ' +
            [
              apiLink(file, r),
              r.role,
              r.name === 'AssetRelationEditor'
                ? code('AssetRelationEditor') + ' 注册描述'
                : r.importPath
                  ? code(r.importPath)
                  : '根入口',
              names(r.globals),
              r.avoid,
              r.action
            ].join(' | ') +
            ' |'
        ),
        ''
      ].join('\n')
    )
  }

  const groups = Object.groupBy(records, (item) => item.family)
  const modules = scan.modules.map((dir) => dir.name).sort()
  const table = [
    notice + '# 组件治理清单',
    '',
    '[选型与分层](../src/components/README.md) · [基础控件](../src/components/base/README.md) · [平台业务](../src/components/business/README.md) · [迁移与退出](公共能力迁移清单.md)',
    '',
    '扫描 ' +
      scan.files.length.toLocaleString('en-US') +
      ' 个源码文件、' +
      modules.length +
      ' 个模块。当前 ' +
      records.length +
      ' 个组件实现（含 layout/FullPage 和内部视图），' +
      published.length +
      ' 个公开或在用的兼容入口，' +
      records.filter((r) => r.names.length).length +
      ' 个根组件导出，' +
      scan.registry.size +
      ' 个宿主全局名。',
    '',
    '模块列用下方编号标识，乘号后是去重的引用文件数。宿主包括 core 内部组合。识别非类型导入、转出后调用、字面量动态导入、Vue 模板、JSX 和静态渲染名，排除同名本地导入与变量。整包安装、任意动态字符串、服务端脚本与未检出模块不推断为使用。零引用不能单独作为删除依据。',
    '',
    '点击源码定位当前目录，点击公开组件查契约和调用示例。依赖列列出直接运行时边，组件相对 components，其他路径相对 src，略去 Vue、i18n 与 lodash。副作用覆盖组件和本地 hook 的静态迹象，不等于每次都会执行。业务层含平台约定，基础层无领域编排，布局由应用壳持有。高风险包括兼容、待下沉、40 个以上模块文件使用，以及请求、存储或路由。其他公开组件或有交互影响的项为中，其余为低。',
    '',
    '其中 ' +
      records.filter((r) => r.language === 'JS').length +
      ' 个旧组件仍使用 JavaScript 脚本，已在名称后标为 JS。其余为 TypeScript 或纯模板。业务列区分无领域逻辑、平台语义和带服务或状态交互的平台组件，具体动作以职责和副作用两列为准。',
    '',
    '## 模块编号',
    '',
    modules.map((name, i) => code(String(i + 1)) + ' ' + name).join(' · '),
    '',
    '## 逐项核对',
    ''
  ]
  for (const [family, group] of Object.entries(groups)) {
    table.push(
      '### ' + family,
      '',
      '| 名称与实现 | 职责和场景 | 归属与处理 | 业务逻辑 | 模块文件数（编号×文件数） | 宿主 | 直接依赖 | 副作用 | 相似项、替代和限制 | 风险 |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
    )
    for (const item of group) {
      const uses = Object.entries(item.modules).map(([name, count]) => modules.indexOf(name) + 1 + '×' + count)
      table.push(
        '| ' +
          [
            (item.common ? apiLink(inventory, item) : code(item.name)) +
              ' ' +
              link(inventory, item.path, item.file) +
              (item.language === 'JS' ? ' · JS' : ''),
            item.role,
            item.layer + ' · ' + item.action,
            item.businessLogic,
            item.moduleCount + (uses.length ? '（' + uses.join('、') + '）' : ''),
            item.coreCount,
            item.dependencies.join('、') || '—',
            item.effects.join('、') || '未检出',
            item.avoid,
            item.risk
          ].join(' | ') +
          ' |'
      )
    }
    table.push('')
  }
  files.set(inventory, table.join('\n'))
  return files
}
