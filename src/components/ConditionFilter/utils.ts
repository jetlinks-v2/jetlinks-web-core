import { randomString } from '@jetlinks-web/utils'
import type { ConditionFieldSchema, ConditionFilterRouteVersion, ConditionTerm } from './types'
import {
  conditionOperand,
  getNestedConditionFields,
  isConditionFieldArrayTermType,
  isConditionFieldNullaryTermType,
  isConditionFieldRangeTermType,
} from './schema'
import { hasTermValue, isConditionGroup, legacyNullaryOperators, matchesConditionSchema } from './termValue'
import { findOptionPathByValue } from './option-display'

export { isConditionGroup }

type Token = {
  value: string
  quoted?: boolean
}

const logicTypes = new Set(['and', 'or'])

const termTypeOperatorMap: Record<string, string> = {
  eq: '=',
  not: '!=',
  like: 'like',
  nlike: 'not like',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
  in: 'in',
  nin: 'not in',
  btw: 'between',
  nbtw: 'not between',
  isnull: 'is null',
  notnull: 'is not null',
  exists: 'exists',
  missing: 'missing',
}

const operatorTermTypeMap = Object.entries(termTypeOperatorMap).reduce<Record<string, string>>((acc, [key, value]) => {
  acc[value] = key
  return acc
}, {})

const routeTermTypeSequence = [
  'eq',
  'not',
  'like',
  'nlike',
  'gt',
  'gte',
  'lt',
  'lte',
  'in',
  'nin',
  'btw',
  'nbtw',
  'isnull',
  'notnull',
]

const termTypeRouteCodeMap = routeTermTypeSequence.reduce<Record<string, number>>((acc, item, index) => {
  acc[item] = index
  return acc
}, {})

const routeCodeTermTypeMap = routeTermTypeSequence.reduce<Record<number, string>>((acc, item, index) => {
  acc[index] = item
  return acc
}, {})

const routeAliasChars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

const hashString = (value = '') => {
  let hash = 2166136261

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return hash >>> 0
}

const toBase62 = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) {
    return '0'
  }

  let result = ''
  let current = Math.floor(value)

  while (current > 0) {
    result = routeAliasChars[current % routeAliasChars.length] + result
    current = Math.floor(current / routeAliasChars.length)
  }

  return result || '0'
}

const createRouteFieldAlias = (columnKey = '') => {
  return toBase62(hashString(columnKey)).padStart(4, '0').slice(-4)
}

const cloneValue = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(item => cloneValue(item))
  }

  if (value && typeof value === 'object') {
    return { ...value }
  }

  return value
}

const normalizeLogicType = (type: string | undefined, index: number) => {
  if (!index) {
    return undefined
  }

  const normalized = String(type || '').toLowerCase()
  return logicTypes.has(normalized) ? normalized : 'and'
}

export const isConditionClause = (
  item: ConditionTerm | undefined,
): item is ConditionTerm & Required<Pick<ConditionTerm, 'column' | 'termType'>> => {
  return !isConditionGroup(item) && !!item?.column && !!item?.termType
}

// EZORM 同一节点上的比较和子组在原层级依次执行，两处连接符都取原节点的 type。
const splitMixedTerms = (terms: ConditionTerm[]) => terms.flatMap<ConditionTerm>(item => {
  if (!item.column || !item.terms?.length) return item
  const { terms: children, ...clause } = item
  return [clause, { terms: children, type: item.type }]
})

const getColumnsMeta = (columns: ConditionFieldSchema[] = []) => {
  const columnsMap: Record<string, ConditionFieldSchema> = {}
  const aliasMap = new Map<string, string>()

  columns
    .filter(item => item.search)
    .forEach((item) => {
      columnsMap[item.dataIndex] = item
      aliasMap.set(item.dataIndex, item.dataIndex)

      if (item.search?.rename) {
        aliasMap.set(item.search.rename, item.dataIndex)
      }
    })

  const resolveField = (term: ConditionTerm) => term.column ? columnsMap[aliasMap.get(term.column) || term.column] : undefined
  return {
    columnsMap,
    aliasMap,
    resolveField,
    hasValue: (item: ConditionTerm) => hasTermValue(item, resolveField),
  }
}

