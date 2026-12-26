import { LocalStore } from './shared/storage'
export { getImageUrl } from '../api/comm'
export { onlyMessage, accessConfigTypeFilter, isFullScreen } from './shared/feedback'
export { downloadJson } from './shared/document'
import { isFunction, omit } from 'lodash-es'

export {
  getBaseApi,
  getFromCloudPathName,
  getRequestBaseApi,
  getRequestTenantDomain,
  getRequestHeaders,
  getUploadHeaders,
  isFromCloud,
} from './request-context'

/**
 * 修改Select参数column的值
 * @param e // 查询参数 e
 * @param column {Object} {需要修改的值: 修改后的值}
 * {
 username: 'context.username',
 }
 */
export const modifySearchColumnValue = (e: any, column: Record<string, any>) => {
  e.terms.forEach((item: any) => {
    item.terms.forEach((t: any) => {
      if (column[t.column]) {
        t.column = column[t.column]
      }
    })
  })
  return e
}

export const getAppId = () => {
  return LocalStore.get('app_id')
}

export const setAppId = (id: string) => {
  LocalStore.set('app_id', id)
}

/**
 * Select过滤
 * @param value 过滤值
 * @param option
 * @param key
 */
export const filterSelectNode = (
  value: string,
  option: any,
  key: string = 'label'
): boolean => {
  return option[key]?.includes(value)
}

export function isZhCN(name: string): boolean {
  return /-cn\/?$/.test(name)
}

export function mergeObjectArrays(a: any[], b: any[], key = 'key') {
  // 创建b的Map，基于key属性
  const bMap = new Map(b.map(item => [item[key], item]))

  // 过滤a中与b重复的元素，并用b的值覆盖
  const filteredA = a.filter(item => !bMap.has(item[key]))

  // 找出b中独有的元素
  const uniqueB = b.filter(bItem => !a.some(aItem => aItem[key] === bItem[key]))

  return [...uniqueB, ...filteredA]
}

interface TransformTreeType<S>{
  filedNames?: {
    title?: string
    key?: string
    children?: string
    [key: string]: string | undefined
  },
  handleNode?: (item: S) => void
}
/**
 * 树结构处理器
 */
export const transformTree = <T extends Record<string, any>, S extends T>(data: T[], options: TransformTreeType<S> = {}): {tree: S[], map: Map<string, S> } => {
  const nodeMap = new Map()
  const _options = Object.assign({filedNames: { title: 'name', children: 'children', key: 'id'} }, options)
  const filedNames = _options.filedNames
  const childrenKey = filedNames.children || 'children'
  const mapKey = filedNames.key || 'id'

  function walk(node: T, sourcePath: string[] = []): S {
    const key = node[mapKey]

    Object.entries(filedNames).forEach(([targetKey, sourceKey]) => {
      if (sourceKey !== undefined) Object.assign(node, { [targetKey]: node[sourceKey] })
    })

    if (isFunction(_options.handleNode)) {
      _options.handleNode(node as S)
    }

    const children = node[childrenKey]
    if (children?.length) {
      (node[childrenKey] as S[]) = children.map((item: T) => walk(item, [...sourcePath, key ]))
    }

    Object.assign(node, { __sourcePath__: sourcePath })

    if (key) {
      nodeMap.set(key, omit(node, ['children']))
    }

    return node as S
  }

  const tree = data.map(item => walk(item))

  return {
    tree: tree,
    map: nodeMap
  }
}
