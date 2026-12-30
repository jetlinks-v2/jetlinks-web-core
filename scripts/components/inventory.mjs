import { readFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import { ui, src, root } from './workspace.mjs'
import { guidance, internal } from './guidance.mjs'
import { boundaries } from './boundaries.mjs'

const dedicated = {
  'Search/Filter/ValueComponents/DatePicker': ['ConditionFilter/value-editors', 'ConditionDateValueEditor'],
  'Search/Filter/ValueComponents/RangePicker': ['ConditionFilter/value-editors', 'ConditionDateRangeValueEditor'],
  'DashBoardCanvas/runtime/Guide': ['DashBoardCanvas/runtime', 'Guide'],
  'DashBoardCanvas/runtime/TimeSelect': ['DashBoardCanvas/runtime', 'TimeSelect'],
  'AssetRelationEditor/index': ['AssetRelationEditor/index.vue', 'AssetRelationEditor', true],
  'base/ProTable/Pagination': ['base/ProTable/Pagination.vue', 'Pagination', true],
  'DocumentHelp/MarkdownPreview': ['DocumentHelp/MarkdownPreview.vue', 'HelpMarkdownPreview', true],
  'Metadata/TableFormItem': ['Metadata', 'EditTableFormItem']
}
const effects = [
  ['请求/订阅', /(?:\/api\/|@jetlinks-web\/core|\bfetch\(|\.subscribe\(|\buseRequest\(|createNdJson\()/],
  ['存储', /(?:localStorage|sessionStorage|LocalStore\.)/],
  ['路由', /(?:useRouter\(|useRoute\(|useTabSaveSuccess\(|\.jumpPage\()/],
  ['共享状态', /(?:\buse\w+Store\(|storeToRefs\()/],
  ['注入', /\b(?:provide|inject|usePermission|useConfigContextInject|useInjectFormItemContext)(?:<[^>]+>)?\(/],
  [
    'DOM/监听',
    /(?:document\.|window\.|useElementSize|useResizeObserver|addEventListener|useEventListener|ResizeObserver)/
  ],
  ['计时', /(?:setTimeout|setInterval|requestAnimationFrame)\(/],
  ['下载/上传', /(?:downloadBlob|downloadFileByUrl|fileUpload\(|FileStaticPath|useCropUpload|uploadByRequest)/],
  ['异步扩展', /(?:=>\s*import\(|await import\(|moduleRegistry|componentsRegistry|loadRemote)/],
  [
    '交互回调',
    /(?:props\.\w+\?*\.(?:call|apply)|props\.(?:request|submit|load|save|client|beforeChange)\b|Modal\.confirm\()/
  ]
]
const names = {
  'Metadata/components/BooleanSelect/index': 'BooleanSelect',
  'Metadata/components/Type/index': 'TypeSelect',
  'Metadata/TableFormItem': 'MetadataTableFormItem'
}

function evidence(file, scan, cache) {
  // 仅穿透组件本地的逻辑与 service，避免把兄弟组件或整个 store 的效果误算到渲染层。
  const scope = new Set([file]),
    deps = new Set()
  for (const key of scope) {
    const item = scan.graph.get(key)
    for (const dep of item?.dependencies || []) {
      if (key === file) deps.add(dep.slice(src.length).replace(/^components\//, ''))
      if (
        dep.endsWith('.ts') &&
        !scan.components.has(dep) &&
        !dep.endsWith('/index.ts') &&
        (dep.startsWith(ui) || dep.startsWith(src + 'hooks/') || dep.startsWith(src + 'services/'))
      )
        scope.add(dep)
    }
    for (const pkg of item?.externals || [])
      if (key === file && !/^(?:vue|vue-i18n|lodash-es)$/.test(pkg)) deps.add(pkg)
    for (const [tag] of item?.tags || []) {
      const target = scan.registry.get(tag.replaceAll('-', '').toLowerCase())
      if (key === file && /^a-[a-z]/.test(tag)) deps.add('ant-design-vue')
      if (target && key === file && target !== file && !item.imports.has(tag)) deps.add('全局 ' + tag)
    }
  }
  const read = (key) => {
    if (!cache.has(key)) cache.set(key, readFileSync(join(root, key), 'utf8'))
    return cache.get(key)
  }
  if (file.includes('/FormItem/') && read(file).includes('createDirectoryField('))
    scope.add(ui + 'FormItem/useDirectoryField.ts')
  const text = [...scope].map(read).join('\n')
  return { dependencies: [...deps].sort(), effects: effects.filter(([, re]) => re.test(text)).map(([name]) => name) }
}

export function inventory(scan, program) {
  const basic = boundaries(scan)
  const records = [],
    cache = new Map()
  const entry = ui + 'index.ts'
  const publicSymbols = new Set(program.moduleExports(entry).map((item) => item.name))
  for (const [path, item] of scan.components) {
    const file = path.startsWith(ui) ? path.slice(ui.length) : path.slice(src.length)
    const id = file.replace(/\.[^.]+$/, '')
    const folder = id.split('/')[0]
    const family = folder === 'base' ? id.split('/').slice(0, 2).join('/') : folder
    const directory = ui + folder + '/index.ts'
    const dirNames = scan.exported(directory).filter((name) => scan.target(directory, name) === path)
    const subpath = dedicated[id]
    const directoryDefault = scan.target(directory, 'default') === path
    const bridge =
      folder === 'Metadata' &&
      !item.names.length &&
      !dirNames.length &&
      [...item.refs.keys()].some((file) => file.startsWith('modules/'))
    const common = !!(
      bridge ||
      item.names.length ||
      item.globals.length ||
      subpath ||
      dirNames.length ||
      directoryDefault ||
      ['MarkdownEditor', 'MCarousel', 'HomeView', 'ComponentLibrary', 'ResponsiveToolbar', 'SkeletonText', 'CardGridSkeleton'].includes(
        folder
      ) ||
      [
        'CardAvatar',
        'RadioButton',
        'SaveFeedback',
        'Cropper',
        'ExpressionWorkspace',
        'ExpressionView',
        'ExpressionExplanation',
        'mediaTool',
        'FixedAssetScope',
        'RelationObjectCandidates',
        'AddFileModal',
        'ModelConfigActions'
      ].includes(basename(id))
    )
    const name =
      (bridge && basename(id) === 'Item' ? basename(id.split('/').slice(0, -1).join('/')) + 'Item' : '') ||
      item.names[0] ||
      names[id] ||
      subpath?.[1] ||
      dirNames[0] ||
      item.globals[0] ||
      (basename(id) === 'index' ? id.split('/').at(-2) : basename(id))
    const layer =
      folder === 'layout'
        ? 'layout'
        : basic.has(path) ||
            folder === 'base' ||
            ['ResponsiveToolbar', 'MCarousel', 'SkeletonText', 'CardGridSkeleton', 'CardSelect'].includes(folder)
          ? 'base'
          : 'business'
    const rules = common && guidance.get(name)
    const role = rules?.role || internal[id] || internal[basename(id)] || guidance.get(name)?.role
    if (!role) scan.issues.push('需要填写职责 ' + id)
    const action = bridge ? '兼容' : rules?.action || (common ? '保留' : '内部复用')
    const avoid =
      (bridge ? '设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor' : rules?.avoid) ||
      (common ? '限所属组件族使用，跨业务需求先查选型矩阵' : '内部视图，页面使用 ' + family + ' 的公开入口')
    for (const key of item.names) if (!publicSymbols.has(key)) scan.issues.push('根出口与类型不符 ' + key)
    if (item.globals.length && !item.names.length) scan.issues.push('未提供具名导出 ' + name)
    const info = evidence(path, scan, cache)
    const refs = [...item.refs]
      .map(([file, location]) => ({ file, ...location }))
      .filter((ref) => ref.file !== entry && !ref.file.endsWith('/hostGlobals.ts'))
      .sort((a, b) => Number(b.kind === 'tag') - Number(a.kind === 'tag') || a.file.localeCompare(b.file, 'en'))
    const calls = refs.filter((item) => item.file.startsWith('modules/'))
    const modules = {}
    for (const ref of calls) {
      const key = ref.file.split('/')[1]
      modules[key] = (modules[key] || 0) + 1
    }
    const example = calls[0] ?? refs.find((ref) => !ref.file.startsWith(ui)) ?? refs[0]
    const risk =
      /下沉|兼容/.test(action) || calls.length >= 40 || info.effects.some((x) => /请求|存储|路由/.test(x))
        ? '高'
        : common || calls.length || info.effects.length
          ? '中'
          : '低'
    const importPath = item.names.length ? '' : subpath?.[0] || (dirNames.length || directoryDefault ? folder : file)
    const symbol = item.names[0] || (subpath ? (subpath[2] ? null : subpath[1]) : dirNames[0])
    const contract = common ? program.contract(path, item.source) : undefined
    if (common && !rules && !bridge && !internal[id]) scan.issues.push('缺少公开调用说明 ' + file)
    if (common && !item.names.length && symbol) {
      const base = ui + importPath
      const fileName = [base, base + '.ts', base + '/index.ts'].find((file) => scan.graph.has(file))
      if (!fileName || scan.target(fileName, symbol) !== path)
        scan.issues.push('无效的目录导入 ' + importPath + '#' + symbol)
    }
    const hasBusinessEffect = info.effects.some((effect) => /请求|存储|路由|共享状态|下载|交互回调/.test(effect))
    records.push({
      file,
      path,
      id,
      name,
      family,
      layer,
      role,
      avoid,
      action,
      note: rules?.note || '',
      ...info,
      risk,
      globals: item.globals,
      names: item.names,
      common,
      contract,
      moduleCount: calls.length,
      modules,
      coreCount: refs.length - calls.length,
      example,
      refs,
      importPath,
      symbol,
      language: scan.graph.get(path).language,
      businessLogic:
        layer === 'layout' ? '应用壳' : layer === 'base' ? '无领域逻辑' : hasBusinessEffect ? '平台交互' : '平台语义'
    })
  }
  return records
}