const getRouteFieldAliasMeta = (columns: ConditionFieldSchema[] = []) => {
  const aliasToColumn = new Map<string, string>()
  const columnToAlias = new Map<string, string>()

  columns
    .filter(item => item.search)
    .forEach((item) => {
      const columnKey = item.dataIndex
      const userAlias = String(item.search?.routeAlias || '').trim()
      let routeAlias = userAlias || createRouteFieldAlias(columnKey)

      aliasToColumn.set(columnKey, columnKey)

      if (item.search?.rename) {
        aliasToColumn.set(item.search.rename, columnKey)
      }

      if (aliasToColumn.has(routeAlias) && aliasToColumn.get(routeAlias) !== columnKey) {
        const fallbackAlias = `${routeAlias}${toBase62(hashString(`route:${columnKey}`)).slice(-2)}`
        routeAlias = (!aliasToColumn.has(fallbackAlias) || aliasToColumn.get(fallbackAlias) === columnKey)
          ? fallbackAlias
          : columnKey
      }

      aliasToColumn.set(routeAlias, columnKey)
      columnToAlias.set(columnKey, routeAlias)
    })

  return {
    aliasToColumn,
    columnToAlias,
  }
}

const resolveColumnKey = (column: string | undefined, aliasMap: Map<string, string>) => {
  if (!column) {
    return undefined
  }

  // 保存引用可能先于远程 schema 到达，保留条件以免恢复时漏筛选。
  return aliasMap.get(column) || aliasMap.get(String(column).trim()) || String(column).trim() || undefined
}

const ensureTermKey = (item: ConditionTerm) => {
  return item.key || randomString(10)
}

const whereSeparator = /[\s()[\],"'=<>]/
const numberLiteral = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i

const quoteStringValue = (value: string) => {
  if (!value) {
    return '""'
  }

  const lowerCaseValue = value.toLowerCase()
  const shouldQuote =
    whereSeparator.test(value) ||
    value.includes('\\') ||
    numberLiteral.test(value) ||
    logicTypes.has(lowerCaseValue) ||
    ['true', 'false', 'null', 'in', 'like', 'between', 'not', 'is'].includes(lowerCaseValue)

  return shouldQuote ? '"' + value.replace(/["\\]/g, '\\$&') + '"' : value
}

const serializeScalarValue = (value: any) => {
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value)
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false'
  }

  if (value === undefined || value === null) {
    return 'null'
  }

  return quoteStringValue(String(value))
}

const toBase64Url = (value: string) => {
  const encoded = encodeURIComponent(value).replace(/%([0-9A-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16)),
  )

  return window
    .btoa(encoded)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

const fromBase64Url = (value: string) => {
  let base64 = value.replace(/-/g, '+').replace(/_/g, '/')

  while (base64.length % 4) {
    base64 += '='
  }

  const decoded = window.atob(base64)
  const percentEncoded = Array.from(decoded)
    .map(char => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
    .join('')

  return decodeURIComponent(percentEncoded)
}

const normalizeRouteQueryValue = (value: unknown) => {
  if (Array.isArray(value)) {
    return value[0]
  }

  return typeof value === 'string' ? value.trim() : ''
}

const formatTermToWhere = (item: ConditionTerm, field?: ConditionFieldSchema) => {
  if (isConditionGroup(item)) {
    return ''
  }

  if (!item.column || !item.termType) {
    return ''
  }

  const column = quoteStringValue(item.column)
  const operator = termTypeOperatorMap[item.termType]
  if (isConditionFieldNullaryTermType(field?.search, item.termType)) {
    return `${column} ${operator || quoteStringValue(item.termType)}`
  }

  if (!operator) {
    return ''
  }

  const values = Array.isArray(item.value) ? item.value : [item.value]
  if (values.some(value => value !== null && typeof value === 'object')) return ''

  if (['in', 'nin'].includes(item.termType)) {
    return `${column} ${operator} (${values.map(serializeScalarValue).join(', ')})`
  }

  if (['btw', 'nbtw'].includes(item.termType)) {
    if (values.length !== 2) return ''
    return `${column} ${operator} ${serializeScalarValue(values[0])} and ${serializeScalarValue(values[1])}`
  }

  return Array.isArray(item.value) ? '' : `${column} ${operator} ${serializeScalarValue(item.value)}`
}

const tokenizeWhere = (where: string): Token[] => {
  const tokens: Token[] = []
  let cursor = 0

  while (cursor < where.length) {
    const current = where[cursor]

    if (/\s/.test(current)) {
      cursor += 1
      continue
    }

    if (current === '"' || current === '\'') {
      const quote = current
      cursor += 1
      let value = ''

      while (cursor < where.length) {
        const char = where[cursor]

        if (char === '\\' && cursor + 1 < where.length) {
          value += where[cursor + 1]
          cursor += 2
          continue
        }

        if (char === quote) {
          cursor += 1
          break
        }

        value += char
        cursor += 1
      }

      tokens.push({ value, quoted: true })
      continue
    }

    if (['(', ')', '[', ']', ','].includes(current)) {
      tokens.push({ value: current })
      cursor += 1
      continue
    }

    const next = where[cursor + 1]

    if ((current === '!' || current === '>' || current === '<') && next === '=') {
      tokens.push({ value: `${current}=` })
      cursor += 2
      continue
    }

    if (current === '=' || current === '>' || current === '<') {
      tokens.push({ value: current })
      cursor += 1
      continue
    }

    let value = ''

    while (cursor < where.length) {
      const char = where[cursor]
      const ahead = where[cursor + 1]

      if (whereSeparator.test(char) || (char === '!' && ahead === '=')) {
        break
      }

      value += char
      cursor += 1
    }

    if (value) {
      tokens.push({ value })
      continue
    }

    cursor += 1
  }

  return tokens
}

const getTokenValue = (token?: Token) => token?.quoted ? undefined : token?.value.toLowerCase()

const parseScalarValue = (token: Token | undefined, column: ConditionFieldSchema | undefined) => {
  if (!token) {
    return undefined
  }

  const rawValue = token.value
  if (token.quoted) return rawValue

  const search = column?.search
  if (Array.isArray(search?.options)) {
    const option = findOptionPathByValue(search.options, rawValue)?.at(-1)
    const value = option?.value ?? option?.id
    if (typeof value === 'number' || typeof value === 'boolean') return value
  }

  if (['number', 'duration', 'date', 'time', 'timeRange', 'rangePicker'].includes(search?.type || '')
    && numberLiteral.test(rawValue)) {
    return search?.parseNumber?.(rawValue) ?? Number(rawValue)
  }

  return rawValue
}

const createInternalTerm = (item: ConditionTerm, index: number) => {
  const term: ConditionTerm = {
    column: item.column,
    termType: item.termType,
    value: cloneValue(item.value),
    key: ensureTermKey(item),
  }

  const logicType = normalizeLogicType(item.type, index)
  if (logicType) {
    term.type = logicType
  }

  return term
}

const createInternalGroup = (item: ConditionTerm, index: number) => {
  const nextGroup: ConditionTerm = {
    terms: cloneTerms(item.terms || []),
    key: ensureTermKey(item),
  }

  const logicType = normalizeLogicType(item.type, index)
  if (logicType) {
    nextGroup.type = logicType
  }

  return nextGroup
}

export const cloneTerms = (terms: ConditionTerm[] = [], options?: { stripKey?: boolean }) => {
  return splitMixedTerms(terms).map((item, index) => {
    const cloned: ConditionTerm = isConditionGroup(item)
      ? {
          terms: cloneTerms(item.terms || [], options),
        }
      : {
          column: item.column,
          termType: item.termType,
          ...(item.value !== undefined && { value: cloneValue(item.value) }),
        }

    const logicType = normalizeLogicType(item.type, index)
    if (logicType) {
      cloned.type = logicType
    }

    if (!options?.stripKey && item.key) {
      cloned.key = item.key
    }

    return cloned
  })
}

export const isSameTerms = (source: ConditionTerm[] = [], target: ConditionTerm[] = []) => {
  return JSON.stringify(cloneTerms(source, { stripKey: true })) === JSON.stringify(cloneTerms(target, { stripKey: true }))
}

// 旧版从范围切换到集合时，未填端点被 JSON 保存成了 null。范围和自定义参数保持原样。
const restoreListValues = (
  terms: ConditionTerm[], columns: ConditionFieldSchema[], source: 'input' | 'route' | 'nested',
): ConditionTerm[] => {
  const { resolveField, hasValue, columnsMap } = getColumnsMeta(columns)
  const restore = (term: ConditionTerm): ConditionTerm[] => {
    const next = term.terms ? { ...term, terms: term.terms.flatMap(restore) } : term
    if (!Array.isArray(term.value)) return [next]
    const search = resolveField(term)?.search
    // 空数组和 undefined 属于尚未提交的草稿。
    if (!term.value.includes(null) || conditionOperand(search, term.termType) !== 'list') return [next]
    const restored = { ...next, value: term.value.filter(item => item !== null) }
    // 旧版复合条件会随有效的子条件一并存下未填写的空集合。
    if (hasValue(restored)) return [restored]
    if (source === 'route') throw new TypeError(`Invalid query list: ${term.column}`)
    // 只有仍符合声明的子项才可能是旧版空草稿，失效项必须保留。
    return source === 'nested' && !restored.value.length && matchesConditionSchema(restored, columnsMap) ? [] : [next]
  }
  const restored = terms.flatMap(restore)
  // 无有效同级条件时保留原项，由组件提示无法回显，不能当作用户清空。
  return source === 'nested' && !restored.some(hasValue) ? terms : restored
}

/** 外部条件在路由解码与动态字段声明就绪后使用同一恢复规则。 */
export const restoreConditionTerms = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) =>
  normalizeInputTerms(restoreListValues(terms, columns, 'input'), columns)

const restoreRouteTerms = (terms: ConditionTerm[], columns: ConditionFieldSchema[]) =>
  normalizeInputTerms(restoreListValues(terms, columns, 'route'), columns)

export const normalizeInputTerms = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []): ConditionTerm[] => {
  const { aliasMap, columnsMap } = getColumnsMeta(columns)

  return splitMixedTerms(terms)
    .map((item, index) => {
      if (isConditionGroup(item)) {
        const normalizedTerms = normalizeInputTerms(item.terms || [], columns)

        if (!normalizedTerms.length) {
          return undefined
        }

        return createInternalGroup(
          {
            ...item,
            terms: normalizedTerms,
          },
          index,
        )
      }

      const columnKey = resolveColumnKey(item.column, aliasMap)

      if (!columnKey) {
        return undefined
      }

      // 动态字段的子条件声明可能在路由解码后才就绪。
      const nested = getNestedConditionFields(columnsMap[columnKey]?.search, item.termType)
      return createInternalTerm(
        {
          ...item,
          column: columnKey,
          value: nested?.length && Array.isArray(item.value) ? restoreListValues(item.value, nested, 'nested') : item.value,
        },
        index,
      )
    })
    .filter(Boolean) as ConditionTerm[]
}

const hasConditionGroups = (terms: ConditionTerm[] = []): boolean => {
  return terms.some(item => isConditionGroup(item) || hasConditionGroups(item.terms || []))
}

export const escapeLikeValue = (value: string) => {
  return value.split('').reduce((result, item) => {
    if (item === '\\') {
      return `${result}\\\\`
    }

    return item === '%' ? `${result}\\%` : `${result}${item}`
  }, '')
}

const normalizeOutputTermValue = (term: ConditionTerm, field?: ConditionFieldSchema): ConditionTerm => {
  if (isConditionGroup(term)) {
    return term
  }

  if (term.termType && isConditionFieldNullaryTermType(field?.search, term.termType)) {
    if (!field?.search?.operands && legacyNullaryOperators.has(term.termType)) {
      return { ...term, value: 1 }
    }
    const { value, ...clause } = term
    return clause
  }

  if (['like', 'nlike'].includes(term.termType || '') && typeof term.value === 'string' && term.value) {
    return {
      ...term,
      value: `%${escapeLikeValue(term.value)}%`,
    }
  }

  return term
}

const applyOutputColumnRename = (term: ConditionTerm, column?: ConditionFieldSchema) => {
  if (isConditionGroup(term) || !column?.search?.rename) {
    return term
  }

  return {
    ...term,
    column: column.search.rename,
  }
}

const toCompactRouteTerms = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) => {
  const { hasValue } = getColumnsMeta(columns)
  return normalizeInputTerms(terms, columns)
    .filter((item) => {
      return !isConditionGroup(item) && !!item?.column && !!item?.termType && hasValue(item)
    })
    .map((item, index) => {
      const next: [string, string, any, string?] = [
        String(item.column),
        String(item.termType),
        cloneValue(item.value),
      ]

      const logicType = normalizeLogicType(item.type, index)
      if (logicType) {
        next.push(logicType)
      }

      return next
    })
}

const toCompactRouteNodes = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) => {
  const { hasValue } = getColumnsMeta(columns)
  return normalizeInputTerms(terms, columns)
    .filter(hasValue)
    .map((item, index) => {
      if (isConditionGroup(item)) {
        const next: Record<string, any> = {
          g: toCompactRouteNodes(item.terms || [], columns),
        }

        const logicType = normalizeLogicType(item.type, index)
        if (logicType) {
          next.t = logicType
        }

        return next
      }

      const next: [string, string, any, string?] = [
        String(item.column),
        String(item.termType),
        cloneValue(item.value),
      ]

      const logicType = normalizeLogicType(item.type, index)
      if (logicType) {
        next.push(logicType)
      }

      return next
    })
}

const toCompactRouteV3Nodes = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) => {
  const { columnToAlias } = getRouteFieldAliasMeta(columns)
  const { resolveField } = getColumnsMeta(columns)

  const encodeNodes = (items: ConditionTerm[] = []) => {
    return items
      .map((item, index) => {
        const logicType = normalizeLogicType(item.type, index)
        const logicCode = logicType === 'or' ? 1 : undefined

        if (isConditionGroup(item)) {
          const next: Record<string, any> = {
            g: encodeNodes(item.terms || []),
          }

          if (logicCode) {
            next.t = logicCode
          }

          return next
        }

        const columnKey = String(item.column || '')
        const routeAlias = columnToAlias.get(columnKey) || columnKey
        const termCode = termTypeRouteCodeMap[String(item.termType || '')]

        const legacy = legacyNullaryOperators.has(item.termType || '')
        const nullary = isConditionFieldNullaryTermType(resolveField(item)?.search, item.termType)
        if (legacy && nullary) {
          return logicCode === undefined
            ? [routeAlias, termCode ?? item.termType]
            : [routeAlias, termCode ?? item.termType, logicCode]
        }

        // 声明覆盖旧操作符的参数形态时，用四项元组消除值和连接符之间的歧义。
        const value = nullary ? null : cloneValue(item.value)
        if (legacy) return [routeAlias, termCode ?? item.termType, value, logicCode ?? 0]
        return logicCode === undefined
          ? [routeAlias, termCode ?? item.termType, value]
          : [routeAlias, termCode ?? item.termType, value, logicCode]
      })
  }

  return encodeNodes(projectTerms(terms, columns, true))
}

export const encodeConditionFilterQuery = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) => {
  const version = resolveConditionFilterRouteVersion(terms, columns)

  if (!version) {
    return ''
  }

  const normalizedTerms = normalizeInputTerms(terms, columns)

  if (version === 'v3') {
    const compactNodes = toCompactRouteV3Nodes(normalizedTerms, columns)

    if (!compactNodes.length) {
      return ''
    }

    return `v3.${toBase64Url(JSON.stringify(compactNodes))}`
  }

  if (version === 'v2') {
    const compactNodes = toCompactRouteNodes(normalizedTerms, columns)

    if (!compactNodes.length) {
      return ''
    }

    return `v2.${toBase64Url(JSON.stringify({ t: compactNodes }))}`
  }

  const compactTerms = toCompactRouteTerms(normalizedTerms, columns)

  if (!compactTerms.length) {
    return ''
  }

  return `v1.${toBase64Url(JSON.stringify({ t: compactTerms }))}`
}

export function resolveConditionFilterRouteVersion(
  terms: ConditionTerm[] = [],
  columns: ConditionFieldSchema[] = [],
): ConditionFilterRouteVersion | undefined {
  const normalizedTerms = normalizeInputTerms(terms, columns)

  if (!normalizedTerms.length) {
    return undefined
  }

  return 'v3'
}

const decodeRouteTerms = (value: unknown, columns: ConditionFieldSchema[]) => {
  const rawValue = normalizeRouteQueryValue(value)

  if (!rawValue) {
    return []
  }

  try {
    const version = rawValue.startsWith('v3.')
      ? 'v3'
      : rawValue.startsWith('v2.')
        ? 'v2'
        : rawValue.startsWith('v1.')
          ? 'v1'
          : undefined
    const content = version ? rawValue.slice(3) : rawValue
    const decoded = content.startsWith('{') || content.startsWith('[') ? content : fromBase64Url(content)
    const payload = JSON.parse(decoded)
    const terms = Array.isArray(payload?.t) ? payload.t : Array.isArray(payload) ? payload : []

    if (version === 'v3') {
      const { aliasToColumn, columnToAlias } = getRouteFieldAliasMeta(columns)
      // 原列名及显式别名优先。改用原列名保存的字段仍可读取旧版短别名。
      for (const [column, alias] of columnToAlias) {
        if (alias !== column) continue
        const previous = createRouteFieldAlias(column)
        if (!aliasToColumn.has(previous)) aliasToColumn.set(previous, column)
      }

      const decodeNodes = (items: any[] = []): ConditionTerm[] => {
        return items
          .map((item, index) => {
            if (item && typeof item === 'object' && Array.isArray(item.g)) {
              const groupTerms = decodeNodes(item.g)

              if (!groupTerms.length) {
                return undefined
              }

              return {
                terms: groupTerms,
                type: item.t === 1 ? 'or' : normalizeLogicType(undefined, index),
                key: randomString(10),
              }
            }

            const routeAlias = String(item?.[0] ?? '')
            const columnKey = aliasToColumn.get(routeAlias) || routeAlias
            const rawTermCode = item?.[1]
            const numericTermCode = Number(rawTermCode)
            const termType = Number.isInteger(numericTermCode) && routeCodeTermTypeMap[numericTermCode]
              ? routeCodeTermTypeMap[numericTermCode]
              : String(rawTermCode || '')

            if (!columnKey || !termType) {
              return undefined
            }

            const compact = legacyNullaryOperators.has(termType) && item.length < 4
            const value = compact || item?.[2] === null ? undefined : cloneValue(item?.[2])
            const logicFlag = compact ? item?.[2] : item?.[3]

            return {
              column: columnKey,
              termType,
              value,
              type: logicFlag === 1 ? 'or' : normalizeLogicType(undefined, index),
              key: randomString(10),
            }
          })
          .filter(Boolean) as ConditionTerm[]
      }

      return decodeNodes(terms)
    }

    if (version === 'v2' || terms.some((item: any) => item && typeof item === 'object' && Array.isArray(item.g))) {
      const decodeNodes = (items: any[] = []): ConditionTerm[] => {
        return items
          .map((item, index) => {
            if (item && typeof item === 'object' && Array.isArray(item.g)) {
              const groupTerms = decodeNodes(item.g)

              if (!groupTerms.length) {
                return undefined
              }

              return {
                terms: groupTerms,
                type: normalizeLogicType(item.t, index),
                key: randomString(10),
              }
            }

            return {
              column: item?.[0],
              termType: item?.[1],
              value: cloneValue(item?.[2]),
              type: item?.[3],
              key: randomString(10),
            }
          })
          .filter(Boolean) as ConditionTerm[]
      }

      return decodeNodes(terms)
    }

    return terms.map((item: any) => ({
      column: item?.[0],
      termType: item?.[1],
      value: cloneValue(item?.[2]),
      type: item?.[3],
      key: randomString(10),
    }))
  } catch {
    return []
  }
}

export const decodeConditionFilterQuery = (value: unknown, columns: ConditionFieldSchema[] = []) => {
  return restoreRouteTerms(decodeRouteTerms(value, columns), columns)
}

const parseLegacyScalarValue = (column: string | undefined, value: string | undefined, columnsMap: Record<string, ConditionFieldSchema>) => {
  if (value === undefined || value === '') {
    return value
  }

  return parseScalarValue({ value }, column ? columnsMap[column] : undefined)
}

const parseLegacyArrayValue = (
  column: string | undefined,
  termType: string | undefined,
  rawValue: string | undefined,
  columnsMap: Record<string, ConditionFieldSchema>,
) => {
  if (!termType || !rawValue) {
    return []
  }

  const values = rawValue.includes('|')
    ? rawValue.split('|')
    : rawValue.includes(',')
      ? rawValue.split(',')
      : [rawValue]

  const empty = isConditionFieldRangeTermType(column ? columnsMap[column]?.search : undefined, termType) ? undefined : null
  return values.map(item => item === '' ? empty : parseLegacyScalarValue(column, item, columnsMap))
}

export const decodeLegacySearchQuery = (value: unknown, columns: ConditionFieldSchema[] = []) => {
  const rawValue = normalizeRouteQueryValue(value)

  if (!rawValue) {
    return []
  }

  const { columnsMap } = getColumnsMeta(columns)
  const terms: ConditionTerm[] = []

  decodeURI(rawValue).split(' ').forEach((item) => {
    const parts = item.split(':')
    if (parts.length < 3) {
      return
    }

    const [column, termType, ...rest] = parts
    let type: string | undefined
    let valueParts = rest
    const maybeType = rest[rest.length - 1]

    if (maybeType && logicTypes.has(maybeType.toLowerCase())) {
      type = maybeType
      valueParts = rest.slice(0, -1)
    }

    const rawTermValue = valueParts.join(':')
    const parsedValue = isConditionFieldArrayTermType(columnsMap[column]?.search, termType)
      ? parseLegacyArrayValue(column, termType, rawTermValue, columnsMap)
      : parseLegacyScalarValue(column, rawTermValue, columnsMap)

    terms.push({
      column,
      termType,
      value: parsedValue,
      type,
      key: randomString(10),
    })
  })

  return restoreRouteTerms(terms, columns)
}

// 查询与路由共用有效条件树。路由只保留原始编辑值，避免 like 等输出转换重复执行。
const projectTerms = (terms: ConditionTerm[], columns: ConditionFieldSchema[], raw: boolean): ConditionTerm[] => {
  const { columnsMap, hasValue } = getColumnsMeta(columns)
  const normalizedTerms = normalizeInputTerms(terms, columns)

  return normalizedTerms.map((item, index) => {
    if (isConditionGroup(item)) {
      const children = projectTerms(item.terms || [], columns, raw)

      if (!children.length) {
        return undefined
      }

      const nextGroup: ConditionTerm = {
        terms: children,
      }

      const logicType = normalizeLogicType(item.type, index)
      if (logicType) {
        nextGroup.type = logicType
      }

      return nextGroup
    }

    const column = item.column ? columnsMap[item.column] : undefined
    let nextItem: ConditionTerm = {
      column: item.column,
      termType: item.termType,
      value: cloneValue(item.value),
    }

    const logicType = normalizeLogicType(item.type, index)
    if (logicType) {
      nextItem.type = logicType
    }

    if (!column?.search) {
      return nextItem
    }

    if (!raw && column.search.handleParamsItem) {
      const handled = column.search.handleParamsItem(
        {
          ...item,
          value: cloneValue(item.value),
        },
        cloneTerms(normalizedTerms),
      )

      const normalizedHandled = normalizeInputTerms([handled], columns)[0]

      if (!normalizedHandled) {
        return undefined
      }

      const normalizedHandledTerm = cloneTerms([normalizedHandled], { stripKey: true })[0] as ConditionTerm
      const normalizedHandledColumn = !isConditionGroup(normalizedHandledTerm) && normalizedHandledTerm.column
        ? columnsMap[normalizedHandledTerm.column]
        : undefined

      return normalizeOutputTermValue(applyOutputColumnRename(normalizedHandledTerm, normalizedHandledColumn), normalizedHandledColumn)
    }

    if (!raw) nextItem = applyOutputColumnRename(nextItem, column)

    if (!raw && column.search.handleValue) {
      nextItem.value = column.search.handleValue(cloneValue(item.value), {
        ...nextItem,
        value: cloneValue(item.value),
      })
    }

    const nestedFields = getNestedConditionFields(column.search, nextItem.termType)
    if (nestedFields?.length && Array.isArray(nextItem.value)) {
      nextItem.value = cloneTerms(projectTerms(nextItem.value, nestedFields, raw), { stripKey: true })
    }
    if (raw) return nextItem
    const normalizedItem = normalizeOutputTermValue(nextItem, column)

    // 兼容旧 Search：handleTerms 在字段改名、值转换及 like/nlike 处理完成后接收最终条件。
    if (column.search.handleTerms) {
      return column.search.handleTerms({
        ...normalizedItem,
        value: cloneValue(normalizedItem.value),
      })
    }

    return normalizedItem
  }).filter((item): item is ConditionTerm => {
    if (!item) {
      return false
    }

    return (isConditionGroup(item) || isConditionClause(item)) && hasValue(item)
  })
}

export const buildOutputTerms = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) =>
  projectTerms(terms, columns, false)

/** 复合条件确认前先核对整棵树，再按路由相同的规则保留有效原值。 */
export const projectConditionDraft = (terms: ConditionTerm[], columns: ConditionFieldSchema[]) => {
  const { columnsMap } = getColumnsMeta(columns)
  if (!terms.every(term => matchesConditionSchema(term, columnsMap))) return undefined
  return cloneTerms(projectTerms(terms, columns, true), { stripKey: true })
}

export const buildQueryFilter = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) => {
  return {
    terms: buildOutputTerms(terms, columns),
  }
}

export const buildWhereExpression = (terms: ConditionTerm[] = [], columns: ConditionFieldSchema[] = []) => {
  const outputTerms = buildOutputTerms(terms, columns)
  const { resolveField } = getColumnsMeta(columns)

  const buildSegments = (items: ConditionTerm[]): string => {
    const segments: string[] = []

    for (const item of items) {
      const group = isConditionGroup(item)
      const segment = group ? buildSegments(item.terms) : formatTermToWhere(item, resolveField(item))
      // where 可能双向绑定；部分投影回写后会丢掉无法表示的条件。
      if (!segment) return ''

      if (segments.length > 0) {
        segments.push(normalizeLogicType(item.type, 1) || 'and')
      }

      segments.push(group ? `(${segment})` : segment)
    }

    return segments.join(' ')
  }

  return buildSegments(outputTerms)
}

export const parseWhereExpression = (where: string | undefined, columns: ConditionFieldSchema[] = []) => {
  const content = String(where || '').trim()

  if (!content) {
    return []
  }

  const tokens = tokenizeWhere(content)
  const { aliasMap, columnsMap } = getColumnsMeta(columns)
  let cursor = 0

  const consume = () => {
    const token = tokens[cursor]
    cursor += 1
    return token
  }

  const peek = () => tokens[cursor]

  const parseOperator = () => {
    const current = getTokenValue(peek())

    if (!current) {
      return undefined
    }

    if (current === 'not') {
      const next = getTokenValue(tokens[cursor + 1])

      if (next && ['in', 'like', 'between'].includes(next)) {
        cursor += 2
        return `not ${next}`
      }
    }

    if (current === 'is') {
      const next = getTokenValue(tokens[cursor + 1])
      const third = getTokenValue(tokens[cursor + 2])

      if (next === 'not' && third === 'null') {
        cursor += 3
        return 'is not null'
      }

      if (next === 'null') {
        cursor += 2
        return 'is null'
      }
    }

    return consume()?.value?.toLowerCase()
  }

  const parseArrayValue = (column: ConditionFieldSchema | undefined) => {
    const start = getTokenValue(peek())

    if (start !== '(' && start !== '[') {
      return [parseScalarValue(consume(), column)]
    }

    cursor += 1
    const values: any[] = []

    while (cursor < tokens.length) {
      const current = getTokenValue(peek())
      if (current === ')' || current === ']') {
        cursor += 1
        break
      }

      if (current === ',') {
        cursor += 1
        continue
      }

      values.push(parseScalarValue(consume(), column))
    }

    return values
  }

  const parseTerms = (stopToken?: string): ConditionTerm[] | undefined => {
    const terms: ConditionTerm[] = []
    let nextType: string | undefined

    while (cursor < tokens.length) {
      const current = getTokenValue(peek())
      if (stopToken && current === stopToken) {
        break
      }

      if (current === '(') {
        cursor += 1
        const groupTerms = parseTerms(')')
        if (!groupTerms) return undefined

        if (getTokenValue(peek()) === ')') {
          cursor += 1
        }

        if (groupTerms.length) {
          terms.push(createInternalGroup({ terms: groupTerms, type: nextType }, terms.length))
        }
      } else {
        const columnToken = consume()
        const columnKey = resolveColumnKey(columnToken?.value, aliasMap)

        if (!columnKey) return undefined

        const column = columnsMap[columnKey]
        const rawOperator = peek()?.value
        const termType = isConditionFieldNullaryTermType(column?.search, rawOperator)
          ? consume()?.value
          : operatorTermTypeMap[parseOperator() || '']

        // 字段就绪前按表达式保留参数，避免内置无参操作符覆盖字段级输入声明。
        const end = !peek() || getTokenValue(peek()) === ')' || logicTypes.has(getTokenValue(peek()) || '')
        const unresolved = (!column || column.search?.operands) && rawOperator && !termType && end
        if (!termType && !unresolved) return undefined

        let value: any

        if (unresolved || ((column || end) && isConditionFieldNullaryTermType(column?.search, termType))) {
          value = undefined
        } else if (['in', 'nin'].includes(termType)) {
          value = parseArrayValue(column)
        } else if (['btw', 'nbtw'].includes(termType)) {
          const startValue = parseScalarValue(consume(), column)

          if (getTokenValue(peek()) === 'and') {
            cursor += 1
          }

          const endValue = parseScalarValue(consume(), column)
          value = [startValue, endValue]
        } else {
          value = parseScalarValue(consume(), column)
          // where 使用查询格式；回显包含条件时撤销一层通配符和转义，避免 v-model:where 循环膨胀。
          if (['like', 'nlike'].includes(termType) && typeof value === 'string'
            && value.startsWith('%') && value.endsWith('%') && value.length >= 2) {
            value = value.slice(1, -1).replace(/\\([\\%])/g, '$1')
          }
        }

        terms.push(createInternalTerm({ column: columnKey, termType: termType || rawOperator, value, type: nextType }, terms.length))
      }

      const logicType = getTokenValue(peek())
      if (logicType && logicTypes.has(logicType)) {
        nextType = logicType
        cursor += 1
      } else if (logicType && operatorTermTypeMap[logicType]) {
        // 值中未引用的比较符不能当作下一列，也不能只恢复前半段条件。
        return undefined
      } else {
        nextType = undefined
      }
    }

    return terms
  }

  return parseTerms() ?? []
}
